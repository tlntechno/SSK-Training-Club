import { exercises, getExercise } from "./seed";
import { muscleGroups } from "./types";
import type {
  CardioSession,
  Exercise,
  ExerciseEntry,
  MuscleGroup,
  MuscleStimulusScore,
  RecoverySession,
  SetEntry,
  WorkoutSession
} from "./types";

export function startOfRollingWeek(now = new Date()) {
  const date = new Date(now);
  date.setDate(date.getDate() - 6);
  date.setHours(0, 0, 0, 0);
  return date;
}

export function isWithinRollingWeek(dateIso: string, now = new Date()) {
  return new Date(dateIso) >= startOfRollingWeek(now);
}

export function estimateOneRepMax(weightKg: number, reps: number) {
  if (!weightKg || !reps) {
    return 0;
  }

  return Math.round(weightKg * (1 + reps / 30) * 10) / 10;
}

export function isHardSet(set: SetEntry) {
  if (set.type === "warmup" || set.type === "prehab" || set.reps <= 0) {
    return false;
  }

  if (typeof set.rir === "number") {
    return set.rir <= 3;
  }

  if (typeof set.rpe === "number") {
    return set.rpe >= 7;
  }

  return set.type !== "explosive";
}

export function getSetStimulus(set: SetEntry, exercise: Exercise) {
  const reps = set.reps || 0;
  const nearFailure = typeof set.rir === "number" ? Math.max(0, 4 - set.rir) / 4 : set.rpe ? Math.max(0, set.rpe - 6) / 4 : 0.5;
  const lowRepHeavy = reps > 0 && reps <= 6 && exercise.mainLift;
  const highRepAccessory = reps >= 8 && !exercise.mainLift;

  let strengthScore = lowRepHeavy ? 1.25 : exercise.mainLift ? 0.9 : 0.35;
  let hypertrophyScore = highRepAccessory ? 1 : 0.65;
  let fatigueScore = exercise.riskLevel === "high" ? 1.1 : 0.75;
  let controlScore = 0;
  let powerScore = 0;

  if (set.type === "warmup") {
    strengthScore = 0.15;
    hypertrophyScore = 0.1;
    fatigueScore = 0.1;
  }

  if (set.type === "backoff") {
    strengthScore *= 0.75;
    hypertrophyScore *= 0.9;
    fatigueScore *= 0.85;
  }

  if (set.type === "dropset") {
    strengthScore *= 0.35;
    hypertrophyScore *= 0.75;
    fatigueScore *= 1.45;
  }

  if (set.type === "superset") {
    fatigueScore *= 1.15;
  }

  if (set.type === "amrap") {
    hypertrophyScore *= 1.1;
    fatigueScore *= 1.35;
  }

  if (set.type === "explosive") {
    strengthScore = 0.35;
    hypertrophyScore = 0.2;
    fatigueScore = 0.35;
    powerScore = 1.2;
  }

  if (set.type === "prehab") {
    strengthScore = 0.05;
    hypertrophyScore = 0.15;
    fatigueScore = 0.1;
    controlScore = 1;
  }

  const effortMultiplier = 0.75 + nearFailure * 0.5;
  return {
    strengthScore: strengthScore * effortMultiplier,
    hypertrophyScore: hypertrophyScore * effortMultiplier,
    fatigueScore: fatigueScore * effortMultiplier,
    powerScore,
    controlScore
  };
}

export function scoreExerciseEntry(entry: ExerciseEntry, exercise = getExercise(entry.exerciseId)) {
  const scores = new Map<MuscleGroup, MuscleStimulusScore>();
  if (!exercise || entry.skipped) {
    return scores;
  }

  for (const muscle of muscleGroups) {
    scores.set(muscle, {
      muscle,
      hardSets: 0,
      totalStimulus: 0,
      strengthScore: 0,
      hypertrophyScore: 0,
      fatigueScore: 0,
      status: "undertrained"
    });
  }

  for (const set of entry.sets) {
    const setStimulus = getSetStimulus(set, exercise);
    const hardSet = isHardSet(set);

    const addMuscle = (muscle: MuscleGroup, multiplier: number) => {
      const current = scores.get(muscle);
      if (!current) {
        return;
      }

      current.strengthScore += setStimulus.strengthScore * multiplier;
      current.hypertrophyScore += setStimulus.hypertrophyScore * multiplier;
      current.fatigueScore += setStimulus.fatigueScore * multiplier;
      current.totalStimulus += (setStimulus.strengthScore + setStimulus.hypertrophyScore + setStimulus.powerScore + setStimulus.controlScore) * multiplier;
      current.hardSets += hardSet ? multiplier : 0;
    };

    for (const muscle of exercise.primaryMuscles) {
      addMuscle(muscle, 1);
    }

    for (const muscle of exercise.secondaryMuscles) {
      addMuscle(muscle, 0.5);
    }
  }

  return scores;
}

export function scoreMuscleStimulus(sessions: WorkoutSession[], exerciseList: Exercise[] = exercises, now = new Date()): MuscleStimulusScore[] {
  const index = new Map(exerciseList.map((exercise) => [exercise.id, exercise]));
  const totals = new Map<MuscleGroup, MuscleStimulusScore>();

  for (const muscle of muscleGroups) {
    totals.set(muscle, {
      muscle,
      hardSets: 0,
      totalStimulus: 0,
      strengthScore: 0,
      hypertrophyScore: 0,
      fatigueScore: 0,
      status: "undertrained"
    });
  }

  for (const session of sessions) {
    if (!session.completed || !isWithinRollingWeek(session.date, now)) {
      continue;
    }

    for (const entry of session.exercises) {
      const exercise = index.get(entry.exerciseId);
      const entryScores = scoreExerciseEntry(entry, exercise);

      for (const [muscle, score] of entryScores) {
        const total = totals.get(muscle);
        if (!total) {
          continue;
        }

        total.hardSets += score.hardSets;
        total.totalStimulus += score.totalStimulus;
        total.strengthScore += score.strengthScore;
        total.hypertrophyScore += score.hypertrophyScore;
        total.fatigueScore += score.fatigueScore;
      }
    }
  }

  return Array.from(totals.values()).map((score) => ({
    ...score,
    hardSets: Math.round(score.hardSets * 10) / 10,
    totalStimulus: Math.round(score.totalStimulus * 10) / 10,
    strengthScore: Math.round(score.strengthScore * 10) / 10,
    hypertrophyScore: Math.round(score.hypertrophyScore * 10) / 10,
    fatigueScore: Math.round(score.fatigueScore * 10) / 10,
    status: getMuscleStatus(score)
  }));
}

export function getMuscleStatus(score: Pick<MuscleStimulusScore, "hardSets" | "fatigueScore">): MuscleStimulusScore["status"] {
  if (score.fatigueScore >= 16 || score.hardSets >= 15) {
    return "overdoing";
  }

  if (score.fatigueScore >= 12 || score.hardSets >= 12) {
    return "highFatigue";
  }

  if (score.hardSets >= 6) {
    return "productive";
  }

  if (score.hardSets >= 3) {
    return "minimum";
  }

  return "undertrained";
}

export function getEnoughMessage(scores: MuscleStimulusScore[]) {
  const productive = scores.filter((score) => score.status === "productive").length;
  const high = scores.filter((score) => score.status === "highFatigue" || score.status === "overdoing").length;
  const undertrained = scores.filter((score) => score.status === "undertrained").length;

  if (high >= 4) {
    return "Enough for the week is probably the answer. Keep cardio easy and protect sleep.";
  }

  if (productive >= 8) {
    return "Enough for this week is coming together. Add only targeted gaps, not random extra fatigue.";
  }

  if (undertrained >= 8) {
    return "This week still has open muscle coverage. Hit a simple full-body or upper/lower session next.";
  }

  return "Productive middle zone. Train the planned session, then stop when the main targets are covered.";
}

export function summarizeWeeklyCardio(cardio: CardioSession[], now = new Date()) {
  const weekly = cardio.filter((session) => isWithinRollingWeek(session.date, now));
  const easyMinutes = weekly.filter((session) => session.intensity === "easy").reduce((total, session) => total + session.durationMin, 0);
  const moderateMinutes = weekly.filter((session) => session.intensity === "moderate").reduce((total, session) => total + session.durationMin, 0);
  const hardMinutes = weekly.filter((session) => session.intensity === "hard").reduce((total, session) => total + session.durationMin, 0);
  const runs = weekly.filter((session) => session.type === "running").length;
  const crosstrainer = weekly.filter((session) => session.type === "crosstrainer").length;

  return {
    sessions: weekly.length,
    easyMinutes,
    moderateMinutes,
    hardMinutes,
    totalMinutes: easyMinutes + moderateMinutes + hardMinutes,
    runs,
    crosstrainer
  };
}

export function summarizeRecovery(recovery: RecoverySession[], now = new Date()) {
  const weekly = recovery.filter((session) => isWithinRollingWeek(session.date, now));
  return {
    saunaSessions: weekly.filter((session) => session.sauna).length,
    coldSessions: weekly.filter((session) => session.cold).length,
    contrastSessions: weekly.filter((session) => session.contrastCycles && session.contrastCycles > 0).length,
    warnings: weekly.filter((session) => session.dizzinessOrHeadache).length,
    goodFeelings: weekly.filter((session) => session.subjectiveFeeling === "great" || session.subjectiveFeeling === "good").length
  };
}

export function calculateVolumeLoad(session: WorkoutSession) {
  return session.exercises.reduce((sessionTotal, entry) => {
    const exerciseTotal = entry.sets.reduce((setTotal, set) => setTotal + (set.weightKg ?? 0) * set.reps, 0);
    return sessionTotal + exerciseTotal;
  }, 0);
}

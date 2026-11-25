import { exercises, getExercise } from "./seed";
import { muscleGroups } from "./types";
import { entryExercise, exerciseWithGrip, gripOfSet } from "./exerciseGrips";
import type {
  CardioSession,
  Exercise,
  ExerciseEntry,
  MuscleSorenessSeverity,
  MuscleGroup,
  MuscleStimulusScore,
  ReadinessCheckIn,
  RecentMuscleRecoverySummary,
  RecoverySession,
  SetEntry,
  TrainingBlockId,
  WorkoutSession
} from "./types";

const majorMuscles = new Set<MuscleGroup>(["chest", "upperBackTraps", "lats", "lowerBack", "glutes", "quads", "hamstrings"]);
const smallMuscles = new Set<MuscleGroup>(["frontDelts", "sideDelts", "rearDelts", "biceps", "triceps", "calves"]);

const phaseTargets: Record<TrainingBlockId, { major: [number, number]; small: [number, number]; support: [number, number] }> = {
  cutRecomp: { major: [6, 10], small: [4, 8], support: [3, 6] },
  strength: { major: [6, 10], small: [4, 8], support: [3, 6] },
  hypertrophy: { major: [10, 14], small: [8, 12], support: [4, 8] },
  explosive: { major: [4, 6], small: [3, 5], support: [2, 4] },
  workCapacity: { major: [5, 8], small: [4, 6], support: [3, 5] },
  deload: { major: [2, 4], small: [1, 3], support: [1, 3] }
};

export function getMuscleVolumeTarget(blockId: TrainingBlockId, muscle: MuscleGroup): [number, number] {
  const tier = majorMuscles.has(muscle) ? "major" : smallMuscles.has(muscle) ? "small" : "support";
  return phaseTargets[blockId][tier];
}

export function getSetTargetDeviationPct(set: SetEntry) {
  if (set.pain || set.type === "warmup" || set.type === "prehab" || set.reps <= 0 || !set.suggestedReps) {
    return undefined;
  }

  const repRatio = set.reps / Math.max(1, set.suggestedReps);
  let loadRatio: number | undefined;
  if (typeof set.suggestedAssistanceKg === "number" && typeof set.assistanceKg === "number") {
    loadRatio = 1 + (set.suggestedAssistanceKg - set.assistanceKg) / Math.max(5, set.suggestedAssistanceKg);
  } else if (typeof set.suggestedWeightKg === "number" && set.suggestedWeightKg > 0 && typeof set.weightKg === "number") {
    loadRatio = set.weightKg / set.suggestedWeightKg;
  }

  if (typeof loadRatio !== "number") {
    return undefined;
  }

  return Math.round((((loadRatio + repRatio) / 2) - 1) * 1000) / 10;
}

export function isQualitySet(set: SetEntry) {
  if (!isHardSet(set) || set.pain) {
    return false;
  }
  const deviation = getSetTargetDeviationPct(set);
  return typeof deviation !== "number" || deviation >= -10;
}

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
      qualitySets: 0,
      totalStimulus: 0,
      strengthScore: 0,
      hypertrophyScore: 0,
      fatigueScore: 0,
      status: "undertrained"
    });
  }

  for (const set of entry.sets) {
    if (set.type === "warmup") {
      continue;
    }
    const setStimulus = getSetStimulus(set, exercise);
    const hardSet = isHardSet(set);
    // Each set counts for the muscles of the grip it was done with (2026-11-25).
    const done = exerciseWithGrip(exercise, gripOfSet(set, entry, exercise));
    const qualitySet = isQualitySet(set);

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
      current.qualitySets = (current.qualitySets ?? 0) + (qualitySet ? multiplier : 0);
    };

    for (const muscle of done.primaryMuscles) {
      addMuscle(muscle, 1);
    }

    for (const muscle of done.secondaryMuscles) {
      addMuscle(muscle, 0.5);
    }
  }

  return scores;
}

export function scoreMuscleStimulus(sessions: WorkoutSession[], exerciseList: Exercise[] = exercises, now = new Date(), activeBlockId?: TrainingBlockId): MuscleStimulusScore[] {
  const index = new Map(exerciseList.map((exercise) => [exercise.id, exercise]));
  const totals = new Map<MuscleGroup, MuscleStimulusScore>();
  const blockId = activeBlockId ?? sessions.find((session) => session.completed)?.blockId ?? "cutRecomp";

  for (const muscle of muscleGroups) {
    totals.set(muscle, {
      muscle,
      hardSets: 0,
      qualitySets: 0,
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
        total.qualitySets = (total.qualitySets ?? 0) + (score.qualitySets ?? 0);
        total.totalStimulus += score.totalStimulus;
        total.strengthScore += score.strengthScore;
        total.hypertrophyScore += score.hypertrophyScore;
        total.fatigueScore += score.fatigueScore;
      }
    }
  }

  return Array.from(totals.values()).map((score) => {
    const [targetMin, targetMax] = getMuscleVolumeTarget(blockId, score.muscle);
    const enriched = {
      ...score,
      hardSets: Math.round(score.hardSets * 10) / 10,
      qualitySets: Math.round((score.qualitySets ?? 0) * 10) / 10,
      totalStimulus: Math.round(score.totalStimulus * 10) / 10,
      strengthScore: Math.round(score.strengthScore * 10) / 10,
      hypertrophyScore: Math.round(score.hypertrophyScore * 10) / 10,
      fatigueScore: Math.round(score.fatigueScore * 10) / 10,
      targetMin,
      targetMax,
      blockId
    };
    return { ...enriched, status: getMuscleStatus(enriched) };
  });
}

const HOUR_MS = 60 * 60 * 1000;
const recentRecoveryThresholds = {
  caution: 3,
  protected: 6
};

function recentRecoveryWeight(hoursAgo: number) {
  if (hoursAgo <= 24) {
    return 1;
  }

  if (hoursAgo <= 36) {
    return 0.85;
  }

  if (hoursAgo <= 48) {
    return 0.6;
  }

  return 0.35;
}

function sorenessScore(severity: MuscleSorenessSeverity) {
  if (severity === "verySore") {
    return 8;
  }

  if (severity === "sore") {
    return 5;
  }

  return 2.5;
}

function addRecentRecoveryReason(reasons: Map<MuscleGroup, Set<string>>, muscle: MuscleGroup, reason: string) {
  const current = reasons.get(muscle) ?? new Set<string>();
  current.add(reason);
  reasons.set(muscle, current);
}

export function buildRecentMuscleRecovery(
  sessions: WorkoutSession[],
  readiness?: Pick<ReadinessCheckIn, "muscleSoreness" | "soreness" | "pain" | "painAreas">,
  exerciseList: Exercise[] = exercises,
  now = new Date()
): RecentMuscleRecoverySummary {
  const index = new Map(exerciseList.map((exercise) => [exercise.id, exercise]));
  const scores = new Map<MuscleGroup, number>(muscleGroups.map((muscle) => [muscle, 0]));
  const reasons = new Map<MuscleGroup, Set<string>>();
  const lastTrainedAt = new Map<MuscleGroup, string>();
  const trained24h = new Set<MuscleGroup>();
  const trained72h = new Set<MuscleGroup>();

  for (const session of sessions) {
    if (!session.completed) {
      continue;
    }

    const sessionDate = new Date(session.date);
    const hoursAgo = (now.getTime() - sessionDate.getTime()) / HOUR_MS;
    if (hoursAgo < 0 || hoursAgo > 72) {
      continue;
    }

    const timeWeight = recentRecoveryWeight(hoursAgo);
    const sessionRpe = session.postSession?.sessionRpe ?? 6;
    const energyAfter = session.postSession?.energyAfter ?? 3;
    const sessionMultiplier = 1 + Math.max(0, sessionRpe - 7) * 0.25 + (energyAfter <= 2 ? 0.25 : 0) + (session.postSession?.pain ? 0.4 : 0);
    const sessionReason = sessionRpe >= 8 ? `hard session RPE ${sessionRpe}` : "trained recently";

    for (const entry of session.exercises) {
      const catalogExercise = index.get(entry.exerciseId);
      if (!catalogExercise || entry.skipped) {
        continue;
      }
      // The muscles of the grip that was used (2026-11-25): a wide row loads the upper back, a close one the lats.
      const exercise = entryExercise(entry, catalogExercise);

      const loggedSets = entry.sets.filter((set) => set.reps > 0 && set.type !== "warmup");
      const hardSets = loggedSets.filter((set) => set.type !== "prehab" && !set.pain).length;
      if (loggedSets.length === 0) {
        continue;
      }

      const riskMultiplier = exercise.riskLevel === "high" ? 1.45 : exercise.riskLevel === "medium" ? 1.15 : 1;
      const patternMultiplier = exercise.movementPattern === "hinge" || exercise.movementPattern === "squat" || exercise.movementPattern === "singleLeg" ? 1.15 : 1;
      const grindMultiplier = loggedSets.some((set) => set.pain || (typeof set.rpe === "number" && set.rpe >= 9) || (typeof set.rir === "number" && set.rir <= 1)) ? 1.25 : 1;
      const base = Math.max(1, hardSets) * timeWeight * sessionMultiplier * riskMultiplier * patternMultiplier * grindMultiplier;

      const addMuscle = (muscle: MuscleGroup, multiplier: number) => {
        scores.set(muscle, (scores.get(muscle) ?? 0) + base * multiplier);
        lastTrainedAt.set(muscle, session.date);
        trained72h.add(muscle);
        if (hoursAgo <= 24) {
          trained24h.add(muscle);
        }
        addRecentRecoveryReason(reasons, muscle, sessionReason);
        if (exercise.riskLevel === "high") {
          addRecentRecoveryReason(reasons, muscle, "high-risk lift");
        }
        if (session.postSession?.pain || loggedSets.some((set) => set.pain)) {
          addRecentRecoveryReason(reasons, muscle, "pain logged");
        }
      };

      for (const muscle of exercise.primaryMuscles) {
        addMuscle(muscle, 1);
      }

      for (const muscle of exercise.secondaryMuscles) {
        const gripHeavySecondary = exercise.mainLift && (exercise.movementPattern === "hinge" || exercise.movementPattern === "carry") && muscle === "forearmsGrip";
        addMuscle(muscle, gripHeavySecondary ? 0.7 : 0.5);
      }
    }
  }

  for (const soreness of readiness?.muscleSoreness ?? []) {
    const added = sorenessScore(soreness.severity);
    scores.set(soreness.muscle, (scores.get(soreness.muscle) ?? 0) + added);
    addRecentRecoveryReason(reasons, soreness.muscle, soreness.severity === "verySore" ? "very sore today" : `${soreness.severity} today`);
  }

  if (readiness?.pain) {
    for (const soreness of readiness.muscleSoreness ?? []) {
      scores.set(soreness.muscle, (scores.get(soreness.muscle) ?? 0) + 2);
      addRecentRecoveryReason(reasons, soreness.muscle, "pain flag");
    }
  }

  for (const muscle of readiness?.painAreas ?? []) {
    scores.set(muscle, (scores.get(muscle) ?? 0) + 7);
    addRecentRecoveryReason(reasons, muscle, "local pain area");
  }

  const items = muscleGroups
    .map((muscle) => {
      const score = Math.round((scores.get(muscle) ?? 0) * 10) / 10;
      const status: "available" | "caution" | "protected" = score >= recentRecoveryThresholds.protected ? "protected" : score >= recentRecoveryThresholds.caution ? "caution" : "available";
      return {
        muscle,
        score,
        status,
        reasons: Array.from(reasons.get(muscle) ?? []).slice(0, 4),
        lastTrainedAt: lastTrainedAt.get(muscle)
      };
    })
    .sort((a, b) => b.score - a.score);

  return {
    generatedAt: now.toISOString(),
    protectedMuscles: items.filter((item) => item.status === "protected").map((item) => item.muscle),
    cautionMuscles: items.filter((item) => item.status === "caution").map((item) => item.muscle),
    trainedMuscles24h: Array.from(trained24h),
    trainedMuscles72h: Array.from(trained72h),
    items
  };
}

export function getMuscleStatus(score: Pick<MuscleStimulusScore, "hardSets" | "fatigueScore"> & Partial<Pick<MuscleStimulusScore, "qualitySets" | "targetMin" | "targetMax">>): MuscleStimulusScore["status"] {
  const usefulSets = score.qualitySets ?? score.hardSets;
  const minimum = score.targetMin ?? 3;
  const maximum = score.targetMax ?? 12;
  if (score.fatigueScore >= 16 || usefulSets > maximum + 3) {
    return "overdoing";
  }

  if (score.fatigueScore >= 12 || usefulSets > maximum) {
    return "highFatigue";
  }

  if (usefulSets >= minimum) {
    return "productive";
  }

  if (usefulSets >= Math.max(1, Math.ceil(minimum / 2))) {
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
    const exerciseTotal = entry.sets.reduce((setTotal, set) => setTotal + (set.type === "warmup" ? 0 : (set.weightKg ?? 0) * set.reps + (set.drop?.weightKg ?? 0) * (set.drop?.reps ?? 0)), 0);
    return sessionTotal + exerciseTotal;
  }, 0);
}

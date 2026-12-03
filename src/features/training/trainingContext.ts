import { exercises } from "./seed";
import { buildCalibrationContext } from "./calibrationBasics";
import { estimateOneRepMax, getSetTargetDeviationPct, isWithinRollingWeek } from "./scoring";
import { buildIllnessPolicy } from "./types";
export { buildIllnessPolicy, normalizeIllnessLevel } from "./types";
import type {
  BodyMetric,
  CardioSession,
  Exercise,
  MovementPattern,
  MuscleGroup,
  MuscleStimulusScore,
  ReadinessCheckIn,
  RecoverySession,
  SetEntry,
  TrainingBlockId,
  TrainingCardioLoad,
  TrainingContext,
  TrainingCycleSignal,
  TrainingPainProfile,
  TrainingPerformanceTrend,
  TrainingRecentExposure,
  TrainingReturnRamp,
  UserProfile,
  WorkoutSession
} from "./types";
import { countsTowardPerformance } from "./setSemantics";

interface BuildTrainingContextInput {
  profile: UserProfile;
  activeBlockId: TrainingBlockId;
  workouts: WorkoutSession[];
  cardio: CardioSession[];
  recovery: RecoverySession[];
  metrics: BodyMetric[];
  readiness: ReadinessCheckIn;
  muscleScores: MuscleStimulusScore[];
  now?: Date;
}

const DAY_MS = 24 * 60 * 60 * 1000;
const shoulderPainMuscles = new Set<MuscleGroup>(["frontDelts", "sideDelts", "rearDelts", "rotatorCuffScapula"]);
const kneePainMuscles = new Set<MuscleGroup>(["quads", "calves"]);
const hingePainMuscles = new Set<MuscleGroup>(["hamstrings", "glutes", "lowerBack"]);
const lowerBodyMuscles = new Set<MuscleGroup>(["quads", "hamstrings", "glutes", "lowerBack", "calves"]);
const exerciseById = new Map(exercises.map((exercise) => [exercise.id, exercise]));
export const trainingBlockTargets: Record<TrainingBlockId, number> = {
  cutRecomp: 16,
  strength: 12,
  hypertrophy: 12,
  explosive: 8,
  workCapacity: 8,
  deload: 4
};
export const trainingBlockSequence: TrainingBlockId[] = ["cutRecomp", "strength", "explosive", "workCapacity", "deload"];

export function nextTrainingBlock(blockId: TrainingBlockId) {
  if (blockId === "hypertrophy") {
    return "explosive" as const;
  }
  const index = trainingBlockSequence.indexOf(blockId);
  return trainingBlockSequence[(index + 1) % trainingBlockSequence.length] ?? "cutRecomp";
}

export function recentExposureBlocksExercise(
  trainingContext: TrainingContext | undefined,
  exercise: Pick<Exercise, "id" | "mainLift" | "riskLevel" | "movementPattern" | "primaryMuscles" | "goals">
) {
  const exposure = trainingContext?.recentExposure;
  if (!exposure || exercise.goals.includes("prehab") || exercise.goals.includes("recovery")) {
    return false;
  }

  if (exposure.excludedExerciseIds.includes(exercise.id)) {
    return true;
  }

  if (!exercise.mainLift && exercise.riskLevel !== "high") {
    return false;
  }

  return exposure.items.some((item) =>
    item.hoursSince < 24 &&
    item.workingSets >= 2 &&
    item.movementPattern === exercise.movementPattern &&
    item.primaryMuscles.some((muscle) => exercise.primaryMuscles.includes(muscle))
  );
}

function trailingBlockSessionCount(workouts: WorkoutSession[], blockId: TrainingBlockId) {
  const completed = completedWorkouts(workouts);
  let count = 0;
  for (const session of completed) {
    if (session.blockId !== blockId) {
      break;
    }
    count += 1;
  }
  return count;
}

export function deriveActiveCycleBlock(profile: UserProfile, workouts: WorkoutSession[]) {
  const completed = completedWorkouts(workouts);
  const latestBlock = completed[0]?.blockId;
  // A block chosen in the training setup wizard applies until a workout is completed after the choice; from then on
  // the latest workout carries that block and the normal cycle takes over.
  const requested = profile.requestedBlock;
  if (requested && (!completed[0] || completed[0].date < requested.requestedAt)) {
    return requested.blockId;
  }
  if (!latestBlock) {
    return profile.bodyCompMode === "cut" && profile.primaryGoals.includes("strength") ? "cutRecomp" : profile.primaryGoals.includes("conditioning") ? "workCapacity" : "strength";
  }

  return trailingBlockSessionCount(workouts, latestBlock) >= trainingBlockTargets[latestBlock] ? nextTrainingBlock(latestBlock) : latestBlock;
}

function dateKey(date: Date | string) {
  return new Date(date).toISOString().slice(0, 10);
}

function daysBetween(later: Date, earlier: Date) {
  return Math.max(0, Math.floor((later.getTime() - earlier.getTime()) / DAY_MS));
}

function completedWorkouts(workouts: WorkoutSession[]) {
  return workouts.filter((session) => session.completed).sort((a, b) => b.date.localeCompare(a.date));
}

function loggedHardSets(workouts: WorkoutSession[]) {
  return workouts.reduce(
    (total, session) =>
      total +
      session.exercises.reduce(
        (entryTotal, entry) => entryTotal + entry.sets.filter((set) => set.type !== "warmup" && set.type !== "prehab" && !set.pain && set.reps > 0).length,
        0
      ),
    0
  );
}

function buildReturnRamp(daysSinceLastCompletedWorkout?: number): TrainingReturnRamp {
  if (typeof daysSinceLastCompletedWorkout !== "number" || daysSinceLastCompletedWorkout < 7) {
    return { active: false, level: "none", loadMultiplier: 1, targetRirFloor: 1, maxIntensity: "moderate" };
  }

  if (daysSinceLastCompletedWorkout >= 10) {
    return {
      active: true,
      level: "strong",
      daysSinceLastCompletedWorkout,
      loadMultiplier: 0.85,
      targetRirFloor: 3,
      maxIntensity: "moderate",
      reason: `${daysSinceLastCompletedWorkout} days since the last completed workout, so today is a re-entry session.`
    };
  }

  return {
    active: true,
    level: "ramp",
    daysSinceLastCompletedWorkout,
    loadMultiplier: 0.9,
    targetRirFloor: 3,
    maxIntensity: "moderate",
    reason: `${daysSinceLastCompletedWorkout} days since the last completed workout, so trim load and volume.`
  };
}

function buildSameDayContext(workouts: WorkoutSession[], cardio: CardioSession[], recovery: RecoverySession[], now: Date): TrainingContext["sameDay"] {
  const key = dateKey(now);
  const sameDayWorkouts = workouts.filter((session) => session.completed && dateKey(session.date) === key);
  const sameDayCardio = cardio.filter((session) => dateKey(session.date) === key);
  const sameDayRecovery = recovery.filter((session) => dateKey(session.date) === key);
  const trainedMuscles = new Set<MuscleGroup>();
  const movementPatterns = new Set<MovementPattern>();

  for (const session of sameDayWorkouts) {
    for (const entry of session.exercises) {
      const exercise = exerciseById.get(entry.exerciseId);
      if (!exercise || entry.skipped || entry.sets.every((set) => set.reps <= 0)) {
        continue;
      }
      exercise.primaryMuscles.forEach((muscle) => trainedMuscles.add(muscle));
      exercise.secondaryMuscles.forEach((muscle) => trainedMuscles.add(muscle));
      movementPatterns.add(exercise.movementPattern);
    }
  }

  return {
    completedSessions: sameDayWorkouts.length + sameDayCardio.filter((session) => !session.sourceWorkoutId).length + sameDayRecovery.length,
    hardSets: loggedHardSets(sameDayWorkouts),
    painLogged: sameDayWorkouts.some((session) => session.postSession?.pain || session.exercises.some((entry) => entry.sets.some((set) => set.pain))),
    trainedMuscles: Array.from(trainedMuscles),
    movementPatterns: Array.from(movementPatterns)
  };
}

function buildPainProfile(readiness: ReadinessCheckIn): TrainingPainProfile {
  const areas = Array.from(new Set(readiness.painAreas ?? []));
  const protectedMuscles = new Set<MuscleGroup>(areas);
  const avoidPatterns = new Set<MovementPattern>();
  const avoidCardioTypes = new Set<TrainingPainProfile["avoidCardioTypes"][number]>();
  const labels: string[] = [];

  if (areas.some((muscle) => shoulderPainMuscles.has(muscle))) {
    ["frontDelts", "sideDelts", "rearDelts", "rotatorCuffScapula", "chest"].forEach((muscle) => protectedMuscles.add(muscle as MuscleGroup));
    ["horizontalPush", "verticalPush", "shoulderIsolation"].forEach((pattern) => avoidPatterns.add(pattern as MovementPattern));
    labels.push("shoulder pressing");
  }

  if (areas.some((muscle) => kneePainMuscles.has(muscle))) {
    ["quads", "calves", "glutes"].forEach((muscle) => protectedMuscles.add(muscle as MuscleGroup));
    ["squat", "singleLeg"].forEach((pattern) => avoidPatterns.add(pattern as MovementPattern));
    avoidCardioTypes.add("running");
    labels.push("knee-dominant work");
  }

  if (areas.some((muscle) => hingePainMuscles.has(muscle))) {
    ["lowerBack", "hamstrings", "glutes"].forEach((muscle) => protectedMuscles.add(muscle as MuscleGroup));
    ["hinge", "carry"].forEach((pattern) => avoidPatterns.add(pattern as MovementPattern));
    if (areas.includes("lowerBack")) {
      avoidCardioTypes.add("running");
    }
    labels.push("hinges and loaded carries");
  }

  return {
    // Whole-body pain only when no area was picked (2026-12-03): pain in chosen areas is local, so the session routes
    // around them instead of dropping to sauna and showers only.
    globalPain: readiness.pain && areas.length === 0,
    localizedPain: areas.length > 0,
    areas,
    protectedMuscles: Array.from(protectedMuscles),
    avoidPatterns: Array.from(avoidPatterns),
    avoidCardioTypes: Array.from(avoidCardioTypes),
    summary: labels.length ? `Local pain: avoid ${Array.from(new Set(labels)).join(", ")}.` : undefined
  };
}

function bestSetEstimate(set: SetEntry) {
  return typeof set.weightKg === "number" && set.reps > 0 ? estimateOneRepMax(set.weightKg, set.reps) : 0;
}

function buildPerformanceTrends(workouts: WorkoutSession[]): TrainingPerformanceTrend[] {
  const sessions = completedWorkouts(workouts);
  const byExercise = new Map<string, { sessionDate: string; estimate: number; missed: number; highEffort: number; targetDeviation?: number }[]>();

  for (const session of sessions) {
    for (const entry of session.exercises) {
      const exercise = exerciseById.get(entry.exerciseId);
      if (!exercise?.mainLift || entry.skipped) {
        continue;
      }

      const workingSets = entry.sets.filter(countsTowardPerformance);
      const estimate = Math.max(...workingSets.map(bestSetEstimate), 0);
      const targetDeviations = workingSets.map(getSetTargetDeviationPct).filter((value): value is number => typeof value === "number");
      const targetDeviation = targetDeviations.length
        ? Math.round(targetDeviations.reduce((total, value) => total + value, 0) / targetDeviations.length * 10) / 10
        : undefined;
      if (!estimate && typeof targetDeviation !== "number") {
        continue;
      }

      const missed = workingSets.filter((set) => set.reps < entry.targetRepRange[0] || (set.rpe ?? 8) >= 10).length;
      const highEffort = workingSets.filter((set) => (set.rpe ?? 0) >= 9.5 || (set.rir ?? 3) <= 0).length;
      const current = byExercise.get(entry.exerciseId) ?? [];
      current.push({ sessionDate: session.date, estimate, missed, highEffort, targetDeviation });
      byExercise.set(entry.exerciseId, current.slice(0, 3));
    }
  }

  return Array.from(byExercise.entries()).flatMap(([exerciseId, entries]) => {
    const exercise = exerciseById.get(exerciseId);
    if (!exercise || entries.length === 0) {
      return [];
    }

    const latest = entries[0];
    const previous = entries[1];
    const missedTargets = entries.slice(0, 2).reduce((total, entry) => total + entry.missed, 0);
    const highEffortSets = entries.slice(0, 2).reduce((total, entry) => total + entry.highEffort, 0);
    const localTargetShortfall = typeof latest.targetDeviation === "number" && latest.targetDeviation <= -5;
    const sustainedTargetShortfall = localTargetShortfall && typeof previous?.targetDeviation === "number" && previous.targetDeviation <= -5;
    const severeTargetShortfall = typeof latest.targetDeviation === "number" && latest.targetDeviation <= -10;
    // Falling needs 2 of the last 3 sessions below (2026-12-03): one off day, or training hard on purpose (many
    // high-effort sets), is not a falling trend.
    const below = entries.slice(0, 3).filter((item, index) => {
      const before = entries[index + 1];
      return (typeof item.targetDeviation === "number" && item.targetDeviation <= -5) || item.missed > 0 || Boolean(before && item.estimate > 0 && before.estimate > 0 && item.estimate < before.estimate * 0.95);
    }).length;
    const trend: TrainingPerformanceTrend["trend"] =
      below >= 2
        ? "falling"
        : (typeof latest.targetDeviation === "number" && latest.targetDeviation >= 2) || (previous && latest.estimate > previous.estimate * 1.015)
          ? "progressing"
          : "steady";

    return [{
      exerciseId,
      trend,
      latestEstimatedOneRepMax: latest.estimate,
      previousEstimatedOneRepMax: previous?.estimate,
      missedTargets,
      highEffortSets,
      latestAverageTargetDeviationPct: latest.targetDeviation,
      previousAverageTargetDeviationPct: previous?.targetDeviation,
      sustainedTargetShortfall,
      severeTargetShortfall,
      affectedMuscles: Array.from(new Set([...exercise.primaryMuscles, ...exercise.secondaryMuscles])),
      affectedMovementPattern: exercise.movementPattern
    }];
  });
}

export function isGlobalPerformanceConcern(trend: TrainingPerformanceTrend) {
  return trend.severeTargetShortfall === true || trend.sustainedTargetShortfall === true || trend.missedTargets >= 2 || trend.highEffortSets >= 3;
}

function buildRecentExposure(workouts: WorkoutSession[], performance: TrainingPerformanceTrend[], now: Date): TrainingRecentExposure {
  const fallingIds = new Set(performance.filter((trend) => trend.trend === "falling").map((trend) => trend.exerciseId));
  const latestByExercise = new Map<string, TrainingRecentExposure["items"][number]>();

  for (const session of completedWorkouts(workouts)) {
    const hoursSince = Math.max(0, (now.getTime() - new Date(session.date).getTime()) / (60 * 60 * 1000));
    if (hoursSince > 72) {
      continue;
    }

    for (const entry of session.exercises) {
      const exercise = exerciseById.get(entry.exerciseId);
      if (!exercise || entry.skipped || latestByExercise.has(entry.exerciseId)) {
        continue;
      }

      const workingSets = entry.sets.filter(countsTowardPerformance);
      if (workingSets.length === 0) {
        continue;
      }

      latestByExercise.set(entry.exerciseId, {
        exerciseId: entry.exerciseId,
        performedAt: session.date,
        hoursSince: Math.round(hoursSince * 10) / 10,
        workingSets: workingSets.length,
        highEffort: workingSets.some((set) => (set.rpe ?? 0) >= 9 || (set.rir ?? 3) <= 1),
        pain: Boolean(session.postSession?.pain) || entry.sets.some((set) => set.pain),
        fallingPerformance: fallingIds.has(entry.exerciseId),
        mainLift: exercise.mainLift,
        movementPattern: exercise.movementPattern,
        primaryMuscles: exercise.primaryMuscles
      });
    }
  }

  const items = Array.from(latestByExercise.values());
  return {
    items,
    excludedExerciseIds: items
      .filter((item) => item.hoursSince < 24 || (item.mainLift && item.workingSets >= 2 && item.hoursSince < 48) || ((item.pain || item.highEffort || item.fallingPerformance) && item.hoursSince < 72))
      .map((item) => item.exerciseId)
  };
}

function buildCardioLoad(cardio: CardioSession[], pain: TrainingPainProfile, muscleScores: MuscleStimulusScore[], now: Date): TrainingCardioLoad {
  const weekly = cardio.filter((session) => isWithinRollingWeek(session.date, now));
  const hard = weekly.filter((session) => session.intensity === "hard" || session.intervals || session.rpe >= 8);
  const lowerFatigue = muscleScores.some((score) => lowerBodyMuscles.has(score.muscle) && (score.status === "highFatigue" || score.status === "overdoing"));
  const preferLowImpact = lowerFatigue || pain.avoidCardioTypes.includes("running");
  const hardCardioCovered = hard.length > 0;
  const nextMove: TrainingCardioLoad["nextMove"] = hardCardioCovered
    ? "skip-hard-cardio"
    : preferLowImpact
      ? "crosstrainer"
      : weekly.filter((session) => session.type === "running").length < 2
        ? "easy-run"
        : "crosstrainer";

  return {
    sessions: weekly.length,
    runs: weekly.filter((session) => session.type === "running").length,
    crosstrainer: weekly.filter((session) => session.type === "crosstrainer").length,
    hardCount: hard.length,
    hardMinutes: hard.reduce((total, session) => total + session.durationMin, 0),
    hardCardioCovered,
    lowerConflict: hardCardioCovered && lowerFatigue,
    preferLowImpact,
    nextMove
  };
}

function buildCycleSignal(input: BuildTrainingContextInput, completed: WorkoutSession[], falling: TrainingPerformanceTrend[], now: Date): TrainingCycleSignal {
  const firstCompleted = [...completed].sort((a, b) => a.date.localeCompare(b.date))[0];
  const week = firstCompleted ? Math.min(24, Math.floor(daysBetween(now, new Date(firstCompleted.date)) / 7) + 1) : 1;
  const completedWorkouts7d = completed.filter((session) => isWithinRollingWeek(session.date, now)).length;
  const completedWorkouts14d = completed.filter((session) => new Date(session.date) >= new Date(now.getTime() - 13 * DAY_MS)).length;
  const recentPain = completed.some((session) => isWithinRollingWeek(session.date, now) && (session.postSession?.pain || session.exercises.some((entry) => entry.sets.some((set) => set.pain))));
  const reasons: string[] = [];
  const activeBlockId = input.activeBlockId;
  const completedSessions = trailingBlockSessionCount(input.workouts, activeBlockId);
  const targetSessions = trainingBlockTargets[activeBlockId];
  const sessionsRemaining = Math.max(0, targetSessions - completedSessions);
  const completed28d = completed.filter((session) => new Date(session.date) >= new Date(now.getTime() - 27 * DAY_MS)).length;
  const sessionsPerWeek = Math.max(1, completed28d / 4 || input.profile.weeklyTrainingAvailability);
  const addProjectedDays = (from: Date, sessions: number) => new Date(from.getTime() + Math.ceil((sessions / sessionsPerWeek) * 7) * DAY_MS);
  const projectedCompletion = addProjectedDays(now, sessionsRemaining);
  const nextBlockId = nextTrainingBlock(activeBlockId);
  const secondBlockId = nextTrainingBlock(nextBlockId);
  const nextCompletion = addProjectedDays(projectedCompletion, trainingBlockTargets[nextBlockId]);
  const secondCompletion = addProjectedDays(nextCompletion, trainingBlockTargets[secondBlockId]);
  let suggestedBlockId: TrainingBlockId = activeBlockId;

  if (input.readiness.pain || recentPain || completedWorkouts7d >= 6 || falling.length >= 2) {
    suggestedBlockId = "deload";
    reasons.push("Pain, high frequency, or falling performance points to a deload/recovery bias.");
  } else if (completedSessions >= targetSessions) {
    suggestedBlockId = nextBlockId;
    reasons.push(`${targetSessions} completed sessions finish the current block, so the next phase is ready.`);
  } else {
    reasons.push(`${completedSessions} of ${targetSessions} sessions are complete in the current block.`);
  }

  return {
    week,
    completedWorkouts7d,
    completedWorkouts14d,
    lastCompletedSessionType: completed[0]?.sessionType,
    suggestedBlockId,
    activeBlockId,
    completedSessions,
    targetSessions,
    sessionsRemaining,
    nextBlockId,
    projectedCompletionDate: projectedCompletion.toISOString(),
    projectedMilestones: [
      {
        blockId: nextBlockId,
        targetSessions: trainingBlockTargets[nextBlockId],
        projectedStartDate: projectedCompletion.toISOString(),
        projectedCompletionDate: nextCompletion.toISOString()
      },
      {
        blockId: secondBlockId,
        targetSessions: trainingBlockTargets[secondBlockId],
        projectedStartDate: nextCompletion.toISOString(),
        projectedCompletionDate: secondCompletion.toISOString()
      }
    ],
    reasons
  };
}

export function buildTrainingContext(input: BuildTrainingContextInput): TrainingContext {
  const now = input.now ?? new Date();
  const completed = completedWorkouts(input.workouts);
  const lastCompleted = completed[0];
  const daysSinceLastCompletedWorkout = lastCompleted ? daysBetween(now, new Date(lastCompleted.date)) : undefined;
  // Time away and falling lifts are detected and offered in the coach's heads-up; they change today's plan only when
  // the user chose "take it a bit easier" (2026-12-03: no silent downgrades).
  const easier = input.readiness.headsUp === "easier";
  const detectedRamp = buildReturnRamp(daysSinceLastCompletedWorkout);
  const returnRamp: TrainingReturnRamp = easier || !detectedRamp.active ? detectedRamp : { ...detectedRamp, active: false, suggested: true, loadMultiplier: 1, targetRirFloor: 1 };
  const sameDay = buildSameDayContext(input.workouts, input.cardio, input.recovery, now);
  const pain = buildPainProfile(input.readiness);
  const detectedTrends = buildPerformanceTrends(input.workouts);
  const fallingDetected = detectedTrends.filter((trend) => trend.trend === "falling");
  const performanceTrends = easier ? detectedTrends : detectedTrends.map((trend) => trend.trend === "falling" ? { ...trend, trend: "steady" as const } : trend);
  const falling = easier ? fallingDetected : [];
  const cardio = buildCardioLoad(input.cardio, pain, input.muscleScores, now);
  const cycle = buildCycleSignal(input, completed, falling, now);
  const recentExposure = buildRecentExposure(input.workouts, performanceTrends, now);

  return {
    generatedAt: now.toISOString(),
    illness: buildIllnessPolicy(input.readiness),
    daysSinceLastCompletedWorkout,
    returnRamp,
    sameDay,
    cardio,
    performance: {
      falling,
      fallingDetected,
      mainLiftTrends: performanceTrends
    },
    recentExposure,
    pain,
    cycle,
    calibration: buildCalibrationContext(input.workouts, new Map(exercises.map((exercise) => [exercise.id, exercise])), now)
  };
}

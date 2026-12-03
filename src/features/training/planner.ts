import { estimateOneRepMax } from "./scoring";
import { cardioTargetMinutes, inferCardioType } from "./cardio";
import { exercisePreferenceScore, isExplorationSlot } from "./exercisePreferences";
import { buildTrainingDurationPolicy } from "./durationPolicy";
import { getContextualLoadCeiling, getExerciseHistorySamples, getLoadAnchor, getSorenessLoadAdjustment, selectContextualLoadReference, type ContextualLoadReference, type DesiredLoadContext } from "./loadPrescription";
import { countsTowardPerformance, countsTowardPlannedWork } from "./setSemantics";
import { chooseGrip, defaultGrip, entryExercise, exerciseWithGrip, gripHistoryFilter, gripLoadMode, validGripFor } from "./exerciseGrips";
import { aimRating, hardIsTheTarget } from "./aimRating";
import { learnedRateFor, progressionLearningFor } from "./progressionLearning";
import { finisherDraft, pickAmrap } from "./amrapPlan";
import { buildCustomWorkout } from "./customWorkout";
import { allowedFocuses, cycleEffort, cycleFocus, intentEffort, intentSetDelta, isHeavyBarbellCompound, lastSetReserve, strengthRepRange } from "./doseRules";
import { exercises, getBlock, getExercise, getBaseExercise } from "./seed";
import { limitationPenalty, locationAllowsExercise } from "./profileSetup";
import { estimateStartingLoad } from "./startingLoad";
import { buildIllnessPolicy, deriveActiveCycleBlock, isGlobalPerformanceConcern, recentExposureBlocksExercise } from "./trainingContext";
import { muscleLabels, normalizeSetFeedback } from "./types";
import type {
  AdaptivePlanOption,
  BodyMetric,
  BodyCompMode,
  CardioSession,
  Exercise,
  AmrapFinisher,
  ExerciseEntry,
  SessionKind,
  LoadMode,
  MovementPattern,
  MuscleGroup,
  MuscleStimulusScore,
  NextSetCoachResponse,
  ReadinessCheckIn,
  ReadinessScore,
  RecentMuscleRecoverySummary,
  RecoverySession,
  SetEntry,
  SetType,
  SessionType,
  TrainingBlockId,
  TrainingContext,
  TrainingFocus,
  TrainingGoal,
  CompactPlanCandidate,
  UserProfile,
  WorkoutPlan,
  WorkoutPlanDay,
  WorkoutSession
} from "./types";

const dayNames = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const strengthPatterns = new Set(["squat", "hinge", "horizontalPush", "verticalPush", "horizontalPull", "verticalPull"]);
const upperPatterns = new Set(["horizontalPush", "verticalPush", "horizontalPull", "verticalPull", "armIsolation", "shoulderIsolation", "prehab", "core"]);
const lowerPatterns = new Set(["squat", "hinge", "singleLeg", "calf", "core", "prehab"]);
const easyPatterns = new Set(["horizontalPush", "horizontalPull", "verticalPull", "armIsolation", "shoulderIsolation", "calf", "core", "prehab"]);
const lowInterferencePatterns = new Set(["prehab", "core", "carry", "calf"]);
const addOnPatterns = new Set(["carry", "core", "armIsolation", "shoulderIsolation", "calf", "prehab", "cardio"]);

type ExerciseTrend = "new" | "progressing" | "steady" | "down" | "pain";

interface ExercisePerformanceSummary {
  lastWeightKg?: number;
  lastReps?: number;
  lastRir?: number;
  lastRpe?: number;
  /** The top set's rating (1 Breezy … 5 Brutal), when the user gave one. */
  lastDifficulty?: number;
  lastEstimatedOneRepMax?: number;
  hadPain: boolean;
  missedTarget: boolean;
  trend: ExerciseTrend;
  reference?: ContextualLoadReference;
  referenceMatch?: ContextualLoadReference["match"];
  /** Building back to the pre-break level (getLoadAnchor), not starting from the lighter comeback sessions. */
  returning?: { preBreakKg: number; preBreakReps: number; share: number; breakDays: number };
}

interface SameDayTrainingContext {
  exerciseIds: Set<string>;
  muscleHardSets: Map<MuscleGroup, number>;
  movementHardSets: Map<string, number>;
  completedCount: number;
}

export type WorkoutWarmupTool = "bodyweight" | "band" | "stick" | "kettlebell" | "ramp";

export interface WorkoutWarmupStep {
  id: string;
  tool: WorkoutWarmupTool;
  label: string;
  dose: string;
  cue: string;
}

export interface WorkoutWarmupPlan {
  title: string;
  summary: string;
  durationMin: number;
  focusLabels: string[];
  steps: WorkoutWarmupStep[];
}

export interface BuildPersonalizedWorkoutDraftInput {
  profile: UserProfile;
  blockId: TrainingBlockId;
  option: AdaptivePlanOption;
  readiness: ReadinessCheckIn;
  readinessScore?: ReadinessScore;
  workouts: WorkoutSession[];
  cardio: CardioSession[];
  recovery: RecoverySession[];
  metrics: BodyMetric[];
  muscleScores: MuscleStimulusScore[];
  recentMuscleRecovery?: RecentMuscleRecoverySummary;
  trainingContext?: TrainingContext;
  now?: Date;
}

export function recommendTrainingBlock(profile: UserProfile, recentWorkouts: WorkoutSession[] = [], bodyCompMode: BodyCompMode = profile.bodyCompMode, trainingContext?: TrainingContext): TrainingBlockId {
  if (trainingContext) {
    if (
      trainingContext.pain.globalPain ||
      trainingContext.sameDay.painLogged ||
      trainingContext.cycle.completedWorkouts7d >= 6 ||
      trainingContext.performance.falling.filter(isGlobalPerformanceConcern).length >= 2
    ) {
      return "deload";
    }

    return trainingContext.cycle.suggestedBlockId;
  }

  const recentCompleted = recentWorkouts.filter((session) => session.completed && new Date(session.date) >= new Date(Date.now() - 7 * 24 * 60 * 60 * 1000));
  const recentPain = recentCompleted.some((session) => session.exercises.some((entry) => entry.sets.some((set) => set.pain)));
  if (recentPain || recentCompleted.length >= 6) {
    return "deload";
  }

  const hardLowerSessions = recentWorkouts.filter((session) => session.sessionType === "lower strength").length;

  const cycleBlock = deriveActiveCycleBlock({ ...profile, bodyCompMode }, recentWorkouts);
  if (cycleBlock === "workCapacity" && profile.primaryGoals.includes("conditioning") && hardLowerSessions < 2) {
    return "workCapacity";
  }
  return cycleBlock;
}

function rotateTemplateForContext(template: Omit<WorkoutPlanDay, "id" | "dayName">[], trainingContext?: TrainingContext) {
  if (!trainingContext || trainingContext.returnRamp.active) {
    return template;
  }

  const lastType = trainingContext.cycle.lastCompletedSessionType;
  if (!lastType) {
    return template;
  }

  const lastIndex = template.findIndex((day) => day.type === lastType);
  if (lastIndex < 0) {
    return template;
  }

  const startIndex = (lastIndex + 1) % template.length;
  return [...template.slice(startIndex), ...template.slice(0, startIndex)];
}

function applyContextToTemplate(template: Omit<WorkoutPlanDay, "id" | "dayName">[], trainingContext?: TrainingContext) {
  const rotated = rotateTemplateForContext(template, trainingContext);
  if (!trainingContext?.returnRamp.active) {
    return rotated;
  }

  const reentryDay: Omit<WorkoutPlanDay, "id" | "dayName"> = {
    type: trainingContext.returnRamp.level === "strong" ? "full body" : "upper strength",
    mainGoal: "Re-entry: low-fatigue strength exposure and easy cardio only",
    estimatedDurationMin: Math.min(55, rotated[0]?.estimatedDurationMin ?? 55),
    fatigueRating: 2,
    cardioAddon: "10-20 min easy crosstrainer or walk",
    saunaOkay: true,
    coldOkay: true,
    notes: ["No heavy lower-body anchors", "Leave 3+ reps in reserve", "Use the logged history as a cap, not a target"]
  };

  return [reentryDay, ...rotated.slice(1)];
}

export function buildWeeklyPlan(profile: UserProfile, blockId: TrainingBlockId, now = new Date(), trainingContext?: TrainingContext): WorkoutPlan {
  const strengthDays = profile.weeklyTrainingAvailability >= 4 ? 4 : 3;
  const template: Omit<WorkoutPlanDay, "id" | "dayName">[] =
    blockId === "deload"
      ? [
          { type: "recovery", mainGoal: "Deload: easy cardio, mobility, cuff, and crisp technique", estimatedDurationMin: 35, fatigueRating: 1, saunaOkay: true, coldOkay: true, notes: ["Cut hard sets", "Leave fresher than you arrived"] },
          { type: "upper strength", mainGoal: "Light technique exposure for press and pull", estimatedDurationMin: 45, fatigueRating: 2, cardioAddon: "10-20 min easy zone work", saunaOkay: true, coldOkay: true, notes: ["No grinding", "Stop well before fatigue"] },
          { type: "cardio", mainGoal: "Easy conversational cardio only", estimatedDurationMin: 35, fatigueRating: 1, saunaOkay: false, coldOkay: true, notes: ["No intervals", "Keep joints happy"] },
          { type: "recovery", mainGoal: "Walk, mobility, sauna if tolerated", estimatedDurationMin: 30, fatigueRating: 1, saunaOkay: true, coldOkay: true, notes: ["Hydrate", "Keep cold short"] },
          { type: "full body", mainGoal: "Short full-body movement quality", estimatedDurationMin: 45, fatigueRating: 2, saunaOkay: true, coldOkay: true, notes: ["Two easy sets per pattern", "No dropsets"] },
          { type: "cardio", mainGoal: "Optional easy crosstrainer or walk", estimatedDurationMin: 30, fatigueRating: 1, saunaOkay: false, coldOkay: true, notes: ["Skip if flat", "Save intensity"] },
          { type: "recovery", mainGoal: "Rest day or light mobility", estimatedDurationMin: 20, fatigueRating: 1, saunaOkay: true, coldOkay: true, notes: ["Let fatigue fall", "Prepare next block"] }
        ]
      :
    strengthDays >= 4
      ? [
          { type: "upper strength", mainGoal: "Heavy press and pull exposure", estimatedDurationMin: 75, fatigueRating: 4, cardioAddon: "20-30 min easy crosstrainer", saunaOkay: true, coldOkay: true, notes: ["Keep rest long enough on main lifts", "No arm dropsets before heavy pressing"] },
          { type: "cardio", mainGoal: "Easy run, 7-10 km conversational pace", estimatedDurationMin: 55, fatigueRating: 2, saunaOkay: false, coldOkay: true, notes: ["Keep it easy unless this is the one hard cardio day"] },
          { type: "lower strength", mainGoal: "Squat or hinge anchor plus posterior chain", estimatedDurationMin: 82, fatigueRating: 5, cardioAddon: "Optional 10-20 min very easy crosstrainer", saunaOkay: true, coldOkay: true, notes: ["Avoid intervals today", "Stop accessories once quads and posterior chain are covered"] },
          { type: "recovery", mainGoal: "Low day: steps, mobility, rotator cuff", estimatedDurationMin: 30, fatigueRating: 1, saunaOkay: true, coldOkay: true, notes: ["Good day for 5-8 min cuff and forearms", "Hydrate if sauna"] },
          { type: "upper volume", mainGoal: "Back/chest volume and shoulder health", estimatedDurationMin: 68, fatigueRating: 3, cardioAddon: "20-40 min easy/moderate crosstrainer", saunaOkay: true, coldOkay: true, notes: ["Safe isolation dropsets only at the end"] },
          { type: "cardio", mainGoal: "One harder conditioning option if recovery is good", estimatedDurationMin: 42, fatigueRating: 3, saunaOkay: false, coldOkay: true, notes: ["Do not place hard intervals before lower day", "Tempo beats all-out work while cutting"] },
          { type: "full body", mainGoal: "Strength maintenance and heatmap gaps", estimatedDurationMin: 65, fatigueRating: 3, cardioAddon: "Skip cardio if legs feel flat", saunaOkay: true, coldOkay: true, notes: ["Pick 1 heavy anchor, then fill gaps"] }
        ]
      : [
          { type: "full body", mainGoal: "Heavy anchor plus full-body minimums", estimatedDurationMin: 75, fatigueRating: 4, cardioAddon: "20-30 min easy crosstrainer", saunaOkay: true, coldOkay: true, notes: ["Main lift first", "No circuit fatigue during strength work"] },
          { type: "cardio", mainGoal: "Easy run, 7-10 km", estimatedDurationMin: 55, fatigueRating: 2, saunaOkay: false, coldOkay: true, notes: ["Keep most cardio easy"] },
          { type: "upper strength", mainGoal: "Heavy press/pull with prehab", estimatedDurationMin: 70, fatigueRating: 3, cardioAddon: "20-40 min easy crosstrainer", saunaOkay: true, coldOkay: true, notes: ["Add face pulls or external rotations"] },
          { type: "recovery", mainGoal: "Low day or active recovery", estimatedDurationMin: 25, fatigueRating: 1, saunaOkay: true, coldOkay: true, notes: ["Hydrate after sauna", "Reduce heat if sleep suffers"] },
          { type: "lower strength", mainGoal: "Squat/hinge exposure", estimatedDurationMin: 80, fatigueRating: 5, saunaOkay: true, coldOkay: true, notes: ["Avoid hard cardio before and after if possible"] },
          { type: "cardio", mainGoal: "Optional tempo or easy run", estimatedDurationMin: 45, fatigueRating: 3, saunaOkay: false, coldOkay: true, notes: ["Only hard if recovery is good and lower day is not tomorrow"] },
          { type: "recovery", mainGoal: "Walk, mobility, cuff, forearms", estimatedDurationMin: 35, fatigueRating: 1, saunaOkay: true, coldOkay: true, notes: ["Low guilt, high consistency"] }
        ];

  const contextualTemplate = applyContextToTemplate(template, trainingContext);

  return {
    generatedAt: now.toISOString(),
    blockId,
    days: contextualTemplate.map((day, index) => {
      const date = new Date(now);
      date.setDate(date.getDate() + index);
      return {
        ...day,
        id: `${blockId}-${index}`,
        dayName: dayNames[date.getDay()]
      };
    })
  };
}

export interface RestRecommendation {
  seconds: number;
  reason: string;
}

/**
 * Rest per training focus (design feedback 2026-11-20: strength rests were too short). Strength rests the longest,
 * hypertrophy less, light high-rep volume and maintenance work the least. The same limits go to the AI coach.
 */
export const REST_LIMITS_BY_FOCUS: Record<TrainingFocus, { min: number; max: number }> = {
  strength: { min: 180, max: 300 },
  explosive: { min: 120, max: 240 },
  hypertrophy: { min: 60, max: 150 },
  endurance: { min: 30, max: 75 },
  prehab: { min: 20, max: 60 },
  recovery: { min: 0, max: 60 }
};

/** Planned rest kept inside its focus' limits; cardio, mobility and recovery moves are left as planned. */
export function boundedRestSeconds(seconds: number, focus: TrainingFocus | undefined, exercise?: Pick<Exercise, "category">) {
  if (!focus || !exercise || ["cardio", "mobility", "recovery"].includes(exercise.category)) return seconds;
  const limits = REST_LIMITS_BY_FOCUS[focus];
  return Math.min(limits.max, Math.max(limits.min, seconds));
}

export function suggestRestRecommendation(exercise: Exercise, setType: SetEntry["type"] = "working", focus?: TrainingFocus, paired = false): RestRecommendation {
  if (setType === "warmup") {
    return { seconds: 60, reason: "Warmup set: short rest is enough before the next ramp." };
  }

  if (setType === "explosive" || focus === "explosive") {
    return { seconds: paired ? 150 : 150, reason: "Explosive work: rest long enough to keep speed crisp." };
  }

  if (setType === "dropset") {
    return { seconds: 60, reason: "Dropset: short reset only, then stop before form breaks." };
  }

  if (focus === "endurance" || focus === "prehab" || focus === "recovery") {
    return { seconds: 60, reason: "Easy/prehab work: short rest keeps the session moving without chasing fatigue." };
  }

  if (focus === "hypertrophy" && !exercise.mainLift) {
    return { seconds: paired ? 90 : 75, reason: paired ? "Accessory superset: moderate rest keeps quality without dragging the session." : "Accessory hypertrophy: shorter rest is enough when load is not maximal." };
  }

  if (focus === "hypertrophy") {
    return { seconds: paired ? 120 : 135, reason: "Hypertrophy on a big lift: enough rest to keep the reps clean, shorter than strength work." };
  }

  if (focus === "strength") {
    return { seconds: exercise.mainLift ? (paired ? 210 : 240) : 180, reason: paired ? "Heavy paired strength: still rest long enough to keep force output high." : exercise.mainLift ? "Heavy strength set: full rest so every set is as heavy as the first." : "Strength work: long rest keeps the load up." };
  }

  if (exercise.mainLift && (exercise.movementPattern === "squat" || exercise.movementPattern === "hinge" || exercise.movementPattern === "horizontalPush" || exercise.movementPattern === "verticalPush")) {
    return { seconds: paired ? 180 : 210, reason: paired ? "Heavy paired strength: still rest long enough to keep force output high." : "Heavy strength set: longer rest keeps force output high." };
  }

  if (exercise.category === "arms" || exercise.category === "shoulders" || exercise.category === "calves" || exercise.category === "rotator cuff / scapular control") {
    return { seconds: paired ? 90 : 75, reason: paired ? "Small-muscle superset: short-moderate rest is enough between rounds." : "Isolation/accessory set: shorter rest is enough." };
  }

  const seconds = Math.round((exercise.suggestedRestSeconds[0] + exercise.suggestedRestSeconds[1]) / 2);
  return {
    seconds: paired ? Math.max(90, Math.min(seconds, 180)) : seconds,
    reason: paired ? "Paired work: rest is based on the harder exercise, trimmed only if quality stays high." : "Planned rest follows this exercise type and target effort."
  };
}

export function suggestRestSeconds(exercise: Exercise, setType: SetEntry["type"] = "working", focus?: TrainingFocus) {
  return suggestRestRecommendation(exercise, setType, focus).seconds;
}

export function generateWarmupSets(workingWeightKg: number) {
  if (workingWeightKg <= 0) {
    return [
      { label: "Light movement", weightKg: 0, reps: 10 },
      { label: "Easy ramp", weightKg: 0, reps: 8 }
    ];
  }

  const round = (value: number) => Math.round(value / 2.5) * 2.5;
  return [
    { label: "Empty/light", weightKg: Math.max(0, round(workingWeightKg * 0.2)), reps: 8 },
    { label: "40%", weightKg: round(workingWeightKg * 0.4), reps: 5 },
    { label: "60%", weightKg: round(workingWeightKg * 0.6), reps: 3 },
    { label: "75-85%", weightKg: round(workingWeightKg * 0.8), reps: 1 }
  ];
}

export function buildWorkoutWarmupPlan(workout: Pick<WorkoutSession, "sessionType" | "exercises">, exerciseCatalog: Exercise[] = exercises): WorkoutWarmupPlan {
  const catalogById = new Map(exerciseCatalog.map((exercise) => [exercise.id, exercise]));
  const planned = workout.exercises
    .filter((entry) => !entry.skipped)
    .map((entry) => {
      const exercise = catalogById.get(entry.exerciseId);
      return exercise ? { entry, exercise } : null;
    })
    .filter((item): item is { entry: ExerciseEntry; exercise: Exercise } => Boolean(item));
  if (planned.length === 0) return { title: "Rest today", summary: "No workout warmup needed.", durationMin: 0, focusLabels: [], steps: [] };
  if (planned.every(({ exercise }) => exercise.category === "cardio")) {
    return { title: "Easy cardio ramp", summary: "Start at an easy pace before the planned cardio work.", durationMin: 3, focusLabels: ["Cardio"], steps: [{ id: "cardio-ramp", tool: "bodyweight", label: "Easy pace", dose: "3 min", cue: "Ease into the session before raising the effort." }] };
  }
  if (planned.every(({ entry, exercise }) => exercise.category === "recovery" || entry.trainingFocus === "recovery" || entry.trainingFocus === "prehab")) {
    return { title: "Gentle movement prep", summary: "Easy movement before the planned mobility or prehab work.", durationMin: 3, focusLabels: ["Movement quality"], steps: [{ id: "gentle-prep", tool: "bodyweight", label: "Easy movement", dose: "3 min", cue: "Move comfortably without adding fatigue." }] };
  }
  const patternCounts = new Map<MovementPattern, number>();
  const muscleCounts = new Map<MuscleGroup, number>();

  for (const { entry, exercise: catalogExercise } of planned) {
    const exercise = entryExercise(entry, catalogExercise);
    const weight = Math.max(1, entry.plannedSets);
    patternCounts.set(exercise.movementPattern, (patternCounts.get(exercise.movementPattern) ?? 0) + weight);
    for (const muscle of exercise.primaryMuscles) {
      muscleCounts.set(muscle, (muscleCounts.get(muscle) ?? 0) + weight);
    }
    for (const muscle of exercise.secondaryMuscles) {
      muscleCounts.set(muscle, (muscleCounts.get(muscle) ?? 0) + Math.max(1, Math.round(weight / 2)));
    }
  }

  const countPattern = (pattern: MovementPattern) => patternCounts.get(pattern) ?? 0;
  const countMuscle = (muscle: MuscleGroup) => muscleCounts.get(muscle) ?? 0;
  const pressLoad = countPattern("horizontalPush") + countPattern("verticalPush");
  const pullLoad = countPattern("horizontalPull") + countPattern("verticalPull");
  const shoulderLoad =
    countPattern("verticalPush") * 2 +
    countPattern("shoulderIsolation") +
    countPattern("prehab") +
    countMuscle("frontDelts") +
    countMuscle("sideDelts") +
    countMuscle("rearDelts") +
    countMuscle("rotatorCuffScapula");
  const lowerLoad = countPattern("squat") + countPattern("hinge") + countPattern("singleLeg") + countMuscle("quads") + countMuscle("hamstrings") + countMuscle("glutes");
  const hingeLoad = countPattern("hinge") + countMuscle("hamstrings") + countMuscle("glutes") + countMuscle("lowerBack");
  const squatLoad = countPattern("squat") + countPattern("singleLeg") + countMuscle("quads");
  const carryCoreLoad = countPattern("carry") + countPattern("core") + countMuscle("abs") + countMuscle("obliques") + countMuscle("forearmsGrip");
  const shoulderHeavy = shoulderLoad >= 5 || countPattern("verticalPush") > 0 || countPattern("shoulderIsolation") >= 2;
  const lowerHeavy = lowerLoad >= 5 || workout.sessionType.includes("lower");
  const hingeHeavy = hingeLoad >= 4 || countPattern("hinge") > 0;
  const squatHeavy = squatLoad >= 4 || countPattern("squat") > 0 || countPattern("singleLeg") > 0;
  const pullHeavy = pullLoad >= 3 || countMuscle("lats") + countMuscle("upperBackTraps") >= 5;
  const firstLoadedExercise = planned.find(({ exercise }) => exercise.mainLift && exercise.category !== "cardio")?.exercise ?? planned.find(({ exercise }) => exercise.category !== "cardio")?.exercise;
  const focusLabels = [...muscleCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([muscle]) => muscleLabels[muscle]);
  const primerSteps: WorkoutWarmupStep[] = [];
  const usedStepIds = new Set<string>();
  const addPrimerStep = (step: WorkoutWarmupStep) => {
    if (!usedStepIds.has(step.id)) {
      usedStepIds.add(step.id);
      primerSteps.push(step);
    }
  };

  if (shoulderHeavy || pressLoad > 0) {
    addPrimerStep({
      id: "stick-pass-through",
      tool: "stick",
      label: "Stick/dowel shoulder pass-throughs",
      dose: "2 x 8-12",
      cue: "Move through an easy range with ribs down; do not force the shoulder."
    });
    addPrimerStep({
      id: "band-external-rotation",
      tool: "band",
      label: "Band external rotations",
      dose: "1-2 x 12/side",
      cue: "Elbow near your ribs, rotate smoothly, and keep neck/traps quiet."
    });
    addPrimerStep({
      id: "scap-push-up",
      tool: "bodyweight",
      label: "Scap push-ups or wall slides",
      dose: "1 x 8-10",
      cue: "Feel shoulder blades glide; stop before it becomes a fatigue set."
    });
  }

  if (pullHeavy) {
    addPrimerStep({
      id: "band-pull-apart",
      tool: "band",
      label: "Band pull-aparts or face-pull pattern",
      dose: "2 x 12-15",
      cue: "Open the chest and move the shoulder blades without shrugging."
    });
    addPrimerStep({
      id: "scap-hang",
      tool: "bodyweight",
      label: "Scap pulls or easy dead-hang pulses",
      dose: "1-2 x 5-8",
      cue: "Only use this if the shoulders feel good; keep it crisp and easy."
    });
  }

  if (lowerHeavy || squatHeavy) {
    addPrimerStep({
      id: "bodyweight-squat",
      tool: "bodyweight",
      label: "Bodyweight squat-to-stand",
      dose: "1-2 x 6-8",
      cue: "Open hips and ankles, then stand tall without bouncing into pain."
    });
    addPrimerStep({
      id: "kettlebell-goblet-squat",
      tool: "kettlebell",
      label: "Kettlebell goblet squat",
      dose: "2 x 6",
      cue: "Use a light bell, brace gently, and make the bottom position feel stable."
    });
  }

  if (lowerHeavy || hingeHeavy) {
    addPrimerStep({
      id: "kettlebell-hinge",
      tool: "kettlebell",
      label: "Kettlebell deadlift/RDL pattern",
      dose: "2 x 6-8",
      cue: "Find hamstrings and glutes; keep the back position boring and solid."
    });
    addPrimerStep({
      id: "glute-bridge",
      tool: "bodyweight",
      label: "Glute bridge",
      dose: "1 x 10",
      cue: "Squeeze glutes without cramping the lower back."
    });
  }

  if (carryCoreLoad >= 3 && !lowerHeavy) {
    addPrimerStep({
      id: "pallof-primer",
      tool: "band",
      label: "Band Pallof press",
      dose: "1 x 8/side",
      cue: "Brace lightly and keep ribs stacked before carries or core work."
    });
  }

  if (primerSteps.length === 0) {
    addPrimerStep({
      id: "general-band-bodyweight",
      tool: "bodyweight",
      label: "Bodyweight flow",
      dose: "2 easy rounds",
      cue: "Alternate arm circles, hip hinges, lunges, and light band pulls."
    });
  }

  const title =
    shoulderHeavy && lowerHeavy
      ? "Full-body prep with shoulders first"
      : shoulderHeavy || pressLoad > 0
        ? "Shoulder prep + press ramp"
        : lowerHeavy || hingeHeavy
          ? "Hip/knee prep + lower ramp"
          : pullHeavy
            ? "Scap/lats prep + pull ramp"
            : "Easy prep + first-lift ramp";
  const exerciseNames = planned.map(({ exercise }) => exercise.name);
  const summary =
    exerciseNames.length > 0
      ? `Built for ${exerciseNames.slice(0, 3).join(", ")}${exerciseNames.length > 3 ? ` +${exerciseNames.length - 3} more` : ""}. Focus: ${focusLabels.join(", ") || "movement quality"}.`
      : "Easy movement prep before the first working set.";
  const rampStep: WorkoutWarmupStep = {
    id: "first-lift-ramp",
    tool: "ramp",
    label: firstLoadedExercise ? `Ramp ${firstLoadedExercise.name}` : "Ramp the first loaded movement",
    dose: "2-4 light sets",
    cue: "Add load only while reps stay crisp; no grinding before working set 1."
  };
  const steps: WorkoutWarmupStep[] = [
    {
      id: "raise-temperature",
      tool: "bodyweight",
      label: "Raise temperature",
      dose: "2-4 min",
      cue: "Easy walk, crosstrainer, step-ups, or bodyweight movement until joints feel warm."
    },
    ...primerSteps.slice(0, 4),
    rampStep
  ];

  return {
    title,
    summary,
    durationMin: Math.min(12, Math.max(6, steps.length + 3)),
    focusLabels,
    steps
  };
}

type TimedWorkout = Pick<WorkoutSession, "sessionType" | "exercises"> & Partial<Pick<WorkoutSession, "purpose">>;
interface WorkoutTimingSet {
  entry: ExerciseEntry;
  exercise: Exercise;
  set?: SetEntry;
  type: SetType;
  round: number;
  group: ExerciseEntry[];
}

function workoutTimingSequence(workout: TimedWorkout, exerciseCatalog: Exercise[]): WorkoutTimingSet[] {
  const catalogById = new Map(exerciseCatalog.map((exercise) => [exercise.id, exercise]));
  const visible = workout.exercises.filter((entry) => !entry.skipped && catalogById.has(entry.exerciseId));
  const seen = new Set<string>();
  const sequence: WorkoutTimingSet[] = [];
  for (const entry of visible) {
    if (seen.has(entry.id)) continue;
    const group = entry.supersetGroupId ? visible.filter((item) => item.supersetGroupId === entry.supersetGroupId) : [entry];
    const work = group.map((item) => {
      seen.add(item.id);
      const exercise = catalogById.get(item.exerciseId)!;
      for (const set of item.sets.filter((set) => set.type === "warmup" && (set.reps > 0 || (set.durationMin ?? 0) > 0))) {
        sequence.push({ entry: item, exercise, set, type: "warmup", round: -1, group });
      }
      const rows = item.sets.filter((set) => countsTowardPlannedWork(set) && (set.reps > 0 || (set.durationMin ?? 0) > 0 || (set.distanceMeters ?? 0) > 0));
      return { entry: item, exercise, rows, count: Math.max(item.plannedSets, rows.length) };
    });
    const rounds = Math.max(...work.map((item) => item.count), 0);
    for (let round = 0; round < rounds; round += 1) {
      for (const item of work) {
        if (round < item.count) sequence.push({ entry: item.entry, exercise: item.exercise, set: item.rows[round], type: item.rows[round]?.type ?? item.entry.plannedSetTypes?.[round] ?? "working", round, group });
      }
    }
  }
  return sequence;
}

export function getEntryRestRecommendation(entry: ExerciseEntry, exercise: Exercise, type: SetType = "working", set?: SetEntry): RestRecommendation {
  const fallback = suggestRestRecommendation(exercise, type, entry.trainingFocus, Boolean(entry.supersetGroupId));
  const plannedRest = entry.restSeconds ?? entry.supersetRestSeconds;
  // A planned rest outside its focus' limits (an AI plan with 150 s on heavy bench) is brought inside them.
  const planned = typeof plannedRest === "number" ? boundedRestSeconds(plannedRest, entry.trainingFocus, exercise) : undefined;
  const adjusted = typeof plannedRest === "number" && planned !== plannedRest;
  const seconds = set?.restSeconds ?? (type === "warmup" ? fallback.seconds : planned ?? (exercise.category === "cardio" ? 0 : fallback.seconds));
  return { seconds, reason: set?.restReason ?? (adjusted ? fallback.reason : entry.restReason ?? fallback.reason) };
}

function timingSetWorkSeconds(item: WorkoutTimingSet) {
  if ((item.set?.durationMin ?? 0) > 0) return item.set!.durationMin! * 60;
  const reps = item.set?.reps && item.set.reps > 0 ? item.set.reps : Math.ceil((item.entry.targetRepRange[0] + item.entry.targetRepRange[1]) / 2);
  if (item.exercise.category === "cardio") return (cardioTargetMinutes(item.set?.distanceMeters ? { distanceMeters: item.set.distanceMeters } : item.entry.cardioTarget, inferCardioType(item.exercise)) ?? reps) * 60;
  if (item.exercise.doseUnit === "seconds" || item.exercise.doseUnit === "meters") return 10 + reps;
  const tempoParts = item.set?.tempo?.trim().split(/[-:]/);
  const tempo = tempoParts && tempoParts.length >= 3 && tempoParts.length <= 4 && tempoParts.every((part) => /^(\d+|x)$/i.test(part))
    ? tempoParts.reduce((sum, part) => sum + (part.toLowerCase() === "x" ? 1 : Number(part)), 0) : undefined;
  const secondsPerRep = tempo && tempo > 0 ? tempo : item.exercise.movementPattern === "carry" ? 1 : item.type === "explosive" ? 2 : item.exercise.mainLift ? 4 : 3;
  return 10 + reps * secondsPerRep * (item.exercise.movementPattern === "singleLeg" ? 2 : 1);
}

function exercisesInterfere(a: Exercise, b: Exercise) {
  return a.primaryMuscles.some((muscle) => b.primaryMuscles.includes(muscle) || b.secondaryMuscles.includes(muscle))
    || a.secondaryMuscles.some((muscle) => b.primaryMuscles.includes(muscle));
}

function timingRest(current: WorkoutTimingSet, next: WorkoutTimingSet | undefined, exerciseCatalog: Exercise[]): RestRecommendation & { kind: "set" | "transition" | "superset" | "finished" } {
  if (!next) return { seconds: 0, reason: "Session complete; no further work needs a rest timer.", kind: "finished" };
  const base = getEntryRestRecommendation(current.entry, current.exercise, current.type, current.set);
  if (current.type === "warmup" || current.entry.id === next.entry.id) return { ...base, kind: "set" };
  const catalog = new Map(exerciseCatalog.map((exercise) => [exercise.id, exercise]));
  const groupSet = (entry: ExerciseEntry) => {
    const rows = entry.sets.filter(countsTowardPlannedWork);
    return rows[Math.min(current.round, rows.length - 1)];
  };
  const groupRest = (entry: ExerciseEntry) => {
    const set = groupSet(entry);
    return getEntryRestRecommendation(entry, catalog.get(entry.exerciseId)!, set?.type ?? entry.plannedSetTypes?.[current.round] ?? "working", set).seconds;
  };
  const samePair = current.entry.supersetGroupId && current.entry.supersetGroupId === next.entry.supersetGroupId;
  if (samePair && current.round !== next.round) {
    const roundRest = Math.max(base.seconds, ...current.group.map(groupRest));
    return { seconds: roundRest, reason: "Superset round complete: recover before repeating the pair.", kind: "superset" };
  }
  const from = samePair ? [current.entry] : current.group;
  const to = samePair ? [next.entry] : next.group;
  const overlaps = from.some((a) => to.some((b) => exercisesInterfere(catalog.get(a.exerciseId)!, catalog.get(b.exerciseId)!)));
  const demanding = from.some((entry) => {
    const set = entry.id === current.entry.id ? current.set : groupSet(entry);
    return set?.pain || (set?.rir ?? entry.targetRir ?? 3) <= 1 || (set?.rpe ?? entry.targetRpe ?? 7) >= 9 || (set?.feedback?.difficulty ?? 0) >= 4 || entry.musclePriority === "protected";
  });
  const systemic = from.some((entry) => {
    const exercise = catalog.get(entry.exerciseId)!;
    return ["squat", "hinge", "singleLeg", "carry", "cardio"].includes(exercise.movementPattern) && (entry.intensityZone === "heavy" || (entry.targetRpe ?? 7) >= 8);
  });
  const sameEquipment = current.exercise.equipment.some((equipment) => next.exercise.equipment.includes(equipment));
  const setup = samePair ? sameEquipment ? 15 : 30 : sameEquipment ? 45 : 75;
  const fullRest = Math.max(base.seconds, ...from.map(groupRest));
  const recovery = overlaps || demanding ? fullRest : Math.min(fullRest, systemic ? 120 : samePair ? 30 : 60);
  return {
    seconds: Math.max(setup, recovery),
    reason: overlaps ? "The next exercise uses overlapping muscles; keep the recovery time. Setup is included."
      : demanding ? "The last set was demanding; keep recovery before changing exercises. Setup is included."
        : systemic ? "Different muscles next, but demanding whole-body work still needs recovery. Setup is included."
          : `Non-competing muscles next: shorter ${samePair ? "superset changeover" : "transition rest"}, including setup.`,
    kind: samePair ? "superset" : "transition"
  };
}

export function getWorkoutRestAfterSet(workout: TimedWorkout, entry: ExerciseEntry, set: SetEntry, exerciseCatalog: Exercise[] = exercises) {
  const updated = { ...workout, exercises: workout.exercises.map((item) => item.id === entry.id ? entry : item) };
  const sequence = workoutTimingSequence(updated, exerciseCatalog);
  const index = sequence.findIndex((item) => item.entry.id === entry.id && item.set?.id === set.id);
  if (index < 0) {
    const exercise = exerciseCatalog.find((item) => item.id === entry.exerciseId);
    return exercise ? { ...getEntryRestRecommendation(entry, exercise, set.type, set), kind: "set" as const } : { seconds: 90, reason: "Rest before the next set.", kind: "set" as const };
  }
  const next = sequence.slice(index + 1).find((item) => !item.set?.completedAt) ?? sequence.slice(0, index).find((item) => !item.set?.completedAt);
  return timingRest(sequence[index], next, exerciseCatalog);
}

export function buildWorkoutTiming(workout: TimedWorkout, exerciseCatalog: Exercise[] = exercises) {
  const sequence = workoutTimingSequence(workout, exerciseCatalog);
  if (!sequence.length) return { warmupSeconds: 0, workSeconds: 0, restSeconds: 0, transitionSeconds: 0, totalSeconds: 0, durationMin: 0 };
  const warmupPlan = buildWorkoutWarmupPlan(workout, exerciseCatalog);
  let warmupSeconds = warmupPlan.durationMin * 60;
  let workSeconds = 0;
  let restSeconds = 0;
  let transitionSeconds = 0;
  let firstRampSeconds = 0;
  for (let index = 0; index < sequence.length; index += 1) {
    const item = sequence[index];
    const work = timingSetWorkSeconds(item);
    const rest = timingRest(item, sequence[index + 1], exerciseCatalog);
    if (item.type === "warmup") {
      warmupSeconds += work + rest.seconds;
      if (item.entry.id === sequence[0].entry.id) firstRampSeconds += work + rest.seconds;
    } else {
      workSeconds += work;
      if (rest.kind === "transition" || (rest.kind === "superset" && sequence[index + 1]?.round === item.round)) transitionSeconds += rest.seconds;
      else restSeconds += rest.seconds;
    }
  }
  // The warmup plan already includes a first-lift ramp; explicit ramp sets replace that allowance.
  if (warmupPlan.steps.some((step) => step.tool === "ramp")) warmupSeconds -= Math.min(180, firstRampSeconds);
  // The starting point test asks for warm-up sets before each test set without planning them (Grok round 1: the
  // estimate grew from 28 to 53 minutes as they were logged). Count the ones not logged yet: two per loaded lift,
  // one per bodyweight move, about 75 seconds each with the short rest.
  if (workout.purpose === "assessment") {
    for (const entry of workout.exercises) {
      const exercise = exerciseCatalog.find((item) => item.id === entry.exerciseId);
      if (!exercise || exercise.category === "cardio" || entry.skipped) continue;
      const bodyweight = exercise.equipment.every((item) => /bodyweight|mat|foam roller|pull-up bar|parallel bars|dip bars/i.test(item));
      const logged = entry.sets.filter((set) => set.type === "warmup").length;
      warmupSeconds += Math.max(0, (bodyweight ? 1 : 2) - logged) * 75;
    }
  }
  const totalSeconds = warmupSeconds + workSeconds + restSeconds + transitionSeconds;
  return { warmupSeconds, workSeconds, restSeconds, transitionSeconds, totalSeconds, durationMin: Math.ceil(totalSeconds / 60) };
}

/**
 * Timing for the workout as planned, ignoring what was logged so far (Grok round 2: the header estimate climbed from
 * 48 to 60 minutes during the starting point test as real reps, warm-ups and rests came in). Only structural changes
 * move it: added or removed exercises, and sets beyond the plan.
 */
export function buildPlannedWorkoutTiming(workout: TimedWorkout, exerciseCatalog: Exercise[] = exercises) {
  return buildWorkoutTiming({
    ...workout,
    exercises: workout.exercises.map((entry) => ({ ...entry, plannedSets: Math.max(entry.plannedSets, entry.sets.filter(countsTowardPlannedWork).length), sets: [] }))
  }, exerciseCatalog);
}

export function estimateWorkoutDuration(workout: TimedWorkout, exerciseCatalog: Exercise[] = exercises) {
  return buildWorkoutTiming(workout, exerciseCatalog).durationMin;
}

export function recommendProgression(exercise: Exercise, entry: ExerciseEntry) {
  const workingSets = entry.sets.filter(countsTowardPerformance);
  if (workingSets.length === 0) {
    return "Log working sets first, then progression gets specific.";
  }

  if (workingSets.some((set) => set.pain)) {
    return "Pain beats progression today. Reduce load, shorten the range, or swap the movement next time.";
  }

  const upperTarget = entry.targetRepRange[1];
  const lowerTarget = entry.targetRepRange[0];
  const allTop = workingSets.every((set) => set.reps >= upperTarget && (set.rir ?? 1) >= 1 && (set.rpe ?? 8) < 9.5);
  const missed = workingSets.some((set) => set.reps < lowerTarget || (set.rpe ?? 8) >= 10);

  if (entry.loadMode === "assistance") {
    const lastAssistance = workingSets.at(-1)?.assistanceKg;
    if (allTop && typeof lastAssistance === "number") {
      return `Progress next time: reduce assistance slightly from ${lastAssistance} kg.`;
    }
    return missed ? "Keep or add a little assistance until every rep is clean." : "Repeat this assistance and add a rep before reducing it.";
  }

  if (allTop) {
    const increment = exercise.mainLift && (exercise.movementPattern === "squat" || exercise.movementPattern === "hinge") ? "2.5-5 kg" : exercise.mainLift ? "2.5 kg" : "the smallest jump or 1-2 reps";
    return `Progress next time: add ${increment}.`;
  }

  if (missed) {
    return "Hold load or reduce slightly. Get clean reps before pushing again, especially during the cut.";
  }

  return "Repeat this load and try to add one rep while keeping 1-2 RIR.";
}

const PAIN_STOP_REASON = "Pain was flagged on this set. Stop this movement for today; do not load it again.";

/**
 * Calibration from the user's thumbs feedback on past suggestions: bias > 0 means suggestions have felt too light
 * (progress a bit more), < 0 too heavy (progress less). Range -3..3. Safety limits are never relaxed by it.
 */
/**
 * `bias`: the user's feedback on past suggestions (-3..3). `exploring`: the right load is not known yet (new
 * exercise, or a load estimated from a similar lift, in its first sets), so corrections are made in bigger steps.
 */
export interface NextSetCalibration {
  bias: number;
  exploring?: boolean;
  /** The learned progression rate for this exercise (progressionLearning.ts, 0.5-2.5); replaces the bias when set. */
  rate?: number;
}

export function buildDeterministicNextSetSuggestion(exercise: Exercise, entry: ExerciseEntry, readiness?: ReadinessCheckIn, calibration?: NextSetCalibration): NextSetCoachResponse {
  const bias = Math.max(-3, Math.min(3, calibration?.bias ?? 0));
  const exploring = calibration?.exploring === true;
  // How big steps should be for this user and exercise: the learned rate, or the older device-only thumbs bias.
  const stepScale = typeof calibration?.rate === "number" ? Math.max(0.5, Math.min(2.5, calibration.rate)) : 1 + bias * 0.2;
  const illness = buildIllnessPolicy(readiness ?? {});
  if (illness.active) {
    const stopTraining = illness.restOnly || readiness?.pain === true || entry.sets.some((set) => set.pain) ||
      Boolean(readiness?.painAreas?.some((muscle) => [...exercise.primaryMuscles, ...exercise.secondaryMuscles].includes(muscle))) ||
      !(exercise.gentleWhenIll || ["face-pull", "band-external-rotation"].includes(exercise.id));
    return {
      stopTraining,
      targetRepRange: entry.targetRepRange,
      targetReps: stopTraining ? 0 : Math.max(entry.targetRepRange[0], Math.min(5, entry.targetRepRange[1])),
      targetRir: illness.minRir,
      targetRpe: stopTraining ? 1 : illness.maxRpe,
      setType: "prehab",
      restSeconds: 90,
      reason: stopTraining ? "Rest now. Your illness check-in does not allow another training set." : "Optional light movement only. Do not progress load or add extra sets today.",
      caution: "No cardio or heavy work. Stop if symptoms worsen.",
      confidence: "high", shouldApplyAutomatically: false, source: "rules"
    };
  }
  const focus = entry.trainingFocus;
  const loggedSets = entry.sets.filter((set) => countsTowardPerformance(set) || (set.type === "prehab" && normalizeSetFeedback(set.feedback)));
  const lastSet = loggedSets.at(-1);
  const targetLow = entry.targetRepRange[0];
  const targetHigh = entry.targetRepRange[1];
  const defaultWeight = entry.recommendedWeightKg;
  const defaultRir = entry.targetRir ?? (focus === "strength" ? 2 : 3);
  const defaultRpe = entry.targetRpe ?? (focus === "strength" ? 8 : 7);
  const rest = suggestRestRecommendation(exercise, "working", focus, Boolean(entry.supersetGroupId));
  const defaultRest = entry.supersetRestSeconds ?? rest.seconds;
  const defaultRestReason = entry.restReason ?? rest.reason;
  const assistanceMode = entry.loadMode === "assistance";
  const perHandMode = entry.loadMode === "perHand";
  const lastAssistance = lastSet?.assistanceKg ?? entry.recommendedAssistanceKg;

  if (!lastSet) {
    return {
      targetRepRange: entry.targetRepRange,
      recommendedWeightKg: assistanceMode ? undefined : defaultWeight,
      recommendedPerHandKg: perHandMode ? entry.recommendedPerHandKg ?? (typeof defaultWeight === "number" ? roundLoad(defaultWeight / 2) : undefined) : undefined,
      recommendedAssistanceKg: assistanceMode ? lastAssistance : undefined,
      targetReps: targetHigh,
      targetRir: defaultRir,
      targetRpe: defaultRpe,
      setType: focus === "explosive" ? "explosive" : focus === "prehab" ? "prehab" : "working",
      restSeconds: defaultRest,
      restReason: defaultRestReason,
      reason: "Start with the planned target. Adjust after the first honest set.",
      confidence: defaultWeight ? "medium" : "low",
      shouldApplyAutomatically: false,
      source: "rules"
    };
  }

  const lastWeight = lastSet.weightKg ?? defaultWeight;
  const nextType: SetEntry["type"] = focus === "prehab" || lastSet.type === "prehab" ? "prehab" : lastSet.type === "warmup" ? "working" : lastSet.type;
  const highEffort = (lastSet.rpe ?? 0) >= 9.5 || (lastSet.rir ?? 3) <= 0;
  const missed = lastSet.reps < targetLow;
  // What the last set aimed for (2026-12-03): a set to failure or 1 in reserve on strength / muscle-building work
  // is meant to be hard, so a hard set with every rep made holds the load instead of trimming it.
  const aimedRir = lastSet.suggestedRir ?? defaultRir;
  const aimed = aimRating(aimedRir, focus);
  const hardOnPurpose = hardIsTheTarget(focus, exercise.mainLift) && aimedRir <= 1;
  const pain = lastSet.pain;
  let stopTraining = pain;
  let activeLoadCeiling: number | undefined;
  const reserve = lastSet.rir ?? Math.max(0, Math.round(10 - (lastSet.rpe ?? 8)));
  const cleanTop = lastSet.reps >= targetHigh && reserve >= 2 && (lastSet.rpe ?? 8) < 9;
  const highReserveUsefulSet = lastSet.reps >= targetLow && reserve >= 3 && (lastSet.rpe ?? 8) < 8.5;
  // In assistance mode kg means help, so a total-load recommendation would invert the meaning.
  let recommendedWeightKg = assistanceMode ? undefined : lastWeight;
  let recommendedPerHandKg = perHandMode
    ? lastSet.perHandKg ?? entry.recommendedPerHandKg ?? (typeof lastWeight === "number" ? roundLoad(lastWeight / 2) : undefined)
    : undefined;
  let recommendedAssistanceKg = assistanceMode ? lastAssistance : undefined;
  let targetReps = Math.max(targetLow, Math.min(targetHigh, lastSet.reps));
  let targetRir = defaultRir;
  let targetRpe = defaultRpe;
  let reason = "Repeat the load and aim for the same reps with cleaner execution.";
  let caution: string | undefined;
  let confidence: NextSetCoachResponse["confidence"] = "medium";
  let protectiveReason: string | undefined;
  let ceilingAtReps: ((reps: number) => number | undefined) | undefined;
  let sorenessLimited = false;

  if (assistanceMode && typeof lastAssistance === "number") {
    const reserve = lastSet?.rir ?? Math.max(0, Math.round(10 - (lastSet?.rpe ?? 8)));
    const cleanTop = Boolean(lastSet && lastSet.reps >= targetHigh && reserve >= 2 && (lastSet.rpe ?? 8) < 9);
    const struggled = Boolean(lastSet && (lastSet.reps < targetLow || reserve <= 0 || (lastSet.rpe ?? 0) >= 9.5));
    recommendedWeightKg = undefined;
    recommendedAssistanceKg = cleanTop ? Math.max(0, roundLoad(lastAssistance - 2.5) ?? lastAssistance) : struggled ? roundLoad(lastAssistance + 2.5) : lastAssistance;
    targetReps = cleanTop ? targetLow : Math.max(targetLow, Math.min(targetHigh, lastSet?.reps ?? targetHigh));
    targetRir = struggled ? Math.max(defaultRir, 3) : defaultRir;
    targetRpe = struggled ? Math.min(defaultRpe, 7) : defaultRpe;
    reason = cleanTop
      ? "Clean top-range set: reduce assistance slightly and rebuild from the lower rep target."
      : struggled
        ? "The last set was too hard, so use a little more assistance and keep the reps clean."
        : "Keep the same assistance and add quality reps before reducing it.";
    confidence = "high";
  }

  if (!assistanceMode && lastSet.type === "warmup") {
    recommendedWeightKg = defaultWeight ?? (lastWeight ? roundLoad(lastWeight * 1.2) : undefined);
    targetReps = targetHigh;
    targetRir = Math.max(defaultRir, 2);
    targetRpe = defaultRpe;
    reason = "Warmup logged. Move to the planned working target if it moved well.";
  } else if (!assistanceMode && pain) {
    // Pain on the last set is a stop (stopTraining = pain): no load, no "reduce and continue" advice.
    recommendedWeightKg = undefined;
    targetReps = targetLow;
    targetRir = 4;
    targetRpe = 6;
    reason = PAIN_STOP_REASON;
    caution = "Swap to a pain-free movement or rest it. Get it checked if the pain persists.";
    confidence = "high";
  } else if (!assistanceMode && highEffort && !missed && hardOnPurpose) {
    targetReps = Math.max(targetLow, Math.min(targetHigh, lastSet.reps));
    reason = "Every rep made at full effort: that's exactly where this set should be. Same load next set.";
    confidence = "high";
  } else if (!assistanceMode && (missed || highEffort)) {
    recommendedWeightKg = lastWeight ? roundLoad(lastWeight * 0.975) : undefined;
    targetReps = targetLow;
    targetRir = hardOnPurpose ? defaultRir : Math.max(defaultRir, 2);
    targetRpe = Math.min(defaultRpe, 10 - targetRir);
    reason = missed ? "Last set missed the lower rep target. Hold or trim slightly." : "Last set was high effort. Keep the next one controlled.";
    confidence = "high";
  } else if (!assistanceMode && (cleanTop || highReserveUsefulSet) && lastWeight) {
    const progression = getCleanTopSetProgression(exercise, entry, lastSet, lastWeight, targetLow, cleanTop ? targetHigh : lastSet.reps, defaultRir);
    if (progression) {
      recommendedWeightKg = progression.recommendedWeightKg;
      targetReps = progression.targetReps;
      targetRir = progression.targetRir;
      reason = progression.reason;
    } else {
      targetReps = targetHigh;
      targetRir = defaultRir;
      reason = "Top of the range was clean. Repeat the load and keep quality high.";
    }
  } else if (!assistanceMode && cleanTop) {
    targetReps = targetHigh;
    targetRir = defaultRir;
    reason = "Top of the range was clean. Repeat the load and keep quality high.";
  }

  if (readiness) {
    const reference: ContextualLoadReference | undefined = typeof lastWeight === "number"
      ? {
        match: "exact",
        estimatedOneRepMax: estimateOneRepMax(lastWeight, lastSet.reps + Math.max(0, lastSet.rir ?? 0)),
        sample: {
          workoutId: "active-workout",
          workoutTitle: undefined,
          sessionType: "full body",
          completedAt: lastSet.completedAt ?? new Date().toISOString(),
          exerciseId: exercise.id,
          set: lastSet,
          prescription: {
            trainingFocus: entry.trainingFocus,
            intensityZone: entry.intensityZone,
            targetRepRange: entry.targetRepRange,
            targetRir: entry.targetRir,
            targetRpe: entry.targetRpe,
            loadMode: entry.loadMode
          }
        }
      }
      : undefined;
    const ceilingFor = (targetRepRange: [number, number]) => getContextualLoadCeiling({
      exercise,
      reference,
      targetRepRange,
      targetRir: defaultRir,
      intensityZone: entry.intensityZone ?? (entry.trainingFocus === "strength" ? "heavy" : "moderate"),
      readiness,
      trainingFocus: entry.trainingFocus
    });
    const ceiling = ceilingFor(entry.targetRepRange);
    ceilingAtReps = (reps) => ceilingFor([reps, reps]).maxWeightKg;
    sorenessLimited = ceiling.soreness.multiplier < 1 || ceiling.rirFloor > defaultRir;
    activeLoadCeiling = ceiling.maxWeightKg;
    targetReps = Math.max(targetLow, Math.min(targetHigh, ceiling.targetReps));
    const rirBeforeFloor = targetRir;
    targetRir = Math.max(targetRir, ceiling.rirFloor);
    if (targetRir > rirBeforeFloor) protectiveReason = `${ceiling.soreness.reason ?? "Today's limits"} Keep at least ${targetRir} reps in reserve.`;
    targetRpe = Math.min(targetRpe, 10 - targetRir);
    if (ceiling.soreness.blocked) {
      stopTraining = true;
      recommendedWeightKg = undefined;
      recommendedPerHandKg = undefined;
      recommendedAssistanceKg = undefined;
      caution = ceiling.soreness.reason;
      reason = "Do not load this movement while pain or very high soreness overlaps its working muscles.";
      confidence = "high";
    } else if (assistanceMode && ceiling.soreness.multiplier < 1 && typeof recommendedAssistanceKg === "number") {
      recommendedAssistanceKg = roundLoad(recommendedAssistanceKg + (ceiling.soreness.multiplier <= 0.75 ? 5 : 2.5));
      reason = `${ceiling.soreness.reason ?? "Soreness is present"} Use more assistance and keep the set easy.`;
      caution = ceiling.soreness.reason;
    } else if (typeof ceiling.maxWeightKg === "number" && typeof recommendedWeightKg === "number" && ceiling.maxWeightKg < recommendedWeightKg) {
      recommendedWeightKg = roundLoad(ceiling.maxWeightKg);
      recommendedPerHandKg = perHandMode && typeof recommendedWeightKg === "number" ? roundLoad(recommendedWeightKg / 2) : undefined;
      reason = `${ceiling.soreness.reason ?? "Today's prescription uses a lower load ceiling"} Stay inside today's rep range and effort target.`;
      protectiveReason = targetRir > rirBeforeFloor ? `${reason} Keep at least ${targetRir} reps in reserve.` : reason;
      caution = ceiling.soreness.reason;
    }
  }

  const feedback = normalizeSetFeedback(lastSet.feedback);
  let feedbackProgression: { increaseKg: number; reason: string; describe?: (kg: number) => string } | undefined;
  // A stop (pain, or pain/very high soreness on the working muscles) is final for this set: feedback may not
  // replace the stop reason or add progression/load text to it.
  if (feedback && !stopTraining) {
    // Ratings are judged against the set's aim (2026-12-03): harder than aimed eases off, easier than aimed goes up.
    // Brutal on a max-strength or to-failure set with every rep made is on target. A low check-in no longer forces a
    // cut by itself; it only adds to a rating that was already harder than aimed.
    const harder = feedback.difficulty - aimed;
    const lowReadiness = Boolean(readiness && ((readiness.energy ?? 3) <= 2 || readiness.sleepQuality <= 2 || readiness.stress >= 4 || readiness.soreness >= 4 || readiness.pain));
    const struggled = missed || feedback.capacity === "less" || feedback.repQuality === "grindy";
    const reduce = feedback.capacity === "less" || feedback.repQuality === "grindy" || (harder > 0 && (struggled || harder >= 2 || !hardIsTheTarget(focus, exercise.mainLift) || lowReadiness));
    const reserveAgrees = typeof lastSet.rir === "number" && lastSet.rir >= Math.min(3, aimedRir + 2) && !highEffort && !missed && !pain;
    if (reduce) {
      const severe = feedback.difficulty === 5 && (missed || harder >= 2);
      // While the load is still being found, cut deeper so the next set lands closer.
      if (typeof lastWeight === "number" && typeof recommendedWeightKg === "number") recommendedWeightKg = roundLoad(Math.min(recommendedWeightKg, lastWeight * (severe ? (exploring ? 0.82 : 0.9) : (exploring ? 0.9 : 0.95))));
      if (assistanceMode && typeof lastAssistance === "number") recommendedAssistanceKg = Math.max(recommendedAssistanceKg ?? lastAssistance, lastAssistance + (severe ? 5 : 2.5));
      targetReps = targetLow;
      targetRir = Math.max(targetRir, Math.min(4, aimedRir + (severe ? 2 : 1)));
      targetRpe = Math.min(targetRpe, 10 - targetRir);
      reason = severe ? `That set was a lot harder than planned. Reduce the load and leave ${targetRir} reps in reserve.` : "Harder than planned. Ease the load a notch and use the lower end of today's rep range.";
      caution = "Keep today's focus. Stop or swap if pain or poor technique persists.";
    } else if (harder >= 0 && feedback.capacity !== "same" && feedback.repQuality !== "mixed") {
      // On target (or one step harder on a set meant to be hard, every rep made): same load, same reps.
      targetReps = Math.max(targetLow, Math.min(targetHigh, lastSet.reps));
      if (typeof lastWeight === "number" && typeof recommendedWeightKg === "number") {
        // Keep the load; if today's ceiling says that many reps won't fit at the planned reserve, aim for a rep or two
        // fewer at the same load (still inside the range) rather than shaving the weight.
        const fits = (reps: number) => (ceilingAtReps?.(reps) ?? Infinity) >= lastWeight - 0.01;
        let reps = targetReps;
        while (reps > targetLow && !fits(reps)) reps -= 1;
        if (fits(reps) && !sorenessLimited) { recommendedWeightKg = lastWeight; targetReps = reps; activeLoadCeiling = ceilingAtReps?.(reps) ?? activeLoadCeiling; }
        else recommendedWeightKg = Math.min(recommendedWeightKg, lastWeight);
      }
      if (assistanceMode && typeof lastAssistance === "number") recommendedAssistanceKg = Math.max(recommendedAssistanceKg ?? lastAssistance, lastAssistance);
      const held = harder > 0 ? "Every rep made at full effort: that's where this set should be. Same load next set." : "Spot on. Same load next set.";
      reason = protectiveReason ? `${protectiveReason} ${held}` : held;
    } else if (harder < 0 || feedback.capacity === "same" || feedback.repQuality === "mixed") {
      // Easier than aimed progresses unless the logged set contradicts it; one step easier also needs the reserve to agree.
      const cleanSet = !highEffort && !missed && !pain && feedback.capacity !== "same" && feedback.repQuality !== "mixed";
      const allowProgress = cleanSet && !sorenessLimited && harder < 0 && (feedback.difficulty === 1 ? (lastSet.rir ?? 2) >= 2 : harder <= -2 || reserveAgrees || typeof lastSet.rir !== "number");
      const step = allowProgress && typeof lastWeight === "number" ? getFeedbackLoadStep(exercise, focus, nextType, feedback.difficulty, lastWeight, Math.max(0, reserve - aimedRir), stepScale, exploring) : { increaseKg: 0, reason: "" };
      if (step.increaseKg > 0) feedbackProgression = step;
      if (typeof lastWeight === "number" && typeof recommendedWeightKg === "number") {
        recommendedWeightKg = step.increaseKg > 0 ? Math.max(recommendedWeightKg, lastWeight + step.increaseKg) : Math.min(recommendedWeightKg, lastWeight);
      }
      if (assistanceMode && typeof lastAssistance === "number") recommendedAssistanceKg = Math.max(0, lastAssistance - (allowProgress && step.increaseKg > 0 ? feedback.difficulty === 1 && focus === "strength" ? 5 : 2.5 : 0));
      if (step.increaseKg > 0) {
        // Same reps at the heavier load; today's ceiling is re-read for that rep target, not the top of the range.
        targetReps = Math.max(targetLow, Math.min(targetHigh, lastSet.reps));
        // Strength: when the full jump doesn't fit at the same reps, take the weight and fewer reps (inside the range).
        if (hardIsTheTarget(focus, exercise.mainLift) && focus !== "hypertrophy" && typeof lastWeight === "number" && ceilingAtReps) {
          while (targetReps > targetLow && (ceilingAtReps(targetReps) ?? Infinity) < lastWeight + step.increaseKg - 0.01) targetReps -= 1;
        }
        activeLoadCeiling = ceilingAtReps?.(targetReps) ?? activeLoadCeiling;
      }
      const feedbackReason = allowProgress && step.increaseKg > 0 ? step.reason : sorenessLimited && harder < 0 ? "The set felt easy, but today's limits hold the load." : allowProgress ? step.reason || "Hold the load and keep the reps clean." : "Hold the load. An easy feeling alone is not enough to progress without matching logged reserve and clean reps.";
      // Feedback never hides today's protective limit (soreness floor or lower load ceiling); a progression
      // restates the ceiling itself below when it limits the jump.
      reason = protectiveReason && !(step.increaseKg > 0) ? `${protectiveReason} ${feedbackReason}` : feedbackReason;
    }
    if (feedback.preferredFocus && feedback.preferredFocus !== focus) {
      caution = [caution, "Focus preference saved as context only; keep this session's planned focus and effort limits."].filter(Boolean).join(" ");
    }
  }
  targetReps = Math.max(targetLow, Math.min(targetHigh, targetReps));
  // The next set is the last planned work set and goes further (to failure) when the plan says so and nothing eased it.
  const workDone = entry.sets.filter((set) => set.completedAt && set.type !== "warmup").length;
  if (!stopTraining && typeof entry.lastSetTargetRir === "number" && workDone === entry.plannedSets - 1 && targetRir <= defaultRir && !sorenessLimited && !missed) {
    targetRir = entry.lastSetTargetRir;
    targetRpe = 10 - targetRir;
    reason = `${reason} Last set: go all out, stop only when the form breaks.`;
  }

  if (perHandMode) {
    recommendedPerHandKg = typeof recommendedWeightKg === "number" ? roundLoadToStep(recommendedWeightKg / 2, recommendedWeightKg >= 40 ? 1 : 0.5) : recommendedPerHandKg;
    recommendedWeightKg = typeof recommendedPerHandKg === "number" ? recommendedPerHandKg * 2 : recommendedWeightKg;
  }
  if (stopTraining) {
    // A stop never carries a load: one unambiguous stop reason, no progression or load text.
    recommendedWeightKg = undefined;
    recommendedPerHandKg = undefined;
    recommendedAssistanceKg = undefined;
    if (pain) {
      reason = PAIN_STOP_REASON;
      caution = caution ?? "Swap to a pain-free movement or rest it. Get it checked if the pain persists.";
    }
  }
  if (typeof activeLoadCeiling === "number" && typeof recommendedWeightKg === "number" && recommendedWeightKg > activeLoadCeiling) {
    const step = perHandMode ? activeLoadCeiling >= 40 ? 2 : 1 : activeLoadCeiling >= 20 ? 2.5 : 1;
    // A load just lifted cleanly with at least today's reserve is proven, not over the ceiling: rounding down to a
    // plate step must never suggest less than that (39 kg x 12 at 6 in reserve must not become 37.5 kg).
    // Soreness limits are the exception: they lower the load on purpose.
    const proven = !sorenessLimited && !pain && !missed && !highEffort && typeof lastWeight === "number" && reserve >= targetRir ? lastWeight : 0;
    // An easy rating confirmed by at least 2 extra reps in reserve earns at least one plate step over the proven load
    // (two when thumbs feedback says suggestions have been too light), even when the model's estimate is cautious.
    const easyConfirmed = proven > 0 && Boolean(feedbackProgression) && reserve >= targetRir + 2;
    const provenNext = easyConfirmed && typeof lastWeight === "number" ? lastWeight + getPracticalLoadStep(exercise, lastWeight) * (stepScale > 1.15 ? 2 : 1) : proven;
    recommendedWeightKg = Math.min(recommendedWeightKg, Math.max(Math.floor(activeLoadCeiling / step) * step, provenNext)) || undefined;
    recommendedPerHandKg = perHandMode && recommendedWeightKg !== undefined ? recommendedWeightKg / 2 : undefined;
  }
  // The feedback reason names the jump; restate it when today's ceiling or rounding changed the final load.
  if (feedbackProgression?.describe && typeof lastWeight === "number" && typeof recommendedWeightKg === "number" && !stopTraining) {
    const actualKg = Math.round((recommendedWeightKg - lastWeight) * 100) / 100;
    if (actualKg !== feedbackProgression.increaseKg) {
      reason = reason.replace(feedbackProgression.reason, actualKg > 0 ? `${feedbackProgression.describe(actualKg)} Today's load ceiling limits the jump.` : "The set felt easy, but today's load ceiling holds the weight.");
    }
  }

  return {
    recommendedWeightKg,
    recommendedPerHandKg,
    recommendedAssistanceKg,
    stopTraining,
    targetReps,
    targetRepRange: entry.targetRepRange,
    targetRir,
    targetRpe,
    setType: nextType,
    restSeconds: defaultRest,
    restReason: defaultRestReason,
    reason,
    caution,
    confidence,
    shouldApplyAutomatically: false,
    source: "rules"
  };
}

export function buildSetTargetSnapshot(entry: ExerciseEntry, type: SetType): Partial<SetEntry> {
  const warmupIndex = entry.sets.filter((set) => set.type === "warmup").length;
  const baseWeight = entry.recommendedWeightKg;
  const basePerHand = entry.recommendedPerHandKg ?? (typeof baseWeight === "number" ? roundLoad(baseWeight / 2) : undefined);
  const baseReps = entry.targetRepRange[1];
  // The last planned work set may go further than the rest (to failure on max strength / heavy-compound hypertrophy).
  const workSetIndex = entry.sets.filter((set) => set.type !== "warmup").length;
  const isLastWorkSet = type === "working" && typeof entry.lastSetTargetRir === "number" && workSetIndex === entry.plannedSets - 1;
  const baseRir = isLastWorkSet ? entry.lastSetTargetRir! : entry.targetRir ?? 2;
  let loadMultiplier = 1;
  let targetReps = baseReps;
  let targetRir = baseRir;

  if (type === "warmup") {
    loadMultiplier = [0.5, 0.7, 0.85][Math.min(warmupIndex, 2)] ?? 0.85;
    targetReps = [8, 5, 3][Math.min(warmupIndex, 2)] ?? 3;
    targetRir = 5;
  } else if (type === "backoff") {
    loadMultiplier = 0.9;
    targetReps = Math.max(entry.targetRepRange[0], Math.min(baseReps, entry.targetRepRange[0] + 2));
    targetRir = Math.max(baseRir, 2);
  } else if (type === "dropset") {
    loadMultiplier = 0.7;
    targetReps = Math.max(baseReps, entry.targetRepRange[0] + 4);
    targetRir = Math.max(baseRir, 2);
  } else if (type === "explosive") {
    loadMultiplier = 0.6;
    targetReps = Math.min(5, Math.max(2, entry.targetRepRange[0]));
    targetRir = Math.max(baseRir, 3);
  } else if (type === "prehab") {
    loadMultiplier = 0.6;
    targetReps = Math.max(12, baseReps);
    targetRir = Math.max(baseRir, 4);
  }

  const suggestedWeightKg = typeof baseWeight === "number" ? roundLoad(baseWeight * loadMultiplier) : undefined;
  const suggestedPerHandKg = typeof basePerHand === "number" ? roundLoad(basePerHand * loadMultiplier) : undefined;
  const normalizedWeightKg = entry.loadMode === "perHand" && typeof suggestedPerHandKg === "number" ? suggestedPerHandKg * 2 : suggestedWeightKg;
  const suggestedAssistanceKg = entry.loadMode === "assistance" ? entry.recommendedAssistanceKg : undefined;
  return {
    weightKg: entry.loadMode === "assistance" ? undefined : normalizedWeightKg,
    perHandKg: entry.loadMode === "perHand" ? suggestedPerHandKg : undefined,
    assistanceKg: suggestedAssistanceKg,
    reps: targetReps,
    rir: targetRir,
    suggestedWeightKg: entry.loadMode === "assistance" ? undefined : normalizedWeightKg,
    suggestedPerHandKg: entry.loadMode === "perHand" ? suggestedPerHandKg : undefined,
    suggestedAssistanceKg,
    suggestedReps: targetReps,
    suggestedRir: targetRir,
    suggestedSetType: type
  };
}

export function cardioSchedulingAdvice(plan: WorkoutPlan, cardio: CardioSession[]) {
  const hardCardio = cardio.filter((session) => session.intensity === "hard" || session.intervals);
  const lowerTomorrow = plan.days[1]?.type === "lower strength";

  if (hardCardio.length >= 1) {
    return "Hard cardio is already covered this week. Next cardio should be easy zone work or walking.";
  }

  if (lowerTomorrow) {
    return "Lower strength is next. Avoid intervals today; pick easy crosstrainer or a conversational run.";
  }

  return "Cardio can be easy today. Save one harder tempo/interval option for a day away from heavy lower work.";
}

export function getDefaultWorkoutEntries(blockId: TrainingBlockId): ExerciseEntry[] {
  const block = getBlock(blockId);
  const strengthBiased = block.emphasis.strength >= 50;
  const ids = strengthBiased
    ? ["bench-press", "chest-supported-row", "lat-pulldown", "lateral-raise", "face-pull"]
    : ["leg-press", "incline-dumbbell-press", "cable-row", "leg-extension", "triceps-pushdown"];

  return ids.map((exerciseId, index) => ({
    id: `planned-${exerciseId}`,
    exerciseId,
    plannedSets: index === 0 ? 4 : 3,
    targetRepRange: index === 0 ? [4, 6] : [8, 12],
    sets: [],
    notes: index === ids.length - 1 ? "Good place for cuff, forearms or safe isolation work." : undefined
  }));
}

function draftId(prefix: string) {
  const randomId = typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : Math.random().toString(36).slice(2);
  return `${prefix}-${randomId}`;
}

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
}

function dateKey(value: string | Date) {
  const date = typeof value === "string" ? new Date(value) : value;
  return date.toISOString().slice(0, 10);
}

function roundLoad(value: number) {
  if (value <= 0) {
    return undefined;
  }

  const increment = value >= 20 ? 2.5 : 1;
  return Math.max(increment, Math.round(value / increment) * increment);
}

function roundLoadToStep(value: number, step: number) {
  if (value <= 0) {
    return undefined;
  }

  return Math.max(step, Math.round(value / step) * step);
}

function getPracticalLoadStep(exercise: Exercise, weightKg: number) {
  if (exercise.mainLift || weightKg >= 20) {
    return 2.5;
  }

  return 1;
}

function getMeaningfulLoadJump(exercise: Exercise, weightKg: number, targetPercent: number, maxPracticalPercent: number) {
  const step = getPracticalLoadStep(exercise, weightKg);
  const stepPercent = step / weightKg;

  if (stepPercent > maxPracticalPercent) {
    return undefined;
  }

  const roundedTarget = roundLoadToStep(weightKg * (1 + targetPercent), step);
  const minimumJump = roundLoadToStep(weightKg + step, step);

  if (!roundedTarget || !minimumJump) {
    return undefined;
  }

  return Math.max(minimumJump, roundedTarget);
}

function getCleanTopSetProgression(exercise: Exercise, entry: ExerciseEntry, lastSet: SetEntry, weightKg: number, targetLow: number, targetHigh: number, defaultRir: number) {
  const reserve = lastSet.rir ?? Math.max(0, Math.round(10 - (lastSet.rpe ?? 8)));
  const isHeavyLower = exercise.mainLift && (exercise.movementPattern === "squat" || exercise.movementPattern === "hinge");
  const isMainLift = exercise.mainLift;
  const isLightAccessory = !exercise.mainLift && weightKg < 20;
  const veryHighReserve = reserve >= 4;
  const solidReserve = reserve >= 3;

  let targetPercent = 0;
  let maxPracticalPercent = 0.08;
  let reason = "Top of the range was clean. Repeat the load and keep quality high.";

  if (veryHighReserve && isHeavyLower) {
    targetPercent = 0.1;
    maxPracticalPercent = 0.125;
    reason = `Top of the range with ${reserve} RIR on a heavy ${exercise.movementPattern}. A meaningful jump is appropriate; keep the reps and aim closer to the planned effort.`;
  } else if (solidReserve && isHeavyLower) {
    targetPercent = 0.075;
    maxPracticalPercent = 0.1;
    reason = `Top of the range with ${reserve} RIR on a heavy ${exercise.movementPattern}. Add a real load jump, not just the smallest plate.`;
  } else if (veryHighReserve && isMainLift) {
    targetPercent = 0.075;
    maxPracticalPercent = 0.1;
    reason = `Top of the range with ${reserve} RIR on a main lift. Use a meaningful jump and keep the reps controlled.`;
  } else if (solidReserve && isMainLift) {
    targetPercent = 0.05;
    maxPracticalPercent = 0.08;
    reason = `Top of the range with ${reserve} RIR. Add load and keep one or two reps in reserve.`;
  } else if (veryHighReserve && isLightAccessory) {
    targetPercent = 0.1;
    maxPracticalPercent = 0.14;
    reason = `Top of the range with ${reserve} RIR. Use one small load jump; on light cable or dumbbell work that is already a meaningful percentage increase.`;
  } else if (solidReserve && isLightAccessory) {
    targetPercent = 0.075;
    maxPracticalPercent = 0.125;
    reason = `Top of the range with reserve. Take the smallest load jump only if it is not a huge percentage jump.`;
  } else if (entry.trainingFocus === "strength" && isMainLift) {
    targetPercent = getLoadIncrement(exercise) / weightKg;
    maxPracticalPercent = 0.06;
    reason = "Top of the range was clean with some reserve. A small load jump is reasonable if warmups felt good.";
  }

  if (targetPercent <= 0) {
    return undefined;
  }

  const recommendedWeightKg = getMeaningfulLoadJump(exercise, weightKg, targetPercent, maxPracticalPercent);
  if (!recommendedWeightKg) {
    return {
      recommendedWeightKg: weightKg,
      targetReps: targetHigh,
      targetRir: defaultRir,
      reason: "The next available load jump is large as a percentage. Repeat the load and make the reps cleaner before adding weight."
    };
  }

  return {
    recommendedWeightKg,
    targetReps: veryHighReserve ? targetHigh : Math.max(targetLow, Math.min(targetHigh, lastSet.reps)),
    targetRir: veryHighReserve ? Math.max(1, Math.min(defaultRir, 2)) : defaultRir,
    reason
  };
}

function formatMuscles(muscles: MuscleGroup[]) {
  if (muscles.length === 0) {
    return "general coverage";
  }

  return muscles
    .slice(0, 3)
    .map((muscle) => muscle.replace(/([A-Z])/g, " $1").toLowerCase())
    .join(", ");
}

function getContextProtectedMuscles(trainingContext?: TrainingContext) {
  return trainingContext?.pain.protectedMuscles ?? [];
}

function getRecentProtectedSet(recentMuscleRecovery?: RecentMuscleRecoverySummary, trainingContext?: TrainingContext) {
  return new Set([...(recentMuscleRecovery?.protectedMuscles ?? []), ...getContextProtectedMuscles(trainingContext)]);
}

function getRecentCautionSet(recentMuscleRecovery?: RecentMuscleRecoverySummary) {
  return new Set(recentMuscleRecovery?.cautionMuscles ?? []);
}

function getGapMuscles(scores: MuscleStimulusScore[], recentMuscleRecovery?: RecentMuscleRecoverySummary, trainingContext?: TrainingContext) {
  const recentProtected = getRecentProtectedSet(recentMuscleRecovery, trainingContext);
  return scores
    .filter((score) => (score.status === "undertrained" || score.status === "minimum") && !recentProtected.has(score.muscle))
    .sort((a, b) => a.hardSets - b.hardSets)
    .map((score) => score.muscle);
}

function getProtectedMuscles(scores: MuscleStimulusScore[], recentMuscleRecovery?: RecentMuscleRecoverySummary, trainingContext?: TrainingContext) {
  const weekly = scores.filter((score) => score.status === "highFatigue" || score.status === "overdoing").sort((a, b) => b.fatigueScore - a.fatigueScore).map((score) => score.muscle);
  return Array.from(new Set([...(recentMuscleRecovery?.protectedMuscles ?? []), ...weekly, ...getContextProtectedMuscles(trainingContext)]));
}

function getSameDayTrainingContext(workouts: WorkoutSession[], now = new Date()): SameDayTrainingContext {
  const key = dateKey(now);
  const context: SameDayTrainingContext = {
    exerciseIds: new Set<string>(),
    muscleHardSets: new Map<MuscleGroup, number>(),
    movementHardSets: new Map<string, number>(),
    completedCount: 0
  };

  for (const workout of workouts) {
    if (!workout.completed || dateKey(workout.date) !== key) {
      continue;
    }

    context.completedCount += 1;
    for (const entry of workout.exercises) {
      const catalogExercise = getExercise(entry.exerciseId);
      if (!catalogExercise || entry.skipped) {
        continue;
      }
      const exercise = entryExercise(entry, catalogExercise);

      context.exerciseIds.add(entry.exerciseId);
      const hardSets = entry.sets.filter((set) => set.type !== "warmup" && set.type !== "prehab" && set.reps > 0 && !set.pain).length;
      if (hardSets === 0) {
        continue;
      }

      context.movementHardSets.set(exercise.movementPattern, (context.movementHardSets.get(exercise.movementPattern) ?? 0) + hardSets);
      for (const muscle of [...exercise.primaryMuscles, ...exercise.secondaryMuscles]) {
        context.muscleHardSets.set(muscle, (context.muscleHardSets.get(muscle) ?? 0) + hardSets);
      }
    }
  }

  return context;
}

function getTimeBudget(input: BuildPersonalizedWorkoutDraftInput) {
  return buildTrainingDurationPolicy(input.readiness.timeAvailableMin, input.option.estimatedDurationMin).preferredMin;
}

function getDraftExerciseLimit(option: AdaptivePlanOption, timeBudgetMin: number) {
  if (option.id === "addon") {
    return Math.min(3, timeBudgetMin <= 35 ? 2 : 3);
  }

  if (option.id === "easier") {
    return timeBudgetMin <= 35 ? 3 : timeBudgetMin <= 60 ? 4 : 5;
  }

  if (timeBudgetMin <= 35) {
    return 3;
  }

  if (timeBudgetMin <= 55) {
    return 5;
  }

  if (timeBudgetMin <= 75) {
    return 6;
  }

  if (timeBudgetMin <= 100) {
    return 7;
  }

  return 8;
}

function deriveTrainingFocus(exercise: Exercise, blockId: TrainingBlockId, option: AdaptivePlanOption, goals: readonly TrainingGoal[] = []): TrainingFocus {
  if (option.id === "recovery" || exercise.goals.includes("recovery")) {
    return "recovery";
  }

  if (exercise.goals.includes("prehab")) {
    return "prehab";
  }

  if (blockId === "explosive" && exercise.goals.includes("explosive")) {
    return "explosive";
  }

  if (exercise.goals.includes("endurance") && !exercise.mainLift) {
    return "endurance";
  }

  return cycleFocus(exercise, blockId, option, getBlock(blockId).emphasis.strength, goals);
}

function focusLabel(focus: TrainingFocus) {
  return focus === "prehab" ? "prehab" : focus === "recovery" ? "recovery" : focus;
}

function sessionAllowsExercise(sessionType: SessionType, exercise: Exercise, easy: boolean) {
  if (exercise.category === "cardio" || exercise.category === "recovery") {
    return sessionType === "cardio" || sessionType === "recovery";
  }

  if (sessionType.includes("upper")) {
    return upperPatterns.has(exercise.movementPattern);
  }

  if (sessionType.includes("lower")) {
    return lowerPatterns.has(exercise.movementPattern);
  }

  if (easy) {
    return easyPatterns.has(exercise.movementPattern) || strengthPatterns.has(exercise.movementPattern);
  }

  return exercise.movementPattern !== "cardio" && exercise.movementPattern !== "recovery";
}

function optionAllowsExercise(option: AdaptivePlanOption, exercise: Exercise, easy: boolean) {
  if (option.id === "addon" && exercise.category !== "cardio" && exercise.category !== "recovery") {
    return addOnPatterns.has(exercise.movementPattern) || sessionAllowsExercise(option.sessionType, exercise, easy);
  }

  return sessionAllowsExercise(option.sessionType, exercise, easy);
}

function contextAllowsExercise(trainingContext: TrainingContext | undefined, exercise: Exercise) {
  if (!trainingContext) {
    return true;
  }
  const mode = inferCardioType(exercise);
  if (mode && trainingContext.pain.avoidCardioTypes.includes(mode)) return false;

  if (trainingContext.pain.avoidPatterns.includes(exercise.movementPattern)) {
    return exercise.goals.includes("prehab") || exercise.goals.includes("recovery");
  }

  if (recentExposureBlocksExercise(trainingContext, exercise)) {
    return false;
  }

  if (
    trainingContext.returnRamp.active &&
    trainingContext.returnRamp.level === "strong" &&
    exercise.mainLift &&
    (exercise.movementPattern === "squat" || exercise.movementPattern === "hinge" || exercise.movementPattern === "singleLeg")
  ) {
    return false;
  }

  return true;
}

function patternIsCompatible(required: "push" | "pull" | "lower", exercise: Exercise) {
  if (required === "push") {
    return exercise.movementPattern === "horizontalPush" || exercise.movementPattern === "verticalPush";
  }

  if (required === "pull") {
    return exercise.movementPattern === "horizontalPull" || exercise.movementPattern === "verticalPull";
  }

  return exercise.movementPattern === "squat" || exercise.movementPattern === "hinge" || exercise.movementPattern === "singleLeg";
}

function getRecentExerciseSummary(exerciseId: string, workouts: WorkoutSession[], desired?: DesiredLoadContext, grip?: string, now = new Date()): ExercisePerformanceSummary {
  // The load comes from sets with the same width + hands as today's grip; the attachment doesn't matter (2026-11-25).
  const historyFilter = gripHistoryFilter(getExercise(exerciseId), grip);
  const samples = getExerciseHistorySamples(workouts, exerciseId, 24, historyFilter);
  const reference = desired
    ? selectContextualLoadReference(samples, desired)
    : samples.find((sample) => !sample.set.pain && typeof sample.set.weightKg === "number")
      ? selectContextualLoadReference(samples, {
        setType: samples.find((sample) => !sample.set.pain && typeof sample.set.weightKg === "number")?.set.type ?? "working",
        targetRepRange: [1, 60]
      })
      : undefined;
  const latest = reference?.sample;
  if (!latest || typeof latest.set.weightKg !== "number") {
    return { hadPain: false, missedTarget: false, trend: "new" };
  }

  const latestEstimate = reference.estimatedOneRepMax ?? estimateOneRepMax(latest.set.weightKg, latest.set.reps);
  const previous = samples.find((sample) => sample.set.id !== latest.set.id && !sample.set.pain && typeof sample.set.weightKg === "number");
  const previousEstimate = previous?.set.weightKg ? estimateOneRepMax(previous.set.weightKg, previous.set.reps) : 0;
  const hadPain = samples.slice(0, 6).some((sample) => sample.set.pain);
  const missedTarget = latest.set.reps < latest.prescription.targetRepRange[0] || (latest.set.rpe ?? 8) >= 10;
  const trend: ExerciseTrend = hadPain ? "pain" : previousEstimate && latestEstimate < previousEstimate * 0.95 ? "down" : previousEstimate && latestEstimate > previousEstimate * 1.015 ? "progressing" : "steady";

  // After a break the lighter comeback sessions are not the new baseline: aim back toward the pre-break level.
  const anchor = hadPain ? undefined : getLoadAnchor(workouts, exerciseId, historyFilter, now);
  if (anchor) {
    // The first session back is trimmed by the return ramp; the anchor takes over from the second.
    const share = anchor.sessionsSinceReturn === 0 ? 1 : anchor.multiplier;
    const anchoredEstimate = anchor.estimatedOneRepMax * share;
    if (anchoredEstimate > latestEstimate * 1.02) {
      const anchorReference = (desired ? selectContextualLoadReference([anchor.sample], desired) : undefined) ?? { sample: anchor.sample, match: "fallback" as const };
      return {
        lastWeightKg: roundLoad(anchor.weightKg * share) ?? anchor.weightKg * share,
        lastReps: anchor.reps,
        lastRir: anchor.rir,
        lastRpe: anchor.sample.set.rpe,
        lastEstimatedOneRepMax: anchoredEstimate,
        hadPain: false,
        missedTarget: false,
        trend: "steady",
        reference: { ...anchorReference, estimatedOneRepMax: anchoredEstimate },
        referenceMatch: anchorReference.match,
        returning: { preBreakKg: anchor.weightKg, preBreakReps: anchor.reps, share, breakDays: anchor.breakDays }
      };
    }
  }

  return {
    lastWeightKg: latest.set.weightKg,
    lastReps: latest.set.reps,
    lastRir: latest.set.rir,
    lastRpe: latest.set.rpe,
    lastDifficulty: latest.set.feedback?.difficulty,
    lastEstimatedOneRepMax: latestEstimate,
    hadPain,
    missedTarget,
    trend,
    reference,
    referenceMatch: reference.match
  };
}

type EquipmentClass = "barbell" | "machine" | "dumbbell" | "cable" | "kettlebell" | "other";
function equipmentClass(exercise: Exercise): EquipmentClass {
  const gear = exercise.equipment.join(" ").toLowerCase();
  if (/barbell|trap bar|rack|smith/.test(gear)) return "barbell";
  if (/machine|deck|press station|leg press|hack/.test(gear)) return "machine";
  if (/cable|rope|straight bar/.test(gear)) return "cable";
  if (/dumbbell/.test(gear)) return "dumbbell";
  if (/kettlebell/.test(gear)) return "kettlebell";
  return "other";
}
// Rough strength transfer between equipment types (total load): a cable or kettlebell moves less than a barbell.
const EQUIPMENT_FACTOR: Record<EquipmentClass, number> = { barbell: 1, machine: 0.95, dumbbell: 0.75, cable: 0.6, kettlebell: 0.55, other: 0 };

/**
 * A starting load for an exercise without its own history, estimated from the most similar lift the user has
 * logged (shared prime movers, same pattern, equipment and isolation adjusted), on the conservative side. Pec deck
 * from bench press, for example. Undefined when nothing similar is logged or the gear is not loadable.
 */
export function estimateLoadFromSimilarExercises(exercise: Exercise, workouts: WorkoutSession[], targetRepRange: [number, number], targetRir: number) {
  const targetClass = equipmentClass(exercise);
  if (EQUIPMENT_FACTOR[targetClass] === 0 || exercise.category === "cardio") return undefined;
  const isolation = !exercise.mainLift && ["armIsolation", "shoulderIsolation"].includes(exercise.movementPattern);
  let best: { source: Exercise; estimate: number; score: number } | undefined;
  for (const candidate of exercises) {
    if (candidate.id === exercise.id || candidate.category === "cardio") continue;
    const shared = candidate.primaryMuscles.filter((muscle) => exercise.primaryMuscles.includes(muscle)).length;
    const score = shared * 2 + (candidate.movementPattern === exercise.movementPattern ? 3 : 0);
    if (shared === 0 || score < 2 || EQUIPMENT_FACTOR[equipmentClass(candidate)] === 0) continue;
    const samples = getExerciseHistorySamples(workouts, candidate.id, 12).filter((sample) => !sample.set.pain && typeof sample.set.weightKg === "number" && sample.set.weightKg > 0 && sample.set.reps > 0 && sample.set.type !== "warmup");
    if (!samples.length) continue;
    const e1rm = Math.max(...samples.map((sample) => estimateOneRepMax(sample.set.weightKg ?? 0, sample.set.reps + Math.max(0, sample.set.rir ?? 2))));
    // Compound to isolation (or a different pattern) transfers only part of the strength.
    const patternFactor = candidate.movementPattern === exercise.movementPattern ? (candidate.mainLift && !exercise.mainLift ? 0.75 : 1) : candidate.mainLift && (isolation || !exercise.mainLift) ? 0.5 : 0.7;
    const estimate = e1rm * (EQUIPMENT_FACTOR[targetClass] / EQUIPMENT_FACTOR[equipmentClass(candidate)]) * patternFactor;
    if (!best || score > best.score || (score === best.score && estimate > best.estimate)) best = { source: candidate, estimate, score };
  }
  if (!best) return undefined;
  const reps = Math.round((targetRepRange[0] + targetRepRange[1]) / 2);
  const weightKg = roundLoad((best.estimate / (1 + (reps + targetRir) / 30)) * 0.9);
  if (!weightKg || weightKg <= 0) return undefined;
  return { weightKg, sourceExerciseId: best.source.id, reason: `Estimated from your ${best.source.name.toLowerCase()}: start around ${weightKg} kg and adjust after the first set.` };
}

export function supportsAssistanceLogging(exercise?: Exercise) {
  if (exercise?.personalLoadSetup?.assisted === true) return true;
  const name = (exercise ? getBaseExercise(exercise.id)?.name ?? exercise.name : "").toLowerCase();
  return Boolean(exercise?.movementPattern === "verticalPull" && (name.includes("pull-up") || name.includes("chin-up") || name.includes("assisted")));
}

export function supportsPerHandLogging(exercise?: Exercise) {
  // A one-arm setup logs per side; the paired-dumbbell "per hand x2" conversion must not apply.
  if (exercise?.personalLoadSetup?.unilateral === true) return false;
  return Boolean(exercise?.equipment.some((item) => item.toLowerCase().startsWith("dumbbell")));
}

/** One arm/leg at a time, per the user's own exercise setup: kg and reps are per side, never converted. */
export function logsPerSide(exercise?: Exercise) {
  // The user's own setup wins; otherwise movements done one side at a time log per side.
  return exercise?.personalLoadSetup?.unilateral ?? exercise?.eachSide === true;
}

/** The drop of a drop set: about half the top-set load, rounded to a loadable step. */
export function dropSetLoad(topWeightKg: number | undefined) {
  return typeof topWeightKg === "number" && topWeightKg > 0 ? roundLoad(topWeightKg * 0.5) : undefined;
}

/**
 * Effective load mode for logging and suggestions. An explicit entry mode wins while the exercise still supports
 * it; an entry without a mode follows the user's assisted setup. Unsupported modes fall back to total load.
 */
export function resolveEntryLoadMode(entry: Pick<ExerciseEntry, "loadMode">, exercise?: Exercise): LoadMode {
  const requested = entry.loadMode ?? (exercise?.personalLoadSetup?.assisted ? "assistance" : "load");
  if (requested === "assistance" && supportsAssistanceLogging(exercise)) return "assistance";
  if (requested === "perHand" && supportsPerHandLogging(exercise)) return "perHand";
  return "load";
}

export function getRecentAssistancePreference(exerciseId: string, workouts: WorkoutSession[]) {
  const completed = [...workouts].filter((session) => session.completed).sort((a, b) => b.date.localeCompare(a.date));
  for (const session of completed) {
    const entry = session.exercises.find((item) => item.exerciseId === exerciseId && !item.skipped);
    if (!entry) {
      continue;
    }
    const recentSet = [...entry.sets].reverse().find((set) => typeof set.assistanceKg === "number" || typeof set.perHandKg === "number" || typeof set.weightKg === "number");
    const assistance = recentSet?.assistanceKg;
    const perHandKg = recentSet?.perHandKg;
    if (entry.loadMode || typeof assistance === "number" || typeof perHandKg === "number") {
      return {
        loadMode: entry.loadMode ?? (typeof assistance === "number" ? "assistance" : typeof perHandKg === "number" ? "perHand" : "load") as NonNullable<ExerciseEntry["loadMode"]>,
        ...(typeof assistance === "number" ? { assistanceKg: assistance } : {}),
        ...(typeof perHandKg === "number" ? { perHandKg } : {})
      };
    }
  }
  return undefined;
}

function getTargetRepRange(exercise: Exercise, blockId: TrainingBlockId, option: AdaptivePlanOption, focus: TrainingFocus): [number, number] {
  const [suggestedLow, suggestedHigh] = exercise.suggestedRepRange;

  if (option.id === "recovery" || blockId === "deload" || focus === "prehab" || focus === "recovery") {
    return [Math.max(suggestedLow, 12), Math.max(suggestedHigh, 15)];
  }

  if (focus === "explosive") {
    return [clamp(Math.max(suggestedLow, 3), suggestedLow, suggestedHigh), clamp(Math.min(suggestedHigh, 5), suggestedLow, suggestedHigh)];
  }

  if (focus === "endurance") {
    return [clamp(Math.max(suggestedLow, 12), suggestedLow, suggestedHigh), Math.max(suggestedHigh, 20)];
  }

  if ((option.id === "easier" || option.id === "addon") && !exercise.mainLift) {
    return [clamp(Math.max(8, suggestedLow), suggestedLow, suggestedHigh), suggestedHigh];
  }

  // The focus decides (2026-12-03): a main lift the coach or the AI put on hypertrophy gets hypertrophy reps.
  if (focus === "strength") {
    return strengthRepRange(blockId, [clamp(Math.max(suggestedLow, 3), suggestedLow, suggestedHigh), clamp(Math.min(suggestedHigh, 6), suggestedLow, suggestedHigh)]);
  }

  if (focus === "hypertrophy") {
    return [clamp(Math.max(6, suggestedLow), suggestedLow, suggestedHigh), clamp(Math.max(10, suggestedHigh), suggestedLow, Math.max(suggestedHigh, 15))];
  }

  return exercise.suggestedRepRange;
}

function getTargetEffort(option: AdaptivePlanOption, readiness: ReadinessCheckIn, focus?: TrainingFocus): { rir: number; rpe: number; zone: NonNullable<ExerciseEntry["intensityZone"]> } {
  if (option.id === "recovery") {
    return { rir: 4, rpe: 6, zone: "recovery" };
  }

  // Whole-body pain stays easy; a pain area is routed around instead (2026-12-03).
  if (readiness.pain && !readiness.painAreas?.length) {
    return { rir: 4, rpe: 6, zone: "easy" };
  }

  if (focus === "endurance" || focus === "prehab") {
    return { rir: 4, rpe: 6, zone: "easy" };
  }

  if (focus === "explosive") {
    return { rir: 3, rpe: 7, zone: "moderate" };
  }

  // Easier / add-on: a smaller step down than before (3 in reserve, not 4), still real work.
  if (option.id === "easier" || option.id === "addon") {
    return { rir: 3, rpe: 7, zone: "moderate" };
  }

  // Hypertrophy goes to failure (owner's call, 2026-12-03); heavy barbell compounds keep 1 in reserve except the last set.
  if (focus === "hypertrophy") {
    return { rir: 0, rpe: 10, zone: "moderate" };
  }

  // The user told us they're stressed, short on sleep or energy, or sore: one more rep in reserve.
  if (option.intensity === "caution") {
    return { rir: 2, rpe: 8, zone: "moderate" };
  }

  // Max strength: close to the limit is the target, not a risk.
  return { rir: 1, rpe: 9, zone: "heavy" };
}

function learningAppliesTo(trainingContext: TrainingContext | undefined, exercise: Pick<Exercise, "category" | "movementPattern">) {
  const calibration = trainingContext?.calibration;
  return Boolean(calibration && exercise.category !== "cardio" && exercise.category !== "mobility" && exercise.category !== "recovery" &&
    (!calibration.startingPointKnown || calibration.unmappedPatterns.includes(exercise.movementPattern)));
}

function applyContextEffort(
  effort: { rir: number; rpe: number; zone: NonNullable<ExerciseEntry["intensityZone"]> },
  trainingContext?: TrainingContext,
  exercise?: Pick<Exercise, "category" | "movementPattern">
) {
  // Unknown starting point on this pattern: a test-style set (2+ in reserve, nothing heavy) until the level is known.
  // The same limit the AI plan validator applies (learningLimits in aiCoach.ts).
  if (exercise && learningAppliesTo(trainingContext, exercise)) effort = { rir: Math.max(effort.rir, 2), rpe: Math.min(effort.rpe, 8), zone: effort.zone === "heavy" ? "moderate" : effort.zone };
  if (!trainingContext?.returnRamp.active) {
    return effort;
  }

  return {
    rir: Math.max(effort.rir, trainingContext.returnRamp.targetRirFloor),
    rpe: Math.min(effort.rpe, 7.5),
    zone: effort.zone === "heavy" ? trainingContext.returnRamp.maxIntensity : effort.zone
  };
}

function getManualTrainingFocus(exercise: Exercise, blockId: TrainingBlockId): TrainingFocus {
  if (exercise.category === "cardio") {
    return "endurance";
  }

  if (exercise.category === "recovery" || exercise.goals.includes("recovery")) {
    return "recovery";
  }

  if (exercise.goals.includes("prehab")) {
    return "prehab";
  }

  if (exercise.movementPattern === "carry") {
    return exercise.goals.includes("strength") ? "strength" : "endurance";
  }

  if (exercise.mainLift || (getBlock(blockId).emphasis.strength >= 50 && exercise.goals.includes("strength"))) {
    return "strength";
  }

  if (exercise.goals.includes("endurance")) {
    return "endurance";
  }

  return "hypertrophy";
}

function getManualTargetRepRange(exercise: Exercise, focus: TrainingFocus): [number, number] {
  if (focus === "strength" && exercise.mainLift) {
    return [clamp(Math.max(exercise.suggestedRepRange[0], 3), exercise.suggestedRepRange[0], exercise.suggestedRepRange[1]), clamp(Math.min(exercise.suggestedRepRange[1], 6), exercise.suggestedRepRange[0], exercise.suggestedRepRange[1])];
  }

  return exercise.suggestedRepRange;
}

function getManualSetCount(exercise: Exercise, focus: TrainingFocus) {
  if (exercise.category === "cardio" || exercise.category === "recovery") {
    return 1;
  }

  if (exercise.mainLift) {
    return 3;
  }

  if (exercise.movementPattern === "carry" || focus === "prehab" || focus === "recovery") {
    return 2;
  }

  return 2;
}

function getManualEffort(exercise: Exercise, focus: TrainingFocus): { rir: number; rpe: number; zone: NonNullable<ExerciseEntry["intensityZone"]> } {
  if (exercise.category === "cardio" || focus === "endurance") {
    return { rir: 4, rpe: 6, zone: "easy" };
  }

  if (focus === "recovery") {
    return { rir: 4, rpe: 5, zone: "recovery" };
  }

  if (focus === "prehab") {
    return { rir: 3, rpe: 7, zone: "easy" };
  }

  if (focus === "strength") {
    return { rir: 2, rpe: 8, zone: exercise.mainLift ? "moderate" : "easy" };
  }

  return { rir: 2, rpe: 8, zone: "moderate" };
}

export function createManualExerciseEntry(exercise: Exercise, blockId: TrainingBlockId, idPrefix = "manual"): ExerciseEntry {
  const trainingFocus = getManualTrainingFocus(exercise, blockId);
  const targetRepRange = getManualTargetRepRange(exercise, trainingFocus);
  const effort = getManualEffort(exercise, trainingFocus);
  const rest = suggestRestRecommendation(exercise, "working", trainingFocus);

  // The default tool decides how the load is logged (dumbbells per hand, 2026-11-25).
  const toolMode = gripLoadMode(exercise, defaultGrip(exercise));
  return {
    id: draftId(`${idPrefix}-${exercise.id}`),
    exerciseId: exercise.id,
    ...(toolMode === "perHand" ? { loadMode: "perHand" as const } : {}),
    plannedSets: getManualSetCount(exercise, trainingFocus),
    cardioTarget: exercise.category === "cardio" ? { durationMin: Math.ceil((targetRepRange[0] + targetRepRange[1]) / 2), intensity: effort.rpe >= 8 ? "hard" : effort.rpe >= 6 ? "moderate" : "easy" } : undefined,
    targetRepRange,
    sets: [],
    targetRir: effort.rir,
    targetRpe: effort.rpe,
    intensityZone: effort.zone,
    musclePriority: exercise.mainLift ? "anchor" : "maintenance",
    whyIncluded: "Manually added to the session. Keep it useful and stop before it steals recovery from the main work.",
    progressionRule: exercise.category === "cardio" || exercise.category === "recovery" ? "Log effort and duration. Keep it honest, not maximal." : "Use the target reps and RIR today; next time can adapt from what you log.",
    alternativeExerciseIds: exercise.substitutions.slice(0, 4),
    trainingFocus,
    restReason: rest.reason,
    notes: `Manual add: ${focusLabel(trainingFocus)}.`
  };
}

function getPlannedSetCount(exercise: Exercise, option: AdaptivePlanOption, protectedHit: boolean, timeBudgetMin: number, focus: TrainingFocus, trainingContext?: TrainingContext, anchorLift = false) {
  if (option.id === "recovery") {
    return exercise.category === "cardio" ? 1 : 2;
  }

  const normalMainLift = anchorLift && exercise.mainLift && focus === "strength" && option.id === "planned" && !protectedHit && !trainingContext?.returnRamp.active;
  const base = normalMainLift ? (timeBudgetMin >= 50 ? 4 : 3) : focus === "prehab" ? 2 : exercise.mainLift ? 3 : 2;
  const timeReduction = timeBudgetMin <= 35 && !normalMainLift ? 1 : 0;
  const contextReduction = trainingContext?.returnRamp.active ? 1 : 0;
  const optionReduction = option.id === "addon" ? 2 : (option.id === "easier" && !exercise.mainLift) || protectedHit ? 1 : 0;
  const weeklyGapBonus = !exercise.mainLift && option.id === "planned" && !protectedHit && timeBudgetMin >= 60 ? 1 : 0;
  const reduced = base + weeklyGapBonus - Math.max(timeReduction, optionReduction);
  const minimum = normalMainLift ? 3 : 2;
  return clamp(reduced - contextReduction, minimum, normalMainLift ? 4 : 3);
}

/**
 * Load jump after an easy-rated set, by what the set is for: strength moves the most, hypertrophy moderately,
 * explosive/endurance a single step at most, and prehab/recovery never (they stay light on purpose).
 * Today's readiness/soreness load ceiling is applied afterwards by the caller.
 */
/**
 * Load step after a set that felt easier than aimed (2026-12-03). Strength: Breezy +12.5%, Comfy +7.5%, Just right
 * +2.5%; muscle-building: +7.5% / +5% / +2.5%. `reserveAboveAim`: reps left beyond the aim; each one beyond 3 adds 2.5%.
 * Scaled by the user's feedback (bias) and bigger while the load is still being found; capped at 30%.
 */
function getFeedbackLoadStep(exercise: Exercise, focus: TrainingFocus | undefined, setType: SetEntry["type"], difficulty: number, weightKg: number, reserveAboveAim: number, stepScale = 1, exploring = false) {
  const unit = getPracticalLoadStep(exercise, weightKg);
  const easy = difficulty === 1;
  const extraReserve = Math.max(0, reserveAboveAim - 3);
  if (setType === "prehab" || focus === "prehab" || focus === "recovery") {
    return { increaseKg: 0, reason: "Prehab work stays light on purpose. Keep the load and make every rep smooth." };
  }
  if (focus === "explosive" || focus === "endurance") {
    const describe = (kg: number) => focus === "explosive" ? `Easy and fast: add ${kg} kg, keep every rep crisp.` : `Easy: add ${kg} kg and keep the pace steady.`;
    return easy
      ? { increaseKg: unit, reason: describe(unit), describe }
      : { increaseKg: 0, reason: "Hold the load; this block is about speed and quality, not grinding heavier." };
  }
  const strength = focus === "strength" || (!focus && exercise.mainLift);
  // Feedback scales the jump (bias -3..3 -> x0.4..x1.6), and an unknown load ("exploring") roughly doubles it so
  // the right weight is found in a set or two. Minimum steps and safety limits still apply.
  const base = strength ? (easy ? 0.125 : difficulty === 2 ? 0.075 : 0.025) : (easy ? 0.075 : difficulty === 2 ? 0.05 : 0.025);
  const percent = Math.min(0.3, base * stepScale * (exploring ? 2.2 : 1));
  const minimumSteps = strength ? (easy ? 2 : 1) : 1;
  const steps = Math.max(minimumSteps, Math.round((weightKg * (percent + extraReserve * 0.025)) / unit));
  const increaseKg = steps * unit;
  const describe = (kg: number) => strength
    ? easy ? `Way too easy for max strength. Go up ${kg} kg.` : difficulty === 2 ? `Easier than planned for strength work. Add ${kg} kg.` : `A touch easier than planned. Add ${kg} kg.`
    : easy ? `Way too easy for a muscle-building set. Add ${kg} kg.` : `Easier than planned. Add ${kg} kg and keep the same rep target.`;
  return { increaseKg, reason: describe(increaseKg), describe };
}

function getLoadIncrement(exercise: Exercise) {
  if (!exercise.mainLift) {
    return 1;
  }

  return exercise.movementPattern === "squat" || exercise.movementPattern === "hinge" ? 2.5 : 2.5;
}

function shouldCapLoadForTodaysFocus(repRange: [number, number], option: AdaptivePlanOption, focus: TrainingFocus, summary: ExercisePerformanceSummary) {
  if (option.id === "easier" || option.id === "addon" || option.id === "recovery") {
    return true;
  }

  if (focus === "hypertrophy" || focus === "endurance" || focus === "prehab" || focus === "recovery") {
    return true;
  }

  return typeof summary.lastReps === "number" && repRange[1] >= summary.lastReps + 3;
}

function getContextTrend(trainingContext: TrainingContext | undefined, exerciseId: string) {
  return trainingContext?.performance.mainLiftTrends.find((trend) => trend.exerciseId === exerciseId);
}

/**
 * Next-session jump as a share of the last load, from how the top set felt (its rating, or the reserve it left):
 * easy sets jump a lot, on-target sets a little, hard strength sets with every rep made hold or nudge (2026-12-03).
 * Reps below the range always hold. Multiplied later by the learned rate.
 */
export function progressionStep(summary: ExercisePerformanceSummary, repRange: [number, number], focus: TrainingFocus) {
  if (!summary.lastReps || summary.lastReps < repRange[0] || summary.hadPain) return 0;
  const rating = summary.lastDifficulty ?? (summary.lastRir === undefined ? 3 : summary.lastRir >= 4 ? 1 : summary.lastRir >= 3 ? 2 : summary.lastRir >= 2 ? 3 : summary.lastRir >= 1 ? 4 : 5);
  const reachedTop = summary.lastReps >= repRange[1];
  const strength = focus === "strength";
  if (rating <= 1) return strength ? 0.1 : 0.075;
  if (rating === 2) return strength ? 0.075 : 0.05;
  if (!reachedTop) return 0;
  if (rating === 3) return strength ? 0.05 : 0.025;
  if (rating === 4) return 0.025;
  // Brutal with every rep at the top of the range: on target for strength and hypertrophy; a small nudge.
  return focus === "strength" || focus === "hypertrophy" ? 0.025 : 0;
}

function recommendNextWeight(exercise: Exercise, repRange: [number, number], option: AdaptivePlanOption, readiness: ReadinessCheckIn, summary: ExercisePerformanceSummary, focus: TrainingFocus, targetRir: number, intensityZone: NonNullable<ExerciseEntry["intensityZone"]>, trainingContext?: TrainingContext, learnedRate = 1) {
  if (!summary.lastWeightKg || exercise.category === "cardio" || exercise.category === "recovery" || exercise.equipment.includes("bodyweight")) {
    return {
      recommendedWeightKg: undefined,
      weightReason: summary.trend === "new" ? "No logged load yet. Start with a working set that feels like the target RIR, then save it for next time." : "Use bodyweight, time, or the machine setting that fits the target effort."
    };
  }

  let next = summary.lastWeightKg;
  let weightReason = `Repeat the last useful load (${summary.lastWeightKg} kg) and aim for cleaner reps.`;
  const contextTrend = getContextTrend(trainingContext, exercise.id);
  const contextualCeiling = getContextualLoadCeiling({ exercise, reference: summary.reference, targetRepRange: repRange, targetRir, intensityZone, readiness, trainingFocus: focus });
  // Going up only waits for what the user told us (poor sleep, low energy, very sore, pain), not inferred caution.
  const safeToTranslateUp = !readiness.pain && !summary.hadPain && !trainingContext?.returnRamp.active &&
    option.id === "planned" && !summary.missedTarget && summary.trend !== "down" && contextTrend?.trend !== "falling" &&
    (readiness.energy ?? 3) > 2 && readiness.sleepQuality > 2 && readiness.soreness < 4 &&
    contextualCeiling.soreness.multiplier >= 0.97;
  const sourceRange = summary.reference?.sample.prescription.targetRepRange;
  const contextDiffers = summary.referenceMatch !== "exact" || sourceRange?.[0] !== repRange[0] || sourceRange?.[1] !== repRange[1];
  if (contextDiffers && contextualCeiling.maxWeightKg !== undefined) {
    next = safeToTranslateUp ? contextualCeiling.maxWeightKg : Math.min(next, contextualCeiling.maxWeightKg);
    weightReason = "Translated your logged reps and effort to today's rep range and reserve target. Confirm the estimate with easy warmups.";
  }

  if (readiness.pain || summary.hadPain) {
    next *= 0.9;
    weightReason = "Pain was flagged recently, so reduce load about 10% and stop if symptoms return.";
  } else if (trainingContext?.returnRamp.active) {
    next *= trainingContext.returnRamp.loadMultiplier;
    weightReason = trainingContext.returnRamp.level === "strong"
      ? "Re-entry after 10+ days: use about 85% of the last working load and leave at least 3 reps in reserve."
      : "Re-entry week: use about 90% of the last working load and leave at least 3 reps in reserve.";
  } else if (option.id === "easier" || option.id === "addon") {
    next *= 0.95;
    weightReason = option.id === "addon" ? "Short add-on: about 95% of the last working load." : "A bit easier today: about 95% of the last working load.";
  } else if (summary.trend === "down" || contextTrend?.trend === "falling") {
    next *= 0.95;
    weightReason = "You chose to go a bit lighter on this lift today: about 95% of the last working load.";
  } else if (summary.missedTarget) {
    weightReason = `Reps came up short last time, so repeat ${summary.lastWeightKg} kg and own every rep before adding weight.`;
  } else if (summary.returning) {
    weightReason = `Back after your break: building up to your earlier ${summary.returning.preBreakKg} kg × ${summary.returning.preBreakReps}${summary.returning.share < 1 ? ` (about ${Math.round(summary.returning.share * 100)}% today)` : ""}.`;
  } else if ((summary.referenceMatch === "exact" || summary.referenceMatch === "focus") && summary.lastReps && progressionStep(summary, repRange, focus) > 0) {
    // Percent jumps from how the last session felt (2026-12-03), at least one plate step.
    // Scaled by what the coach has learned about this user's jumps on this lift (0.5-2.5), at most +25%.
    const step = Math.min(0.25, progressionStep(summary, repRange, focus) * learnedRate);
    next = Math.max(next * (1 + step), next + getLoadIncrement(exercise));
    weightReason = step >= 0.075
      ? `Last time looked easy for you, so a real jump to ${roundLoad(next) ?? next} kg.`
      : `Last time you hit the target, so go up to ${roundLoad(next) ?? next} kg.`;
  } else if (summary.trend === "progressing") {
    weightReason = "Trend is moving up. Repeat the load and try to add one rep before adding weight.";
  }

  if (contextualCeiling.soreness.blocked) {
    return { recommendedWeightKg: undefined, weightReason: contextualCeiling.soreness.reason ?? "This movement is not loaded while the involved muscles are very sore." };
  }
  if (contextualCeiling.maxWeightKg && (shouldCapLoadForTodaysFocus(repRange, option, focus, summary) || contextualCeiling.soreness.multiplier < 1 || summary.referenceMatch !== "exact")) {
    const capped = Math.min(next, contextualCeiling.maxWeightKg);
    if (capped < next * 0.985) {
      next = capped;
      weightReason =
        contextualCeiling.soreness.reason
          ? `${contextualCeiling.soreness.reason} The suggestion also matches today's reps and effort.`
          : focus === "hypertrophy"
          ? "Higher-rep hypertrophy work uses a lower estimate than your recent strength load; hit the target reps cleanly before adding weight."
          : "Today's lower-fatigue target uses a reduced load estimate from your recent performance.";
    }
  }

  return {
    recommendedWeightKg: contextualCeiling.maxWeightKg === undefined ? roundLoad(next) : Math.floor(Math.min(next, contextualCeiling.maxWeightKg) / (next >= 20 ? 2.5 : 1)) * (next >= 20 ? 2.5 : 1) || undefined,
    weightReason
  };
}

function getProgressionRule(summary: ExercisePerformanceSummary, option: AdaptivePlanOption, trainingContext?: TrainingContext, exerciseId?: string) {
  if (option.id === "recovery") {
    return "Keep this easy. The win is leaving fresher than you started.";
  }

  if (trainingContext?.returnRamp.active) {
    return "Re-entry rule: cap load, leave 3+ RIR, and stop while reps are still crisp.";
  }

  if (summary.trend === "new") {
    return "First logged exposure: pick a conservative load and save clean set data.";
  }

  if (summary.trend === "pain") {
    return "Pain beats progression today. Reduce load, shorten range, or swap the movement.";
  }

  if (summary.missedTarget || summary.trend === "down" || (exerciseId && getContextTrend(trainingContext, exerciseId)?.trend === "falling")) {
    return "Do not chase a PR. Hold or trim load until the target reps return.";
  }

  if (summary.trend === "progressing") {
    return "Progress by one rep first; add load only after the top of the range is clean.";
  }

  return "Repeat the last load and build quality reps with the target RIR.";
}

function rankExercise(exercise: Exercise, input: BuildPersonalizedWorkoutDraftInput, gapSet: Set<MuscleGroup>, protectedSet: Set<MuscleGroup>) {
  let score = 0;
  const easy = input.option.id === "easier" || input.readiness.pain;
  const block = getBlock(input.blockId);
  const summary = getRecentExerciseSummary(exercise.id, input.workouts);
  const sameDayContext = getSameDayTrainingContext(input.workouts, input.now);
  const hasSameDayTraining = sameDayContext.completedCount > 0;
  const recentProtectedSet = getRecentProtectedSet(input.recentMuscleRecovery, input.trainingContext);
  const recentCautionSet = getRecentCautionSet(input.recentMuscleRecovery);
  const recentlyTrainedSet = new Set(input.recentMuscleRecovery?.trainedMuscles72h ?? []);
  const recentProtectedPrimaryHits = exercise.primaryMuscles.filter((muscle) => recentProtectedSet.has(muscle)).length;
  const recentCautionPrimaryHits = exercise.primaryMuscles.filter((muscle) => recentCautionSet.has(muscle)).length;
  const recentTrainedPrimaryHits = exercise.primaryMuscles.filter((muscle) => recentlyTrainedSet.has(muscle)).length;

  if (!optionAllowsExercise(input.option, exercise, easy)) {
    score -= 100;
  }

  if (!contextAllowsExercise(input.trainingContext, exercise)) {
    score -= 100;
  }

  for (const muscle of exercise.primaryMuscles) {
    if (gapSet.has(muscle)) {
      score += 12;
    }

    if (protectedSet.has(muscle)) {
      score -= 24;
    }

    if (recentProtectedSet.has(muscle)) {
      score -= exercise.mainLift || exercise.riskLevel === "high" ? 34 : 26;
    } else if (recentCautionSet.has(muscle)) {
      score -= exercise.mainLift ? 14 : 8;
    } else if (recentlyTrainedSet.has(muscle)) {
      score -= 5;
    }
  }

  for (const muscle of exercise.secondaryMuscles) {
    if (gapSet.has(muscle)) {
      score += 4;
    }

    if (protectedSet.has(muscle)) {
      score -= 8;
    }

    if (recentProtectedSet.has(muscle)) {
      score -= 12;
    } else if (recentCautionSet.has(muscle)) {
      score -= 4;
    } else if (recentlyTrainedSet.has(muscle)) {
      score -= 2;
    }
  }

  if (recentProtectedPrimaryHits > 0 && (exercise.mainLift || exercise.riskLevel === "high")) {
    score -= 26;
  }

  if (recentCautionPrimaryHits > 0 && exercise.mainLift) {
    score -= 8;
  }

  if (recentTrainedPrimaryHits > 0 && exercise.mainLift) {
    score -= 5;
  }

  if (exercise.mainLift) {
    score += block.emphasis.strength >= 50 ? 7 : 3;
  }

  if (exercise.goals.includes("hypertrophy")) {
    score += Math.round(block.emphasis.hypertrophy / 20);
  }

  if (exercise.goals.includes("prehab")) {
    score += 3;
  }

  if (summary.trend !== "new") {
    score += exercise.mainLift ? 12 : 6;
  }

  if (!exercise.mainLift) {
    const recentSessions = input.workouts.filter((session) => session.completed)
      .sort((a, b) => (b.completedAt ?? b.date).localeCompare(a.completedAt ?? a.date)).slice(0, 3);
    const exposures = recentSessions.filter((session) => session.exercises.some((entry) =>
      entry.exerciseId === exercise.id && !entry.skipped && entry.sets.some((set) => countsTowardPerformance(set) || (set.type === "prehab" && set.reps > 0 && !set.pain))
    )).length;
    score -= Math.min(9, exposures * 3);
  }
  const goalAligned = input.profile.primaryGoals.some((goal) =>
    (goal === "strength" && exercise.goals.includes("strength")) ||
    (goal === "hypertrophy" && exercise.goals.includes("hypertrophy")) ||
    (goal === "health" && exercise.goals.includes("prehab")) ||
    (goal === "conditioning" && exercise.goals.includes("endurance"))
  );
  if (goalAligned) score += 2;

  if (summary.trend === "progressing") {
    score += 3;
  }

  if (summary.trend === "pain" || input.readiness.pain) {
    score -= exercise.riskLevel === "high" ? 18 : exercise.riskLevel === "medium" ? 7 : 0;
  }

  if (easy && (exercise.riskLevel === "high" || exercise.difficulty === "technical")) {
    score -= 8;
  }

  if (hasSameDayTraining) {
    if (sameDayContext.exerciseIds.has(exercise.id)) {
      score -= input.option.id === "planned" ? 35 : 80;
    }

    const primarySameDaySets = exercise.primaryMuscles.reduce((total, muscle) => total + (sameDayContext.muscleHardSets.get(muscle) ?? 0), 0);
    const secondarySameDaySets = exercise.secondaryMuscles.reduce((total, muscle) => total + (sameDayContext.muscleHardSets.get(muscle) ?? 0), 0);
    const patternSameDaySets = sameDayContext.movementHardSets.get(exercise.movementPattern) ?? 0;
    score -= primarySameDaySets * (input.option.id === "planned" ? 4 : 9);
    score -= secondarySameDaySets * (input.option.id === "planned" ? 1 : 3);
    score -= patternSameDaySets * (input.option.id === "planned" ? 2 : 6);

    if (input.option.id === "addon") {
      if (exercise.movementPattern === "carry") {
        score += 22;
      } else if (addOnPatterns.has(exercise.movementPattern)) {
        score += 12;
      }

      if (exercise.mainLift || exercise.riskLevel === "high") {
        score -= 24;
      }
    }
  }

  return score + exercisePreferenceScore(input.profile, exercise.id);
}

/** Exercises allowed today (place, preferences, option, context), best first. Shared by the coach's own pick and the
 * AI's compact candidate list. */
function rankCandidateExercises(input: BuildPersonalizedWorkoutDraftInput, gapSet: Set<MuscleGroup>, protectedSet: Set<MuscleGroup>) {
  return exercises
    .filter((exercise) => !exercise.legacyOnly && (!exercise.circuitOnly || input.profile.trainingLocation === "kettlebells") && locationAllowsExercise(input.profile.trainingLocation, exercise) && exercise.category !== "cardio" && exercise.category !== "recovery" && exercise.category !== "mobility" && input.profile.exercisePreferences?.[exercise.id] !== "avoid")
    .filter((exercise) => optionAllowsExercise(input.option, exercise, input.option.id === "easier" || input.readiness.pain))
    .filter((exercise) => contextAllowsExercise(input.trainingContext, exercise))
    .map((exercise) => ({ exercise, score: rankExercise(exercise, input, gapSet, protectedSet) - limitationPenalty(input.profile.limitationAreas, exercise) }))
    .filter((candidate) => candidate.score > -20)
    .sort((a, b) => b.score - a.score || Number(b.exercise.mainLift) - Number(a.exercise.mainLift) || a.exercise.name.localeCompare(b.exercise.name));
}

/**
 * The AI's choices in the compact plan format (2026-12-03): the best-ranked exercises allowed today plus the coach's
 * own picks, each dosed by the rules for every focus the AI may give it. Protected muscles never get a main or
 * high-risk lift, matching the coach's own pick.
 */
export function buildCompactCandidates(input: BuildPersonalizedWorkoutDraftInput, deterministicDraft?: WorkoutSession, limit = 40): CompactPlanCandidate[] {
  const gapMuscles = getGapMuscles(input.muscleScores, input.recentMuscleRecovery, input.trainingContext);
  const protectedMuscles = getProtectedMuscles(input.muscleScores, input.recentMuscleRecovery, input.trainingContext);
  const gapSet = new Set(gapMuscles);
  const protectedSet = new Set(protectedMuscles);
  const safe = (exercise: Exercise) => {
    const protectedPrimaryHits = exercise.primaryMuscles.filter((muscle) => protectedSet.has(muscle)).length;
    if (protectedPrimaryHits > 0 && (exercise.mainLift || exercise.riskLevel === "high")) return false;
    return protectedPrimaryHits < 2 || exercise.goals.includes("prehab") || exercise.goals.includes("recovery");
  };
  const ranked = rankCandidateExercises(input, gapSet, protectedSet).map((candidate) => candidate.exercise).filter(safe).slice(0, limit);
  const own = (deterministicDraft?.exercises ?? []).map((entry) => getExercise(entry.exerciseId)).filter((exercise): exercise is Exercise => Boolean(exercise));
  // Pain, recovery and lighter days: gentle recovery and mobility work is offered too (only it passes on pain days).
  const gentleDay = input.readiness.pain || input.option.id === "recovery" || input.option.id === "easier" || Boolean(input.trainingContext?.pain.globalPain || input.trainingContext?.pain.localizedPain);
  const gentle = gentleDay
    ? exercises.filter((exercise) => !exercise.legacyOnly && (exercise.category === "recovery" || exercise.category === "mobility") && locationAllowsExercise(input.profile.trainingLocation, exercise) && input.profile.exercisePreferences?.[exercise.id] !== "avoid").slice(0, 8)
    : [];
  // Local pain: light, low-risk prehab for the painful area is offered too (the checks keep it at RPE 7, two sets).
  const painPrehab = input.trainingContext?.pain.localizedPain
    ? exercises.filter((exercise) => !exercise.legacyOnly && exercise.goals.includes("prehab") && exercise.riskLevel === "low" && exercise.primaryMuscles.some((muscle) => protectedSet.has(muscle)) && locationAllowsExercise(input.profile.trainingLocation, exercise) && input.profile.exercisePreferences?.[exercise.id] !== "avoid").slice(0, 4)
    : [];
  gentle.push(...painPrehab);
  // ...and easy cardio (walk, easy crosstrainer, easy run) that today's pain or recovery limits allow.
  const easyCardio = gentleDay
    ? ["walk", "crosstrainer-easy", "easy-run"].map((id) => getExercise(id)).filter((exercise): exercise is Exercise => Boolean(exercise && locationAllowsExercise(input.profile.trainingLocation, exercise) && contextAllowsExercise(input.trainingContext, exercise) && input.profile.exercisePreferences?.[exercise.id] !== "avoid"))
    : [];
  const easyCardioMinutes = Math.max(15, Math.min(30, getTimeBudget(input) - 10));
  const pool = [...own, ...ranked, ...gentle, ...easyCardio].filter((exercise, index, list) => list.findIndex((item) => item.id === exercise.id) === index);
  return pool.map((exercise) => {
    const ownEntry = deterministicDraft?.exercises.find((entry) => entry.exerciseId === exercise.id);
    // Cardio keeps the coach's own entry only (its dose is time, not sets and reps).
    const focuses = exercise.category !== "cardio" ? allowedFocusForToday(input, exercise) : [];
    const doses: CompactPlanCandidate["doses"] = {};
    const anchorSets: NonNullable<CompactPlanCandidate["anchorSets"]> = {};
    for (const focus of focuses) {
      doses[focus] = prescribeEntryForToday(input, exercise, 1, gapSet, protectedSet, { focus });
      if (exercise.mainLift) anchorSets[focus] = prescribeEntryForToday(input, exercise, 0, gapSet, protectedSet, { focus }).plannedSets;
    }
    if (exercise.category === "cardio" && !ownEntry && easyCardio.includes(exercise)) {
      doses.endurance = { id: draftId(`cardio-${exercise.id}`), exerciseId: exercise.id, plannedSets: 1, sets: [], targetRepRange: [easyCardioMinutes, easyCardioMinutes], cardioTarget: { durationMin: easyCardioMinutes, intensity: "easy" }, intensityZone: "easy", targetRpe: 4, trainingFocus: "endurance", restSeconds: 0, whyIncluded: "Easy, conversational cardio that today's limits allow." };
    }
    // The coach's own entry is kept exactly as planned for its focus (cardio, mobility, time fitting and all).
    if (ownEntry?.trainingFocus) {
      doses[ownEntry.trainingFocus] = { ...ownEntry, sets: [] };
      if (deterministicDraft?.exercises[0]?.exerciseId === exercise.id) anchorSets[ownEntry.trainingFocus] = ownEntry.plannedSets;
    }
    const rulesFocus = ownEntry?.trainingFocus ?? focuses[0] ?? (Object.keys(doses)[0] as TrainingFocus | undefined);
    return { exerciseId: exercise.id, rulesFocus, doses, ...(Object.keys(anchorSets).length ? { anchorSets } : {}), canAddSet: !doses[rulesFocus]?.whyReduced };
  }).filter((candidate) => Boolean(candidate.rulesFocus && candidate.doses[candidate.rulesFocus]));
}

function pickPersonalizedExercises(input: BuildPersonalizedWorkoutDraftInput) {
  const gapMuscles = getGapMuscles(input.muscleScores, input.recentMuscleRecovery, input.trainingContext);
  const protectedMuscles = getProtectedMuscles(input.muscleScores, input.recentMuscleRecovery, input.trainingContext);
  const gapSet = new Set(gapMuscles);
  const protectedSet = new Set(protectedMuscles);
  const lowerProtected = ["quads", "hamstrings", "glutes", "lowerBack"].some((muscle) => protectedSet.has(muscle as MuscleGroup));
  const timeBudgetMin = getTimeBudget(input);
  const maxExercises = getDraftExerciseLimit(input.option, timeBudgetMin);
  const selected: Exercise[] = [];
  const usedPatterns = new Map<string, number>();
  const candidates = rankCandidateExercises(input, gapSet, protectedSet);
  const requiredPatterns: ("push" | "pull" | "lower")[] =
    input.option.id === "addon"
      ? []
      : input.option.sessionType.includes("upper")
        ? ["push", "pull"]
        : input.option.sessionType.includes("lower")
          ? ["lower"]
          : lowerProtected ? ["push", "pull"] : ["lower", "push", "pull"];

  const canAdd = (exercise: Exercise) => {
    if (selected.some((item) => item.id === exercise.id)) {
      return false;
    }

    if (!contextAllowsExercise(input.trainingContext, exercise)) {
      return false;
    }

    const protectedPrimaryHits = exercise.primaryMuscles.filter((muscle) => protectedSet.has(muscle)).length;
    if (protectedPrimaryHits > 0 && (exercise.mainLift || exercise.riskLevel === "high")) {
      return false;
    }

    if (protectedPrimaryHits >= 2 && !exercise.goals.includes("prehab") && !exercise.goals.includes("recovery")) {
      return false;
    }

    if (input.option.sessionType === "full body" && selected.length >= requiredPatterns.length && exercise.mainLift && strengthPatterns.has(exercise.movementPattern)) {
      return false;
    }

    const isLowerMainLift = exercise.mainLift && (exercise.movementPattern === "squat" || exercise.movementPattern === "hinge" || exercise.movementPattern === "singleLeg");
    const lowerMainAlreadySelected = selected.some((item) => item.mainLift && (item.movementPattern === "squat" || item.movementPattern === "hinge" || item.movementPattern === "singleLeg"));
    if (!input.option.sessionType.includes("lower") && isLowerMainLift && lowerMainAlreadySelected) {
      return false;
    }

    const count = usedPatterns.get(exercise.movementPattern) ?? 0;
    if (count >= 2 && (strengthPatterns.has(exercise.movementPattern) || exercise.movementPattern === "armIsolation" || exercise.movementPattern === "shoulderIsolation")) {
      return false;
    }

    if (count >= 1 && strengthPatterns.has(exercise.movementPattern) && selected.length < 3) {
      return false;
    }

    return true;
  };

  const addExercise = (exercise: Exercise) => {
    if (!canAdd(exercise) || selected.length >= maxExercises) {
      return false;
    }

    selected.push(exercise);
    usedPatterns.set(exercise.movementPattern, (usedPatterns.get(exercise.movementPattern) ?? 0) + 1);
    return true;
  };

  const dynamicFillScore = (exercise: Exercise, baseScore: number) => {
    const coveredMuscles = new Set(selected.flatMap((item) => [...item.primaryMuscles, ...item.secondaryMuscles]));
    const uncoveredPrimaryGaps = exercise.primaryMuscles.filter((muscle) => gapSet.has(muscle) && !coveredMuscles.has(muscle)).length;
    const uncoveredSecondaryGaps = exercise.secondaryMuscles.filter((muscle) => gapSet.has(muscle) && !coveredMuscles.has(muscle)).length;
    const alreadyCoveredPrimary = exercise.primaryMuscles.filter((muscle) => coveredMuscles.has(muscle)).length;
    const samePatternCount = usedPatterns.get(exercise.movementPattern) ?? 0;
    return baseScore + uncoveredPrimaryGaps * 12 + uncoveredSecondaryGaps * 4 - alreadyCoveredPrimary * 5 - samePatternCount * 6;
  };

  for (const pattern of requiredPatterns) {
    const match = candidates.find((candidate) => patternIsCompatible(pattern, candidate.exercise) && canAdd(candidate.exercise));
    if (match) {
      addExercise(match.exercise);
    }
  }

  while (selected.length < maxExercises) {
    const ranked = candidates
      .filter((candidate) => canAdd(candidate.exercise))
      .sort((a, b) => dynamicFillScore(b.exercise, b.score) - dynamicFillScore(a.exercise, a.score));
    let next = ranked[0];
    const seed = `${(input.now ?? new Date()).toLocaleDateString("en-CA")}:${input.option.id}`;
    if (next && !next.exercise.mainLift && isExplorationSlot(input.profile, seed, selected.length)) {
      const best = next;
      const alternatives = ranked.filter((candidate) => !candidate.exercise.mainLift && candidate.exercise.movementPattern === best.exercise.movementPattern && candidate.exercise.primaryMuscles.some((muscle) => best.exercise.primaryMuscles.includes(muscle)) && (!input.profile.exercisePreferences?.[candidate.exercise.id] || input.profile.exercisePreferences[candidate.exercise.id] === "neutral") && dynamicFillScore(candidate.exercise, candidate.score) >= dynamicFillScore(best.exercise, best.score) - 8);
      alternatives.sort((a, b) => input.workouts.filter((workout) => workout.exercises.some((entry) => entry.exerciseId === a.exercise.id)).length - input.workouts.filter((workout) => workout.exercises.some((entry) => entry.exerciseId === b.exercise.id)).length);
      next = alternatives[0] ?? best;
    }

    if (!next) {
      break;
    }

    addExercise(next.exercise);
  }

  if (!selected.some((exercise) => exercise.goals.includes("prehab")) && selected.length < maxExercises) {
    const prehab = candidates.find((candidate) => candidate.exercise.goals.includes("prehab") && canAdd(candidate.exercise));
    if (prehab) {
      addExercise(prehab.exercise);
    }
  }

  return {
    exercises: selected,
    gapMuscles,
    protectedMuscles
  };
}

function isLowInterferenceExercise(exercise: Exercise) {
  return !exercise.mainLift && (lowInterferencePatterns.has(exercise.movementPattern) || exercise.goals.includes("prehab"));
}

function exercisesSharePrimaryMuscle(a: Exercise, b: Exercise) {
  return a.primaryMuscles.some((muscle) => b.primaryMuscles.includes(muscle));
}

function canSupersetEntries(a: ExerciseEntry, aExercise: Exercise, b: ExerciseEntry, bExercise: Exercise) {
  if (!aExercise.suitableForSupersets || !bExercise.suitableForSupersets) {
    return false;
  }

  if (a.musclePriority === "protected" || b.musclePriority === "protected") {
    return false;
  }

  if (aExercise.mainLift && bExercise.mainLift) {
    return false;
  }

  if (aExercise.mainLift || bExercise.mainLift) {
    const main = aExercise.mainLift ? aExercise : bExercise;
    if ((main.movementPattern === "squat" || main.movementPattern === "hinge") && (a.intensityZone === "heavy" || b.intensityZone === "heavy")) {
      return false;
    }
    return isLowInterferenceExercise(aExercise.mainLift ? bExercise : aExercise);
  }

  if (exercisesSharePrimaryMuscle(aExercise, bExercise)) {
    return false;
  }

  return aExercise.movementPattern !== bExercise.movementPattern;
}

function shouldUseTimeSavingSuperset(input: BuildPersonalizedWorkoutDraftInput, timeBudgetMin: number) {
  const requested = input.readiness.timeAvailableMin;
  if (!requested || requested >= 60) {
    return false;
  }

  return requested <= 50 || input.option.estimatedDurationMin - requested >= 10 || timeBudgetMin <= 50;
}

function getPairedRest(entries: ExerciseEntry[], exerciseMap: Map<string, Exercise>) {
  const rests = entries
    .map((entry) => {
      const exercise = exerciseMap.get(entry.exerciseId);
      return exercise ? suggestRestRecommendation(exercise, "working", entry.trainingFocus, true) : undefined;
    })
    .filter((item): item is RestRecommendation => Boolean(item));
  const hardest = rests.sort((a, b) => b.seconds - a.seconds)[0];
  return hardest ?? { seconds: 90, reason: "Paired work: short-moderate rest keeps the session moving without rushing the hard set." };
}

function applyModerateSupersets(entries: ExerciseEntry[], exerciseMap: Map<string, Exercise>, input: BuildPersonalizedWorkoutDraftInput, timeBudgetMin: number) {
  const straightSetEstimate = estimateWorkoutDuration({ sessionType: input.option.sessionType, exercises: entries });
  if (!shouldUseTimeSavingSuperset(input, timeBudgetMin) || straightSetEstimate <= timeBudgetMin || entries.length < 3) {
    return entries;
  }

  const candidates = entries
    .map((entry, index) => ({ entry, exercise: exerciseMap.get(entry.exerciseId), index }))
    .filter((item): item is { entry: ExerciseEntry; exercise: Exercise; index: number } => Boolean(item.exercise));
  const maxPairs = 1;
  const pairedIndexes = new Set<number>();
  const pairs: { a: number; b: number; reason: string }[] = [];

  for (let i = 0; i < candidates.length && pairs.length < maxPairs; i += 1) {
    if (pairedIndexes.has(candidates[i].index)) {
      continue;
    }

    for (let j = i + 1; j < candidates.length; j += 1) {
      const first = candidates[i];
      const second = candidates[j];
      if (pairedIndexes.has(second.index) || !canSupersetEntries(first.entry, first.exercise, second.entry, second.exercise)) {
        continue;
      }

      const mainLiftPair = first.exercise.mainLift || second.exercise.mainLift;
      pairs.push({
        a: first.index,
        b: second.index,
        reason: mainLiftPair ? "Time saver: low-interference work between main lift sets." : "Time saver: compatible accessories paired without chasing fatigue."
      });
      pairedIndexes.add(first.index);
      pairedIndexes.add(second.index);
      break;
    }
  }

  if (pairs.length === 0) {
    return entries;
  }

  return entries.map((entry, index): ExerciseEntry => {
    const pair = pairs.find((item) => item.a === index || item.b === index);
    if (!pair) {
      return entry;
    }

    const groupId = `superset-${Math.min(pair.a, pair.b) + 1}-${Math.max(pair.a, pair.b) + 1}`;
    const pairedEntries = [entries[pair.a], entries[pair.b]];
    const pairedRest = getPairedRest(pairedEntries, exerciseMap);
    return {
      ...entry,
      supersetGroupId: groupId,
      supersetRole: pair.a === index ? "primary" as const : "secondary" as const,
      supersetReason: pair.reason,
      supersetRestSeconds: pairedRest.seconds,
      restReason: pairedRest.reason
    };
  });
}

function canPlanDropset(input: BuildPersonalizedWorkoutDraftInput, exercise: Exercise, entry: ExerciseEntry) {
  const readinessValue = input.readinessScore?.value ?? 70;
  return (
    input.option.id === "planned" &&
    input.option.sessionType !== "recovery" &&
    readinessValue >= 70 &&
    !input.readiness.pain &&
    !input.trainingContext?.returnRamp.active &&
    !input.trainingContext?.pain.localizedPain &&
    !exercise.mainLift &&
    exercise.suitableForDropsets &&
    exercise.riskLevel === "low" &&
    entry.plannedSets >= 2 &&
    entry.trainingFocus !== "prehab" &&
    entry.trainingFocus !== "recovery"
  );
}

function applyConservativeDropset(entries: ExerciseEntry[], exerciseMap: Map<string, Exercise>, input: BuildPersonalizedWorkoutDraftInput) {
  let used = false;
  return entries.map((entry) => {
    if (used) {
      return entry;
    }

    const exercise = exerciseMap.get(entry.exerciseId);
    if (!exercise || !canPlanDropset(input, exercise, entry)) {
      return entry;
    }

    used = true;
    const plannedSetTypes: SetEntry["type"][] = Array.from({ length: entry.plannedSets }, (_, index) => (index === entry.plannedSets - 1 ? "dropset" : "working"));
    return {
      ...entry,
      plannedSetTypes,
      notes: `${entry.notes ?? ""} Last set is a drop set: the top set at working weight, then straight into about half the weight with no rest. Skip the drop if fatigue is high.`.trim(),
      progressionRule: `${entry.progressionRule ?? "Use the target reps and RIR today."} The drop is optional; stop before form breaks rather than grinding to failure.`
    };
  });
}

function fitEntriesToTimeBudget(entries: ExerciseEntry[], sessionType: SessionType, timeBudgetMin: number) {
  let fitted = entries.map((entry) => ({ ...entry, plannedSetTypes: entry.plannedSetTypes ? [...entry.plannedSetTypes] : undefined }));
  const estimate = () => estimateWorkoutDuration({ sessionType, exercises: fitted });

  for (let index = fitted.length - 1; index >= 0 && estimate() > timeBudgetMin; index -= 1) {
    const exercise = getExercise(fitted[index].exerciseId);
    if (!exercise?.mainLift && exercise?.category !== "cardio" && fitted[index].plannedSets > 2) {
      fitted[index] = { ...fitted[index], plannedSets: fitted[index].plannedSets - 1 };
    }
  }

  for (let index = fitted.length - 1; index >= 0 && estimate() > timeBudgetMin && fitted.length > 3; index -= 1) {
    const entry = fitted[index];
    const exercise = getExercise(entry.exerciseId);
    if (!exercise?.mainLift && !entry.supersetGroupId && exercise?.category !== "cardio") {
      fitted = fitted.filter((item) => item.id !== entry.id);
    }
  }

  return fitted;
}

function buildRecoveryDraft(input: BuildPersonalizedWorkoutDraftInput): WorkoutSession {
  const sameDayContext = getSameDayTrainingContext(input.workouts, input.now);
  const recentProtectedSet = getRecentProtectedSet(input.recentMuscleRecovery, input.trainingContext);
  const preferredIds =
    sameDayContext.completedCount > 0
      ? ["crosstrainer-easy", "ankle-rocks", "thoracic-open-book", "farmer-s-walk", "pallof-press", "dead-hang", "cable-crunch", "face-pull", "band-external-rotation"]
      : ["crosstrainer-easy", "ankle-rocks", "thoracic-open-book", "face-pull", "band-external-rotation"];
  const recoveryIds = [
    ...preferredIds.filter((exerciseId) => !sameDayContext.exerciseIds.has(exerciseId)),
    ...preferredIds.filter((exerciseId) => sameDayContext.exerciseIds.has(exerciseId))
  ].filter((exerciseId) => {
    const exercise = getExercise(exerciseId);
    if (input.profile.exercisePreferences?.[exerciseId] === "avoid") return false;
    return Boolean(exercise && contextAllowsExercise(input.trainingContext, exercise) && (exercise.goals.includes("recovery") || exercise.primaryMuscles.every((muscle) => !recentProtectedSet.has(muscle))));
  }).slice(0, 4);
  const effort = applyContextEffort(getTargetEffort(input.option, input.readiness, "recovery"), input.trainingContext);
  const timeBudgetMin = getTimeBudget(input);
  const entries: ExerciseEntry[] = recoveryIds.flatMap((exerciseId) => {
    const exercise = getExercise(exerciseId);
    if (!exercise) {
      return [];
    }

    return [
      {
        id: draftId(`recovery-${exerciseId}`),
        exerciseId,
        plannedSets: exercise.category === "cardio" ? 1 : 2,
        cardioTarget: exercise.category === "cardio" ? { durationMin: exercise.suggestedRepRange[0], intensity: "easy" } : undefined,
        targetRepRange: exercise.suggestedRepRange,
        sets: [],
        targetRir: effort.rir,
        targetRpe: effort.rpe,
        intensityZone: effort.zone,
        musclePriority: "recovery",
        whyIncluded: exercise.category === "cardio" ? "Easy cardio keeps the habit alive without adding hard lower-body fatigue." : "Low-risk movement keeps shoulders and tissue tolerance ticking over.",
        whyReduced: input.trainingContext?.returnRamp.active ? "Recovery plan selected while returning after missed training." : "Recovery plan selected from readiness or pain/fatigue rules.",
        progressionRule: "Keep this easy. Stop if pain, dizziness, or unusual symptoms show up.",
        alternativeExerciseIds: exercise.substitutions.slice(0, 3),
        trainingFocus: exercise.goals.includes("prehab") ? "prehab" : "recovery",
        notes: exercise.category === "cardio" ? "Easy zone pace only." : "Keep it light and controlled."
      }
    ];
  });

  const workout: WorkoutSession = {
    id: draftId("workout"),
    date: (input.now ?? new Date()).toISOString(),
    title: input.option.title || "Recovery session",
    sessionType: "recovery",
    blockId: input.blockId,
    completed: false,
    timeBudgetMin,
    notes: "Recovery day: keep it easy and stop if pain, dizziness, or unusual symptoms show up.",
    exercises: entries
  };
  const estimatedDurationMin = estimateWorkoutDuration(workout);
  return { ...workout, durationMin: estimatedDurationMin, estimatedDurationMin };
}

/** What the AI chose for an exercise in the compact plan format: the rules dose everything else (2026-12-03). */
export interface DoseChoice {
  focus?: TrainingFocus;
  /** -1, 0 or +1 against the rules' set count; never +1 when the rules reduced the exercise. */
  setsDelta?: number;
  grip?: string;
}

function allowedFocusForEntry(input: BuildPersonalizedWorkoutDraftInput, exercise: Exercise, derived: TrainingFocus) {
  return allowedFocuses(exercise, derived, input.blockId, input.option, input.readiness, Boolean(input.trainingContext?.returnRamp.active));
}

/** Focuses the AI may pick for this exercise today (the rules' own focus first). */
export function allowedFocusForToday(input: BuildPersonalizedWorkoutDraftInput, exercise: Exercise): TrainingFocus[] {
  const derived = deriveTrainingFocus(exercise, input.blockId, input.option, input.profile.primaryGoals);
  return allowedFocusForEntry(input, exercise, derived);
}

/** The rules' set count moved by the effort intent and the AI's choice: at least 1, at most one over the rules, and
 * never above the rules when the exercise was reduced for recovery, pain or re-entry. */
function adjustedSetCount(base: number, delta: number, reduced: boolean) {
  const ceiling = reduced ? base : base + 1;
  return clamp(base + Math.max(-1, Math.min(1, delta)), 1, ceiling);
}

/**
 * Sets, reps, effort, load and rest for one exercise today: history first, then the most similar logged lift, then a
 * conservative estimate, with readiness, soreness and context limits applied. Shared by the coach's own plan and by
 * builder exercises the user hands to the coach (2026-11-24).
 */
function prescribeEntryForToday(input: BuildPersonalizedWorkoutDraftInput, catalogExercise: Exercise, index: number, gapSet: Set<MuscleGroup>, protectedSet: Set<MuscleGroup>, choice: DoseChoice = {}): ExerciseEntry {
  const timeBudgetMin = getTimeBudget(input);
  // The coach picks the grip (2026-11-25): last time's, unless another width + hands covers this week's gaps better.
  const grip = validGripFor(catalogExercise, choice.grip) ?? chooseGrip(catalogExercise, input.workouts, { gaps: gapSet, protectedMuscles: protectedSet });
  const exercise = grip ? exerciseWithGrip(catalogExercise, grip) : catalogExercise;
    const derivedFocus = deriveTrainingFocus(exercise, input.blockId, input.option, input.profile.primaryGoals);
    // An AI-chosen focus counts only when today's limits allow it (allowedFocuses); otherwise the rules' own focus.
    const trainingFocus = choice.focus && allowedFocusForEntry(input, exercise, derivedFocus).includes(choice.focus) ? choice.focus : derivedFocus;
    // Cycle first (only a deload softens), then the session's effort intent, then the safety floors.
    const baseEffort = getTargetEffort(input.option, input.readiness, trainingFocus);
    const compoundEffort = trainingFocus === "hypertrophy" && baseEffort.rir === 0 && isHeavyBarbellCompound(exercise) ? { ...baseEffort, rir: 1, rpe: 9 } : baseEffort;
    const effort = applyContextEffort(
      intentEffort(cycleEffort(compoundEffort, input.blockId, trainingFocus), input.readiness, input.option),
      input.trainingContext,
      exercise
    );
    const targetRepRange = getTargetRepRange(exercise, input.blockId, input.option, trainingFocus);
    const localizedSoreness = getSorenessLoadAdjustment(exercise, input.readiness, trainingFocus);
    const targetRir = Math.max(effort.rir, localizedSoreness.rirFloor ?? 0);
    const targetRpe = Math.min(effort.rpe, 10 - targetRir);
    // The last set goes all out when today allows it (no soreness floor, no re-entry, no lighter option).
    const lastSetRir = !localizedSoreness.rirFloor && !input.trainingContext?.returnRamp.active && !learningAppliesTo(input.trainingContext, exercise) ? lastSetReserve(exercise, trainingFocus, input.readiness, input.option) : undefined;
    const summary = getRecentExerciseSummary(exercise.id, input.workouts, {
      setType: trainingFocus === "prehab" ? "prehab" : trainingFocus === "explosive" ? "explosive" : "working",
      trainingFocus,
      intensityZone: effort.zone,
      targetRepRange,
      targetRir
    }, grip, input.now);
    const primaryGapHits = exercise.primaryMuscles.filter((muscle) => gapSet.has(muscle));
    const secondaryGapHits = exercise.secondaryMuscles.filter((muscle) => gapSet.has(muscle));
    const protectedHits = [...exercise.primaryMuscles, ...exercise.secondaryMuscles].filter((muscle) => protectedSet.has(muscle));
    const recentProtectedHits = protectedHits.filter((muscle) => input.recentMuscleRecovery?.protectedMuscles.includes(muscle));
    const priority: NonNullable<ExerciseEntry["musclePriority"]> = protectedHits.length > 0 ? "protected" : primaryGapHits.length > 0 || secondaryGapHits.length > 0 ? "gap" : index === 0 && exercise.mainLift ? "anchor" : "maintenance";
    const ownLoad = recommendNextWeight(exercise, targetRepRange, input.option, input.readiness, summary, trainingFocus, targetRir, effort.zone, input.trainingContext, learnedRateFor(progressionLearningFor(input.workouts), exercise.id));
    // No history of its own: estimate from the most similar logged lift instead of "choose by feel".
    const similar = ownLoad.recommendedWeightKg === undefined && summary.trend === "new" && !supportsAssistanceLogging(exercise) && trainingFocus !== "prehab"
      ? estimateLoadFromSimilarExercises(exercise, input.workouts, targetRepRange, targetRir)
      : undefined;
    // Nothing logged to go on at all: a conservative estimate from body weight and experience (Grok round 1).
    const estimate = ownLoad.recommendedWeightKg === undefined && !similar && summary.trend === "new" && !supportsAssistanceLogging(exercise) && trainingFocus !== "prehab"
      ? estimateStartingLoad(exercise, input.profile, { reps: Math.round((targetRepRange[0] + targetRepRange[1]) / 2), rir: targetRir, zone: effort.zone })
      : undefined;
    const load = similar
      ? { ...ownLoad, recommendedWeightKg: similar.weightKg, weightReason: similar.reason }
      : estimate ? { ...ownLoad, recommendedWeightKg: estimate.weightKg, weightReason: estimate.reason } : ownLoad;
    const contextTrend = getContextTrend(input.trainingContext, exercise.id);
    const gapText = formatMuscles([...primaryGapHits, ...secondaryGapHits]);
    const protectedText = formatMuscles(protectedHits);
    const whyIncluded =
      priority === "gap"
        ? `Coverage gap: ${gapText} need more useful work this week.`
        : priority === "anchor"
          ? "Main lift anchor chosen to keep the strength signal developing over time."
          : "Maintenance slot chosen to balance the session without chasing random fatigue.";
    let whyReduced: string | undefined;
    if (protectedHits.length) {
      whyReduced = recentProtectedHits.length
        ? `Reduced because ${formatMuscles(recentProtectedHits)} need short-term recovery from the last 72 hours.`
        : `Reduced because ${protectedText} already show high fatigue.`;
    } else if (input.trainingContext?.returnRamp.active) {
      whyReduced = "Reduced because this is a re-entry session after time away.";
    } else if (contextTrend?.trend === "falling") {
      whyReduced = "Reduced because recent performance is falling on this lift.";
    } else if (input.option.id === "easier") {
      whyReduced = "Reduced because today's readiness calls for lower fatigue.";
    }

    const rest = suggestRestRecommendation(exercise, "working", trainingFocus);
    const recentPreference = supportsAssistanceLogging(exercise) || supportsPerHandLogging(exercise) ? getRecentAssistancePreference(exercise.id, input.workouts) : undefined;
    // A tool decides how the load is logged (2026-11-25): dumbbells per hand, a cable stack or machine as one total.
    const toolMode = gripLoadMode(catalogExercise, grip);
    const loadPreference = toolMode ? { ...recentPreference, loadMode: toolMode === "perHand" ? "perHand" as const : undefined, assistanceKg: undefined } : recentPreference;
    const assistanceIncrease = loadPreference?.loadMode === "assistance"
      ? Math.max(
        effort.zone === "recovery" ? 5 : effort.zone === "easy" ? 2.5 : 0,
        localizedSoreness.multiplier <= 0.75 ? 5 : localizedSoreness.multiplier < 1 ? 2.5 : 0
      )
      : 0;

    return {
      id: draftId(`v3-${exercise.id}`),
      exerciseId: exercise.id,
      ...(grip ? { grip, coachGrip: grip } : {}),
      plannedSets: adjustedSetCount(
        getPlannedSetCount(exercise, input.option, protectedHits.length > 0, timeBudgetMin, trainingFocus, input.trainingContext, priority === "anchor"),
        intentSetDelta(input.readiness, input.option, exercise, timeBudgetMin, protectedHits.length > 0) + (choice.setsDelta ?? 0),
        Boolean(whyReduced)
      ),
      targetRepRange,
      sets: [],
      recommendedWeightKg: load.recommendedWeightKg,
      recommendedPerHandKg: loadPreference?.loadMode === "perHand"
        ? (typeof load.recommendedWeightKg === "number" ? load.recommendedWeightKg / 2 : undefined)
        : undefined,
      recommendedAssistanceKg: typeof loadPreference?.assistanceKg === "number" ? roundLoad(loadPreference.assistanceKg + assistanceIncrease) : undefined,
      loadMode: loadPreference?.loadMode,
      weightReason: load.weightReason,
      ...(similar ? { loadSource: "similar" as const, loadSourceExerciseId: similar.sourceExerciseId } : estimate ? { loadSource: "estimate" as const } : typeof ownLoad.recommendedWeightKg === "number" ? { loadSource: "history" as const } : {}),
      targetRir,
      ...(lastSetRir !== undefined && lastSetRir < targetRir && !protectedHits.length ? { lastSetTargetRir: lastSetRir } : {}),
      targetRpe,
      intensityZone: effort.zone,
      musclePriority: priority,
      whyIncluded,
      whyReduced,
      progressionRule: getProgressionRule(summary, input.option, input.trainingContext, exercise.id),
      alternativeExerciseIds: exercise.substitutions.slice(0, 4),
      trainingFocus,
      restReason: rest.reason,
      notes: [`Focus: ${focusLabel(trainingFocus)}.`, whyIncluded, whyReduced].filter(Boolean).join(" ")
    };
}

/**
 * The workout builder's "Coach sets reps & weight" (2026-11-24): the user picks the exercises, the coach prescribes
 * them for today the same way as its own plan, without trimming or replacing any of them.
 */
export function prescribeChosenExercises(input: BuildPersonalizedWorkoutDraftInput, exerciseIds: string[]): ExerciseEntry[] {
  const { gapMuscles, protectedMuscles } = pickPersonalizedExercises(input);
  const gapSet = new Set(gapMuscles);
  const protectedSet = new Set(protectedMuscles);
  return exerciseIds
    .map((id) => getExercise(id))
    .filter((exercise): exercise is Exercise => Boolean(exercise))
    .map((exercise, index) => prescribeEntryForToday(input, exercise, index, gapSet, protectedSet));
}

/**
 * Doses the AI's compact plan (2026-12-03): the AI picks the exercises, their order, focus, a set nudge and the grip;
 * sets, reps, reserve, load and rest come from the same rules as the coach's own plan.
 */
export function doseChosenExercises(input: BuildPersonalizedWorkoutDraftInput, choices: Array<DoseChoice & { exerciseId: string }>): ExerciseEntry[] {
  const { gapMuscles, protectedMuscles } = pickPersonalizedExercises(input);
  const gapSet = new Set(gapMuscles);
  const protectedSet = new Set(protectedMuscles);
  return choices.flatMap((choice, index) => {
    const exercise = getExercise(choice.exerciseId);
    return exercise ? [prescribeEntryForToday(input, exercise, index, gapSet, protectedSet, choice)] : [];
  });
}

/** The session types picked on the check-in cards (same as sessionKindsOf in adaptiveCoach.ts). */
function pickedKinds(readiness: ReadinessCheckIn): SessionKind[] {
  return (["lift", "cardio", "amrap"] as const).filter((kind) => readiness.sessionKinds?.includes(kind));
}

/** Muscles an AMRAP should stay away from: recently loaded, pain areas' neighbours via pain, and what this workout's main part works. */
function amrapAvoidMuscles(input: BuildPersonalizedWorkoutDraftInput, main?: WorkoutSession) {
  const mainMuscles = main ? main.exercises.flatMap((entry) => getExercise(entry.exerciseId)?.primaryMuscles ?? []) : [];
  return Array.from(new Set([...(input.recentMuscleRecovery?.protectedMuscles ?? []), ...(input.trainingContext?.pain.protectedMuscles ?? []), ...mainMuscles]));
}

function planAmrap(input: BuildPersonalizedWorkoutDraftInput, main?: WorkoutSession, minutes?: number) {
  const details = input.readiness.sessionDetails;
  return pickAmrap({
    workouts: input.workouts,
    mode: details?.amrapMode,
    region: details?.amrapRegion,
    minutes: minutes ?? details?.amrapMinutes,
    protectedMuscles: amrapAvoidMuscles(input, main),
    painAreas: input.readiness.painAreas,
    illness: buildIllnessPolicy(input.readiness).active,
    learnedRate: progressionLearningFor(input.workouts).globalRate
  });
}

/** An AMRAP on its own as today's workout: coach-built from the AMRAP choice, run in the AMRAP screen. */
function amrapWorkout(input: BuildPersonalizedWorkoutDraftInput, finisher: AmrapFinisher): WorkoutSession {
  return buildAmrapWorkout(finisher, { blockId: input.blockId, now: input.now });
}

/** The AMRAP workout for a finisher or an AMRAP day (also started as part 2 after the main part, 2026-12-03). */
export function buildAmrapWorkout(finisher: AmrapFinisher, { blockId, now }: { blockId: TrainingBlockId; now?: Date }): WorkoutSession {
  const built = buildCustomWorkout(finisherDraft(finisher), { blockId, now: now ?? new Date(), newId: draftId });
  return {
    ...built,
    builtBy: undefined,
    title: finisher.title,
    notes: finisher.reason,
    exercises: built.exercises.map((entry) => ({ ...entry, whyIncluded: finisher.source === "last" ? "Same station as last time." : "Station in today's AMRAP.", ...(finisher.reason && typeof entry.recommendedWeightKg === "number" ? { weightReason: finisher.reason } : {}) }))
  };
}

/** The cardio movement for today: the type picked on the card, else the user's cardio preferences; intervals only when allowed. */
function pickCardioExercise(input: BuildPersonalizedWorkoutDraftInput) {
  const details = input.readiness.sessionDetails;
  const intervals = details?.cardioStyle === "intervals" && input.trainingContext?.cardio.hardCardioCovered !== true;
  const candidates = exercises.filter((exercise) => exercise.category === "cardio" && !exercise.legacyOnly && locationAllowsExercise(input.profile.trainingLocation, exercise) && input.profile.exercisePreferences?.[exercise.id] !== "avoid" && contextAllowsExercise(input.trainingContext, exercise));
  const rank = (exercise: Exercise) => {
    const type = inferCardioType(exercise);
    const index = input.profile.cardioPreferences.indexOf(type!);
    return (details?.cardioType && type === details.cardioType ? -50 : 0) + (index < 0 ? 20 : index) - exercisePreferenceScore(input.profile, exercise.id);
  };
  candidates.sort((a, b) => rank(a) - rank(b));
  const exercise = (intervals ? candidates.find((item) => /interval/.test(item.id)) : undefined) ?? candidates.find((item) => !item.id.includes("interval"));
  return { exercise, intensity: exercise && /interval/.test(exercise.id) ? "hard" as const : "easy" as const };
}

export const CARDIO_AT_END_WHY = "Cardio at the end, as you picked.";

/**
 * An AMRAP the AI may add as a finisher when the coach decides (2026-12-03): offered on a normal lifting day with 45+
 * minutes, away from the muscles the lifting works. Undefined when it doesn't fit today.
 */
export function amrapFinisherOffer(input: BuildPersonalizedWorkoutDraftInput, main: WorkoutSession): AmrapFinisher | undefined {
  if (pickedKinds(input.readiness).length || main.format || main.finisher || main.sessionType === "cardio" || main.sessionType === "recovery") return undefined;
  if (input.option.id !== "planned" || (input.readiness.timeAvailableMin ?? 60) < 45) return undefined;
  return planAmrap(input, main, Math.min(12, input.readiness.sessionDetails?.amrapMinutes ?? 12));
}

/** Cardio at the end of a lifting workout (Lift + Cardio picked; crosstrainer after gym is the profile's habit). */
function withCardioAtEnd(main: WorkoutSession, input: BuildPersonalizedWorkoutDraftInput, minutes: number): WorkoutSession {
  const { exercise, intensity } = pickCardioExercise(input);
  if (!exercise) return main;
  const entry: ExerciseEntry = { id: draftId(`cardio-${exercise.id}`), exerciseId: exercise.id, plannedSets: 1, sets: [], targetRepRange: [minutes, minutes], cardioTarget: { durationMin: minutes, intensity }, intensityZone: intensity === "hard" ? "heavy" : "easy", targetRpe: intensity === "hard" ? 8 : 4, trainingFocus: "endurance", restSeconds: 0, whyIncluded: CARDIO_AT_END_WHY };
  const next = { ...main, exercises: [...main.exercises, entry] };
  const estimatedDurationMin = estimateWorkoutDuration(next);
  return { ...next, durationMin: estimatedDurationMin, estimatedDurationMin };
}

/**
 * Today's workout. The session types picked on the check-in (2026-12-03) shape it: an AMRAP on its own, or a main part
 * (lifting, cardio) with cardio at the end and an AMRAP finisher that starts as part 2 when the main part is done.
 * The main part gets the time left after the finisher and the end cardio.
 */
export function buildPersonalizedWorkoutDraft(input: BuildPersonalizedWorkoutDraftInput): WorkoutSession {
  const kinds = pickedKinds(input.readiness);
  const amrapAllowed = kinds.includes("amrap") && input.option.id !== "recovery" && input.option.id !== "addon" && input.option.sessionType !== "recovery";
  const firstPick = amrapAllowed ? planAmrap(input) : undefined;
  if (kinds.length === 1 && kinds[0] === "amrap" && firstPick) return amrapWorkout(input, firstPick);
  const cardioMinutes = kinds.includes("lift") && kinds.includes("cardio") && input.option.sessionType !== "cardio" && input.option.id !== "recovery" ? 15 : 0;
  const reserve = (firstPick?.durationMin ?? 0) + cardioMinutes;
  const mainInput = reserve ? {
    ...input,
    readiness: { ...input.readiness, timeAvailableMin: Math.max(20, (input.readiness.timeAvailableMin ?? input.option.estimatedDurationMin) - reserve) },
    option: { ...input.option, estimatedDurationMin: Math.max(20, input.option.estimatedDurationMin - reserve) }
  } : input;
  let main = buildMainWorkoutDraft(mainInput);
  if (cardioMinutes) main = withCardioAtEnd(main, input, cardioMinutes);
  if (!firstPick || !main.exercises.length) return main;
  // Re-pick with the main part known, so the AMRAP works other muscles than the lifting (upper after a leg day).
  const finisher = planAmrap(input, main, firstPick.durationMin) ?? firstPick;
  // The main part keeps its own (shorter) time budget, so an AI plan built on it leaves room for the AMRAP.
  return { ...main, finisher, notes: [main.notes, `Then: ${finisher.title}.`].filter(Boolean).join(" ") };
}

function buildMainWorkoutDraft(input: BuildPersonalizedWorkoutDraftInput): WorkoutSession {
  const illness = buildIllnessPolicy(input.readiness);
  if (illness.active) {
    const restOnly = illness.restOnly || input.readiness.pain || Boolean(input.readiness.painAreas?.length) || Boolean(input.trainingContext?.pain.localizedPain || input.trainingContext?.sameDay.painLogged);
    const duration = restOnly ? 0 : Math.max(0, Math.min(illness.maxDurationMin, input.readiness.timeAvailableMin ?? illness.maxDurationMin));
    const workout: WorkoutSession = {
      id: draftId("workout"),
      date: (input.now ?? new Date()).toISOString(),
      title: restOnly ? "Rest today" : "Gentle mobility only",
      sessionType: "recovery",
      blockId: input.blockId,
      completed: false,
      illnessLevel: illness.level,
      illnessSymptomsSevere: illness.severeSymptoms,
      timeBudgetMin: duration,
      durationMin: duration,
      estimatedDurationMin: duration,
      notes: "Illness check-in: no cardio, heavy work, progression, sauna, or cold exposure. Rest if symptoms worsen.",
      exercises: restOnly || duration === 0 ? [] : ["ankle-rocks", "thoracic-open-book", "cat-cow"].filter((id) => input.profile.exercisePreferences?.[id] !== "avoid").map((exerciseId) => ({
        id: draftId(`illness-${exerciseId}`), exerciseId, plannedSets: 1,
        targetRepRange: [1, 5], sets: [], targetRir: illness.minRir, targetRpe: illness.maxRpe,
        intensityZone: "recovery", trainingFocus: "recovery", musclePriority: "recovery",
        whyIncluded: "Optional gentle movement only if comfortable; rest is equally welcome.",
        progressionRule: "No progression. Stop if symptoms worsen.", alternativeExerciseIds: [],
        notes: `At most ${duration} minutes total, RPE 5 or lower. Keep it calm, not breathless.`
      }))
    };
    const estimatedDurationMin = estimateWorkoutDuration(workout);
    return { ...workout, durationMin: estimatedDurationMin, estimatedDurationMin };
  }
  if (input.option.id === "recovery" || input.option.sessionType === "recovery") {
    return buildRecoveryDraft({ ...input, option: { ...input.option, id: "recovery", intensity: "recovery" } });
  }

  if (input.option.sessionType === "cardio") {
    const timeBudgetMin = getTimeBudget(input);
    const { exercise, intensity } = pickCardioExercise(input);
    const durationMin = Math.max(1, Math.min(input.option.estimatedDurationMin, timeBudgetMin) - 3);
    const workout: WorkoutSession = {
      id: draftId("workout"), date: (input.now ?? new Date()).toISOString(), title: input.option.title,
      sessionType: "cardio", blockId: input.blockId, completed: false, timeBudgetMin,
      notes: !exercise ? "No compatible cardio movement is available. Choose rest or review your exercise preferences." : intensity === "hard" ? "Intervals: warm up 10 minutes, work hard, recover easy. Stop if pain or unusual symptoms appear." : "Conversational pace. Reduce effort or stop if pain or unusual symptoms appear.",
      exercises: exercise ? [{ id: draftId(`cardio-${exercise.id}`), exerciseId: exercise.id, plannedSets: 1, sets: [], targetRepRange: [durationMin, durationMin], cardioTarget: { durationMin, intensity }, intensityZone: intensity === "hard" ? "heavy" : "easy", targetRpe: intensity === "hard" ? 8 : 4, trainingFocus: "endurance", restSeconds: 0, whyIncluded: intensity === "hard" ? "Intervals, as you picked." : "Easy conditioning selected from your cardio preferences and current recovery limits." }] : []
    };
    const estimatedDurationMin = estimateWorkoutDuration(workout);
    return { ...workout, durationMin: estimatedDurationMin, estimatedDurationMin };
  }

  const now = input.now ?? new Date();
  const timeBudgetMin = getTimeBudget(input);
  const { exercises: selectedExercises, gapMuscles, protectedMuscles } = pickPersonalizedExercises(input);
  const gapSet = new Set(gapMuscles);
  const protectedSet = new Set(protectedMuscles);
  const readinessValue = input.readinessScore?.value;

  const entries = selectedExercises.map((exercise, index) => prescribeEntryForToday(input, exercise, index, gapSet, protectedSet));

  const exerciseMap = new Map(selectedExercises.map((exercise) => [exercise.id, exercise]));
  const timeTrimmedEntries = fitEntriesToTimeBudget(entries, input.option.sessionType, timeBudgetMin);
  const timePairedEntries = applyModerateSupersets(timeTrimmedEntries, exerciseMap, input, timeBudgetMin);
  const timeFittedEntries = fitEntriesToTimeBudget(timePairedEntries, input.option.sessionType, timeBudgetMin);
  const fittedEntries = applyConservativeDropset(timeFittedEntries, exerciseMap, input);
  const targetMuscles = Array.from(new Set(entries.flatMap((entry) => { const exercise = getExercise(entry.exerciseId); return exercise ? entryExercise(entry, exercise).primaryMuscles : []; })));
  const fatigueNote = protectedMuscles.length ? ` Protect: ${formatMuscles(protectedMuscles)}.` : "";
  const readinessNote = typeof readinessValue === "number" ? ` Readiness ${readinessValue}/100.` : "";
  const addonNote = input.option.id === "addon" ? " Short add-on only: finish with gas left." : "";
  const usedSuperset = fittedEntries.some((entry) => entry.supersetGroupId);
  const plannedDropset = fittedEntries.some((entry) => entry.plannedSetTypes?.includes("dropset"));
  const estimatedDurationMin = estimateWorkoutDuration({ sessionType: input.option.sessionType, exercises: fittedEntries });
  const timeOverflow = Math.max(0, estimatedDurationMin - timeBudgetMin);
  const timeFitReason = timeOverflow > 0
    ? `About ${estimatedDurationMin} min because the main lift and full-quality rest need ${timeOverflow} min beyond the selected time.`
    : estimatedDurationMin < timeBudgetMin
      ? timeBudgetMin >= 60
        ? `About ${estimatedDurationMin} min of the preferred ${timeBudgetMin}; the useful work is covered without filling time for its own sake.`
        : `About ${estimatedDurationMin} min after trimming optional work to fit the selected time.`
      : `Estimated to match the selected ${timeBudgetMin} min.`;
  const timeNote = timeBudgetMin < input.option.estimatedDurationMin || input.readiness.timeAvailableMin
    ? usedSuperset
      ? ` ${timeFitReason} Volume is trimmed and low-interference work is paired.`
      : ` ${timeFitReason} Optional accessories are trimmed while straight-set quality stays intact.`
    : "";
  const dropsetNote = plannedDropset ? " Optional final-set dropset appears only on a low-risk accessory; skip it if fatigue is high." : "";
  const contextNote = input.trainingContext?.returnRamp.active
    ? " Re-entry rules active: cap load, trim volume, and leave 3+ RIR."
    : input.trainingContext?.performance.falling.length
      ? " Falling performance trend: no PR chasing today."
      : "";

  return {
    id: draftId("workout"),
    date: now.toISOString(),
    title: input.option.title,
    sessionType: input.option.sessionType,
    blockId: input.blockId,
    completed: false,
    durationMin: estimatedDurationMin,
    timeBudgetMin,
    estimatedDurationMin,
    timeFitReason,
    notes: `Today's focus: ${formatMuscles(targetMuscles)}.${timeNote}${readinessNote}${fatigueNote}${addonNote}${contextNote}${dropsetNote}`,
    exercises: fittedEntries
  };
}

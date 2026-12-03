export const muscleGroups = [
  "chest",
  "frontDelts",
  "sideDelts",
  "rearDelts",
  "upperBackTraps",
  "lats",
  "biceps",
  "triceps",
  "forearmsGrip",
  "abs",
  "obliques",
  "lowerBack",
  "glutes",
  "quads",
  "hamstrings",
  "calves",
  "rotatorCuffScapula"
] as const;

export const AI_TIMEOUT_DEFAULT_MS = 45000;
export const AI_TIMEOUT_MIN_MS = 10000;
export const AI_TIMEOUT_MAX_MS = 180000;
export const AI_TIMEOUT_TERRA_DEFAULT_MS = 120000;

export type MuscleGroup = (typeof muscleGroups)[number];

export const muscleLabels: Record<MuscleGroup, string> = {
  chest: "Chest",
  frontDelts: "Front delts",
  sideDelts: "Side delts",
  rearDelts: "Rear delts",
  upperBackTraps: "Upper back / traps",
  lats: "Lats",
  biceps: "Biceps",
  triceps: "Triceps",
  forearmsGrip: "Forearms / grip",
  abs: "Abs",
  obliques: "Obliques",
  lowerBack: "Lower back",
  glutes: "Glutes",
  quads: "Quads",
  hamstrings: "Hamstrings",
  calves: "Calves",
  rotatorCuffScapula: "Rotator cuff / scapula"
};

export type TrainingGoal = "strength" | "health" | "fatLoss" | "hypertrophy" | "conditioning" | "mixed";
export type BodyCompMode = "cut" | "maintenance" | "bulk";
export type TrainingBlockId = "strength" | "hypertrophy" | "explosive" | "workCapacity" | "cutRecomp" | "deload";
export type TrainingSplit = "3-day full body" | "4-day upper/lower" | "push/pull/legs" | "coach decides" | "custom";
/** Answers from the training setup wizard (what the user is training for right now). */
export type CoachFocus = "loseFat" | "stronger" | "muscle" | "fitness" | "moveBetter" | "consistency";
/** Where the user usually trains; limits the equipment the automatic plan may use. */
export type TrainingLocation = "fullGym" | "homeGym" | "kettlebells" | "varies";
/** Body areas to go easy on (old injuries, aches): the coach avoids loading them hard. */
export type LimitationArea = "shoulder" | "elbow" | "wrist" | "neck" | "lowerBack" | "hip" | "knee" | "ankle";
export type CardioPreference = CardioType;
export type RecoveryPreference = "sauna" | "cold shower" | "contrast" | "rest days";
export type SessionSlot = "morning" | "midday" | "afternoon" | "evening";
export type SessionIntent = "strength" | "cardio" | "recovery" | "sauna" | "mixed" | "technique" | "mobility";

export type ExerciseCategory =
  | "squat/quad dominant"
  | "hinge/posterior chain"
  | "horizontal press"
  | "vertical press"
  | "horizontal pull"
  | "vertical pull"
  | "arms"
  | "shoulders"
  | "core"
  | "calves"
  | "grip/forearms"
  | "rotator cuff / scapular control"
  | "cardio"
  | "mobility"
  | "recovery";

export type MovementPattern =
  | "squat"
  | "hinge"
  | "horizontalPush"
  | "verticalPush"
  | "horizontalPull"
  | "verticalPull"
  | "singleLeg"
  | "armIsolation"
  | "shoulderIsolation"
  | "core"
  | "carry"
  | "calf"
  | "prehab"
  | "cardio"
  | "recovery";

export type ExerciseGoal = "strength" | "hypertrophy" | "explosive" | "endurance" | "prehab" | "recovery";
export type ExerciseDifficulty = "easy" | "medium" | "hard" | "technical";
export type RiskLevel = "low" | "medium" | "high";
export type TrainingFocus = "strength" | "hypertrophy" | "explosive" | "endurance" | "prehab" | "recovery";
export type MuscleSorenessSeverity = "mild" | "sore" | "verySore";
// These are ordered check-in stages, not a monotonically increasing severity score.
export type IllnessLevel = 0 | 1 | 2 | 3 | 4;

export interface TrainingIllnessPolicy {
  level: IllnessLevel;
  stage: "well" | "comingDown" | "ill" | "veryIll" | "recovering";
  active: boolean;
  restOnly: boolean;
  avoidCardio: boolean;
  severeSymptoms: boolean;
  maxDurationMin: number;
  maxRpe: number;
  minRir: number;
}

export function normalizeIllnessLevel(value: unknown): IllnessLevel {
  if (value === undefined || value === null) return 0;
  return value === 0 || value === 1 || value === 2 || value === 3 || value === 4 ? value : 3;
}

export function buildIllnessPolicy(readiness: Pick<ReadinessCheckIn, "illnessLevel" | "illnessSymptomsSevere">): TrainingIllnessPolicy {
  const level = normalizeIllnessLevel(readiness.illnessLevel);
  const severeSymptoms = readiness.illnessSymptomsSevere === true;
  const active = level !== 0 || severeSymptoms;
  const restOnly = level === 2 || level === 3 || severeSymptoms;
  return {
    level,
    stage: (["well", "comingDown", "ill", "veryIll", "recovering"] as const)[level],
    active,
    restOnly,
    avoidCardio: active,
    severeSymptoms,
    maxDurationMin: restOnly ? 0 : active ? 20 : 240,
    maxRpe: restOnly ? 0 : active ? 5 : 10,
    minRir: active ? 4 : 0
  };
}

export interface MuscleSorenessEntry {
  muscle: MuscleGroup;
  severity: MuscleSorenessSeverity;
}

export interface RecentMuscleRecoveryItem {
  muscle: MuscleGroup;
  score: number;
  status: "available" | "caution" | "protected";
  reasons: string[];
  lastTrainedAt?: string;
}

export interface RecentMuscleRecoverySummary {
  generatedAt: string;
  protectedMuscles: MuscleGroup[];
  cautionMuscles: MuscleGroup[];
  trainedMuscles24h: MuscleGroup[];
  trainedMuscles72h: MuscleGroup[];
  items: RecentMuscleRecoveryItem[];
}

export interface UserProfile {
  id: string;
  name?: string;
  heightCm: number;
  weightKg: number;
  estimatedBodyFatRange: string;
  primaryGoals: TrainingGoal[];
  bodyCompMode: BodyCompMode;
  weeklyTrainingAvailability: number;
  preferredTrainingSplit: TrainingSplit;
  cardioPreferences: CardioPreference[];
  recoveryPreferences: RecoveryPreference[];
  injuryNotes: string;
  updatedAt: string;
  exercisePreferences?: Record<string, ExercisePreference>;
  exerciseVarietyPct?: number;
  /** Training setup wizard answers (all optional; older profiles have none). */
  focusAreas?: CoachFocus[];
  preferredSessionMin?: number;
  twoSessionDays?: boolean;
  trainingLocation?: TrainingLocation;
  runsPerWeek?: number;
  kettlebellCircuits?: boolean;
  limitationAreas?: LimitationArea[];
  /** A block the user chose to switch to; it applies until a workout is completed in it, then the cycle continues. */
  requestedBlock?: { blockId: TrainingBlockId; requestedAt: string };
  /** First-login setup finished or skipped (accounts, user request 2026-11-19). Absent on older profiles with data. */
  setupCompletedAt?: string;
  /**
   * How the coach learns the user's starting point (user decision 2026-11-19): the starting point test (default), or
   * only from the user's own training, which takes longer.
   */
  calibrationMode?: "assessment" | "ownTraining";
  ageRange?: AgeRange;
  experience?: TrainingExperience;
}

export type AgeRange = "under25" | "25to34" | "35to44" | "45to54" | "55plus";
export type TrainingExperience = "new" | "some" | "experienced";

export type ExercisePreference = "avoid" | "neutral" | "like" | "love";

export interface ExerciseGuidance {
  setup: string;
  execution: string[];
  breathing: string;
  mistakes: string[];
  tips: string[];
  sourceUrl?: string;
}

export interface CardioTarget {
  durationMin?: number;
  distanceMeters?: number;
  watts?: number;
  intensity?: CardioIntensity;
  estimatedDurationMin?: number;
}

export interface TrainingBlock {
  id: TrainingBlockId;
  name: string;
  summary: string;
  emphasis: {
    strength: number;
    hypertrophy: number;
    explosive: number;
    conditioning: number;
  };
  guidance: string[];
}

export interface Exercise {
  id: string;
  name: string;
  category: ExerciseCategory;
  primaryMuscles: MuscleGroup[];
  secondaryMuscles: MuscleGroup[];
  movementPattern: MovementPattern;
  equipment: string[];
  difficulty: ExerciseDifficulty;
  goals: ExerciseGoal[];
  suitableForDropsets: boolean;
  suitableForSupersets: boolean;
  mainLift: boolean;
  suggestedRepRange: [number, number];
  suggestedRestSeconds: [number, number];
  substitutions: string[];
  techniqueCues: string[];
  warnings: string[];
  riskLevel: RiskLevel;
  cardioType?: CardioType;
  doseUnit?: "reps" | "seconds" | "minutes" | "meters";
  guidance?: ExerciseGuidance;
  legacyOnly?: boolean;
  /** Done one side at a time (Pallof press, split squats, single-arm rows): reps and load are logged per side. */
  eachSide?: boolean;
  /**
   * Built for kettlebell circuits/AMRAPs: the automatic prebuilt plan never picks it on its own, so adding circuit
   * moves to the library does not reshape the regular gym plan. It stays in the library, the workout builder,
   * substitutions and the AI coach's catalog.
   */
  circuitOnly?: boolean;
  gentleWhenIll?: boolean;
  /** The user's own setup for this exercise, from their personal definition. Never set by the catalog. */
  personalLoadSetup?: PersonalLoadSetup;
}

/**
 * How the user performs an exercise. `assisted`: the kg entered is assistance (machine/band help), so less is
 * harder. `unilateral`: one arm/leg at a time; kg and reps are per side and are never halved or doubled.
 */
export interface PersonalLoadSetup {
  assisted?: boolean;
  unilateral?: boolean;
}

export interface PersonalExerciseDefinition extends PersonalLoadSetup {
  id: string;
  name: string;
  techniqueCues: string[];
  guidance?: Omit<ExerciseGuidance, "sourceUrl">;
  loggingNotes: string;
}

export interface CoachExerciseCatalogItem {
  id: string;
  name: string;
  category: ExerciseCategory;
  movementPattern: MovementPattern;
  primaryMuscles: MuscleGroup[];
  secondaryMuscles: MuscleGroup[];
  equipment: string[];
  riskLevel: RiskLevel;
  mainLift: boolean;
  goals: ExerciseGoal[];
  suggestedRepRange: [number, number];
  suggestedRestSeconds: [number, number];
  suitableForDropsets: boolean;
  suitableForSupersets: boolean;
  cardioType?: CardioType;
  doseUnit?: Exercise["doseUnit"];
  gentleWhenIll?: boolean;
}

export type SetType =
  | "warmup"
  | "working"
  | "backoff"
  | "dropset"
  | "superset"
  | "amrap"
  | "explosive"
  | "prehab";

export type IntensityZone = "heavy" | "moderate" | "easy" | "recovery";
export type LoadMode = "load" | "assistance" | "perHand";

export interface SetPrescriptionSnapshot {
  trainingFocus?: TrainingFocus;
  intensityZone?: IntensityZone;
  targetRepRange: [number, number];
  targetRir?: number;
  targetRpe?: number;
  loadMode?: LoadMode;
  sessionType?: SessionType;
  workoutTitle?: string;
}

export interface SetEntry {
  /** The grip this set was done with, for exercises with grips. */
  grip?: string;
  id: string;
  type: SetType;
  weightKg?: number;
  perHandKg?: number;
  assistanceKg?: number;
  suggestedWeightKg?: number;
  suggestedPerHandKg?: number;
  suggestedAssistanceKg?: number;
  suggestedReps?: number;
  suggestedRir?: number;
  suggestedSetType?: SetType;
  reps: number;
  rir?: number;
  rpe?: number;
  restSeconds?: number;
  restReason?: string;
  tempo?: string;
  pain: boolean;
  notes?: string;
  pairedWithExerciseId?: string;
  completedAt?: string;
  durationMin?: number;
  effort?: number;
  watts?: number;
  calories?: number;
  distanceMeters?: number;
  cardioType?: CardioType;
  intensity?: CardioIntensity;
  intervals?: boolean;
  prescription?: SetPrescriptionSnapshot;
  feedback?: SetFeedback;
  /** For a set made from a next-set suggestion: whether it went up, down or held from the previous set. */
  suggestionFrom?: { direction: "up" | "down" | "hold"; fromWeightKg?: number };
  /** How the suggestion for this set landed (2026-12-03): the user's thumbs vote, or one read from the set itself. Synced. */
  suggestionVote?: { verdict: "good" | "tooLight" | "tooHeavy"; source: "thumbs" | "outcome"; action?: "applied" | "skipped"; weight?: number; at: string };
  /** Drop set: after the top set (weightKg x reps), the drop done straight after at about half the load. */
  drop?: { weightKg?: number; reps: number; suggestedWeightKg?: number };
  /** Load and reps were logged per side (unilateral setup). Absent on older records, which keep their meaning. */
  perSide?: boolean;
}

export interface SetFeedback {
  difficulty: 1 | 2 | 3 | 4 | 5;
  repQuality?: "smooth" | "mixed" | "grindy";
  capacity?: "more" | "same" | "less";
  preferredFocus?: TrainingFocus;
}

export function normalizeSetFeedback(value: unknown): SetFeedback | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) return undefined;
  const feedback = value as Record<string, unknown>;
  const difficulty = feedback.difficulty;
  if (difficulty !== 1 && difficulty !== 2 && difficulty !== 3 && difficulty !== 4 && difficulty !== 5) return undefined;
  return {
    difficulty,
    repQuality: feedback.repQuality === "smooth" || feedback.repQuality === "mixed" || feedback.repQuality === "grindy" ? feedback.repQuality : undefined,
    capacity: feedback.capacity === "more" || feedback.capacity === "same" || feedback.capacity === "less" ? feedback.capacity : undefined,
    preferredFocus: ["strength", "hypertrophy", "explosive", "endurance", "prehab", "recovery"].includes(String(feedback.preferredFocus)) ? feedback.preferredFocus as TrainingFocus : undefined
  };
}

export interface ExerciseEntry {
  /** For exercises with grips (exerciseGrips.ts); unset means the default grip. */
  grip?: string;
  /** The grip the coach picked for this entry (2026-11-25); `grip` is what's used now, which the user may change. */
  coachGrip?: string;
  id: string;
  exerciseId: string;
  cardioTarget?: CardioTarget;
  plannedSets: number;
  targetRepRange: [number, number];
  sets: SetEntry[];
  notes?: string;
  skipped?: boolean;
  machineTaken?: boolean;
  recommendedWeightKg?: number;
  recommendedPerHandKg?: number;
  recommendedAssistanceKg?: number;
  weightReason?: string;
  /** Where the suggested load came from: this exercise's own history, or an estimate from a similar lift. */
  /** "estimate": no logged lift to go on, so a guess from body weight and experience (see startingLoad.ts). */
  loadSource?: "history" | "similar" | "estimate";
  loadSourceExerciseId?: string;
  targetRir?: number;
  /** Reserve for the last working set when it differs (0 = to failure): heavy-barbell hypertrophy, max strength. */
  lastSetTargetRir?: number;
  targetRpe?: number;
  intensityZone?: IntensityZone;
  musclePriority?: "anchor" | "gap" | "maintenance" | "protected" | "recovery";
  whyIncluded?: string;
  whyReduced?: string;
  progressionRule?: string;
  alternativeExerciseIds?: string[];
  trainingFocus?: TrainingFocus;
  plannedSetTypes?: SetType[];
  restSeconds?: number;
  restReason?: string;
  loadMode?: LoadMode;
  supersetGroupId?: string;
  supersetRole?: "primary" | "secondary";
  supersetReason?: string;
  supersetRestSeconds?: number;
}

export type SessionType =
  | "upper strength"
  | "lower strength"
  | "full body"
  | "upper volume"
  | "lower volume"
  | "cardio"
  | "recovery";

export interface WorkoutPlanDay {
  id: string;
  dayName: string;
  type: SessionType;
  mainGoal: string;
  estimatedDurationMin: number;
  fatigueRating: 1 | 2 | 3 | 4 | 5;
  cardioAddon?: string;
  saunaOkay: boolean;
  coldOkay: boolean;
  notes: string[];
}

export interface WorkoutPlan {
  generatedAt: string;
  blockId: TrainingBlockId;
  days: WorkoutPlanDay[];
}

/**
 * "As many rounds as possible" in a time cap. Each exercise entry is one station of the circuit: targetRepRange
 * holds the reps per round and recommendedWeightKg the bell. Timing is stored as timestamps so the clock survives
 * reloads and leaving the screen.
 */
export interface AmrapFormat {
  kind: "amrap";
  durationMin: number;
  startedAt?: string;
  /** Set while paused; paused time is excluded from the clock. */
  pausedAt?: string;
  pausedMs?: number;
  /** Station the user is on in the current round (0-based). */
  cursor?: number;
  /** Elapsed workout time (ms, excluding pauses) at which each round was completed. */
  roundTimes?: number[];
  /** Rest after a finished round (2026-12-02): workout time (ms) when it started, and the suggested length. */
  restStartedAtMs?: number;
  restSuggestedMs?: number;
  /** Rest taken after each finished round (ms of workout time), by round. */
  rests?: number[];
  /** Set when finished early (before the time cap). */
  endedAt?: string;
  /** Final result, written when the workout is saved. */
  result?: { rounds: number; extraReps: number; difficulty?: 1 | 2 | 3 | 4 | 5 };
}

export interface WorkoutSession {
  /** A "part 2" added after an earlier session the same day (2026-12-02): logged on its own, counted as that session. */
  continuesWorkoutId?: string;
  id: string;
  date: string;
  title?: string;
  sessionType: SessionType;
  blockId: TrainingBlockId;
  exercises: ExerciseEntry[];
  completed: boolean;
  /** Workout format; absent means classic sets and reps. */
  format?: AmrapFormat;
  /** "user": put together in the workout builder rather than planned by the coach. */
  builtBy?: "user";
  /** An AMRAP to run right after this workout's main part (2026-12-03), started as part 2 of the same session. */
  finisher?: AmrapFinisher;
  /** "assessment": the starting point test that measures strength per movement pattern and fitness. */
  purpose?: "assessment";
  illnessLevel?: IllnessLevel;
  illnessSymptomsSevere?: boolean;
  durationMin?: number;
  timeBudgetMin?: number;
  estimatedDurationMin?: number;
  timeFitReason?: string;
  startedAt?: string;
  completedAt?: string;
  notes?: string;
  sessionSlot?: SessionSlot;
  sessionIntent?: SessionIntent;
  plannedSessionId?: string;
  parentPlanId?: string;
  sameDaySequence?: number;
  postSession?: {
    sessionRpe?: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10;
    pain?: boolean;
    energyAfter?: 1 | 2 | 3 | 4 | 5;
    saunaColdPlanned?: boolean;
    note?: string;
  };
}

export type CardioType = "running" | "crosstrainer" | "walking" | "cycling" | "rowing" | "stairClimber" | "skiErg";
export type CardioIntensity = "easy" | "moderate" | "hard";

export const cardioTypeLabels: Record<CardioType, string> = {
  running: "Running",
  crosstrainer: "Crosstrainer",
  walking: "Walking",
  cycling: "Cycling",
  rowing: "Rowing",
  stairClimber: "Stair climber",
  skiErg: "SkiErg"
};

export function formatCardioType(type: CardioType) {
  return cardioTypeLabels[type];
}

export interface CardioSession {
  id: string;
  date: string;
  type: CardioType;
  sourceWorkoutId?: string;
  durationMin: number;
  distanceMeters?: number;
  distanceKm?: number;
  watts?: number;
  calories?: number;
  paceMinPerKm?: number;
  rpe: number;
  intensity: CardioIntensity;
  intervals: boolean;
  notes?: string;
  sessionSlot?: SessionSlot;
  sessionIntent?: SessionIntent;
  sameDaySequence?: number;
}

export interface SaunaSession {
  temperatureC: number;
  durationMin: number;
  rounds: number;
}

export interface ColdExposureSession {
  durationSeconds: number;
  timing: "after sauna" | "between rounds" | "after workout" | "standalone";
}

export interface RecoverySession {
  id: string;
  date: string;
  sauna?: SaunaSession;
  cold?: ColdExposureSession;
  contrastCycles?: number;
  subjectiveFeeling: "great" | "good" | "okay" | "rough";
  hydrationReminderDone: boolean;
  dizzinessOrHeadache: boolean;
  sleepImpact?: "better" | "same" | "worse";
  notes?: string;
  sessionSlot?: SessionSlot;
  sessionIntent?: SessionIntent;
  sameDaySequence?: number;
}

export interface TrainingDay {
  id: string;
  date: string;
  workouts: WorkoutSession[];
  cardio: CardioSession[];
  recovery: RecoverySession[];
}

export interface BodyMetric {
  id: string;
  date: string;
  weightKg?: number;
  waistCm?: number;
  sleepHours?: number;
  recoveryRating?: 1 | 2 | 3 | 4 | 5;
}

export type SessionKind = "lift" | "cardio" | "amrap";
/** Which half of the body a session or AMRAP mostly works. */
export type BodyRegion = "upper" | "lower" | "full";

export interface SessionDetails {
  /** Lift weights: which part of the body; missing = the coach picks. */
  liftRegion?: BodyRegion;
  /** AMRAP: keep last time's stations, or a new structure. */
  amrapMode?: "same" | "switch";
  amrapRegion?: BodyRegion;
  amrapMinutes?: number;
  cardioType?: "running" | "crosstrainer" | "walking" | "cycling";
  cardioStyle?: "easy" | "intervals";
}

/** An AMRAP that follows the main part of a planned workout, started as part 2 when that part is finished. */
export interface AmrapFinisher {
  title: string;
  durationMin: number;
  region: BodyRegion;
  items: { exerciseId: string; reps: number; weightKg?: number; note?: string }[];
  /** Why this AMRAP and this load, shown on the plan ("Last time 6 rounds felt Comfy, so 16 kg"). */
  reason?: string;
  /** "last": last time's stations; "template": a built-in AMRAP; "coach": a circuit the coach put together. */
  source: "last" | "template" | "coach";
}

export interface ReadinessCheckIn {
  id: string;
  date: string;
  sleepQuality: 1 | 2 | 3 | 4 | 5;
  soreness: 1 | 2 | 3 | 4 | 5;
  motivation: 1 | 2 | 3 | 4 | 5;
  stress: 1 | 2 | 3 | 4 | 5;
  pain: boolean;
  illnessLevel?: IllnessLevel;
  illnessSymptomsSevere?: boolean;
  energy?: 1 | 2 | 3 | 4 | 5;
  timeAvailableMin?: number;
  sessionSlot?: SessionSlot;
  /** 1 = very light … 5 = max. A preference for the planner; safety limits still win. */
  effortIntent?: 1 | 2 | 3 | 4 | 5;
  /**
   * The user's answer to the coach's heads-up (time away, falling lifts, a big earlier session, local pain): "easier"
   * applies what it suggested, "asPlanned" or no answer keeps the normal plan (2026-12-03: no silent downgrades).
   */
  headsUp?: "easier" | "asPlanned";
  /** Older check-ins: a quick or the best model (no longer offered since 2026-12-03, kept so old records still load). */
  aiSpeed?: "fast" | "quality";
  /** What the user wants to do today (2026-12-03), several allowed; empty or missing = the coach decides. */
  sessionKinds?: SessionKind[];
  /** Details picked on the session cards. */
  sessionDetails?: SessionDetails;
  note?: string;
  muscleSoreness?: MuscleSorenessEntry[];
  painAreas?: MuscleGroup[];
}

export type ReadinessBand = "green" | "yellow" | "orange" | "red";

export interface ReadinessFactor {
  id: string;
  label: string;
  impact: number;
  tone: "positive" | "caution" | "warning" | "neutral";
  detail: string;
}

export interface ReadinessScore {
  value: number;
  band: ReadinessBand;
  label: string;
  factors: ReadinessFactor[];
}

export interface AdaptivePlanOption {
  id: "planned" | "easier" | "recovery" | "addon";
  title: string;
  summary: string;
  intensity: "normal" | "caution" | "easy" | "recovery";
  sessionType: SessionType;
  estimatedDurationMin: number;
  actions: string[];
  recommended: boolean;
  fatigueCost?: 1 | 2 | 3 | 4 | 5;
  avoidToday?: string[];
  bestTime?: SessionSlot | "any";
}

export interface TrainingReturnRamp {
  /** Applied to today's loads and effort: only when the user took the coach's "take it a bit easier" (2026-12-03). */
  active: boolean;
  /** Detected (time away) and offered in the coach's heads-up, whether or not it is applied. */
  suggested?: boolean;
  level: "none" | "ramp" | "strong";
  daysSinceLastCompletedWorkout?: number;
  loadMultiplier: number;
  targetRirFloor: number;
  maxIntensity: "moderate" | "easy";
  reason?: string;
}

export interface TrainingSameDayContext {
  completedSessions: number;
  hardSets: number;
  painLogged: boolean;
  trainedMuscles: MuscleGroup[];
  movementPatterns: MovementPattern[];
}

export interface TrainingCardioLoad {
  sessions: number;
  runs: number;
  crosstrainer: number;
  hardCount: number;
  hardMinutes: number;
  hardCardioCovered: boolean;
  lowerConflict: boolean;
  preferLowImpact: boolean;
  nextMove: "easy-run" | "crosstrainer" | "walk" | "skip-hard-cardio";
}

export interface TrainingPerformanceTrend {
  exerciseId: string;
  trend: "falling" | "steady" | "progressing";
  latestEstimatedOneRepMax?: number;
  previousEstimatedOneRepMax?: number;
  missedTargets: number;
  highEffortSets: number;
  latestAverageTargetDeviationPct?: number;
  previousAverageTargetDeviationPct?: number;
  sustainedTargetShortfall?: boolean;
  severeTargetShortfall?: boolean;
  affectedMuscles: MuscleGroup[];
  affectedMovementPattern: MovementPattern;
}

export interface TrainingExerciseExposure {
  exerciseId: string;
  performedAt: string;
  hoursSince: number;
  workingSets: number;
  highEffort: boolean;
  pain: boolean;
  fallingPerformance: boolean;
  mainLift: boolean;
  movementPattern: MovementPattern;
  primaryMuscles: MuscleGroup[];
}

export interface TrainingRecentExposure {
  items: TrainingExerciseExposure[];
  excludedExerciseIds: string[];
}

export interface TrainingPainProfile {
  globalPain: boolean;
  localizedPain: boolean;
  areas: MuscleGroup[];
  protectedMuscles: MuscleGroup[];
  avoidPatterns: MovementPattern[];
  avoidCardioTypes: CardioType[];
  summary?: string;
}

export interface TrainingCycleSignal {
  week: number;
  completedWorkouts7d: number;
  completedWorkouts14d: number;
  lastCompletedSessionType?: SessionType;
  suggestedBlockId: TrainingBlockId;
  activeBlockId: TrainingBlockId;
  completedSessions: number;
  targetSessions: number;
  sessionsRemaining: number;
  nextBlockId: TrainingBlockId;
  projectedCompletionDate: string;
  projectedMilestones: TrainingCycleMilestone[];
  reasons: string[];
}

export interface TrainingCycleMilestone {
  blockId: TrainingBlockId;
  targetSessions: number;
  projectedStartDate: string;
  projectedCompletionDate: string;
}

export interface TrainingContext {
  generatedAt: string;
  illness?: TrainingIllnessPolicy;
  daysSinceLastCompletedWorkout?: number;
  returnRamp: TrainingReturnRamp;
  sameDay: TrainingSameDayContext;
  cardio: TrainingCardioLoad;
  performance: {
    /** Falling lifts the plan acts on: only when the user took "take it a bit easier" (2026-12-03). */
    falling: TrainingPerformanceTrend[];
    /** Falling lifts detected (2 of the last 3 sessions below), offered in the coach's heads-up. */
    fallingDetected?: TrainingPerformanceTrend[];
    mainLiftTrends: TrainingPerformanceTrend[];
  };
  recentExposure?: TrainingRecentExposure;
  pain: TrainingPainProfile;
  cycle: TrainingCycleSignal;
  /** While the coach is still learning the user (user request 2026-11-19): see calibrationBasics.ts. */
  calibration?: { startingPointKnown: boolean; unmappedPatterns: MovementPattern[] };
}

/** The coach's one friendly heads-up for today: what it noticed and what it would suggest; the user decides. */
export interface CoachHeadsUp {
  kind: "timeAway" | "bigEarlierSession" | "fallingLifts" | "localPain";
  title: string;
  message: string;
  /** The user's answer for today, if any. */
  answer?: "easier" | "asPlanned";
}

export interface CoachDecision {
  id: string;
  /** Offered when the coach noticed something that might call for a lighter day (2026-12-03). */
  headsUp?: CoachHeadsUp;
  generatedAt: string;
  readiness: ReadinessScore;
  primaryTitle: string;
  primarySummary: string;
  recommendedOptionId: AdaptivePlanOption["id"];
  options: AdaptivePlanOption[];
  explanation: string[];
  warnings: string[];
  recoveryGuidance: string[];
  heatmapTargets: MuscleGroup[];
  fatigueMuscles: MuscleGroup[];
  recentMuscleRecovery?: RecentMuscleRecoverySummary;
  trainingContext?: TrainingContext;
  conflict?: string;
}

export interface CoachNote {
  id: string;
  date: string;
  body: string;
  updatedAt: string;
}

export type CoachProviderMode = "rulesOnly" | "aiAssistCheap" | "aiAssistQuality" | "aiAssistSol" | "providerInterface";

export interface CoachProviderConfig {
  id: "coach-provider";
  mode: CoachProviderMode;
  enabled: boolean;
  providerName?: string;
  model?: string;
  dailyRequestLimit?: number;
  timeoutMs?: number;
  updatedAt: string;
}

/**
 * Where an exercise was before a break (2026-11-25, getLoadAnchor): its best working set, how long the break was and
 * what share of that level the next session should aim for. Lighter comeback sessions are not a new baseline.
 */
export interface CoachLoadAnchor {
  exerciseId: string;
  weightKg: number;
  reps: number;
  rir?: number;
  date: string;
  breakDays: number;
  sessionsSinceReturn: number;
  todayShare: number;
}

export interface CoachDraftRequest {
  coachingNotes?: Array<{ date: string; body: string }>;
  staticUserContext?: {
    personalApp: boolean;
    sex?: "male";
    ageBand?: string;
    heightCm?: number;
    weightKg?: number;
    bodyFatEstimate?: string;
    goals: TrainingGoal[];
    preferences: string[];
    guidanceStyle: string[];
  };
  profile: UserProfile;
  trainingPhilosophy?: string[];
  currentCycle?: {
    id: TrainingBlockId;
    name: string;
    summary: string;
    guidance: string[];
    sequence: string[];
  };
  readiness: ReadinessCheckIn;
  todayState?: {
    date: string;
    sessionSlot: SessionSlot;
    timeAvailableMin?: number;
    readinessScore?: number;
    pain: boolean;
    note?: string;
    completedSessionsToday: number;
    activeSession?: {
      id: string;
      sessionType: SessionType;
      sameDaySequence?: number;
    };
  };
  sameDaySessions?: WorkoutSession[];
  recentSummary?: {
    workouts14Days: number;
    completedToday: number;
    cardio14Days: number;
    recovery10Days: number;
    hardSetsByMuscle?: Partial<Record<MuscleGroup, number>>;
    qualitySetsByMuscle?: Partial<Record<MuscleGroup, number>>;
    targetRangeByMuscle?: Partial<Record<MuscleGroup, [number, number]>>;
    hardSetsByMovement?: Partial<Record<MovementPattern, number>>;
    underTargetMuscles?: MuscleGroup[];
    protectedMuscles?: MuscleGroup[];
    recentMuscleRecovery?: RecentMuscleRecoverySummary;
    muscleSoreness?: MuscleSorenessEntry[];
    hardCardioCount?: number;
    trainingContext?: TrainingContext;
  };
  recentWorkouts: WorkoutSession[];
  /** Pre-break levels for exercises the user is building back to (2026-11-25). */
  loadAnchors?: CoachLoadAnchor[];
  /** Compact long history for the AI (trainingLedger.ts, 2026-11-25). */
  trainingLedger?: import("./trainingLedger").TrainingLedger;
  recentCardio: CardioSession[];
  recentRecovery: RecoverySession[];
  recentMetrics: BodyMetric[];
  availableExerciseCatalog: CoachExerciseCatalogItem[];
  localDecision: CoachDecision;
  deterministicDraft?: WorkoutSession;
  userRequest?: string;
  /**
   * Compact plan format (2026-12-03): the AI picks from these candidates and the rules' own dosing per allowed focus
   * is looked up on the server, so the AI never writes sets, reps, loads or rest.
   */
  planFormat?: "compact" | "full";
  compactCandidates?: CompactPlanCandidate[];
  /** An AMRAP the AI may add after the lifts when the coach decides (2026-12-03); the rules set its stations and load. */
  amrapOffer?: AmrapFinisher;
}

/** One exercise the AI may choose in the compact format, already dosed by the rules for each focus it may use. */
export interface CompactPlanCandidate {
  exerciseId: string;
  /** The rules' own focus for it today (always among the doses). */
  rulesFocus: TrainingFocus;
  doses: Partial<Record<TrainingFocus, ExerciseEntry>>;
  /** Set count when it leads the session as the anchor main lift, per focus. */
  anchorSets?: Partial<Record<TrainingFocus, number>>;
  /** False when the rules reduced it (recovery, pain, re-entry): the AI may not add a set. */
  canAddSet: boolean;
}

export interface CoachProposal {
  summary: string;
  confidence: "low" | "medium" | "high";
  recommendedAction: "start_plan" | "use_easier_variant" | "cardio_recovery" | "rest" | "ask_user";
  planEdits: { target: string; change: string; reason: string }[];
  alternativeOptions: { title: string; reason: string }[];
  explanation: string[];
  cautions: string[];
  motivation: string;
  followUpQuestion?: string | null;
  shouldApplyAutomatically: false;
}

export interface CoachDraftResponse {
  decision?: CoachDecision;
  workoutDraft?: WorkoutSession;
  note?: string;
  explanation?: string[];
  confidence?: number;
  warnings?: string[];
  substitutions?: { exerciseId: string; alternativeExerciseIds: string[]; reason: string }[];
  unchangedRuleAcknowledgements?: string[];
  proposal?: CoachProposal;
  source: "rules" | "ai";
  fallback?: boolean;
  message?: string;
  rejectedDraftIssue?: string;
  requiresUserOverride?: boolean;
  previewOnly?: boolean;
  /** What the safety rules adjusted in an AI plan before it was shown (never silent). */
  repairs?: string[];
  /** True when the plan came from the one re-run with feedback about what was wrong. */
  retried?: boolean;
  rejectedWorkoutPreview?: {
    title: string;
    sessionType: string;
    exercises: { name: string; prescription: string }[];
  };
}

export interface CoachChatRequest {
  question: string;
  context: CoachDraftRequest;
  activeWorkout?: WorkoutSession;
  activeExerciseId?: string;
}

export interface CoachChatResponse {
  whatToDoNow: string;
  why: string[];
  howHard: string;
  whatToAvoid: string[];
  howToLog: string;
  cautions: string[];
  followUpQuestion?: string | null;
  shouldApplyAutomatically: false;
  source?: "rules" | "ai";
}

export interface LibraryExerciseAiRequest {
  prompt: string;
  userContext: {
    goals: TrainingGoal[];
    bodyCompMode: BodyCompMode;
    injuryNotes?: string;
    preferredEquipment: string[];
    guidanceStyle: string[];
  };
  existingExerciseIds: string[];
  existingExerciseNames: string[];
  availableExerciseCatalog: CoachExerciseCatalogItem[];
}

export interface LibraryExerciseAiResponse {
  exercise: Exercise;
  rationale: string[];
  cautions: string[];
  shouldSaveAutomatically: false;
  source: "rules" | "ai";
}

export interface NextSetCoachRequest {
  /** The grip used today, for exercises with grips. */
  grip?: string;
  /** This exercise's pre-break level when the user is building back after a break (2026-11-25). */
  loadAnchor?: CoachLoadAnchor;
  /** This exercise's training-ledger row for the grip in use (2026-11-26): best sets, trend, best level. */
  history?: import("./trainingLedger").TrainingLedger["exercises"][number];
  exercise: Pick<Exercise, "id" | "name" | "movementPattern" | "mainLift" | "riskLevel" | "goals">;
  trainingFocus?: TrainingFocus;
  targetRepRange: [number, number];
  intensityZone?: IntensityZone;
  loadMode?: LoadMode;
  plannedSets: number;
  currentSets: SetEntry[];
  previousSets: ExerciseHistorySample[];
  readiness: Pick<ReadinessCheckIn, "sleepQuality" | "soreness" | "motivation" | "stress" | "pain" | "energy" | "timeAvailableMin" | "muscleSoreness" | "painAreas" | "illnessLevel" | "illnessSymptomsSevere">;
  deterministic: NextSetCoachResponse;
  /** The user's thumbs feedback on recent suggestions: bias -3..3 (> 0 felt too light) and a plain sentence. */
  /** bias: device-only thumbs (-3..3); rate: the learned step scale for this exercise (0.5-2.5, progressionLearning.ts). */
  userCalibration?: { bias: number; rate?: number; note: string };
}

export interface ExerciseHistorySample {
  workoutId: string;
  workoutTitle?: string;
  sessionType: SessionType;
  completedAt: string;
  exerciseId: string;
  set: SetEntry;
  prescription: SetPrescriptionSnapshot;
}

export interface NextSetCoachResponse {
  stopTraining?: boolean;
  targetRepRange?: [number, number];
  recommendedWeightKg?: number;
  recommendedPerHandKg?: number;
  recommendedAssistanceKg?: number;
  targetReps: number;
  targetRir?: number;
  targetRpe?: number;
  setType: SetType;
  restSeconds: number;
  restReason?: string;
  reason: string;
  caution?: string;
  confidence: "low" | "medium" | "high";
  shouldApplyAutomatically: false;
  source?: "rules" | "ai";
}

export interface ExercisePreview {
  exerciseId: string;
  source: "freeExerciseDb" | "wger" | "local";
  title: string;
  videoUrl?: string;
  imageUrl?: string;
  imageUrls?: string[];
  instructions: string[];
  licenseTitle?: string;
  licenseUrl?: string;
  licenseAuthor?: string;
  attribution?: string;
  externalUrl?: string;
  externalLabel?: string;
}

export interface ExercisePreviewResponse {
  ok: boolean;
  preview?: ExercisePreview;
  message?: string;
}

export interface CoachRecommendation {
  id: string;
  area: "training" | "cardio" | "recovery" | "heatmap" | "progression" | "safety";
  title: string;
  body: string;
  priority: "low" | "medium" | "high";
}

export interface Achievement {
  id: string;
  title: string;
  description: string;
  earnedAt?: string;
  progress: number;
}

export type MomentumQuestCategory = "training" | "cardio" | "recovery" | "habit" | "home" | "focus";
export type MomentumQuestRepeat = "once" | "daily" | "weekly";
export type MomentumQuestSize = "tiny" | "standard" | "big" | "challenge";

/** Training quests are on for everyone; habits come from an opt-in catalog (user decision 2026-11-19). */
export type MomentumHabitKey = "lowMobile" | "noCandy" | "noPorn" | "steps" | "sleep" | "noAlcohol" | "water";
export type MomentumSystemKey = "checkIn" | "workout" | "workoutLog" | "cardio" | "recovery" | MomentumHabitKey;

export interface MomentumQuest {
  id: string;
  title: string;
  category: MomentumQuestCategory;
  repeat: MomentumQuestRepeat;
  points: number;
  enabled: boolean;
  systemKey?: MomentumSystemKey;
  targetMinutes?: number;
  createdAt: string;
}

export interface MomentumCompletion {
  id: string;
  questId: string;
  localDate: string;
  completedAt: string;
  pointsAwarded: number;
  sourceEntityId?: string;
  /** comeback: back after a break. calibration: the one-time reward for calibrating the coach. */
  bonus?: "comeback" | "calibration";
}

export interface MomentumReward {
  id: string;
  title: string;
  cost: number;
  repeatable: boolean;
  enabled: boolean;
  createdAt: string;
}

export interface MomentumRedemption {
  id: string;
  rewardId: string;
  rewardTitle: string;
  cost: number;
  redeemedAt: string;
}

export interface GamificationState {
  id: "gamification";
  activatedAt: string;
  quests: MomentumQuest[];
  completions: MomentumCompletion[];
  rewards: MomentumReward[];
  redemptions: MomentumRedemption[];
  preferences: {
    celebrationSound: boolean;
    /** Momentum switched off: no Today panel and no celebrations. Points keep counting in the background. */
    momentumOff?: boolean;
  };
}

export interface MuscleStimulusScore {
  muscle: MuscleGroup;
  hardSets: number;
  qualitySets?: number;
  targetMin?: number;
  targetMax?: number;
  blockId?: TrainingBlockId;
  totalStimulus: number;
  strengthScore: number;
  hypertrophyScore: number;
  fatigueScore: number;
  status: "undertrained" | "minimum" | "productive" | "highFatigue" | "overdoing";
}

export interface TrainingBackup {
  version: 1 | 2 | 3;
  exportedAt: string;
  profile: UserProfile;
  workouts: WorkoutSession[];
  cardio: CardioSession[];
  recovery: RecoverySession[];
  metrics: BodyMetric[];
  readiness: ReadinessCheckIn[];
  coachNotes: CoachNote[];
  coachProviderConfig: CoachProviderConfig;
  customExercises: Exercise[];
  personalExerciseDefinitions?: PersonalExerciseDefinition[];
  personalExerciseDefinitionsRevision?: string | null;
  gamification: GamificationState;
  /** Set by "Delete my data": a copy from before the newest reset loses when two copies are merged. */
  resetEpoch?: string;
}

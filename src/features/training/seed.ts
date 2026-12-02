import { applyPersonalExerciseDefinition } from "./exerciseOverrides";
import type { PersonalExerciseDefinition } from "./types";
import { enrichExercise, expandedExercises } from "./libraryContent";
import { MERGED_EXERCISES } from "./exerciseGrips";
import type {
  BodyMetric,
  CardioSession,
  CoachNote,
  CoachProviderConfig,
  Exercise,
  ExerciseCategory,
  ExerciseDifficulty,
  ExerciseGoal,
  MovementPattern,
  MuscleGroup,
  ReadinessCheckIn,
  RecoverySession,
  RiskLevel,
  SetEntry,
  TrainingBlock,
  TrainingBlockId,
  TrainingBackup,
  UserProfile,
  WorkoutSession
} from "./types";
import { REWARD_CATALOG, addCatalogReward, createDefaultGamificationState, setHabitEnabled } from "./gamification";
import { createDefaultCoachNote, createDefaultCoachProviderConfig, createDefaultReadinessCheckIn } from "./adaptiveCoach";

type ExerciseSeed = {
  name: string;
  category: ExerciseCategory;
  primary: MuscleGroup[];
  secondary?: MuscleGroup[];
  pattern: MovementPattern;
  equipment: string[];
  difficulty?: ExerciseDifficulty;
  goals?: ExerciseGoal[];
  dropset?: boolean;
  superset?: boolean;
  main?: boolean;
  reps?: [number, number];
  rest?: [number, number];
  substitutions?: string[];
  cues?: string[];
  warnings?: string[];
  risk?: RiskLevel;
  circuitOnly?: boolean;
};

const slug = (value: string) =>
  value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");

const exercise = (seed: ExerciseSeed): Exercise => ({
  id: slug(seed.name),
  name: seed.name,
  category: seed.category,
  primaryMuscles: seed.primary,
  secondaryMuscles: seed.secondary ?? [],
  movementPattern: seed.pattern,
  equipment: seed.equipment,
  difficulty: seed.difficulty ?? "medium",
  goals: seed.goals ?? ["strength", "hypertrophy"],
  suitableForDropsets: seed.dropset ?? false,
  suitableForSupersets: seed.superset ?? true,
  mainLift: seed.main ?? false,
  suggestedRepRange: seed.reps ?? [6, 12],
  suggestedRestSeconds: seed.rest ?? [90, 150],
  substitutions: seed.substitutions?.map(slug) ?? [],
  techniqueCues: seed.cues ?? ["Control the eccentric", "Keep two reps in reserve unless planned"],
  warnings: seed.warnings ?? [],
  riskLevel: seed.risk ?? "medium",
  ...(seed.circuitOnly ? { circuitOnly: true } : {})
});

export const trainingBlocks: TrainingBlock[] = [
  {
    id: "strength",
    name: "Strength Focus",
    summary: "Heavy 3-6 rep work, enough accessories to keep muscle while cutting.",
    emphasis: { strength: 65, hypertrophy: 25, explosive: 10, conditioning: 0 },
    guidance: ["Prioritize main lifts early", "Keep most cardio easy", "Use dropsets sparingly"]
  },
  {
    id: "hypertrophy",
    name: "Hypertrophy Support",
    summary: "More 6-15 rep work near failure, still protecting strength exposure.",
    emphasis: { strength: 25, hypertrophy: 60, explosive: 0, conditioning: 15 },
    guidance: ["Add controlled accessory volume", "Stop most sets with 1-3 RIR", "Use safe isolation dropsets"]
  },
  {
    id: "explosive",
    name: "Explosive / Athletic",
    summary: "Low-fatigue power work before strength maintenance.",
    emphasis: { strength: 40, hypertrophy: 20, explosive: 30, conditioning: 10 },
    guidance: ["Do explosive sets fresh", "Rest enough for speed", "Avoid turning power work into cardio"]
  },
  {
    id: "workCapacity",
    name: "Endurance / Work Capacity",
    summary: "More conditioning and higher-rep accessories while keeping heavy anchors.",
    emphasis: { strength: 30, hypertrophy: 25, explosive: 5, conditioning: 40 },
    guidance: ["Keep one hard conditioning day", "Use circuits only away from heavy strength", "Watch lower-body fatigue"]
  },
  {
    id: "cutRecomp",
    name: "Cut / Recomp",
    summary: "Moderate volume, strength preservation, protein and fatigue discipline.",
    emphasis: { strength: 60, hypertrophy: 25, explosive: 10, conditioning: 5 },
    guidance: ["Hold strength signals", "Do not chase fatigue", "Increase easy activity before adding intervals"]
  },
  {
    id: "deload",
    name: "Deload / Recovery",
    summary: "Lower hard sets, movement quality, easy cardio, and recovery habits.",
    emphasis: { strength: 25, hypertrophy: 15, explosive: 5, conditioning: 15 },
    guidance: ["Cut hard sets hard", "Keep movement crisp", "Use easy cardio and mobility", "Resume harder work when readiness rebounds"]
  }
];

export const demoProfile: UserProfile = {
  id: "demo-user",
  name: "Pontus",
  heightCm: 198,
  weightKg: 112,
  estimatedBodyFatRange: "20-30%",
  primaryGoals: ["strength", "health", "fatLoss"],
  bodyCompMode: "cut",
  weeklyTrainingAvailability: 4,
  preferredTrainingSplit: "3-day full body",
  cardioPreferences: ["running", "crosstrainer", "walking"],
  recoveryPreferences: ["sauna", "cold shower", "contrast", "rest days"],
  injuryNotes: "No seeded limitations. Flag pain and adjust if joints feel off.",
  updatedAt: new Date().toISOString()
};

export const exercises: Exercise[] = [
  exercise({
    name: "Back squat",
    category: "squat/quad dominant",
    primary: ["quads", "glutes"],
    secondary: ["hamstrings", "abs", "lowerBack"],
    pattern: "squat",
    equipment: ["barbell", "rack"],
    difficulty: "technical",
    goals: ["strength", "hypertrophy"],
    main: true,
    reps: [3, 8],
    rest: [180, 240],
    substitutions: ["front squat", "hack squat", "leg press", "split squat"],
    cues: ["Brace before the descent", "Drive through mid-foot", "Keep knees tracking over toes"],
    warnings: ["Avoid dropsets on heavy squats"],
    risk: "high"
  }),
  exercise({
    name: "Front squat",
    category: "squat/quad dominant",
    primary: ["quads", "abs"],
    secondary: ["glutes", "upperBackTraps"],
    pattern: "squat",
    equipment: ["barbell", "rack"],
    difficulty: "technical",
    main: true,
    reps: [3, 8],
    rest: [180, 240],
    substitutions: ["back squat", "hack squat", "leg press", "goblet squat"],
    warnings: ["Keep load conservative if upper back position breaks"],
    risk: "high"
  }),
  exercise({
    name: "Leg press",
    category: "squat/quad dominant",
    primary: ["quads", "glutes"],
    secondary: ["hamstrings"],
    pattern: "squat",
    equipment: ["machine"],
    dropset: true,
    main: true,
    reps: [6, 15],
    rest: [120, 180],
    substitutions: ["hack squat", "front squat", "goblet squat", "split squat"],
    warnings: ["Do not bottom out pelvis under heavy load"]
  }),
  exercise({
    name: "Hack squat",
    category: "squat/quad dominant",
    primary: ["quads", "glutes"],
    secondary: ["hamstrings"],
    pattern: "squat",
    equipment: ["machine"],
    dropset: true,
    main: true,
    substitutions: ["leg press", "front squat", "split squat", "goblet squat"]
  }),
  exercise({
    name: "Trap bar deadlift",
    category: "hinge/posterior chain",
    primary: ["glutes", "hamstrings", "quads"],
    secondary: ["upperBackTraps", "forearmsGrip", "lowerBack"],
    pattern: "hinge",
    equipment: ["trap bar"],
    difficulty: "technical",
    main: true,
    reps: [3, 6],
    rest: [180, 240],
    substitutions: ["conventional deadlift", "romanian deadlift", "hip thrust"],
    warnings: ["Avoid high-rep fatigue grinders"],
    risk: "high"
  }),
  exercise({
    name: "Conventional deadlift",
    category: "hinge/posterior chain",
    primary: ["hamstrings", "glutes", "lowerBack"],
    secondary: ["upperBackTraps", "forearmsGrip", "lats"],
    pattern: "hinge",
    equipment: ["barbell"],
    difficulty: "technical",
    main: true,
    reps: [2, 6],
    rest: [180, 300],
    substitutions: ["trap bar deadlift", "romanian deadlift", "hip thrust"],
    warnings: ["No dropsets; stop if back position changes"],
    risk: "high"
  }),
  exercise({
    name: "Romanian deadlift",
    category: "hinge/posterior chain",
    primary: ["hamstrings", "glutes"],
    secondary: ["lowerBack", "forearmsGrip"],
    pattern: "hinge",
    equipment: ["barbell", "dumbbells"],
    difficulty: "technical",
    main: true,
    reps: [5, 10],
    rest: [150, 240],
    substitutions: ["trap bar deadlift", "hip thrust", "lying/seated leg curl"],
    warnings: ["Avoid dropsets when loaded heavy"],
    risk: "high"
  }),
  exercise({
    name: "Bench press",
    category: "horizontal press",
    primary: ["chest", "triceps"],
    secondary: ["frontDelts"],
    pattern: "horizontalPush",
    equipment: ["barbell", "bench"],
    difficulty: "technical",
    main: true,
    reps: [3, 8],
    rest: [150, 240],
    substitutions: ["incline dumbbell press", "machine chest press", "push-up"],
    warnings: ["Avoid triceps-to-failure supersets before heavy bench"],
    risk: "medium"
  }),
  exercise({
    name: "Incline dumbbell press",
    category: "horizontal press",
    primary: ["chest", "frontDelts"],
    secondary: ["triceps"],
    pattern: "horizontalPush",
    equipment: ["dumbbells", "bench"],
    main: true,
    reps: [6, 12],
    rest: [120, 180],
    substitutions: ["bench press", "machine chest press", "cable fly"]
  }),
  exercise({
    name: "Overhead press",
    category: "vertical press",
    primary: ["frontDelts", "triceps"],
    secondary: ["sideDelts", "upperBackTraps", "abs"],
    pattern: "verticalPush",
    equipment: ["barbell", "dumbbells"],
    difficulty: "technical",
    main: true,
    reps: [3, 8],
    rest: [150, 240],
    substitutions: ["seated dumbbell press", "incline dumbbell press", "lateral raise"],
    warnings: ["Avoid dropsets when load is heavy"],
    risk: "medium"
  }),
  exercise({
    name: "Barbell row",
    category: "horizontal pull",
    primary: ["upperBackTraps", "lats"],
    secondary: ["biceps", "forearmsGrip", "lowerBack"],
    pattern: "horizontalPull",
    equipment: ["barbell"],
    difficulty: "technical",
    main: true,
    reps: [5, 10],
    rest: [120, 180],
    substitutions: ["chest-supported row", "cable row", "one-arm dumbbell row"],
    warnings: ["Avoid pairing with deadlifts to fatigue"],
    risk: "medium"
  }),
  exercise({
    name: "Chest-supported row",
    category: "horizontal pull",
    primary: ["upperBackTraps", "lats"],
    secondary: ["rearDelts", "biceps"],
    pattern: "horizontalPull",
    equipment: ["machine", "dumbbells", "bench"],
    main: true,
    reps: [6, 12],
    rest: [120, 180],
    substitutions: ["cable row", "one-arm dumbbell row", "barbell row"]
  }),
  exercise({
    name: "Pull-up",
    category: "vertical pull",
    primary: ["lats", "biceps"],
    secondary: ["upperBackTraps", "forearmsGrip", "abs"],
    pattern: "verticalPull",
    equipment: ["pull-up bar"],
    difficulty: "hard",
    main: true,
    reps: [3, 10],
    rest: [120, 180],
    substitutions: ["lat pulldown", "assisted pull-up"]
  }),
  exercise({
    name: "Lat pulldown",
    category: "vertical pull",
    primary: ["lats"],
    secondary: ["biceps", "upperBackTraps"],
    pattern: "verticalPull",
    equipment: ["cable", "machine"],
    dropset: true,
    reps: [8, 15],
    rest: [90, 150],
    substitutions: ["pull-up", "assisted pull-up", "straight-arm pulldown"]
  }),
  exercise({
    name: "Hip thrust",
    category: "hinge/posterior chain",
    primary: ["glutes"],
    secondary: ["hamstrings", "abs"],
    pattern: "hinge",
    equipment: ["barbell", "machine"],
    main: true,
    reps: [6, 12],
    rest: [120, 180],
    substitutions: ["romanian deadlift", "trap bar deadlift", "split squat"]
  }),
  exercise({
    name: "Split squat",
    category: "squat/quad dominant",
    primary: ["quads", "glutes"],
    secondary: ["hamstrings", "calves"],
    pattern: "singleLeg",
    equipment: ["dumbbells", "bench"],
    difficulty: "hard",
    reps: [6, 12],
    rest: [90, 150],
    substitutions: ["leg press", "hack squat", "front squat"],
    warnings: ["Avoid heavy dropsets if balance degrades"]
  }),
  exercise({
    name: "Cable row",
    category: "horizontal pull",
    primary: ["upperBackTraps", "lats"],
    secondary: ["biceps", "rearDelts"],
    pattern: "horizontalPull",
    equipment: ["cable"],
    dropset: true,
    substitutions: ["single-arm cable row", "kneeling high-pulley row", "chest-supported row", "barbell row"]
  }),
  exercise({
    name: "Single-arm cable row",
    category: "horizontal pull",
    primary: ["upperBackTraps", "lats"],
    secondary: ["rearDelts", "biceps", "forearmsGrip"],
    pattern: "horizontalPull",
    equipment: ["cable"],
    dropset: true,
    reps: [8, 15],
    rest: [75, 120],
    substitutions: ["cable row", "chest-supported row", "kneeling high-pulley row"],
    cues: ["Let the shoulder blade reach, then row elbow toward hip", "Keep torso still enough that the cable does not turn into a twist", "Pause briefly in the squeezed position"],
    risk: "low"
  }),
  exercise({
    name: "Kneeling high-pulley row",
    category: "vertical pull",
    primary: ["lats", "upperBackTraps"],
    secondary: ["biceps", "rearDelts", "abs"],
    pattern: "verticalPull",
    equipment: ["cable"],
    dropset: true,
    reps: [10, 15],
    rest: [75, 120],
    substitutions: ["lat pulldown", "straight-arm pulldown", "single-arm cable row"],
    cues: ["Kneel tall and pull elbows down toward your ribs", "Keep ribs stacked instead of leaning back hard", "Use straps only if grip is limiting the back work"],
    risk: "low"
  }),
  exercise({
    name: "Straight-arm pulldown",
    category: "vertical pull",
    primary: ["lats"],
    secondary: ["upperBackTraps", "triceps", "abs"],
    pattern: "verticalPull",
    equipment: ["cable", "rope", "straight bar"],
    dropset: true,
    reps: [10, 20],
    rest: [60, 90],
    substitutions: ["lat pulldown", "kneeling high-pulley row", "cable row"],
    cues: ["Hinge slightly, keep elbows softly bent, and drive handles toward pockets", "Stop before shoulders roll forward", "Use this as low-fatigue lat work, not a triceps pressdown"],
    risk: "low"
  }),
  exercise({
    name: "Leg extension",
    category: "squat/quad dominant",
    primary: ["quads"],
    pattern: "squat",
    equipment: ["machine"],
    dropset: true,
    reps: [10, 20],
    rest: [60, 90],
    substitutions: ["hack squat", "leg press", "split squat"],
    risk: "low"
  }),
  exercise({
    name: "Lying/seated leg curl",
    category: "hinge/posterior chain",
    primary: ["hamstrings"],
    pattern: "hinge",
    equipment: ["machine"],
    dropset: true,
    reps: [10, 20],
    rest: [60, 90],
    substitutions: ["romanian deadlift", "hip thrust"],
    risk: "low"
  }),
  exercise({
    name: "Cable fly",
    category: "horizontal press",
    primary: ["chest"],
    secondary: ["frontDelts"],
    pattern: "horizontalPush",
    equipment: ["cable"],
    dropset: true,
    reps: [10, 20],
    rest: [60, 90],
    substitutions: ["standing cable fly", "high-to-low cable fly", "low-to-high cable fly", "pec deck"],
    risk: "low"
  }),
  exercise({
    name: "Standing cable fly",
    category: "horizontal press",
    primary: ["chest"],
    secondary: ["frontDelts", "abs"],
    pattern: "horizontalPush",
    equipment: ["cable"],
    dropset: true,
    reps: [10, 20],
    rest: [60, 90],
    substitutions: ["high-to-low cable fly", "low-to-high cable fly", "cable fly", "pec deck"],
    cues: ["Set cables around chest height and bring handles together in a hugging arc", "Keep ribs down and shoulder blades controlled", "Stop with a stretch you can control, not a shoulder crank"],
    risk: "low"
  }),
  exercise({
    name: "High-to-low cable fly",
    category: "horizontal press",
    primary: ["chest"],
    secondary: ["frontDelts", "abs"],
    pattern: "horizontalPush",
    equipment: ["cable"],
    dropset: true,
    reps: [10, 20],
    rest: [60, 90],
    substitutions: ["standing cable fly", "low-to-high cable fly", "cable fly", "pec deck"],
    cues: ["Start with pulleys high and sweep hands down toward lower chest", "Keep a soft elbow bend and avoid turning it into a press", "Use this when you want a stable chest pump without heavy joint load"],
    risk: "low"
  }),
  exercise({
    name: "Low-to-high cable fly",
    category: "horizontal press",
    primary: ["chest"],
    secondary: ["frontDelts", "sideDelts", "abs"],
    pattern: "horizontalPush",
    equipment: ["cable"],
    dropset: true,
    reps: [10, 20],
    rest: [60, 90],
    substitutions: ["standing cable fly", "high-to-low cable fly", "incline dumbbell press", "pec deck"],
    cues: ["Start with pulleys low and bring handles up toward upper chest", "Keep shoulders down as the hands rise", "Choose lighter load if front delts take over"],
    risk: "low"
  }),
  exercise({
    name: "Pec deck",
    category: "horizontal press",
    primary: ["chest"],
    pattern: "horizontalPush",
    equipment: ["machine"],
    dropset: true,
    reps: [10, 20],
    rest: [60, 90],
    substitutions: ["standing cable fly", "cable fly", "high-to-low cable fly", "incline dumbbell press"],
    risk: "low"
  }),
  exercise({
    name: "Lateral raise",
    category: "shoulders",
    primary: ["sideDelts"],
    secondary: ["upperBackTraps"],
    pattern: "shoulderIsolation",
    equipment: ["dumbbells", "cable", "machine"],
    dropset: true,
    reps: [12, 25],
    rest: [45, 90],
    substitutions: ["machine lateral raise", "cable lateral raise", "overhead press"],
    risk: "low"
  }),
  exercise({
    name: "Rear delt fly",
    category: "shoulders",
    primary: ["rearDelts"],
    secondary: ["upperBackTraps", "rotatorCuffScapula"],
    pattern: "shoulderIsolation",
    equipment: ["dumbbells", "machine", "cable"],
    dropset: true,
    reps: [12, 25],
    rest: [45, 90],
    substitutions: ["face pull", "band pull-apart"],
    risk: "low"
  }),
  exercise({
    name: "Face pull",
    category: "rotator cuff / scapular control",
    primary: ["rearDelts", "rotatorCuffScapula"],
    secondary: ["upperBackTraps"],
    pattern: "prehab",
    equipment: ["cable", "band"],
    goals: ["prehab", "hypertrophy"],
    dropset: false,
    reps: [15, 25],
    rest: [45, 75],
    substitutions: ["band pull-apart", "rear delt fly", "cable external rotation"],
    risk: "low"
  }),
  exercise({
    name: "Biceps curl",
    category: "arms",
    primary: ["biceps"],
    secondary: ["forearmsGrip"],
    pattern: "armIsolation",
    equipment: ["dumbbells", "barbell", "cable"],
    dropset: true,
    reps: [8, 15],
    rest: [45, 90],
    substitutions: ["hammer curl", "reverse curl"],
    risk: "low"
  }),
  exercise({
    name: "Hammer curl",
    category: "arms",
    primary: ["biceps", "forearmsGrip"],
    pattern: "armIsolation",
    equipment: ["dumbbells", "cable"],
    dropset: true,
    reps: [8, 15],
    rest: [45, 90],
    substitutions: ["biceps curl", "reverse curl"],
    risk: "low"
  }),
  exercise({
    name: "Reverse curl",
    category: "grip/forearms",
    primary: ["forearmsGrip", "biceps"],
    pattern: "armIsolation",
    equipment: ["barbell", "cable"],
    dropset: true,
    reps: [10, 20],
    rest: [45, 90],
    substitutions: ["hammer curl", "reverse wrist curl", "cable reverse wrist curl"],
    risk: "low"
  }),
  exercise({
    name: "Triceps pushdown",
    category: "arms",
    primary: ["triceps"],
    pattern: "armIsolation",
    equipment: ["cable"],
    dropset: true,
    reps: [8, 20],
    rest: [45, 90],
    substitutions: ["overhead triceps extension", "dips", "close-grip push-up"],
    risk: "low"
  }),
  exercise({
    name: "Overhead triceps extension",
    category: "arms",
    primary: ["triceps"],
    secondary: ["abs"],
    pattern: "armIsolation",
    equipment: ["dumbbell", "cable"],
    dropset: true,
    reps: [10, 20],
    rest: [45, 90],
    substitutions: ["triceps pushdown", "dips", "close-grip push-up"],
    risk: "low"
  }),
  exercise({
    name: "Russian dip",
    category: "horizontal press",
    primary: ["triceps", "chest"],
    secondary: ["frontDelts", "abs"],
    pattern: "horizontalPush",
    equipment: ["parallel bars", "dip bars", "bodyweight"],
    difficulty: "hard",
    goals: ["strength", "hypertrophy"],
    reps: [3, 8],
    rest: [90, 150],
    substitutions: ["triceps pushdown", "overhead triceps extension", "bench press"],
    cues: ["Use parallel bars and move from forearms to hands with control", "Keep shoulders depressed and elbows tracking cleanly", "Stop well before wrist or front-shoulder irritation"],
    warnings: ["Advanced bodyweight press; skip if wrists, elbows, or shoulders feel sketchy"],
    risk: "medium"
  }),
  exercise({
    name: "Calf raise",
    category: "calves",
    primary: ["calves"],
    pattern: "calf",
    equipment: ["machine", "dumbbells"],
    dropset: true,
    reps: [10, 25],
    rest: [45, 90],
    substitutions: ["standing calf raise", "seated calf raise"],
    risk: "low"
  }),
  exercise({
    name: "Cable crunch",
    category: "core",
    primary: ["abs"],
    secondary: ["obliques"],
    pattern: "core",
    equipment: ["cable"],
    reps: [10, 20],
    rest: [45, 90],
    substitutions: ["ab crunch machine", "exercise ball crunch", "pallof press"],
    risk: "low"
  }),
  exercise({
    name: "Ab crunch machine",
    category: "core",
    primary: ["abs"],
    secondary: ["obliques"],
    pattern: "core",
    equipment: ["machine"],
    dropset: true,
    reps: [10, 20],
    rest: [45, 90],
    substitutions: ["cable crunch", "exercise ball crunch", "pallof press"],
    cues: ["Set the pad so ribs can curl toward pelvis without yanking the neck", "Exhale through the crunch and pause briefly", "Keep hips pinned instead of turning it into a hip-flexor pull"],
    risk: "low"
  }),
  exercise({
    name: "Exercise ball crunch",
    category: "core",
    primary: ["abs"],
    secondary: ["obliques"],
    pattern: "core",
    equipment: ["pilates ball", "exercise ball"],
    goals: ["hypertrophy", "prehab"],
    reps: [12, 25],
    rest: [45, 75],
    substitutions: ["ab crunch machine", "cable crunch", "forearm plank scissor kicks"],
    cues: ["Let the ball support the lower back and move through a controlled curl", "Ribs go toward pelvis; avoid just nodding the head", "Use slow reps when you want abs without loading the spine heavily"],
    risk: "low"
  }),
  exercise({
    name: "Pallof press",
    category: "core",
    primary: ["obliques", "abs"],
    secondary: ["rotatorCuffScapula"],
    pattern: "core",
    equipment: ["cable", "band"],
    goals: ["prehab", "hypertrophy"],
    reps: [10, 20],
    rest: [45, 75],
    substitutions: ["cable crunch", "mountain climber", "forearm plank scissor kicks"],
    risk: "low"
  }),
  exercise({
    name: "Spiderman crawl",
    category: "core",
    primary: ["abs", "obliques"],
    secondary: ["frontDelts", "chest", "quads", "glutes"],
    pattern: "core",
    equipment: ["bodyweight"],
    goals: ["endurance", "prehab"],
    reps: [10, 30],
    rest: [30, 75],
    substitutions: ["mountain climber", "forearm plank foam-roller step-over", "forearm plank scissor kicks"],
    cues: ["Move opposite hand and foot with hips low and controlled", "Keep ribs tucked so it stays core-driven", "Use short crisp steps instead of rushing sloppy reps"],
    risk: "low"
  }),
  exercise({
    name: "Mountain climber",
    category: "core",
    primary: ["abs", "quads"],
    secondary: ["frontDelts", "chest", "obliques"],
    pattern: "core",
    equipment: ["bodyweight"],
    goals: ["endurance", "prehab"],
    reps: [20, 60],
    rest: [30, 75],
    substitutions: ["spiderman crawl", "forearm plank scissor kicks", "pallof press"],
    cues: ["Keep hands under shoulders and drive knees without bouncing the low back", "Pick a pace you can keep clean", "Use as a short finisher, not before heavy pressing"],
    risk: "low"
  }),
  exercise({
    name: "Forearm plank foam-roller step-over",
    category: "core",
    primary: ["abs", "obliques"],
    secondary: ["quads", "glutes", "frontDelts"],
    pattern: "core",
    equipment: ["bodyweight", "foam roller", "mat"],
    goals: ["endurance", "prehab"],
    reps: [8, 20],
    rest: [30, 75],
    substitutions: ["forearm plank scissor kicks", "spiderman crawl", "mountain climber"],
    cues: ["Set up on forearms with a foam roller beside the feet", "Lift feet over the roller without letting hips twist", "Use controlled reps; stop if hip flexors or low back take over"],
    risk: "low"
  }),
  exercise({
    name: "Forearm plank scissor kicks",
    category: "core",
    primary: ["abs", "obliques"],
    secondary: ["quads", "glutes", "frontDelts"],
    pattern: "core",
    equipment: ["bodyweight", "mat"],
    goals: ["endurance", "prehab"],
    reps: [20, 60],
    rest: [30, 75],
    substitutions: ["forearm plank foam-roller step-over", "mountain climber", "exercise ball crunch"],
    cues: ["Stay on forearms and alternate small scissor kicks from a strong plank", "Keep hips quiet and ribs tucked", "Make the leg movement smaller if the low back starts moving"],
    risk: "low"
  }),
  // Kettlebell set (user request 2026-11-17: a beginner-friendly 20-min kettlebell AMRAP). Swing lives in the
  // expanded library; these are the rest of that circuit. circuitOnly: the automatic gym plan does not pick them.
  exercise({
    name: "Kettlebell bent-over row",
    category: "horizontal pull",
    primary: ["lats", "upperBackTraps"],
    secondary: ["biceps", "rearDelts", "lowerBack"],
    pattern: "horizontalPull",
    equipment: ["kettlebell"],
    goals: ["strength", "hypertrophy", "endurance"],
    reps: [8, 15],
    rest: [45, 90],
    substitutions: ["seated machine row", "kettlebell clean"],
    cues: ["Hinge to about 45 degrees with a flat back and soft knees, bell hanging under the shoulders", "Row the bell to the lower ribs with the elbows close", "Lower under control without letting the back round"],
    risk: "low",
    circuitOnly: true
  }),
  exercise({
    name: "Kettlebell clean",
    category: "hinge/posterior chain",
    primary: ["glutes", "hamstrings"],
    secondary: ["upperBackTraps", "forearmsGrip", "frontDelts"],
    pattern: "hinge",
    equipment: ["kettlebell"],
    difficulty: "technical",
    goals: ["explosive", "endurance", "strength"],
    reps: [5, 10],
    rest: [60, 120],
    substitutions: ["kettlebell swing", "kettlebell bent-over row"],
    cues: ["Hike the bell back like a swing, then drive the hips", "Keep the bell close and let the hand slip around it so it lands softly in the rack", "Rack with a straight wrist and the elbow tucked to the ribs"],
    warnings: ["If the bell bangs the forearm, go lighter and keep the path closer to the body."],
    risk: "medium",
    circuitOnly: true
  }),
  exercise({
    name: "Kettlebell crush press",
    category: "horizontal press",
    primary: ["chest", "triceps"],
    secondary: ["frontDelts", "abs"],
    pattern: "horizontalPush",
    equipment: ["kettlebell"],
    goals: ["hypertrophy", "endurance", "strength"],
    reps: [8, 15],
    rest: [45, 90],
    substitutions: ["kettlebell horn push-up", "push-up"],
    cues: ["Squeeze the bell by the horns at chest height", "Press straight forward until the arms are long, squeezing the whole time", "Bring it back to the chest without leaning back"],
    risk: "low",
    circuitOnly: true
  }),
  exercise({
    name: "Kettlebell around the world",
    category: "core",
    primary: ["obliques", "abs"],
    secondary: ["forearmsGrip", "upperBackTraps", "frontDelts"],
    pattern: "core",
    equipment: ["kettlebell"],
    goals: ["endurance", "prehab"],
    reps: [5, 10],
    rest: [30, 60],
    substitutions: ["kettlebell crush press"],
    cues: ["Stand tall and brace, then pass the bell around your waist from hand to hand", "Keep the hips still: the bell travels, the torso does not", "Do the reps one direction, then switch direction"],
    risk: "low",
    circuitOnly: true
  }),
  exercise({
    name: "Kettlebell reverse lunge",
    category: "squat/quad dominant",
    primary: ["quads", "glutes"],
    secondary: ["hamstrings", "abs"],
    pattern: "singleLeg",
    equipment: ["kettlebell"],
    goals: ["strength", "hypertrophy", "endurance"],
    reps: [6, 12],
    rest: [45, 90],
    substitutions: ["reverse lunge", "goblet squat"],
    cues: ["Hold the bell at your chest by the horns or in the rack", "Step back and lower the back knee toward the floor", "Drive through the front foot to stand tall, then switch legs"],
    risk: "low",
    circuitOnly: true
  }),
  // Upper-body kettlebell complex (2026-12-02, from a post the user saved): one bell, 6 reps of each, back to back.
  exercise({
    name: "Kettlebell pullover + triceps extension",
    category: "arms",
    primary: ["lats", "triceps"],
    secondary: ["chest", "abs"],
    pattern: "armIsolation",
    equipment: ["kettlebell", "mat"],
    goals: ["hypertrophy", "endurance"],
    reps: [6, 12],
    rest: [45, 90],
    substitutions: ["dumbbell pullover", "lying triceps extension"],
    cues: ["Lie on your back holding the bell by the horns above your chest; keep ribs down and core tight", "Lower it slowly behind your head with control: let the shoulders move, not your lower back", "Bring it back over the chest, then bend only the elbows for a triceps extension, elbows pointing forward"],
    risk: "low",
    circuitOnly: true
  }),
  exercise({
    name: "Kettlebell curl + press-out",
    category: "arms",
    primary: ["biceps", "chest"],
    secondary: ["frontDelts", "triceps", "forearmsGrip"],
    pattern: "horizontalPush",
    equipment: ["kettlebell"],
    goals: ["hypertrophy", "endurance"],
    reps: [6, 12],
    rest: [45, 90],
    substitutions: ["biceps curl", "kettlebell crush press"],
    cues: ["Curl the bell by the horns with the elbows close to your sides", "Press it straight out from the chest with control: don't rush it", "Keep the wrists neutral and squeeze the chest at full extension, then bring it back and lower"],
    risk: "low",
    circuitOnly: true
  }),
  exercise({
    name: "Kettlebell crush curl to press",
    category: "shoulders",
    primary: ["biceps", "frontDelts"],
    secondary: ["triceps", "abs", "forearmsGrip"],
    pattern: "verticalPush",
    equipment: ["kettlebell"],
    goals: ["hypertrophy", "endurance"],
    reps: [6, 10],
    rest: [45, 90],
    substitutions: ["kettlebell curl + press-out", "overhead press"],
    cues: ["Crush the bell between your palms for full upper-body tension and curl it to the chest", "Keep the shoulders packed and press straight overhead", "Brace and don't arch your back; lower to the chest, then to the start"],
    risk: "low",
    circuitOnly: true
  }),
  exercise({
    name: "Kettlebell upright row",
    category: "shoulders",
    primary: ["sideDelts", "upperBackTraps"],
    secondary: ["biceps", "forearmsGrip"],
    pattern: "shoulderIsolation",
    equipment: ["kettlebell"],
    goals: ["hypertrophy", "endurance"],
    reps: [6, 12],
    rest: [45, 90],
    substitutions: ["lateral raise", "face pull"],
    cues: ["Hold the bell by the horns and lead with the elbows", "Keep the bell close to your body", "Keep the shoulders down instead of shrugging, and move with control"],
    warnings: ["Stop around chest height, or swap for lateral raises, if the front of the shoulder pinches."],
    risk: "medium",
    circuitOnly: true
  }),
  exercise({
    name: "Kettlebell halo",
    category: "shoulders",
    primary: ["rotatorCuffScapula", "frontDelts"],
    secondary: ["abs", "upperBackTraps", "triceps"],
    pattern: "prehab",
    equipment: ["kettlebell"],
    goals: ["prehab", "endurance"],
    reps: [6, 10],
    rest: [30, 60],
    substitutions: ["kettlebell around the world", "face pull"],
    cues: ["Hold the bell upside down by the horns at chest height", "Circle it slowly around your head, close to the head, alternating direction", "Keep the core braced and don't lean back: think shoulder mobility and control"],
    risk: "low",
    circuitOnly: true
  }),
  exercise({
    name: "Kettlebell horn push-up",
    category: "horizontal press",
    primary: ["chest", "triceps"],
    secondary: ["frontDelts", "abs"],
    pattern: "horizontalPush",
    equipment: ["kettlebell"],
    goals: ["strength", "hypertrophy", "endurance"],
    reps: [6, 15],
    rest: [45, 90],
    substitutions: ["push-up", "kettlebell crush press"],
    cues: ["Stand a flat-based bell on a non-slip floor and grip the horns", "Keep the body in one line and lower the chest to the handle", "Press away while keeping the bell still"],
    warnings: ["Switch to floor push-ups if the bell rocks or the floor is slippery."],
    risk: "medium",
    circuitOnly: true
  }),
  exercise({
    name: "Farmer's walk",
    category: "grip/forearms",
    primary: ["forearmsGrip", "upperBackTraps"],
    secondary: ["abs", "calves"],
    pattern: "carry",
    equipment: ["dumbbells", "kettlebells", "trap bar"],
    goals: ["strength", "endurance"],
    reps: [20, 60],
    rest: [60, 120],
    substitutions: ["dead hang", "wrist roller", "hammer curl"],
    risk: "low"
  }),
  exercise({
    name: "Dead hang",
    category: "grip/forearms",
    primary: ["forearmsGrip", "lats"],
    secondary: ["rotatorCuffScapula"],
    pattern: "carry",
    equipment: ["pull-up bar"],
    goals: ["strength", "prehab"],
    reps: [20, 60],
    rest: [60, 120],
    substitutions: ["farmer's walk", "wrist roller", "reverse curl"],
    risk: "low"
  }),
  exercise({
    name: "Reverse wrist curl",
    category: "grip/forearms",
    primary: ["forearmsGrip"],
    pattern: "armIsolation",
    equipment: ["dumbbells", "barbell"],
    goals: ["hypertrophy", "prehab"],
    reps: [15, 25],
    rest: [45, 75],
    substitutions: ["cable reverse wrist curl", "reverse curl", "wrist roller"],
    risk: "low"
  }),
  exercise({
    name: "Cable reverse wrist curl",
    category: "grip/forearms",
    primary: ["forearmsGrip"],
    pattern: "armIsolation",
    equipment: ["cable"],
    goals: ["hypertrophy", "prehab"],
    reps: [15, 25],
    rest: [45, 75],
    substitutions: ["reverse wrist curl", "reverse curl", "wrist roller"],
    risk: "low"
  }),
  exercise({
    name: "Wrist roller",
    category: "grip/forearms",
    primary: ["forearmsGrip"],
    pattern: "carry",
    equipment: ["wrist roller"],
    goals: ["strength", "endurance"],
    reps: [1, 4],
    rest: [60, 120],
    substitutions: ["reverse wrist curl", "cable reverse wrist curl", "farmer's walk"],
    risk: "low"
  }),
  exercise({
    name: "Band external rotation",
    category: "rotator cuff / scapular control",
    primary: ["rotatorCuffScapula"],
    pattern: "prehab",
    equipment: ["band"],
    goals: ["prehab"],
    reps: [12, 25],
    rest: [30, 60],
    substitutions: ["cable external rotation", "face pull", "wall slide"],
    risk: "low"
  }),
  exercise({
    name: "Cable external rotation",
    category: "rotator cuff / scapular control",
    primary: ["rotatorCuffScapula"],
    pattern: "prehab",
    equipment: ["cable"],
    goals: ["prehab"],
    reps: [12, 25],
    rest: [30, 60],
    substitutions: ["band external rotation", "face pull", "wall slide"],
    risk: "low"
  }),
  exercise({
    name: "Band pull-apart",
    category: "rotator cuff / scapular control",
    primary: ["rearDelts", "rotatorCuffScapula"],
    secondary: ["upperBackTraps"],
    pattern: "prehab",
    equipment: ["band"],
    goals: ["prehab"],
    reps: [15, 25],
    rest: [30, 60],
    substitutions: ["face pull", "rear delt fly", "y-raise"],
    risk: "low"
  }),
  exercise({
    name: "Y-raise",
    category: "rotator cuff / scapular control",
    primary: ["rotatorCuffScapula", "rearDelts"],
    pattern: "prehab",
    equipment: ["dumbbells", "bench"],
    goals: ["prehab"],
    reps: [12, 20],
    rest: [30, 60],
    substitutions: ["band pull-apart", "wall slide", "face pull"],
    risk: "low"
  }),
  exercise({
    name: "Scap push-up",
    category: "rotator cuff / scapular control",
    primary: ["rotatorCuffScapula"],
    secondary: ["chest", "triceps"],
    pattern: "prehab",
    equipment: ["bodyweight"],
    goals: ["prehab"],
    reps: [10, 20],
    rest: [30, 60],
    substitutions: ["wall slide", "serratus cable punch"],
    risk: "low"
  }),
  exercise({
    name: "Wall slide",
    category: "rotator cuff / scapular control",
    primary: ["rotatorCuffScapula"],
    pattern: "prehab",
    equipment: ["wall"],
    goals: ["prehab"],
    reps: [10, 20],
    rest: [30, 60],
    substitutions: ["scap push-up", "band external rotation", "y-raise"],
    risk: "low"
  }),
  exercise({
    name: "Serratus cable punch",
    category: "rotator cuff / scapular control",
    primary: ["rotatorCuffScapula"],
    secondary: ["abs"],
    pattern: "prehab",
    equipment: ["cable"],
    goals: ["prehab"],
    reps: [12, 20],
    rest: [30, 60],
    substitutions: ["scap push-up", "wall slide"],
    risk: "low"
  }),
  exercise({
    name: "Crosstrainer easy",
    category: "cardio",
    primary: [],
    pattern: "cardio",
    equipment: ["crosstrainer"],
    goals: ["endurance"],
    reps: [20, 40],
    rest: [0, 0],
    risk: "low"
  }),
  exercise({
    name: "Crosstrainer intervals",
    category: "cardio",
    primary: [],
    pattern: "cardio",
    equipment: ["crosstrainer"],
    goals: ["endurance"],
    reps: [10, 25],
    rest: [60, 180],
    warnings: ["Keep to one hard conditioning session per week by default"],
    risk: "medium"
  }),
  exercise({
    name: "Easy run",
    category: "cardio",
    primary: [],
    pattern: "cardio",
    equipment: ["running shoes"],
    goals: ["endurance"],
    reps: [30, 60],
    rest: [0, 0],
    risk: "low"
  }),
  exercise({
    name: "Tempo run",
    category: "cardio",
    primary: [],
    pattern: "cardio",
    equipment: ["running shoes"],
    goals: ["endurance"],
    reps: [20, 45],
    rest: [0, 0],
    warnings: ["Avoid right before heavy lower day"],
    risk: "medium"
  }),
  exercise({
    name: "Run intervals",
    category: "cardio",
    primary: [],
    pattern: "cardio",
    equipment: ["running shoes"],
    goals: ["endurance"],
    reps: [12, 30],
    rest: [60, 180],
    warnings: ["Avoid the day before heavy lower body"],
    risk: "medium"
  }),
  exercise({ name: "Walk", category: "cardio", primary: [], pattern: "cardio", equipment: ["shoes"], goals: ["endurance"], reps: [20, 90], rest: [0, 0], risk: "low" }),
  exercise({ name: "Sauna", category: "recovery", primary: [], pattern: "recovery", equipment: ["sauna"], goals: ["recovery"], reps: [10, 30], rest: [0, 0], risk: "low" }),
  exercise({ name: "Cold shower", category: "recovery", primary: [], pattern: "recovery", equipment: ["shower"], goals: ["recovery"], reps: [15, 60], rest: [0, 0], risk: "low" }),
  exercise({ name: "Contrast sauna/cold shower", category: "recovery", primary: [], pattern: "recovery", equipment: ["sauna", "shower"], goals: ["recovery"], reps: [2, 4], rest: [0, 0], risk: "medium" }),
  exercise({ name: "Mobility", category: "recovery", primary: [], pattern: "recovery", equipment: ["mat"], goals: ["recovery", "prehab"], reps: [5, 15], rest: [0, 0], risk: "low" })
];

exercises.forEach((item, index) => { exercises[index] = enrichExercise(item); });
const legacyMobility = exercises.find((item) => item.id === "mobility");
if (legacyMobility) { legacyMobility.name = "Mobility - unspecified"; legacyMobility.legacyOnly = true; }
exercises.push(...expandedExercises.filter((item) => !exercises.some((existing) => existing.id === item.id)));
// Done one side at a time: logged per side (one set covers both sides and counts as one hard set).
for (const id of ["split-squat", "single-arm-cable-row", "pallof-press", "kettlebell-reverse-lunge", "step-up", "reverse-lunge", "lateral-lunge", "bulgarian-split-squat", "single-leg-romanian-deadlift", "single-arm-dumbbell-row", "single-leg-calf-raise", "side-plank", "suitcase-carry"]) {
  const item = exercises.find((exercise) => exercise.id === id);
  if (item) item.eachSide = true;
}

const seededExercises = [...exercises];
const baseExerciseById = new Map(seededExercises.map((exercise) => [exercise.id, exercise]));
const seededExerciseIds = new Set(seededExercises.map((item) => item.id));

export const exerciseById = new Map(exercises.map((item) => [item.id, item]));

export const slugExerciseId = slug;

export function getBaseExercise(id: string) {
  return baseExerciseById.get(id);
}

export function mergeCustomExercises(customExercises: Exercise[] = [], definitions: PersonalExerciseDefinition[] = []) {
  const uniqueCustomExercises = new Map<string, Exercise>();

  for (const item of customExercises) {
    if (!item?.id || !item.name || seededExerciseIds.has(item.id)) {
      continue;
    }

    const id = item.id.startsWith("custom-") ? item.id : `custom-${slug(item.name)}`;
    uniqueCustomExercises.set(id, enrichExercise({ ...item, id }));
  }

  baseExerciseById.clear();
  for (const exercise of [...seededExercises, ...uniqueCustomExercises.values()]) baseExerciseById.set(exercise.id, exercise);

  exercises.splice(
    0,
    exercises.length,
    ...[...seededExercises, ...Array.from(uniqueCustomExercises.values()).sort((a, b) => a.name.localeCompare(b.name))].map((exercise) => applyPersonalExerciseDefinition(exercise, definitions.find((definition) => definition.id === exercise.id)))
  );

  exerciseById.clear();
  for (const item of exercises) {
    exerciseById.set(item.id, item);
  }
}

const set = (id: string, type: SetEntry["type"], reps: number, weightKg?: number, rir = 2, rpe = 8): SetEntry => ({
  id,
  type,
  reps,
  weightKg,
  rir,
  rpe,
  pain: false
});

const daysAgo = (date: Date, amount: number) => {
  const copy = new Date(date);
  copy.setDate(copy.getDate() - amount);
  return copy.toISOString();
};

export function createDemoData(now = new Date()): TrainingBackup {
  const profile = { ...demoProfile, updatedAt: now.toISOString() };
  const workouts: WorkoutSession[] = [
    {
      id: "demo-upper-strength",
      date: daysAgo(now, 2),
      sessionType: "upper strength",
      blockId: "cutRecomp",
      completed: true,
      durationMin: 74,
      notes: "Good pressing day. Kept crosstrainer easy.",
      exercises: [
        { id: "bench-entry", exerciseId: "bench-press", plannedSets: 4, targetRepRange: [4, 6], sets: [set("b1", "working", 6, 105, 2, 8), set("b2", "working", 6, 105, 1, 8.5), set("b3", "working", 5, 105, 1, 9), set("b4", "backoff", 8, 92.5, 2, 8)] },
        { id: "row-entry", exerciseId: "chest-supported-row", plannedSets: 4, targetRepRange: [8, 12], sets: [set("r1", "working", 10, 70), set("r2", "working", 10, 70), set("r3", "working", 9, 70)] },
        { id: "pulldown-entry", exerciseId: "lat-pulldown", plannedSets: 3, targetRepRange: [8, 12], sets: [set("l1", "working", 11, 82), set("l2", "working", 10, 82), set("l3", "dropset", 13, 60, 1, 9)] },
        { id: "face-entry", exerciseId: "face-pull", plannedSets: 2, targetRepRange: [15, 20], sets: [set("f1", "prehab", 18, 18, 4, 6), set("f2", "prehab", 18, 18, 4, 6)] }
      ]
    },
    {
      id: "demo-lower-strength",
      date: daysAgo(now, 5),
      sessionType: "lower strength",
      blockId: "cutRecomp",
      completed: true,
      durationMin: 82,
      notes: "Heavy enough. Did not add intervals.",
      exercises: [
        { id: "squat-entry", exerciseId: "back-squat", plannedSets: 4, targetRepRange: [3, 6], sets: [set("s1", "working", 5, 145, 2, 8), set("s2", "working", 5, 145, 1, 8.5), set("s3", "working", 4, 145, 1, 9)] },
        { id: "rdl-entry", exerciseId: "romanian-deadlift", plannedSets: 3, targetRepRange: [6, 10], sets: [set("rd1", "working", 8, 115, 2, 8), set("rd2", "working", 8, 115, 2, 8), set("rd3", "working", 7, 115, 1, 9)] },
        { id: "curl-entry", exerciseId: "lying-seated-leg-curl", plannedSets: 3, targetRepRange: [10, 15], sets: [set("lc1", "working", 12, 55), set("lc2", "working", 11, 55), set("lc3", "dropset", 12, 40, 1, 9)] },
        { id: "calf-entry", exerciseId: "calf-raise", plannedSets: 2, targetRepRange: [12, 20], sets: [set("c1", "working", 16, 90), set("c2", "working", 14, 90)] }
      ]
    }
  ];

  const cardio: CardioSession[] = [
    { id: "demo-run", date: daysAgo(now, 3), type: "running", durationMin: 52, distanceKm: 9.2, paceMinPerKm: 5.65, rpe: 6, intensity: "moderate", intervals: false, notes: "Smooth 9 km" },
    { id: "demo-cross", date: daysAgo(now, 2), type: "crosstrainer", durationMin: 28, rpe: 4, intensity: "easy", intervals: false, notes: "After upper body" }
  ];

  const recovery: RecoverySession[] = [
    {
      id: "demo-sauna",
      date: daysAgo(now, 2),
      sauna: { temperatureC: 80, durationMin: 30, rounds: 3 },
      cold: { durationSeconds: 45, timing: "between rounds" },
      contrastCycles: 3,
      subjectiveFeeling: "good",
      hydrationReminderDone: true,
      dizzinessOrHeadache: false,
      sleepImpact: "same"
    }
  ];

  const metrics: BodyMetric[] = [
    { id: "metric-4", date: daysAgo(now, 28), weightKg: 113.6, waistCm: 108, recoveryRating: 3 },
    { id: "metric-3", date: daysAgo(now, 21), weightKg: 113.1, waistCm: 107.5, recoveryRating: 4 },
    { id: "metric-2", date: daysAgo(now, 14), weightKg: 112.8, waistCm: 107, recoveryRating: 3 },
    { id: "metric-1", date: daysAgo(now, 7), weightKg: 112.3, waistCm: 106.5, recoveryRating: 4 },
    { id: "metric-now", date: now.toISOString(), weightKg: 112, waistCm: 106, recoveryRating: 4 }
  ];

  const readiness: ReadinessCheckIn[] = [
    {
      ...createDefaultReadinessCheckIn(now),
      sleepQuality: 4,
      soreness: 3,
      motivation: 4,
      stress: 2,
      note: "Default V2 demo check-in."
    }
  ];
  const coachNotes: CoachNote[] = [createDefaultCoachNote(now)];
  const coachProviderConfig: CoachProviderConfig = createDefaultCoachProviderConfig(now);

  return { version: 3, exportedAt: now.toISOString(), profile, workouts, cardio, recovery, metrics, readiness, coachNotes, coachProviderConfig, customExercises: [], gamification: demoGamification(now) };
}

export function getBlock(blockId: TrainingBlockId) {
  return trainingBlocks.find((block) => block.id === blockId) ?? trainingBlocks[0];
}

export function getExercise(exerciseId: string) {
  // Chin-up, neutral-grip pulldown and close-grip bench are grips of their base exercise now (2026-11-25).
  return exerciseById.get(exerciseId) ?? exerciseById.get(MERGED_EXERCISES[exerciseId]?.exerciseId ?? "");
}

/** The demo shows habits and rewards switched on, so every Momentum screen has something in it. */
function demoGamification(now: Date) {
  let state = createDefaultGamificationState(now);
  for (const key of ["lowMobile", "noCandy", "noPorn"] as const) state = setHabitEnabled(state, key, true, now);
  for (const reward of REWARD_CATALOG) state = addCatalogReward(state, reward.id, now);
  return state;
}

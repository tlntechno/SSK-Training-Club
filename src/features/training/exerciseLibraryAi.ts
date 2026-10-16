import {
  muscleGroups,
  type CoachExerciseCatalogItem,
  type Exercise,
  type ExerciseCategory,
  type ExerciseDifficulty,
  type ExerciseGoal,
  type LibraryExerciseAiRequest,
  type LibraryExerciseAiResponse,
  type MovementPattern,
  type MuscleGroup,
  type RiskLevel
} from "./types";

const exerciseCategories = [
  "squat/quad dominant",
  "hinge/posterior chain",
  "horizontal press",
  "vertical press",
  "horizontal pull",
  "vertical pull",
  "arms",
  "shoulders",
  "core",
  "calves",
  "grip/forearms",
  "rotator cuff / scapular control",
  "cardio",
  "mobility",
  "recovery"
] as const satisfies readonly ExerciseCategory[];

const movementPatterns = [
  "squat",
  "hinge",
  "horizontalPush",
  "verticalPush",
  "horizontalPull",
  "verticalPull",
  "singleLeg",
  "armIsolation",
  "shoulderIsolation",
  "core",
  "carry",
  "calf",
  "prehab",
  "cardio",
  "recovery"
] as const satisfies readonly MovementPattern[];

const exerciseGoals = ["strength", "hypertrophy", "explosive", "endurance", "prehab", "recovery"] as const satisfies readonly ExerciseGoal[];
const exerciseDifficulties = ["easy", "medium", "hard", "technical"] as const satisfies readonly ExerciseDifficulty[];
const riskLevels = ["low", "medium", "high"] as const satisfies readonly RiskLevel[];

const stringArraySchema = (items: Record<string, unknown>, minItems = 0, maxItems = 8) => ({
  type: "array",
  minItems,
  maxItems,
  items
});

const numberTupleSchema = (minimum: number, maximum: number) => ({
  type: "array",
  minItems: 2,
  maxItems: 2,
  items: { type: "number", minimum, maximum }
});

export const LIBRARY_EXERCISE_RESPONSE_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["exercise", "rationale", "cautions", "shouldSaveAutomatically", "source"],
  properties: {
    exercise: {
      type: "object",
      additionalProperties: false,
      required: [
        "id",
        "name",
        "category",
        "primaryMuscles",
        "secondaryMuscles",
        "movementPattern",
        "equipment",
        "difficulty",
        "goals",
        "suitableForDropsets",
        "suitableForSupersets",
        "mainLift",
        "suggestedRepRange",
        "suggestedRestSeconds",
        "substitutions",
        "techniqueCues",
        "warnings",
        "riskLevel"
      ],
      properties: {
        id: { type: "string", minLength: 1, maxLength: 80 },
        name: { type: "string", minLength: 2, maxLength: 80 },
        category: { type: "string", enum: [...exerciseCategories] },
        primaryMuscles: stringArraySchema({ type: "string", enum: [...muscleGroups] }, 0, 5),
        secondaryMuscles: stringArraySchema({ type: "string", enum: [...muscleGroups] }, 0, 8),
        movementPattern: { type: "string", enum: [...movementPatterns] },
        equipment: stringArraySchema({ type: "string", minLength: 2, maxLength: 40 }, 1, 8),
        difficulty: { type: "string", enum: [...exerciseDifficulties] },
        goals: stringArraySchema({ type: "string", enum: [...exerciseGoals] }, 1, 4),
        suitableForDropsets: { type: "boolean" },
        suitableForSupersets: { type: "boolean" },
        mainLift: { type: "boolean" },
        suggestedRepRange: numberTupleSchema(1, 90),
        suggestedRestSeconds: numberTupleSchema(0, 360),
        substitutions: stringArraySchema({ type: "string", minLength: 1, maxLength: 80 }, 0, 8),
        techniqueCues: stringArraySchema({ type: "string", minLength: 4, maxLength: 120 }, 2, 8),
        warnings: stringArraySchema({ type: "string", minLength: 4, maxLength: 140 }, 0, 6),
        riskLevel: { type: "string", enum: [...riskLevels] }
      }
    },
    rationale: stringArraySchema({ type: "string", minLength: 4, maxLength: 160 }, 1, 4),
    cautions: stringArraySchema({ type: "string", minLength: 4, maxLength: 160 }, 0, 4),
    shouldSaveAutomatically: { type: "boolean" },
    source: { type: "string", enum: ["ai"] }
  }
} as const;

const slug = (value: string) =>
  value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function cleanText(value: unknown, maxLength: number) {
  return typeof value === "string" ? value.trim().replace(/\s+/g, " ").slice(0, maxLength) : "";
}

function cleanTextArray(value: unknown, maxItems: number, maxLength: number) {
  if (!Array.isArray(value)) {
    return [];
  }

  return value
    .map((item) => cleanText(item, maxLength))
    .filter(Boolean)
    .slice(0, maxItems);
}

function isOneOf<T extends string>(value: unknown, allowed: readonly T[]): value is T {
  return typeof value === "string" && allowed.includes(value as T);
}

function cleanEnumArray<T extends string>(value: unknown, allowed: readonly T[], maxItems: number) {
  return Array.from(new Set(cleanTextArray(value, maxItems * 2, 80).filter((item): item is T => isOneOf(item, allowed)))).slice(0, maxItems);
}

function cleanTuple(value: unknown, min: number, max: number): [number, number] | null {
  if (!Array.isArray(value) || value.length !== 2 || typeof value[0] !== "number" || typeof value[1] !== "number") {
    return null;
  }

  const first = Math.round(clamp(value[0], min, max));
  const second = Math.round(clamp(value[1], min, max));
  return first <= second ? [first, second] : [second, first];
}

export function buildCustomExerciseId(name: string, existingExerciseIds: readonly string[] = []) {
  const existing = new Set(existingExerciseIds);
  const base = `custom-${slug(name) || "exercise"}`.slice(0, 72).replace(/-$/, "");
  let candidate = base;
  let suffix = 2;

  while (existing.has(candidate)) {
    candidate = `${base}-${suffix}`;
    suffix += 1;
  }

  return candidate;
}

export function sanitizeLibraryExerciseAiRequest(request: LibraryExerciseAiRequest): LibraryExerciseAiRequest {
  const availableExerciseCatalog = request.availableExerciseCatalog.slice(0, 140).map((exercise): CoachExerciseCatalogItem => ({
    id: exercise.id,
    name: exercise.name,
    category: exercise.category,
    movementPattern: exercise.movementPattern,
    primaryMuscles: exercise.primaryMuscles,
    secondaryMuscles: exercise.secondaryMuscles,
    equipment: exercise.equipment.slice(0, 6),
    riskLevel: exercise.riskLevel,
    mainLift: exercise.mainLift,
    goals: exercise.goals,
    suggestedRepRange: exercise.suggestedRepRange,
    suggestedRestSeconds: exercise.suggestedRestSeconds,
    suitableForDropsets: exercise.suitableForDropsets,
    suitableForSupersets: exercise.suitableForSupersets
  }));

  return {
    prompt: request.prompt.trim().slice(0, 900),
    userContext: {
      goals: request.userContext.goals,
      bodyCompMode: request.userContext.bodyCompMode,
      injuryNotes: request.userContext.injuryNotes?.slice(0, 400),
      preferredEquipment: request.userContext.preferredEquipment.slice(0, 16),
      guidanceStyle: request.userContext.guidanceStyle.slice(0, 8)
    },
    existingExerciseIds: request.existingExerciseIds.slice(0, 240),
    existingExerciseNames: request.existingExerciseNames.slice(0, 240),
    availableExerciseCatalog
  };
}

export function validateLibraryExerciseAiResponse(value: unknown, existingExerciseIds: readonly string[] = []): LibraryExerciseAiResponse | null {
  if (!isRecord(value) || value.shouldSaveAutomatically !== false || value.source !== "ai" || !isRecord(value.exercise)) {
    return null;
  }

  const candidate = value.exercise;
  const name = cleanText(candidate.name, 80);
  const category = isOneOf(candidate.category, exerciseCategories) ? candidate.category : null;
  const movementPattern = isOneOf(candidate.movementPattern, movementPatterns) ? candidate.movementPattern : null;
  const difficulty = isOneOf(candidate.difficulty, exerciseDifficulties) ? candidate.difficulty : null;
  const riskLevel = isOneOf(candidate.riskLevel, riskLevels) ? candidate.riskLevel : null;
  const primaryMuscles = cleanEnumArray(candidate.primaryMuscles, muscleGroups, 5);
  const secondaryMuscles = cleanEnumArray(candidate.secondaryMuscles, muscleGroups, 8).filter((muscle) => !primaryMuscles.includes(muscle));
  const goals = cleanEnumArray(candidate.goals, exerciseGoals, 4);
  const equipment = cleanTextArray(candidate.equipment, 8, 40);
  const suggestedRepRange = cleanTuple(candidate.suggestedRepRange, 1, 90);
  const suggestedRestSeconds = cleanTuple(candidate.suggestedRestSeconds, 0, 360);
  const substitutions = cleanTextArray(candidate.substitutions, 8, 80).filter((id) => existingExerciseIds.includes(id));
  const techniqueCues = cleanTextArray(candidate.techniqueCues, 8, 120);
  const warnings = cleanTextArray(candidate.warnings, 6, 140);
  const rationale = cleanTextArray(value.rationale, 4, 160);
  const cautions = cleanTextArray(value.cautions, 4, 160);

  if (!name || !category || !movementPattern || !difficulty || !riskLevel || !suggestedRepRange || !suggestedRestSeconds || equipment.length === 0 || goals.length === 0 || techniqueCues.length < 2 || rationale.length === 0) {
    return null;
  }

  if (primaryMuscles.length === 0 && category !== "cardio" && category !== "recovery") {
    return null;
  }

  const exercise: Exercise = {
    id: buildCustomExerciseId(name, existingExerciseIds),
    name,
    category,
    primaryMuscles: primaryMuscles as MuscleGroup[],
    secondaryMuscles: secondaryMuscles as MuscleGroup[],
    movementPattern,
    equipment,
    difficulty,
    goals,
    suitableForDropsets: Boolean(candidate.suitableForDropsets) && riskLevel !== "high",
    suitableForSupersets: Boolean(candidate.suitableForSupersets),
    mainLift: Boolean(candidate.mainLift) && riskLevel !== "high" && category !== "cardio" && category !== "recovery",
    suggestedRepRange,
    suggestedRestSeconds,
    substitutions,
    techniqueCues,
    warnings,
    riskLevel
  };

  return {
    exercise,
    rationale,
    cautions,
    shouldSaveAutomatically: false,
    source: "ai"
  };
}

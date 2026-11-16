import type { Exercise, ExerciseGuidance, PersonalExerciseDefinition, PersonalLoadSetup } from "./types";

const definitionKeys = new Set(["id", "name", "techniqueCues", "guidance", "loggingNotes", "assisted", "unilateral"]);
const guidanceKeys = new Set(["setup", "execution", "breathing", "mistakes", "tips"]);
const object = (value: unknown): value is Record<string, unknown> => Boolean(value && typeof value === "object" && !Array.isArray(value));
const text = (value: unknown, max: number) => typeof value === "string" && value.length <= max;
const lines = (value: unknown) => Array.isArray(value) && value.length <= 30 && value.every((line) => text(line, 1000));

/** Strict allowlist: no IDs, safety/programming fields or arbitrary JSON may be overridden. */
export function isPersonalExerciseDefinition(value: unknown): value is PersonalExerciseDefinition {
  if (!object(value) || Object.keys(value).some((key) => !definitionKeys.has(key))) return false;
  if (value.id === "__personal_exercise_sync__") return false;
  if (!text(value.id, 120) || !(value.id as string).trim() || !text(value.name, 160) || !(value.name as string).trim() || !lines(value.techniqueCues) || !text(value.loggingNotes, 2000)) return false;
  if ((value.assisted !== undefined && typeof value.assisted !== "boolean") || (value.unilateral !== undefined && typeof value.unilateral !== "boolean")) return false;
  const guidance = value.guidance;
  return guidance === undefined || (object(guidance) && Object.keys(guidance).every((key) => guidanceKeys.has(key)) && text(guidance.setup, 2000) && text(guidance.breathing, 1000) && lines(guidance.execution) && lines(guidance.mistakes) && lines(guidance.tips));
}

export function assertPersonalExerciseDefinitions(value: unknown): asserts value is PersonalExerciseDefinition[] {
  if (!Array.isArray(value) || value.length > 2000 || !value.every(isPersonalExerciseDefinition) || new Set(value.map((item) => item.id)).size !== value.length) throw new Error("Personal exercise definitions are invalid. Your existing data has not been changed.");
}

export function applyPersonalExerciseDefinition(exercise: Exercise, definition?: PersonalExerciseDefinition): Exercise {
  if (!definition || definition.id !== exercise.id || !isPersonalExerciseDefinition(definition)) return exercise;
  const personalLoadSetup = definition.assisted || definition.unilateral ? { ...(definition.assisted ? { assisted: true } : {}), ...(definition.unilateral ? { unilateral: true } : {}) } : undefined;
  return { ...exercise, name: definition.name.trim(), techniqueCues: [...definition.techniqueCues], guidance: definition.guidance ? { ...definition.guidance, execution: [...definition.guidance.execution], mistakes: [...definition.guidance.mistakes], tips: [...definition.guidance.tips] } : exercise.guidance, personalLoadSetup };
}

export function makePersonalExerciseDefinition(exercise: Exercise, loggingNotes = "", setup: PersonalLoadSetup = exercise.personalLoadSetup ?? {}): PersonalExerciseDefinition {
  const guidance: Omit<ExerciseGuidance, "sourceUrl"> | undefined = exercise.guidance ? { setup: exercise.guidance.setup, execution: [...exercise.guidance.execution], breathing: exercise.guidance.breathing, mistakes: [...exercise.guidance.mistakes], tips: [...exercise.guidance.tips] } : undefined;
  return { id: exercise.id, name: exercise.name, techniqueCues: [...exercise.techniqueCues], guidance, loggingNotes, ...(setup.assisted ? { assisted: true } : {}), ...(setup.unilateral ? { unilateral: true } : {}) };
}

import { assertPersonalExerciseDefinitions } from "./exerciseOverrides";
import type { TrainingBackup } from "./types";

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function validNumbers(value: Record<string, unknown>) {
  return ["reps", "weightKg", "heightCm", "perHandKg", "assistanceKg", "durationMin", "distanceMeters", "distanceKm", "watts", "calories", "rir", "rpe", "restSeconds", "plannedSets", "waistCm", "sleepQuality", "soreness", "stress", "motivation", "energy"].every((key) => value[key] == null || (typeof value[key] === "number" && Number.isFinite(value[key]) && value[key] >= 0));
}

export function assertTrainingBackup(value: unknown): asserts value is TrainingBackup {
  const fail = () => { throw new Error("This is not a valid training backup. Your existing data has not been changed."); };
  if (!record(value) || ![1, 2, 3].includes(Number(value.version)) || !record(value.profile)) return fail();
  if (value.personalExerciseDefinitions !== undefined) assertPersonalExerciseDefinitions(value.personalExerciseDefinitions);
  if (value.personalExerciseDefinitionsRevision !== undefined && value.personalExerciseDefinitionsRevision !== null && (typeof value.personalExerciseDefinitionsRevision !== "string" || !/^[A-Za-z0-9_-]{1,120}$/.test(value.personalExerciseDefinitionsRevision))) return fail();
  if (value.personalExerciseDefinitionsRevision != null && value.personalExerciseDefinitions === undefined) return fail();
  const profile = value.profile;
  if (!validNumbers(profile)) return fail();
  if (typeof profile.id !== "string" || typeof profile.updatedAt !== "string" || !Array.isArray(profile.primaryGoals) || !Array.isArray(profile.cardioPreferences) || !Array.isArray(profile.recoveryPreferences) || typeof profile.injuryNotes !== "string" || typeof profile.heightCm !== "number" || typeof profile.weightKg !== "number") return fail();
  for (const key of ["workouts", "cardio", "recovery", "metrics", "readiness", "coachNotes", "customExercises"]) {
    const rows = value[key];
    if (rows === undefined && ["readiness", "coachNotes", "customExercises"].includes(key)) continue;
    if (!Array.isArray(rows) || rows.length > 100000) return fail();
    const ids = new Set<string>();
    for (const row of rows) {
      if (!record(row) || typeof row.id !== "string" || !row.id || ids.has(row.id)) return fail();
      ids.add(row.id);
      if (!validNumbers(row)) return fail();
      if (key === "customExercises") {
        if (typeof row.name !== "string" || !["primaryMuscles", "secondaryMuscles", "equipment", "goals", "substitutions", "techniqueCues", "warnings", "suggestedRepRange", "suggestedRestSeconds"].every((field) => Array.isArray(row[field]))) return fail();
      } else if (typeof row.date !== "string" || !Number.isFinite(Date.parse(row.date))) return fail();
      if (key === "workouts") {
        if (!Array.isArray(row.exercises) || typeof row.completed !== "boolean") return fail();
        const entryIds = new Set<string>();
        for (const entry of row.exercises) {
          if (!record(entry) || typeof entry.id !== "string" || entryIds.has(entry.id) || typeof entry.exerciseId !== "string" || !Array.isArray(entry.sets) || !Array.isArray(entry.targetRepRange) || entry.targetRepRange.length !== 2 || typeof entry.plannedSets !== "number") return fail();
          entryIds.add(entry.id);
          if (!validNumbers(entry) || !entry.targetRepRange.every((number) => typeof number === "number" && Number.isFinite(number) && number >= 0)) return fail();
          const setIds = new Set<string>();
          for (const set of entry.sets) {
            if (!record(set) || typeof set.id !== "string" || setIds.has(set.id) || typeof set.reps !== "number" || set.reps < 0 || typeof set.type !== "string") return fail();
            setIds.add(set.id);
            if (!validNumbers(set)) return fail();
          }
        }
      }
    }
  }
  const gamification = value.gamification;
  if (gamification !== undefined && (!record(gamification) || !["quests", "completions", "rewards", "redemptions"].every((field) => Array.isArray(gamification[field])))) return fail();
}

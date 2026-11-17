import type { ExerciseEntry, SetEntry, WorkoutSession } from "./types";

export function validLoggedSet(set: SetEntry) {
  return Boolean(set.completedAt) && Number.isFinite(set.reps) && set.reps >= 0 &&
    (set.rir == null || (Number.isFinite(set.rir) && set.rir >= 0 && set.rir <= 6)) &&
    (set.rpe == null || (Number.isFinite(set.rpe) && set.rpe >= 1 && set.rpe <= 10)) &&
    [set.weightKg, set.perHandKg, set.assistanceKg, set.durationMin, set.distanceMeters, set.watts].every((value) => value == null || (Number.isFinite(value) && value >= 0)) &&
    (set.reps > 0 || (set.durationMin ?? 0) > 0 || (set.distanceMeters ?? 0) > 0);
}

export function completedWorkoutEntries(workout: WorkoutSession) {
  // Draft values are not performance. Keep saved work even when its remaining exercise was skipped.
  return workout.exercises.flatMap((entry) => {
    const sets = entry.sets.filter(validLoggedSet);
    return sets.length ? [{ ...entry, sets, skipped: false }] : [];
  });
}

export function hasCompleteWorkoutLog(workout: WorkoutSession) {
  const planned = workout.exercises.filter((entry) => !entry.skipped);
  return Boolean(workout.postSession) && planned.length > 0 && planned.every((entry) => entry.sets.filter((set) => validLoggedSet(set) && set.type !== "warmup").length >= entry.plannedSets);
}

export function replaceWorkoutExercise(workout: WorkoutSession, entryId: string, replacement: ExerciseEntry, retainedId: string): WorkoutSession {
  return { ...workout, exercises: workout.exercises.flatMap((entry) => {
    if (entry.id !== entryId) return [entry];
    const saved = entry.sets.filter(validLoggedSet);
    const retained = saved.length ? [{ ...entry, id: retainedId, sets: saved, plannedSets: saved.filter((set) => set.type !== "warmup").length, supersetGroupId: undefined, supersetRole: undefined, supersetRestSeconds: undefined }] : [];
    return [...retained, { ...replacement, id: entryId, sets: [], supersetGroupId: entry.supersetGroupId, supersetRole: entry.supersetRole }];
  }) };
}

export function adaptRemainingWorkout(current: WorkoutSession, proposed: WorkoutSession): WorkoutSession {
  const saved = completedWorkoutEntries(current);
  const proposedIds = new Set(proposed.exercises.map((entry) => entry.exerciseId));
  const finished = saved.filter((entry) => !proposedIds.has(entry.exerciseId)).map((entry) => ({ ...entry, plannedSets: entry.sets.filter((set) => set.type !== "warmup").length }));
  const remaining = proposed.exercises.map((entry) => {
    const existing = saved.find((item) => item.exerciseId === entry.exerciseId);
    return existing ? { ...entry, id: existing.id, sets: existing.sets, plannedSets: Math.max(entry.plannedSets, existing.sets.filter((set) => set.type !== "warmup").length) } : { ...entry, sets: [] };
  });
  return { ...current, title: proposed.title, sessionType: proposed.sessionType, sessionIntent: proposed.sessionIntent, notes: proposed.notes, exercises: [...finished, ...remaining], completed: false };
}

/** JSON with object keys sorted, so equal state gives an equal key whatever order fields were assigned in. */
function stableJson(value: unknown): string {
  return JSON.stringify(value, (_key, item: unknown) => item && typeof item === "object" && !Array.isArray(item)
    ? Object.fromEntries(Object.entries(item as Record<string, unknown>).filter(([, field]) => field !== undefined).sort(([a], [b]) => a.localeCompare(b)))
    : item);
}

/**
 * Identity of what a next-set suggestion was built from. Unsaved draft sets are left out: opening or typing in the
 * next set (Add set, Set N) must not make the suggestion for that same set stale; Apply fills that draft.
 */
export function nextSetContextKey(workout: WorkoutSession, entry: ExerciseEntry, readiness: unknown) {
  return stableJson([workout.id, { ...entry, sets: entry.sets.filter((set) => set.completedAt) }, readiness]);
}

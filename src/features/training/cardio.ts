import type { CardioSession, CardioTarget, CardioType, Exercise, ExerciseEntry, SetEntry, WorkoutSession } from "./types";

export const cardioTypes: CardioType[] = ["crosstrainer", "running", "walking", "cycling", "rowing", "stairClimber", "skiErg"];
export function formatCardioMeasurements(value: { durationMin?: number; distanceMeters?: number; distanceKm?: number; watts?: number; calories?: number }) {
  const meters = value.distanceMeters ?? (value.distanceKm ? value.distanceKm * 1000 : undefined);
  return [meters ? `${meters} m` : undefined, value.durationMin ? `${value.durationMin} min` : undefined, value.watts ? `${value.watts} W` : undefined, value.calories ? `${value.calories} kcal` : undefined].filter(Boolean).join(" · ");
}

export function inferCardioType(exercise?: Pick<Exercise, "id" | "cardioType" | "category">): CardioType | undefined {
  if (!exercise || exercise.category !== "cardio") return undefined;
  return exercise.cardioType ?? (exercise.id.includes("run") ? "running" : exercise.id.includes("walk") ? "walking" : exercise.id.includes("row") ? "rowing" : exercise.id.includes("ski") ? "skiErg" : exercise.id.includes("stair") ? "stairClimber" : exercise.id.includes("bike") || exercise.id.includes("cycl") ? "cycling" : "crosstrainer");
}

export function cardioTargetMinutes(target: CardioTarget | undefined, mode: CardioType = "rowing") {
  if (target?.durationMin) return target.durationMin;
  if (target?.estimatedDurationMin) return target.estimatedDurationMin;
  const metersPerMinute: Record<CardioType, number> = { rowing: 150, skiErg: 130, running: 130, walking: 70, cycling: 250, crosstrainer: 100, stairClimber: 40 };
  return target?.distanceMeters ? Math.ceil(target.distanceMeters / metersPerMinute[mode]) : undefined;
}

export function formatCardioTarget(entry: Pick<ExerciseEntry, "cardioTarget" | "targetRepRange">, mode: CardioType = "rowing") {
  const target = entry.cardioTarget;
  return [target?.distanceMeters ? `${target.distanceMeters} m` : target?.durationMin ? `${target.durationMin} min` : `${entry.targetRepRange.join("–")} min`, target?.distanceMeters && !target.durationMin ? `~${cardioTargetMinutes(target, mode)} min` : undefined, target?.watts ? `${target.watts} W` : undefined, target?.intensity].filter(Boolean).join(" · ");
}

/** "8–12" or, for a single target, "10" (2026-11-25: "10–10 reps" read oddly). */
export function formatRepRange(range: readonly [number, number] | number[]) {
  return range[0] === range[1] ? `${range[0]}` : `${range[0]}–${range[1]}`;
}

export function formatExerciseDose(entry: Pick<ExerciseEntry, "cardioTarget" | "targetRepRange">, exercise?: Exercise) {
  return exercise?.category === "cardio" ? formatCardioTarget(entry, inferCardioType(exercise)) : `${formatRepRange(entry.targetRepRange)} ${exercise?.doseUnit ?? "reps"}`;
}

export function cardioMeasuredMinutes(set: SetEntry) {
  // Legacy cardio stored minutes in reps; distance-only rows must not inherit them.
  return set.durationMin ?? (set.distanceMeters ? 0 : set.reps);
}

export function collectCardioSessions(standalone: CardioSession[], workouts: WorkoutSession[], catalog: Exercise[]): CardioSession[] {
  const byId = new Map(catalog.map((exercise) => [exercise.id, exercise]));
  const rows = new Map(standalone.map((session) => [session.id, session]));
  for (const workout of workouts) {
    for (const entry of workout.exercises.filter((item) => !item.skipped)) {
      const mode = inferCardioType(byId.get(entry.exerciseId));
      if (!mode) continue;
      for (const set of entry.sets.filter((item) => item.completedAt || (workout.completed && (item.reps > 0 || item.durationMin || item.distanceMeters)))) {
        const id = `workout-cardio:${workout.id}:${set.id}`;
        const rpe = set.effort ?? set.rpe ?? 5;
        rows.set(id, { id, sourceWorkoutId: workout.id, date: set.completedAt ?? workout.completedAt ?? workout.date, type: set.cardioType ?? mode, durationMin: cardioMeasuredMinutes(set), distanceMeters: set.distanceMeters, watts: set.watts, calories: set.calories, rpe, intensity: set.intensity ?? (rpe >= 8 ? "hard" : rpe >= 6 ? "moderate" : "easy"), intervals: set.intervals ?? false, notes: set.notes, sessionSlot: workout.sessionSlot });
      }
    }
  }
  return [...rows.values()].sort((a, b) => b.date.localeCompare(a.date));
}

export function validCardioTarget(value: unknown): boolean {
  if (value == null) return true;
  if (typeof value !== "object" || Array.isArray(value)) return false;
  const target = value as Record<string, unknown>;
  const limits = { durationMin: 240, estimatedDurationMin: 240, distanceMeters: 200000, watts: 2000 };
  return Object.entries(limits).every(([key, max]) => target[key] == null || (typeof target[key] === "number" && Number.isFinite(target[key]) && target[key] > 0 && target[key] <= max)) && (target.intensity == null || ["easy", "moderate", "hard"].includes(String(target.intensity))) && (typeof target.durationMin === "number" || typeof target.distanceMeters === "number");
}

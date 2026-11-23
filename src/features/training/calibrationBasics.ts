/**
 * Shared basics for "coach is learning you" (user request 2026-11-19), with no imports beyond types so the training
 * context, the starting point test and the calibration progress can all use them without import cycles.
 */
import type { Exercise, MovementPattern, SetEntry, WorkoutSession } from "./types";

/** The movement patterns that together cover every main muscle group. */
export const ASSESSMENT_PATTERNS: MovementPattern[] = ["squat", "hinge", "horizontalPush", "horizontalPull", "verticalPush", "verticalPull", "singleLeg", "core"];
export const CALIBRATION_WINDOW_DAYS = 42;

export const isBodyweightExercise = (exercise: Pick<Exercise, "equipment">) => exercise.equipment.every((item) => /bodyweight|mat|foam roller|pull-up bar|parallel bars|dip bars/i.test(item));

/** A working set the coach can learn from: reps plus effort, and a load unless the move is bodyweight. */
export function isRatedSet(set: SetEntry, exercise: Pick<Exercise, "equipment"> | undefined) {
  if (!exercise || set.type === "warmup" || !(set.reps > 0)) return false;
  if (typeof set.rir !== "number" && typeof set.rpe !== "number") return false;
  // Implausible numbers teach the coach nothing (2026-11-20: harder to fake the way to 100%).
  if (set.reps > 50 || (set.weightKg ?? 0) > 500 || (set.perHandKg ?? 0) > 150 || (typeof set.rir === "number" && (set.rir < 0 || set.rir > 10))) return false;
  return Boolean(set.weightKg || set.perHandKg || set.assistanceKg) || isBodyweightExercise(exercise);
}

const localDay = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;

/** The days (local) each movement pattern had a rated working set in completed workouts within the window. */
export function ratedPatternDays(workouts: WorkoutSession[], exerciseById: Map<string, Exercise>, now: Date, windowDays = CALIBRATION_WINDOW_DAYS) {
  const since = now.getTime() - windowDays * 86_400_000;
  const days = new Map<MovementPattern, Set<string>>();
  for (const workout of workouts) {
    if (!workout.completed) continue;
    for (const entry of workout.exercises) {
      const exercise = exerciseById.get(entry.exerciseId);
      if (!exercise || exercise.category === "cardio") continue;
      for (const set of entry.sets) {
        const time = Date.parse(set.completedAt ?? workout.completedAt ?? workout.date);
        if (!Number.isFinite(time) || time < since || time > now.getTime() + 86_400_000 || !isRatedSet(set, exercise)) continue;
        const patternDays = days.get(exercise.movementPattern) ?? new Set<string>();
        patternDays.add(localDay(new Date(time)));
        days.set(exercise.movementPattern, patternDays);
      }
    }
  }
  return days;
}

/**
 * What the planner and the AI need while the coach is still learning: whether the starting point is known (the test,
 * or a history that covers every pattern) and which patterns have no rated set yet.
 */
export function buildCalibrationContext(workouts: WorkoutSession[], exerciseById: Map<string, Exercise>, now: Date) {
  const days = ratedPatternDays(workouts, exerciseById, now);
  const unmappedPatterns = ASSESSMENT_PATTERNS.filter((pattern) => !days.get(pattern)?.size);
  const startingPointKnown = workouts.some((workout) => workout.completed && workout.purpose === "assessment") || unmappedPatterns.length === 0;
  return { startingPointKnown, unmappedPatterns };
}

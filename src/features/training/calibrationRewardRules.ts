/**
 * When the calibration reward (a Premium week) can be given (2026-11-20: "make it harder to log fake workouts just to
 * get the 100% offer"). Reaching 100% is enough for the coach; the reward also needs signs of real training:
 * - a qualifying workout has 3+ rated working sets logged over at least 8 minutes (not tapped in within seconds);
 * - qualifying workouts reached the server on at least 3 different days, by the server's own clock, so a batch of
 *   back-dated workouts uploaded at once counts as one day whatever dates it carries.
 * Pure, so the server and tests use the same rules.
 */
import { isRatedSet } from "./calibrationBasics";
import type { Exercise, TrainingBackup, WorkoutSession } from "./types";

export const REWARD_MIN_TRAINING_DAYS = 3;
export const REWARD_MIN_SETS = 3;
export const REWARD_MIN_WORKOUT_MINUTES = 8;

/** Ids of completed workouts the server has seen, with the server time it first saw each one. */
export type WorkoutsSeen = Record<string, string>;

export function isQualifyingWorkout(workout: WorkoutSession, exerciseById: Map<string, Exercise>) {
  if (!workout.completed) return false;
  const times: number[] = [];
  for (const entry of workout.exercises) {
    const exercise = exerciseById.get(entry.exerciseId);
    if (!exercise || exercise.category === "cardio") continue;
    for (const set of entry.sets) {
      const time = Date.parse(set.completedAt ?? "");
      if (isRatedSet(set, exercise) && Number.isFinite(time)) times.push(time);
    }
  }
  if (times.length < REWARD_MIN_SETS) return false;
  return Math.max(...times) - Math.min(...times) >= REWARD_MIN_WORKOUT_MINUTES * 60_000;
}

/** Adds the completed workouts the server hasn't seen before, at the server's time. Keeps the newest 500. */
export function updateWorkoutsSeen(seen: WorkoutsSeen, backup: Pick<TrainingBackup, "workouts">, now = new Date()): WorkoutsSeen {
  const next = { ...seen };
  for (const workout of backup.workouts) if (workout.completed && !next[workout.id]) next[workout.id] = now.toISOString();
  const entries = Object.entries(next);
  return entries.length > 500 ? Object.fromEntries(entries.sort((a, b) => b[1].localeCompare(a[1])).slice(0, 500)) : next;
}

export function calibrationRewardEligibility(backup: Pick<TrainingBackup, "workouts">, catalog: Exercise[], seen: WorkoutsSeen) {
  const exerciseById = new Map(catalog.map((exercise) => [exercise.id, exercise]));
  const days = new Set(
    backup.workouts
      .filter((workout) => seen[workout.id] && isQualifyingWorkout(workout, exerciseById))
      .map((workout) => seen[workout.id].slice(0, 10))
  );
  const trainingDays = days.size;
  return {
    ok: trainingDays >= REWARD_MIN_TRAINING_DAYS,
    trainingDays,
    message: trainingDays >= REWARD_MIN_TRAINING_DAYS
      ? ""
      : `The Premium week unlocks once you've trained with Spark on ${REWARD_MIN_TRAINING_DAYS} different days (${trainingDays} so far). The coach is ready either way.`
  };
}

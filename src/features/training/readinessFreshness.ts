import type { ReadinessCheckIn, WorkoutSession } from "./types";

const POST_WORKOUT_FRESH_MS = 60 * 60 * 1000;

export function localDateKey(value: Date | string) {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) {
    return "";
  }

  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function getLatestSameDayCheckIn(readiness: ReadinessCheckIn[], now: Date) {
  const today = localDateKey(now);
  return readiness
    .filter((checkIn) => localDateKey(checkIn.date) === today)
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())[0];
}

export function isReadinessCheckInFresh({
  readiness,
  workouts,
  now = new Date()
}: {
  readiness: ReadinessCheckIn[];
  workouts: WorkoutSession[];
  now?: Date;
}) {
  const latestCheckIn = getLatestSameDayCheckIn(readiness, now);
  if (!latestCheckIn) {
    return false;
  }

  const checkInTime = new Date(latestCheckIn.date).getTime();
  const latestCompletedWorkout = workouts
    .filter((workout) => workout.completed && workout.postSession && workout.completedAt && localDateKey(workout.completedAt) === localDateKey(now))
    .sort((a, b) => new Date(b.completedAt ?? 0).getTime() - new Date(a.completedAt ?? 0).getTime())[0];

  if (!latestCompletedWorkout?.completedAt) {
    return true;
  }

  const completedAt = new Date(latestCompletedWorkout.completedAt).getTime();
  if (checkInTime > completedAt) {
    return true;
  }

  return now.getTime() - completedAt < POST_WORKOUT_FRESH_MS;
}

import { buildWorkoutTiming } from "./planner";
import { getCompletedPlannedWorkSetCount } from "./setSemantics";
import type { WorkoutSession } from "./types";

/**
 * Time left in an active workout: the rest running now, plus the planned time of the work not yet logged (sets, rest,
 * changeovers, and the warmup if it is not done), stretched by the user's pace so far once there is enough evidence
 * (2+ sets, 4+ planned minutes behind them). Pace only ever stretches the estimate (design feedback 2026-11-20: it
 * shrank "~8 min left" while 15 minutes of work remained, because a skipped guided warm-up looked like being ahead),
 * and is capped so one slow changeover cannot double it.
 */
export function estimateRemainingWorkout(workout: Pick<WorkoutSession, "sessionType" | "exercises">, { elapsedSec, warmupDone, restRemainingSec = 0 }: { elapsedSec: number; warmupDone: boolean; restRemainingSec?: number }) {
  const active = workout.exercises.filter((entry) => !entry.skipped);
  const doneSets = active.reduce((total, entry) => total + getCompletedPlannedWorkSetCount(entry), 0);
  const remainingSets = active.reduce((total, entry) => total + Math.max(0, entry.plannedSets - getCompletedPlannedWorkSetCount(entry)), 0);
  const full = buildWorkoutTiming({ sessionType: workout.sessionType, exercises: active.map((entry) => ({ ...entry, sets: entry.sets.filter((set) => set.completedAt) })) });
  if (remainingSets === 0) return { remainingSec: 0, paceFactor: 1, remainingSets };
  const rest = buildWorkoutTiming({ sessionType: workout.sessionType, exercises: active.map((entry) => ({ ...entry, plannedSets: Math.max(0, entry.plannedSets - getCompletedPlannedWorkSetCount(entry)), sets: [] })) });
  const remainingRaw = Math.max(0, rest.totalSeconds - (warmupDone ? rest.warmupSeconds : 0));
  const plannedDone = Math.max(0, full.totalSeconds - rest.totalSeconds + (warmupDone ? rest.warmupSeconds : 0));
  const paceFactor = doneSets >= 2 && plannedDone >= 240 && elapsedSec > 0 ? Math.min(1.6, Math.max(1, elapsedSec / plannedDone)) : 1;
  return { remainingSec: Math.round(remainingRaw * paceFactor + Math.max(0, restRemainingSec)), paceFactor, remainingSets };
}

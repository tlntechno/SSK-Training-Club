/**
 * Progress screen numbers (design feedback 2026-11-18): this week at a glance, main-lift trends and body trends.
 * Pure: no React, no storage.
 */
import { collectCardioSessions } from "./cardio";
import { estimateOneRepMax, isHardSet } from "./scoring";
import type { BodyMetric, CardioSession, Exercise, RecoverySession, WorkoutSession } from "./types";

const DAY_MS = 24 * 60 * 60 * 1000;

function startOfDay(date: Date) {
  const copy = new Date(date);
  copy.setHours(0, 0, 0, 0);
  return copy;
}

/** Monday 00:00 of the week that contains `now` (local time). */
export function startOfWeek(now: Date) {
  const day = startOfDay(now);
  const offset = (day.getDay() + 6) % 7;
  return new Date(day.getTime() - offset * DAY_MS);
}

function sameDay(a: Date, b: Date) {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

function isStrengthWorkout(workout: WorkoutSession, byId: Map<string, Exercise>) {
  return workout.exercises.some((entry) => {
    const category = byId.get(entry.exerciseId)?.category;
    return category !== "cardio" && category !== "recovery" && entry.sets.some((set) => set.type !== "warmup" && set.reps > 0);
  });
}

export interface WeekDay {
  date: Date;
  label: string;
  isToday: boolean;
  isFuture: boolean;
  strength: boolean;
  cardio: boolean;
  recovery: boolean;
}

export interface WeekSummary {
  days: WeekDay[];
  workouts: number;
  target: number;
  hardSets: number;
  cardioMinutes: number;
  cardioSessions: number;
  sauna: number;
  cold: number;
  /** Weeks in a row (before this one) that reached the target. */
  streakWeeks: number;
}

export function summarizeWeek(input: { workouts: WorkoutSession[]; cardio: CardioSession[]; recovery: RecoverySession[]; catalog: Exercise[]; target: number; now: Date }): WeekSummary {
  const byId = new Map(input.catalog.map((exercise) => [exercise.id, exercise]));
  const weekStart = startOfWeek(input.now);
  const weekEnd = new Date(weekStart.getTime() + 7 * DAY_MS);
  const inWeek = (iso: string, start = weekStart, end = weekEnd) => {
    const time = new Date(iso).getTime();
    return time >= start.getTime() && time < end.getTime();
  };
  const completed = input.workouts.filter((workout) => workout.completed);
  const strength = completed.filter((workout) => isStrengthWorkout(workout, byId));
  const cardio = collectCardioSessions(input.cardio, input.workouts, input.catalog);
  const today = startOfDay(input.now);
  const labels = ["M", "T", "W", "T", "F", "S", "S"];
  const days: WeekDay[] = labels.map((label, index) => {
    const date = new Date(weekStart.getTime() + index * DAY_MS);
    return {
      date,
      label,
      isToday: sameDay(date, today),
      isFuture: date.getTime() > today.getTime(),
      strength: strength.some((workout) => sameDay(new Date(workout.date), date)),
      cardio: cardio.some((session) => sameDay(new Date(session.date), date)),
      recovery: input.recovery.some((session) => sameDay(new Date(session.date), date))
    };
  });
  const weekStrength = strength.filter((workout) => inWeek(workout.date));
  const weekCardio = cardio.filter((session) => inWeek(session.date));
  const weekRecovery = input.recovery.filter((session) => inWeek(session.date));
  let streakWeeks = 0;
  for (let back = 1; back <= 52; back += 1) {
    const start = new Date(weekStart.getTime() - back * 7 * DAY_MS);
    const end = new Date(start.getTime() + 7 * DAY_MS);
    if (strength.filter((workout) => inWeek(workout.date, start, end)).length >= Math.max(1, input.target)) streakWeeks += 1;
    else break;
  }
  return {
    days,
    workouts: weekStrength.length,
    target: Math.max(1, input.target),
    hardSets: weekStrength.reduce((total, workout) => total + workout.exercises.reduce((sum, entry) => sum + entry.sets.filter(isHardSet).length, 0), 0),
    cardioMinutes: Math.round(weekCardio.reduce((total, session) => total + (session.durationMin || 0), 0)),
    cardioSessions: weekCardio.length,
    sauna: weekRecovery.filter((session) => session.sauna).length,
    cold: weekRecovery.filter((session) => session.cold).length,
    streakWeeks
  };
}

export interface TrendPoint {
  date: string;
  value: number;
}

export interface LiftTrend {
  exerciseId: string;
  name: string;
  points: TrendPoint[];
  latest: number;
  best: number;
  /** Change from the first point in the window to the latest, when there are two or more. */
  change?: number;
  windowWeeks: number;
}

/** Estimated 1RM per session for the main lifts trained most recently (up to `limit`). */
export function summarizeLiftTrends(workouts: WorkoutSession[], catalog: Exercise[], now: Date, limit = 3, windowWeeks = 8): LiftTrend[] {
  const byId = new Map(catalog.map((exercise) => [exercise.id, exercise]));
  const since = now.getTime() - windowWeeks * 7 * DAY_MS;
  const series = new Map<string, TrendPoint[]>();
  for (const workout of [...workouts].filter((item) => item.completed).sort((a, b) => a.date.localeCompare(b.date))) {
    for (const entry of workout.exercises) {
      const exercise = byId.get(entry.exerciseId);
      if (!exercise?.mainLift) continue;
      const best = Math.max(0, ...entry.sets.filter((set) => set.type !== "warmup" && (set.weightKg ?? 0) > 0 && set.reps > 0).map((set) => estimateOneRepMax(set.weightKg ?? 0, set.reps)));
      if (best <= 0) continue;
      const points = series.get(exercise.id) ?? [];
      points.push({ date: workout.date, value: Math.round(best * 10) / 10 });
      series.set(exercise.id, points);
    }
  }
  return [...series.entries()]
    .map(([exerciseId, points]) => {
      const recent = points.filter((point) => new Date(point.date).getTime() >= since);
      const shown = recent.length ? recent : points.slice(-1);
      const latest = shown[shown.length - 1].value;
      return {
        exerciseId,
        name: byId.get(exerciseId)?.name ?? exerciseId,
        points: shown,
        latest,
        best: Math.max(...points.map((point) => point.value)),
        change: shown.length >= 2 ? Math.round((latest - shown[0].value) * 10) / 10 : undefined,
        windowWeeks
      };
    })
    .sort((a, b) => b.points[b.points.length - 1].date.localeCompare(a.points[a.points.length - 1].date))
    .slice(0, limit);
}

export interface BodyTrend {
  points: TrendPoint[];
  latest?: number;
  change?: number;
  sinceDate?: string;
}

/** Weight or waist over the logged body metrics (oldest to newest). */
export function summarizeBodyTrend(metrics: BodyMetric[], field: "weightKg" | "waistCm"): BodyTrend {
  const points = [...metrics]
    .filter((metric) => typeof metric[field] === "number" && (metric[field] ?? 0) > 0)
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((metric) => ({ date: metric.date, value: metric[field] as number }));
  if (!points.length) return { points };
  const latest = points[points.length - 1].value;
  return {
    points,
    latest,
    change: points.length >= 2 ? Math.round((latest - points[0].value) * 10) / 10 : undefined,
    sinceDate: points.length >= 2 ? points[0].date : undefined
  };
}

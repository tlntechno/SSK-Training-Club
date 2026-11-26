import { describeGrip, gripHistoryFilter, gripLoadKey, gripOfSet } from "./exerciseGrips";
import { getLoadAnchor } from "./loadPrescription";
import { scoreMuscleStimulus } from "./scoring";
import { exercises as catalog, getExercise } from "./seed";
import { countsTowardPerformance } from "./setSemantics";
import type { ReadinessCheckIn, SetEntry, WorkoutSession } from "./types";

/**
 * The training ledger (2026-11-25): a compact, exact summary of months of training for the AI, built by code after
 * every session instead of sending raw logs (which grow without bound, cost more and are hard for a model to read
 * trends from) or AI-written summaries (which can drift). About 4-8k tokens for a year of training.
 *
 * - exercises: per exercise and progress key (tool + width + hands), the best set per session for 16 weeks, the e1RM
 *   trend per week over 8 weeks, the best e1RM, weeks since it and the pre-break level when building back.
 * - lastSessions: the last 3 sessions in detail (sets, ratings, notes).
 * - weeklyMuscles: hard sets per muscle for the last 10 weeks, oldest first.
 * - events: breaks of 7+ days, pain flags and illness days.
 * - votes: the user's thumbs on suggestions per exercise.
 * - notes: the latest notes the user wrote, as written.
 */
const DAY = 24 * 60 * 60 * 1000;
const LIMITS = { exercises: 25, points: 12, lastSessions: 3, weeks: 10, events: 12, notes: 10, noteLength: 160 } as const;

export interface LedgerVote { exerciseId: string; verdict: "good" | "tooLight" | "tooHeavy" }

export interface TrainingLedger {
  generatedAt: string;
  exercises: Array<{
    exerciseId: string;
    name: string;
    grip?: string;
    /** "MM-DD kg×reps@RIR" per session, oldest first. Loads are totals. */
    sessions: string[];
    bestE1rm: number;
    bestDate: string;
    weeksSinceBest: number;
    trendKgPerWeek?: number;
    returnToForm?: { preBreak: string; breakDays: number; todayShare: number };
  }>;
  lastSessions: Array<{ date: string; title?: string; exercises: Array<{ name: string; grip?: string; sets: string[] }> }>;
  weeklyMuscles: Record<string, number[]>;
  events: string[];
  votes: Record<string, { good: number; tooLight: number; tooHeavy: number }>;
  notes: string[];
}

const time = (workout: WorkoutSession) => new Date(workout.completedAt ?? workout.date).getTime();
const day = (iso: string | number) => new Date(iso).toISOString().slice(0, 10);
const round = (value: number, step = 0.5) => Math.round(value / step) * step;
const e1rm = (set: SetEntry) => {
  if (typeof set.weightKg !== "number" || set.weightKg <= 0) return 0;
  const rir = typeof set.rir === "number" ? set.rir : typeof set.rpe === "number" ? 10 - set.rpe : 2;
  const effective = Math.min(30, Math.max(1, set.reps) + Math.min(5, Math.max(0, rir)));
  return set.weightKg * (1 + (Math.min(12, effective) + Math.max(0, effective - 12) * 0.5) / 30);
};
const setText = (set: SetEntry) => {
  const load = typeof set.assistanceKg === "number" ? `assist ${set.assistanceKg}` : typeof set.weightKg === "number" ? `${set.weightKg}` : "bw";
  const reserve = typeof set.rir === "number" ? `@${set.rir}` : "";
  return `${load}×${set.reps}${reserve}${set.pain ? " pain" : ""}`;
};

type SeriesRow = { exerciseId: string; grip?: string; points: Array<{ at: number; set: SetEntry; max: number }> };

const completedWithin = (workouts: WorkoutSession[], nowMs: number) => workouts.filter((workout) => workout.completed && time(workout) <= nowMs && nowMs - time(workout) <= 112 * DAY).sort((a, b) => time(a) - time(b));

/** Best set per session per exercise + progress key (tool + width + hands). */
function collectSeries(done: WorkoutSession[], onlyExerciseId?: string) {
  const series = new Map<string, SeriesRow>();
  for (const workout of done) {
    for (const entry of workout.exercises) {
      if (entry.skipped || (onlyExerciseId && entry.exerciseId !== onlyExerciseId)) continue;
      const exercise = getExercise(entry.exerciseId);
      if (!exercise || exercise.category === "cardio" || exercise.category === "recovery") continue;
      const best = new Map<string, { set: SetEntry; max: number; grip?: string }>();
      for (const set of entry.sets) {
        if (!set.completedAt || !countsTowardPerformance(set) || set.pain) continue;
        const grip = gripOfSet(set, entry, exercise);
        const key = `${entry.exerciseId}|${grip ? gripLoadKey(exercise, grip) : ""}`;
        const max = e1rm(set);
        const current = best.get(key);
        if (!current || max > current.max) best.set(key, { set, max, grip });
      }
      for (const [key, item] of best) {
        const row = series.get(key) ?? { exerciseId: entry.exerciseId, grip: item.grip, points: [] };
        row.grip = item.grip ?? row.grip;
        row.points.push({ at: time(workout), set: item.set, max: item.max });
        series.set(key, row);
      }
    }
  }
  return series;
}

function ledgerRow(row: SeriesRow, workouts: WorkoutSession[], now: Date): TrainingLedger["exercises"][number] {
  const nowMs = now.getTime();
  const exercise = getExercise(row.exerciseId)!;
  const loaded = row.points.filter((point) => point.max > 0);
  const best = loaded.reduce((top, point) => (point.max > top.max ? point : top), loaded[0] ?? row.points[0]);
  const recent = loaded.filter((point) => nowMs - point.at <= 56 * DAY);
  let trend: number | undefined;
  if (recent.length >= 3) {
    const xs = recent.map((point) => (point.at - recent[0].at) / DAY);
    const ys = recent.map((point) => point.max);
    const mx = xs.reduce((sum, x) => sum + x, 0) / xs.length;
    const my = ys.reduce((sum, y) => sum + y, 0) / ys.length;
    const den = xs.reduce((total, x) => total + (x - mx) ** 2, 0);
    if (den > 0) trend = Math.round((xs.reduce((total, x, index) => total + (x - mx) * (ys[index] - my), 0) / den) * 7 * 10) / 10;
  }
  const anchor = getLoadAnchor(workouts, row.exerciseId, gripHistoryFilter(exercise, row.grip), now);
  return {
    exerciseId: row.exerciseId,
    name: exercise.name,
    ...(row.grip ? { grip: describeGrip(exercise, row.grip) } : {}),
    sessions: row.points.slice(-LIMITS.points).map((point) => `${day(point.at).slice(5)} ${setText(point.set)}`),
    bestE1rm: round(best?.max ?? 0),
    bestDate: best ? day(best.at) : "",
    weeksSinceBest: best ? Math.floor((nowMs - best.at) / (7 * DAY)) : 0,
    ...(trend !== undefined ? { trendKgPerWeek: trend } : {}),
    ...(anchor ? { returnToForm: { preBreak: `${day(anchor.date)} ${anchor.weightKg}×${anchor.reps}${typeof anchor.rir === "number" ? `@${anchor.rir}` : ""}`, breakDays: anchor.breakDays, todayShare: anchor.multiplier } } : {})
  };
}

/**
 * One exercise's ledger row for the grip in use (2026-11-26): the next-set coach's view of the long history
 * (16 weeks of best sets, trend, best level, return to form) without building the whole ledger.
 */
export function ledgerRowFor(workouts: WorkoutSession[], exerciseId: string, grip: string | undefined, now = new Date()) {
  const exercise = getExercise(exerciseId);
  if (!exercise) return undefined;
  const series = collectSeries(completedWithin(workouts, now.getTime()), exerciseId);
  const row = series.get(`${exerciseId}|${grip ? gripLoadKey(exercise, grip) : ""}`);
  return row?.points.length ? ledgerRow(row, workouts, now) : undefined;
}

export function buildTrainingLedger(workouts: WorkoutSession[], readiness: ReadinessCheckIn[] = [], votes: LedgerVote[] = [], now = new Date()): TrainingLedger {
  const nowMs = now.getTime();
  const done = completedWithin(workouts, nowMs);
  const exerciseRows = [...collectSeries(done).values()]
    .filter((row) => row.points.length)
    .sort((a, b) => b.points[b.points.length - 1].at - a.points[a.points.length - 1].at)
    .slice(0, LIMITS.exercises)
    .map((row) => ledgerRow(row, workouts, now));

  const lastSessions = done.slice(-LIMITS.lastSessions).reverse().map((workout) => ({
    date: day(time(workout)),
    ...(workout.title ? { title: workout.title.slice(0, 60) } : {}),
    exercises: workout.exercises.filter((entry) => !entry.skipped && entry.sets.some((set) => set.completedAt)).slice(0, 10).map((entry) => {
      const exercise = getExercise(entry.exerciseId);
      const grip = exercise ? gripOfSet({}, entry, exercise) : undefined;
      return {
        name: exercise?.name ?? entry.exerciseId,
        ...(exercise && grip ? { grip: describeGrip(exercise, grip) } : {}),
        sets: entry.sets.filter((set) => set.completedAt).slice(0, 8).map((set) => `${set.type === "warmup" ? "wu " : ""}${setText(set)}${set.feedback ? ` r${set.feedback.difficulty}` : ""}${set.notes?.trim() ? ` "${set.notes.trim().slice(0, 60)}"` : ""}`)
      };
    })
  }));

  const weeklyMuscles: Record<string, number[]> = {};
  for (let week = LIMITS.weeks - 1; week >= 0; week -= 1) {
    const scores = scoreMuscleStimulus(done, catalog, new Date(nowMs - week * 7 * DAY));
    for (const score of scores) (weeklyMuscles[score.muscle] ??= []).push(Math.round(score.hardSets * 10) / 10);
  }
  for (const [muscle, values] of Object.entries(weeklyMuscles)) if (values.every((value) => value === 0)) delete weeklyMuscles[muscle];

  const events: string[] = [];
  for (let index = 1; index < done.length; index += 1) {
    const gap = (time(done[index]) - time(done[index - 1])) / DAY;
    if (gap >= 7) events.push(`${day(time(done[index - 1]))} break ${Math.round(gap)} days`);
  }
  if (done.length && (nowMs - time(done[done.length - 1])) / DAY >= 7) events.push(`${day(time(done[done.length - 1]))} break ${Math.round((nowMs - time(done[done.length - 1])) / DAY)} days so far`);
  for (const workout of done) {
    for (const entry of workout.exercises) if (entry.sets.some((set) => set.pain)) events.push(`${day(time(workout))} pain on ${getExercise(entry.exerciseId)?.name ?? entry.exerciseId}`);
  }
  for (const check of readiness) {
    if (nowMs - new Date(check.date).getTime() > 112 * DAY) continue;
    if (typeof check.illnessLevel === "number" && check.illnessLevel > 0) events.push(`${day(check.date)} ill (level ${check.illnessLevel})`);
    if (check.pain) events.push(`${day(check.date)} pain at check-in${check.painAreas?.length ? ` (${check.painAreas.join(", ")})` : ""}`);
  }
  const sortedEvents = events.sort().slice(-LIMITS.events);

  const voteCounts: TrainingLedger["votes"] = {};
  for (const vote of votes.slice(-40)) {
    const row = (voteCounts[vote.exerciseId] ??= { good: 0, tooLight: 0, tooHeavy: 0 });
    if (vote.verdict in row) row[vote.verdict] += 1;
  }

  const notes: string[] = [];
  for (const workout of [...done].reverse()) {
    for (const entry of workout.exercises) {
      for (const set of entry.sets) {
        if (set.notes?.trim() && notes.length < LIMITS.notes) notes.push(`${day(time(workout))} ${getExercise(entry.exerciseId)?.name ?? entry.exerciseId}: ${set.notes.trim().slice(0, LIMITS.noteLength)}`);
      }
    }
    if (workout.notes?.trim() && notes.length < LIMITS.notes) notes.push(`${day(time(workout))} session: ${workout.notes.trim().slice(0, LIMITS.noteLength)}`);
    if (notes.length >= LIMITS.notes) break;
  }

  return { generatedAt: now.toISOString(), exercises: exerciseRows, lastSessions, weeklyMuscles, events: sortedEvents, votes: voteCounts, notes };
}

/** Rough token count (about 4 characters a token) for keeping the ledger within budget. */
export const ledgerTokens = (ledger: TrainingLedger) => Math.ceil(JSON.stringify(ledger).length / 4);

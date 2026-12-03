import { aimRating } from "./aimRating";
import { countsTowardPerformance } from "./setSemantics";
import type { SetEntry, TrainingFocus, WorkoutSession } from "./types";

/**
 * What the coach learns from how its suggestions landed (2026-12-03). Each logged set made from a suggestion is one
 * event, weighted 1-3 by how far off it was (a 20% raise says more than a 5% one), judged against what the set aimed for:
 * - overshoot (the step was too big): the user lowered the suggested load by 5%+, rated it harder than aimed with reps
 *   missed, or voted "too heavy";
 * - undershoot (too small): the user raised the load by 5%+, rated it two or more steps easier than aimed with every rep
 *   made, or voted "too light";
 * - on target otherwise.
 * The rate scales progression (next set, next session, the AI's safety band) and has two parts, multiplied (owner's
 * call 2026-12-03): a global part where each event moves every exercise a little (someone who keeps raising the load
 * gets bolder suggestions everywhere), and a local part where each event moves that exercise a lot (boldest where they
 * raised the most). Global: 1 + 0.04 × weighted (under − over) over the last 20 events, 0.7–1.6. Local: 1 + 0.15 ×
 * weighted (under − over) over that exercise's last 8 events, 0.6–2.0. Combined 0.5–2.5. Derived from the synced
 * workouts, so it is the same on every device and on the server. Pain, illness and load ceilings never move.
 */
export type LearningSignal = "over" | "under" | "onTarget";
export type LearningReason = "loweredLoad" | "raisedLoad" | "harderMissed" | "easierAllReps" | "tooHeavyVote" | "tooLightVote" | "goodVote" | "onTarget";

export interface LearningEvent {
  at: string;
  exerciseId: string;
  signal: LearningSignal;
  reason: LearningReason;
  focus?: TrainingFocus;
  /** The set's rating (1 Breezy … 5 Brutal), when given. */
  difficulty?: number;
  /** 1-3: how far off the suggestion was. */
  weight: number;
}

/** rate: the combined rate for this exercise (global × local); local: its own part. */
export interface ExerciseLearning { rate: number; local: number; events: number; under: number; over: number }

export interface ProgressionLearning {
  globalRate: number;
  byExercise: Record<string, ExerciseLearning>;
  events: LearningEvent[];
}

/** A device-only vote from before votes were stored on the set (read once per device as extra events). */
export interface LegacySuggestionVote { at: string; exerciseId: string; verdict: "good" | "tooLight" | "tooHeavy"; weight?: number }

const WINDOW = 8;
const GLOBAL_WINDOW = 20;
const MIN_EXERCISE_EVENTS = 3;
const round2 = (value: number) => Math.round(value * 100) / 100;
const clamp = (value: number, low: number, high: number) => Math.max(low, Math.min(high, value));

/** Weighted under − over: each event counts by its weight (1-3). */
function netUndershoot(events: Pick<LearningEvent, "signal" | "weight">[]) {
  return events.reduce((total, event) => total + (event.signal === "under" ? event.weight ?? 1 : event.signal === "over" ? -(event.weight ?? 1) : 0), 0);
}

/** The global part: every event nudges all exercises a little. */
export function globalLearningRate(events: Pick<LearningEvent, "signal" | "weight">[]) {
  return round2(clamp(1 + 0.04 * netUndershoot(events.slice(-GLOBAL_WINDOW)), 0.7, 1.6));
}

/** The local part: each event on this exercise moves it a lot. */
export function localLearningRate(events: Pick<LearningEvent, "signal" | "weight">[]) {
  return round2(clamp(1 + 0.15 * netUndershoot(events.slice(-WINDOW)), 0.6, 2));
}

export function combinedLearningRate(global: number, local: number) {
  return round2(clamp(global * local, 0.5, 2.5));
}

/** How far off a load change was: under 10% = 1, under 17.5% = 2, more = 3. */
function changeWeight(change: number) {
  const size = Math.abs(change);
  return size < 0.1 ? 1 : size < 0.175 ? 2 : 3;
}

export function setLearningEvent(set: SetEntry, context: { exerciseId: string; focus?: TrainingFocus; targetRir?: number; targetRepRange?: [number, number]; at?: string }): LearningEvent | undefined {
  if (!set.completedAt || set.pain || !countsTowardPerformance(set)) return undefined;
  const base = { at: set.completedAt ?? context.at ?? "", exerciseId: context.exerciseId, focus: context.focus, difficulty: set.feedback?.difficulty, weight: 1 };
  const vote = set.suggestionVote?.verdict;
  const voteWeight = clamp(set.suggestionVote?.weight ?? 1, 1, 3);
  const suggested = set.suggestedWeightKg;
  const change = typeof suggested === "number" && suggested > 0 && typeof set.weightKg === "number" && set.weightKg > 0 ? (set.weightKg - suggested) / suggested : 0;
  if (vote === "tooHeavy") return { ...base, signal: "over", reason: "tooHeavyVote", weight: Math.max(voteWeight, change <= -0.05 ? changeWeight(change) : 1) };
  if (vote === "tooLight") return { ...base, signal: "under", reason: "tooLightVote", weight: Math.max(voteWeight, change >= 0.05 ? changeWeight(change) : 1) };
  if (change <= -0.05) return { ...base, signal: "over", reason: "loweredLoad", weight: changeWeight(change) };
  if (change >= 0.05) return { ...base, signal: "under", reason: "raisedLoad", weight: changeWeight(change) };
  if (vote === "good") return { ...base, signal: "onTarget", reason: "goodVote" };
  const difficulty = set.feedback?.difficulty;
  if (typeof difficulty !== "number" || (typeof suggested !== "number" && typeof set.suggestedRir !== "number")) return undefined;
  const aim = aimRating(set.suggestedRir ?? context.targetRir, context.focus);
  const repTarget = set.suggestedReps ?? context.targetRepRange?.[0];
  const missed = typeof repTarget === "number" && set.reps < repTarget;
  if (difficulty > aim && missed) return { ...base, signal: "over", reason: "harderMissed" };
  if (difficulty <= aim - 2 && !missed) return { ...base, signal: "under", reason: "easierAllReps", weight: aim - difficulty >= 3 ? 2 : 1 };
  return { ...base, signal: "onTarget", reason: "onTarget" };
}

export function learningEvents(workouts: WorkoutSession[], legacyVotes: LegacySuggestionVote[] = []): LearningEvent[] {
  const events: LearningEvent[] = [];
  for (const workout of workouts) {
    for (const entry of workout.exercises) {
      for (const set of entry.sets) {
        const event = setLearningEvent(set, { exerciseId: entry.exerciseId, focus: set.prescription?.trainingFocus ?? entry.trainingFocus, targetRir: set.prescription?.targetRir ?? entry.targetRir, targetRepRange: entry.targetRepRange, at: workout.completedAt ?? workout.date });
        if (event) events.push(event);
      }
    }
  }
  // Votes from before they were stored on the set, counted once (their sets carry no vote).
  for (const vote of legacyVotes) {
    if (vote.verdict === "good") continue;
    events.push({ at: vote.at, exerciseId: vote.exerciseId, signal: vote.verdict === "tooLight" ? "under" : "over", reason: vote.verdict === "tooLight" ? "tooLightVote" : "tooHeavyVote", weight: clamp(vote.weight ?? 1, 1, 3) });
  }
  return events.sort((a, b) => a.at.localeCompare(b.at));
}

export function buildProgressionLearning(workouts: WorkoutSession[], legacyVotes: LegacySuggestionVote[] = []): ProgressionLearning {
  const events = learningEvents(workouts, legacyVotes);
  const grouped = new Map<string, LearningEvent[]>();
  for (const event of events) grouped.set(event.exerciseId, [...(grouped.get(event.exerciseId) ?? []), event]);
  const globalRate = globalLearningRate(events);
  const byExercise: Record<string, ExerciseLearning> = {};
  for (const [exerciseId, list] of grouped) {
    const recent = list.slice(-WINDOW);
    const local = localLearningRate(list);
    byExercise[exerciseId] = { rate: combinedLearningRate(globalRate, local), local, events: list.length, under: recent.filter((event) => event.signal === "under").length, over: recent.filter((event) => event.signal === "over").length };
  }
  return { globalRate, byExercise, events };
}

/** The rate for one exercise: the global part times its own local part (1 when it has no events yet). */
export function learnedRateFor(learning: Pick<ProgressionLearning, "globalRate" | "byExercise"> | undefined, exerciseId: string) {
  if (!learning) return 1;
  return learning.byExercise[exerciseId]?.rate ?? learning.globalRate;
}

/**
 * Moves votes that were only kept on one device onto the sets they were about, so they sync (2026-12-03). A vote goes
 * to the latest logged set of that exercise at or before it (within 3 hours, else within 30 days) that has no vote yet.
 * Returns the workouts that changed; votes with no matching set are dropped (too old to matter).
 */
export function attachLegacyVotes(workouts: WorkoutSession[], votes: LegacySuggestionVote[]): WorkoutSession[] {
  const changed = new Map<string, WorkoutSession>();
  const current = (workout: WorkoutSession) => changed.get(workout.id) ?? workout;
  for (const vote of votes) {
    const voteTime = Date.parse(vote.at);
    if (!Number.isFinite(voteTime)) continue;
    let best: { workout: WorkoutSession; entryId: string; setId: string; gap: number } | undefined;
    for (const original of workouts) {
      const workout = current(original);
      for (const entry of workout.exercises) {
        if (entry.exerciseId !== vote.exerciseId) continue;
        for (const set of entry.sets) {
          const done = set.completedAt ? Date.parse(set.completedAt) : NaN;
          const gap = voteTime - done;
          if (!Number.isFinite(gap) || gap < -60_000 || gap > 30 * 86_400_000 || set.suggestionVote || set.type === "warmup") continue;
          if (!best || gap < best.gap) best = { workout, entryId: entry.id, setId: set.id, gap };
        }
      }
    }
    if (!best) continue;
    const target = best;
    changed.set(target.workout.id, {
      ...target.workout,
      exercises: target.workout.exercises.map((entry) => entry.id !== target.entryId ? entry : {
        ...entry,
        sets: entry.sets.map((set) => set.id !== target.setId ? set : { ...set, suggestionVote: { verdict: vote.verdict, source: "thumbs" as const, ...(vote.weight ? { weight: vote.weight } : {}), at: vote.at } })
      })
    });
  }
  return [...changed.values()];
}

const cache = new WeakMap<WorkoutSession[], ProgressionLearning>();
/** Memoized per workouts array (the planner calls it once per exercise). */
export function progressionLearningFor(workouts: WorkoutSession[]) {
  let learning = cache.get(workouts);
  if (!learning) { learning = buildProgressionLearning(workouts); cache.set(workouts, learning); }
  return learning;
}

/** One plain sentence for the AI and the UI. */
export function describeLearnedRate(rate: number) {
  if (rate >= 1.25) return `This user's suggestions have often been too light (learned rate ${rate}): take bigger steps within the limits.`;
  if (rate <= 0.8) return `This user's suggestions have often been too big a jump (learned rate ${rate}): take smaller steps.`;
  return `Suggestions have mostly landed right (learned rate ${rate}).`;
}

/**
 * Per-account summary for the admin console (2026-12-03): where the rules miss for this user. Flags lifts with
 * repeated overshoot ("jumps too big") or undershoot ("coach too careful") in their last 8 events, and the account as
 * a whole when its overall rate has moved far from 1. Ratings are counted per focus over the last 30 days.
 */
export interface CoachLearningSummary {
  globalRate: number;
  /** The global rate over the events before the latest 20, to show a trend. */
  previousRate: number | null;
  events30d: { under: number; over: number; onTarget: number };
  ratingSpread30d: Partial<Record<TrainingFocus | "other", [number, number, number, number, number]>>;
  lifts: Array<{ exerciseId: string; flag: "jumpsTooBig" | "tooCareful"; count: number; rate: number }>;
  flag: "jumpsTooBig" | "tooCareful" | null;
}

export function summarizeCoachLearning(workouts: WorkoutSession[], now = new Date()): CoachLearningSummary {
  const learning = buildProgressionLearning(workouts);
  const since = new Date(now.getTime() - 30 * 86_400_000).toISOString();
  const recent = learning.events.filter((event) => event.at >= since);
  const earlier = learning.events.slice(0, -GLOBAL_WINDOW);
  const ratingSpread30d: CoachLearningSummary["ratingSpread30d"] = {};
  for (const workout of workouts) {
    for (const entry of workout.exercises) {
      for (const set of entry.sets) {
        const difficulty = set.feedback?.difficulty;
        if (!set.completedAt || set.completedAt < since || typeof difficulty !== "number" || difficulty < 1 || difficulty > 5 || set.type === "warmup") continue;
        const focus = set.prescription?.trainingFocus ?? entry.trainingFocus ?? "other";
        const row = ratingSpread30d[focus] ?? [0, 0, 0, 0, 0];
        row[difficulty - 1] += 1;
        ratingSpread30d[focus] = row;
      }
    }
  }
  const lifts = Object.entries(learning.byExercise)
    .flatMap(([exerciseId, lift]): CoachLearningSummary["lifts"] => lift.over >= 3 && lift.over > lift.under
      ? [{ exerciseId, flag: "jumpsTooBig" as const, count: lift.over, rate: lift.rate }]
      : lift.under >= 3 && lift.under > lift.over ? [{ exerciseId, flag: "tooCareful" as const, count: lift.under, rate: lift.rate }] : [])
    .sort((a, b) => b.count - a.count);
  return {
    globalRate: learning.globalRate,
    previousRate: earlier.length >= MIN_EXERCISE_EVENTS ? globalLearningRate(earlier) : null,
    events30d: {
      under: recent.filter((event) => event.signal === "under").length,
      over: recent.filter((event) => event.signal === "over").length,
      onTarget: recent.filter((event) => event.signal === "onTarget").length
    },
    ratingSpread30d,
    lifts,
    flag: learning.globalRate <= 0.8 ? "jumpsTooBig" : learning.globalRate >= 1.3 ? "tooCareful" : null
  };
}

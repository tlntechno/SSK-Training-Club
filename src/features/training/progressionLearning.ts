import { aimRating } from "./aimRating";
import { countsTowardPerformance } from "./setSemantics";
import type { SetEntry, TrainingFocus, WorkoutSession } from "./types";

/**
 * What the coach learns from how its suggestions landed (2026-12-03). Each logged set made from a suggestion is one
 * event, judged against what the set aimed for:
 * - overshoot (the step was too big): the user lowered the suggested load by 5%+, rated it harder than aimed with reps
 *   missed, or voted "too heavy";
 * - undershoot (too small): the user raised the load by 5%+, rated it two or more steps easier than aimed with every rep
 *   made, or voted "too light";
 * - on target otherwise.
 * The rate scales progression (next set, next session, the AI's safety band): 1 + 0.25 × (under − over) over the last 8
 * events, clamped to 0.5–2.5. An exercise with fewer than 3 events uses the user's overall rate. Derived from the
 * synced workouts, so it is the same on every device and on the server. Pain, illness and load ceilings never move.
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
}

export interface ExerciseLearning { rate: number; events: number; under: number; over: number }

export interface ProgressionLearning {
  globalRate: number;
  byExercise: Record<string, ExerciseLearning>;
  events: LearningEvent[];
}

/** A device-only vote from before votes were stored on the set (read once per device as extra events). */
export interface LegacySuggestionVote { at: string; exerciseId: string; verdict: "good" | "tooLight" | "tooHeavy"; weight?: number }

const WINDOW = 8;
const MIN_EXERCISE_EVENTS = 3;

export function learningRate(events: Pick<LearningEvent, "signal">[]) {
  const recent = events.slice(-WINDOW);
  const under = recent.filter((event) => event.signal === "under").length;
  const over = recent.filter((event) => event.signal === "over").length;
  return Math.round(Math.max(0.5, Math.min(2.5, 1 + 0.25 * (under - over))) * 100) / 100;
}

export function setLearningEvent(set: SetEntry, context: { exerciseId: string; focus?: TrainingFocus; targetRir?: number; targetRepRange?: [number, number]; at?: string }): LearningEvent | undefined {
  if (!set.completedAt || set.pain || !countsTowardPerformance(set)) return undefined;
  const base = { at: set.completedAt ?? context.at ?? "", exerciseId: context.exerciseId, focus: context.focus, difficulty: set.feedback?.difficulty };
  const vote = set.suggestionVote?.verdict;
  if (vote === "tooHeavy") return { ...base, signal: "over", reason: "tooHeavyVote" };
  if (vote === "tooLight") return { ...base, signal: "under", reason: "tooLightVote" };
  const suggested = set.suggestedWeightKg;
  if (typeof suggested === "number" && suggested > 0 && typeof set.weightKg === "number" && set.weightKg > 0) {
    const change = (set.weightKg - suggested) / suggested;
    if (change <= -0.05) return { ...base, signal: "over", reason: "loweredLoad" };
    if (change >= 0.05) return { ...base, signal: "under", reason: "raisedLoad" };
  }
  if (vote === "good") return { ...base, signal: "onTarget", reason: "goodVote" };
  const difficulty = set.feedback?.difficulty;
  if (typeof difficulty !== "number" || (typeof suggested !== "number" && typeof set.suggestedRir !== "number")) return undefined;
  const aim = aimRating(set.suggestedRir ?? context.targetRir, context.focus);
  const repTarget = set.suggestedReps ?? context.targetRepRange?.[0];
  const missed = typeof repTarget === "number" && set.reps < repTarget;
  if (difficulty > aim && missed) return { ...base, signal: "over", reason: "harderMissed" };
  if (difficulty <= aim - 2 && !missed) return { ...base, signal: "under", reason: "easierAllReps" };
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
    events.push({ at: vote.at, exerciseId: vote.exerciseId, signal: vote.verdict === "tooLight" ? "under" : "over", reason: vote.verdict === "tooLight" ? "tooLightVote" : "tooHeavyVote" });
  }
  return events.sort((a, b) => a.at.localeCompare(b.at));
}

export function buildProgressionLearning(workouts: WorkoutSession[], legacyVotes: LegacySuggestionVote[] = []): ProgressionLearning {
  const events = learningEvents(workouts, legacyVotes);
  const grouped = new Map<string, LearningEvent[]>();
  for (const event of events) grouped.set(event.exerciseId, [...(grouped.get(event.exerciseId) ?? []), event]);
  const byExercise: Record<string, ExerciseLearning> = {};
  for (const [exerciseId, list] of grouped) {
    const recent = list.slice(-WINDOW);
    byExercise[exerciseId] = { rate: learningRate(list), events: list.length, under: recent.filter((event) => event.signal === "under").length, over: recent.filter((event) => event.signal === "over").length };
  }
  return { globalRate: learningRate(events), byExercise, events };
}

export function learnedRateFor(learning: Pick<ProgressionLearning, "globalRate" | "byExercise"> | undefined, exerciseId: string) {
  if (!learning) return 1;
  const own = learning.byExercise[exerciseId];
  return own && own.events >= MIN_EXERCISE_EVENTS ? own.rate : learning.globalRate;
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
  /** The overall rate over the 8 events before the latest 8, to show a trend. */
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
  const earlier = learning.events.slice(0, -WINDOW);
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
    previousRate: earlier.length >= MIN_EXERCISE_EVENTS ? learningRate(earlier) : null,
    events30d: {
      under: recent.filter((event) => event.signal === "under").length,
      over: recent.filter((event) => event.signal === "over").length,
      onTarget: recent.filter((event) => event.signal === "onTarget").length
    },
    ratingSpread30d,
    lifts,
    flag: learning.globalRate <= 0.75 ? "jumpsTooBig" : learning.globalRate >= 1.5 ? "tooCareful" : null
  };
}

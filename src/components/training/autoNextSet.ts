import type { ExerciseEntry, SetEntry, WorkoutSession } from "../../features/training/types";

/**
 * Delay between the last rating change on a saved set and the automatic next-set suggestion. No earlier value
 * existed in the app; 1200 ms lets the user correct a mis-tap without sending one request per tap.
 */
export const AUTO_NEXT_SET_DELAY_MS = 1200;

/** A rating tapped in the floating pane waits this long (with a visible progress bar and Undo) before it is sent. */
export const FLOAT_RATING_SEND_MS = 5000;

export type AutoNextSetTarget = { workoutId: string; entryId: string; setId: string };

export type AutoNextSetLiveContext = {
  workout: WorkoutSession;
  /** Exercise entry currently shown; the suggestion is only requested for the exercise the user is on. */
  activeEntryId: string | undefined;
  /** True while a suggestion (or a request for one) already exists for the entry, e.g. from a manual tap. */
  hasSuggestion: (entryId: string) => boolean;
};

type Timers = {
  setTimeout: (callback: () => void, ms: number) => unknown;
  clearTimeout: (handle: unknown) => void;
};

/**
 * Returns the live entry to request a suggestion for, or null when the scheduled rating no longer applies:
 * another workout or exercise is active, the set was removed or un-saved, the rating was cleared, or a newer
 * saved set exists (a suggestion always builds on the latest saved set), or a suggestion already exists.
 */
export function resolveAutoNextSetEntry(target: AutoNextSetTarget, live: AutoNextSetLiveContext): { entry: ExerciseEntry; set: SetEntry } | null {
  if (live.workout.id !== target.workoutId || live.activeEntryId !== target.entryId || live.workout.completed) return null;
  const entry = live.workout.exercises.find((item) => item.id === target.entryId);
  if (!entry || entry.skipped) return null;
  const set = entry.sets.find((item) => item.id === target.setId);
  if (!set?.completedAt || !set.feedback || set.type === "warmup") return null;
  const latestSaved = [...entry.sets].reverse().find((item) => item.completedAt && item.type !== "warmup");
  if (latestSaved?.id !== set.id) return null;
  // A rating change clears the previous suggestion; anything present now is newer (manual request) or in flight.
  if (live.hasSuggestion(entry.id)) return null;
  return { entry, set };
}

/**
 * Debounces rating changes into at most one suggestion request per settled rating. It always reads the live
 * context when the timer fires, never values captured when the rating was tapped.
 */
export function createAutoNextSetScheduler({ delayMs = AUTO_NEXT_SET_DELAY_MS, timers, getLive, request }: {
  delayMs?: number;
  timers: Timers;
  getLive: () => AutoNextSetLiveContext;
  request: (entry: ExerciseEntry) => void;
}) {
  let handle: unknown = null;
  let pending: AutoNextSetTarget | null = null;

  const cancel = () => {
    if (handle !== null) timers.clearTimeout(handle);
    handle = null;
    pending = null;
  };

  const fire = () => {
    const target = pending;
    handle = null;
    pending = null;
    if (!target) return;
    const resolved = resolveAutoNextSetEntry(target, getLive());
    if (resolved) request(resolved.entry);
  };

  return {
    /** Call on every rating change of a saved set; restarts the delay. */
    schedule(target: AutoNextSetTarget, delayOverrideMs?: number) {
      cancel();
      pending = target;
      handle = timers.setTimeout(fire, delayOverrideMs ?? delayMs);
    },
    /** Exercise/session change, set removed or edited, unmount, or a manual request taking over. */
    cancel,
    isPending: () => pending !== null
  };
}

/** Ratings tapped but not yet committed by React, keyed by set id (undefined = rating cleared). */
export type PendingFeedback = ReadonlyMap<string, SetEntry["feedback"]>;

/**
 * The entry as the user last left it: committed state plus ratings still waiting for React to commit. Manual
 * "Suggest next set" right after a rating tap (same event turn) must use the new rating, not the rendered one.
 */
export function withPendingFeedback(entry: ExerciseEntry, pending: PendingFeedback): ExerciseEntry {
  if (!entry.sets.some((set) => pending.has(set.id))) return entry;
  return { ...entry, sets: entry.sets.map((set) => pending.has(set.id) ? { ...set, feedback: pending.get(set.id) } : set) };
}

/** Drops pending ratings that the committed workout now contains (or whose set is gone). */
export function prunePendingFeedback(workout: WorkoutSession, pending: Map<string, SetEntry["feedback"]>) {
  for (const [setId, feedback] of pending) {
    const set = workout.exercises.flatMap((entry) => entry.sets).find((item) => item.id === setId);
    if (!set || JSON.stringify(set.feedback ?? null) === JSON.stringify(feedback ?? null)) pending.delete(setId);
  }
}

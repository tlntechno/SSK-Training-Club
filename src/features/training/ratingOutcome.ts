import { aimRating, hardIsTheTarget, RATING_LABELS, type SetRating } from "./aimRating";
import type { ExerciseEntry, SetEntry } from "./types";

/**
 * What a rating means for the next suggestion, in the coach's words (2026-12-03), shown as the rating dial after a
 * set. Mirrors the next-set rules: harder than aimed with reps missed (or two steps harder, or on light work) eases
 * off; one step harder with every rep made on a set meant to be hard holds; easier than aimed turns the heat up.
 */
export interface RatingOutcome {
  direction: "up" | "down" | "hold";
  aim: SetRating;
  message: string;
}

export function ratingOutcome(entry: Pick<ExerciseEntry, "targetRir" | "trainingFocus" | "targetRepRange">, set: Pick<SetEntry, "suggestedRir" | "suggestedReps" | "reps" | "pain" | "type">, difficulty: number, mainLift = false): RatingOutcome {
  const aim = aimRating(set.suggestedRir ?? entry.targetRir, entry.trainingFocus);
  const aimLabel = RATING_LABELS[aim];
  const harder = difficulty - aim;
  const missed = set.reps < (set.suggestedReps ?? entry.targetRepRange[0]);
  const light = entry.trainingFocus === "prehab" || entry.trainingFocus === "recovery" || set.type === "prehab";
  if (set.pain) return { direction: "down", aim, message: "Pain noted. We'll ease off this movement." };
  if (harder > 0 && (missed || harder >= 2 || !hardIsTheTarget(entry.trainingFocus, mainLift))) return { direction: "down", aim, message: "Got it, easing off a notch." };
  if (harder > 0) return { direction: "hold", aim, message: `Spot on: every rep made at full effort.` };
  if (harder < 0 && light) return { direction: "hold", aim, message: "Noted. This one stays light on purpose." };
  if (harder <= -2) return { direction: "up", aim, message: "Roger, we'll turn the heat up." };
  if (harder < 0) return { direction: "up", aim, message: "A touch easier than planned: nudging it up." };
  return { direction: "hold", aim, message: `Spot on: ${aimLabel}, as planned.` };
}

import type { TrainingFocus } from "./types";

/**
 * The set rating a target aims for (2026-12-03). Ratings: 1 Breezy, 2 Comfy, 3 Just right, 4 Tough, 5 Brutal.
 * Reserve maps to ratings as Brutal = 0 left, Tough = 1-2, Just right = 2-3, Comfy = 3-4, Breezy = 5+; two in reserve
 * reads as Tough on strength and muscle-building work (it should feel hard there) and Just right elsewhere.
 * A rating is judged against this aim, not on its own: Brutal on a max-strength set is on target, not a warning.
 */
export type SetRating = 1 | 2 | 3 | 4 | 5;

export const RATING_LABELS: Record<SetRating, string> = { 1: "Breezy", 2: "Comfy", 3: "Just right", 4: "Tough", 5: "Brutal" };

export function aimRating(targetRir: number | undefined, focus?: TrainingFocus): SetRating {
  const rir = targetRir ?? 2;
  if (rir <= 0) return 5;
  if (rir <= 1) return 4;
  if (rir <= 2) return focus === "strength" || focus === "hypertrophy" ? 4 : 3;
  if (rir <= 3) return 3;
  if (rir <= 4) return 2;
  return 1;
}

/** Rating-only mode: reps left implied by a rating, relative to what the set aimed for. */
export function reserveFromAim(difficulty: number, targetRir: number, focus?: TrainingFocus) {
  return Math.max(0, Math.min(6, targetRir + (aimRating(targetRir, focus) - difficulty)));
}

/** Focuses where a hard set is the point: a rating one step above the aim with every rep made still holds the load. */
export function hardIsTheTarget(focus: TrainingFocus | undefined, mainLift = false) {
  return focus === "strength" || focus === "hypertrophy" || (!focus && mainLift);
}

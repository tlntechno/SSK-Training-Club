import type { Exercise, ExerciseEntry, SetEntry } from "./types";

/**
 * Grips for exercises where the grip changes what the lift is (2026-11-24: a wide-grip row and a close-grip row
 * shouldn't share one load history). Worked out from the exercise itself, so library and personal exercises get
 * grips too. The first grip is the default; sets logged before grips existed count as the default.
 */
type GripExercise = Pick<Exercise, "id" | "name" | "movementPattern" | "equipment">;

// "Angled": the V-shaped cable bars with angled ends (2026-11-24, from the gym), in three widths.
const ANGLED_GRIPS = ["Angled close", "Angled mid", "Angled wide"];
const ROW_GRIPS = ["Neutral", "Wide overhand", "Close (V-handle)", "Underhand", ...ANGLED_GRIPS];
const BARBELL_ROW_GRIPS = ["Overhand", "Underhand"];
const PULLDOWN_GRIPS = ["Wide overhand", "Close neutral", "Underhand", ...ANGLED_GRIPS];
const PULL_UP_GRIPS = ["Overhand", "Neutral"];
const BENCH_GRIPS = ["Standard", "Close", "Wide"];
const PUSHDOWN_GRIPS = ["Rope", "Straight bar", "V-bar"];

export function gripsFor(exercise: GripExercise | undefined): string[] | undefined {
  if (!exercise) return undefined;
  const name = `${exercise.id} ${exercise.name}`.toLowerCase();
  const uses = (pattern: RegExp) => exercise.equipment.some((item) => pattern.test(item));
  if (/single-arm|single arm|one-arm|kettlebell|straight-arm/.test(name)) return undefined;
  if (/pulldown/.test(name)) return PULLDOWN_GRIPS;
  if (/pull-up|pull up/.test(name)) return PULL_UP_GRIPS;
  if (/pushdown/.test(name)) return PUSHDOWN_GRIPS;
  if (/bench press/.test(name.replace(/-/g, " ")) && uses(/barbell/i)) return BENCH_GRIPS;
  if (exercise.movementPattern === "horizontalPull" && /row/.test(name)) {
    if (uses(/barbell/i) && !uses(/machine|cable/i)) return BARBELL_ROW_GRIPS;
    if (uses(/machine|cable/i)) return ROW_GRIPS;
  }
  return undefined;
}

export const defaultGrip = (exercise: GripExercise | undefined) => gripsFor(exercise)?.[0];

/** The grip a logged set was done with: the set's own, else its exercise's, else the default. */
export function gripOfSet(set: Pick<SetEntry, "grip">, entry: Pick<ExerciseEntry, "grip">, exercise: GripExercise | undefined) {
  return set.grip ?? entry.grip ?? defaultGrip(exercise);
}

/** The grip an exercise in a workout is planned with. */
export const entryGrip = (entry: Pick<ExerciseEntry, "grip">, exercise: GripExercise | undefined) => entry.grip ?? defaultGrip(exercise);

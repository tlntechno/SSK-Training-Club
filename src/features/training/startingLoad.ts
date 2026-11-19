/**
 * A first guess at a working weight for an exercise the user has never logged (Grok round 1, 2026-11-19: new users
 * had to invent every weight). Built from body weight and training experience, for barbell, machine and cable lifts
 * only: dumbbells, kettlebells and bodyweight moves are logged per hand or per side, where a guess is less reliable.
 * Always conservative, and always shown as an estimate to feel out and adjust.
 */
import type { Exercise, TrainingExperience } from "./types";

export const STARTING_LOAD_NOTE = "This is an estimate. Feel it out carefully with a warm-up set and adjust if it's too light or too heavy.";

/** Load as a share of body weight for about 8 reps with 2 left, for someone with some training experience. */
const RATIO_BY_EXERCISE: Record<string, number> = {
  "leg-press": 1.2,
  "hack-squat": 0.7,
  "back-squat": 0.6,
  "front-squat": 0.5,
  "romanian-deadlift": 0.55,
  "trap-bar-deadlift": 0.8,
  "conventional-deadlift": 0.7,
  "hip-thrust": 0.8,
  "bench-press": 0.5,
  "overhead-press": 0.3,
  "barbell-row": 0.45,
  "chest-supported-row": 0.4,
  "cable-row": 0.45,
  "single-arm-cable-row": 0.2,
  "lat-pulldown": 0.5,
  "leg-extension": 0.35,
  "lying-seated-leg-curl": 0.3,
  "pec-deck": 0.3,
  "cable-fly": 0.12,
  "face-pull": 0.15,
  "triceps-pushdown": 0.2,
  "cable-crunch": 0.3
};

const RATIO_BY_PATTERN: Partial<Record<Exercise["movementPattern"], number>> = {
  squat: 0.5,
  hinge: 0.5,
  horizontalPush: 0.35,
  verticalPush: 0.25,
  horizontalPull: 0.35,
  verticalPull: 0.4
};

const EXPERIENCE_FACTOR: Record<TrainingExperience, number> = { new: 0.6, some: 0.85, experienced: 1.05 };

const isEstimable = (exercise: Pick<Exercise, "equipment" | "category">) =>
  exercise.category !== "cardio" &&
  exercise.equipment.some((item) => /barbell|machine|cable|trap bar|rack/i.test(item)) &&
  !exercise.equipment.some((item) => /kettlebell/i.test(item));

function roundForEquipment(kg: number, exercise: Pick<Exercise, "equipment">) {
  const barbell = exercise.equipment.some((item) => /barbell|trap bar|rack/i.test(item));
  const step = barbell ? 2.5 : 5;
  const rounded = Math.max(step, Math.round(kg / step) * step);
  return barbell ? Math.max(20, rounded) : rounded;
}

/**
 * A starting weight for the given reps and reps in reserve, or undefined when no sensible guess exists.
 * Scaled from the 8-reps-with-2-left reference with the same rep factor the load estimates use (reps + reserve over
 * 30), and lowered for easy or recovery days.
 */
export function estimateStartingLoad(
  exercise: Pick<Exercise, "id" | "equipment" | "category" | "movementPattern">,
  profile: { weightKg?: number; experience?: TrainingExperience },
  { reps = 8, rir = 2, zone = "moderate" }: { reps?: number; rir?: number; zone?: "heavy" | "moderate" | "easy" | "recovery" } = {}
) {
  const bodyWeight = profile.weightKg ?? 0;
  if (bodyWeight < 35 || !isEstimable(exercise)) return undefined;
  const ratio = RATIO_BY_EXERCISE[exercise.id] ?? RATIO_BY_PATTERN[exercise.movementPattern];
  if (!ratio) return undefined;
  const experience = profile.experience ? EXPERIENCE_FACTOR[profile.experience] : 0.75;
  const repFactor = (1 + 10 / 30) / (1 + Math.min(20, Math.max(1, reps + rir)) / 30);
  const zoneFactor = zone === "recovery" ? 0.6 : zone === "easy" ? 0.8 : 1;
  const weightKg = roundForEquipment(bodyWeight * ratio * experience * repFactor * zoneFactor, exercise);
  return { weightKg, reason: STARTING_LOAD_NOTE };
}

import { normalizeEffortIntent } from "./effortIntent";
import type { AdaptivePlanOption, Exercise, ExerciseEntry, ReadinessCheckIn, TrainingBlockId, TrainingFocus, TrainingGoal } from "./types";

/**
 * Dosing rules shared by the coach's own plan and by AI-chosen exercises (2026-12-03): what an exercise is for today
 * (its focus) follows its role, the training cycle and the user's long-term goals; the session's effort intent moves
 * reserve and volume a step; safety floors (readiness, pain, soreness, return ramp, illness) are applied afterwards by
 * the planner and always win.
 */
export type ExerciseRole = "main" | "compound" | "isolation" | "conditioning";

/** Movement patterns that load one joint or a small area (no heavy, low-rep strength work there). */
export const ISOLATION_PATTERNS = new Set<string>(["armIsolation", "shoulderIsolation", "calf", "core", "prehab"]);

export function exerciseRole(exercise: Pick<Exercise, "mainLift" | "category" | "movementPattern">): ExerciseRole {
  if (exercise.category === "cardio") return "conditioning";
  if (exercise.mainLift) return "main";
  return ISOLATION_PATTERNS.has(exercise.movementPattern) ? "isolation" : "compound";
}

type Effort = { rir: number; rpe: number; zone: NonNullable<ExerciseEntry["intensityZone"]> };

/**
 * Focus for an exercise on a normal ("planned" or cautious) day, after the recovery, prehab, explosive and endurance
 * cases. Main lifts keep a strength exposure in strength-leaning cycles, in work-capacity blocks and when strength is a
 * long-term goal (never in a deload); accessories in a work-capacity block, or a fat-loss / conditioning cut, lean to
 * endurance; everything else is hypertrophy.
 */
export function cycleFocus(exercise: Exercise, blockId: TrainingBlockId, option: AdaptivePlanOption, strengthEmphasis: number, goals: readonly TrainingGoal[] = []): TrainingFocus {
  const role = exerciseRole(exercise);
  if (role === "main") {
    const strengthDay = option.id === "planned" && blockId !== "deload";
    if (strengthDay && (strengthEmphasis >= 50 || blockId === "workCapacity" || goals.includes("strength"))) return "strength";
    return "hypertrophy";
  }
  if (blockId === "workCapacity" && role !== "conditioning") return "endurance";
  if (blockId === "cutRecomp" && role === "isolation" && (goals.includes("fatLoss") || goals.includes("conditioning"))) return "endurance";
  return "hypertrophy";
}

/** Strength reps by cycle: a cut keeps 4-6 (strength kept, less grinding), work capacity keeps a 4-6 exposure. */
export function strengthRepRange(blockId: TrainingBlockId, range: [number, number]): [number, number] {
  if (blockId !== "cutRecomp" && blockId !== "workCapacity") return range;
  const low = Math.max(range[0], 4);
  return [Math.min(low, range[1]), Math.max(low, range[1])];
}

/** Strength in a cut or a work-capacity block stays at 2 in reserve (moderate), not 1 (heavy). */
export function cycleEffort(effort: Effort, blockId: TrainingBlockId, focus: TrainingFocus | undefined): Effort {
  if (focus === "strength" && effort.zone === "heavy" && (blockId === "cutRecomp" || blockId === "workCapacity")) {
    return { rir: 2, rpe: 8, zone: "moderate" };
  }
  return effort;
}

const ZONE_DOWN: Record<Effort["zone"], Effort["zone"]> = { heavy: "moderate", moderate: "easy", easy: "easy", recovery: "recovery" };

/**
 * The session's effort intent: very light / light (1-2) adds a rep in reserve and softens the zone; hard / heavy (4-5)
 * takes one off (never below 1) on normal strength and hypertrophy work. Lighter options, pain and recovery days are
 * left alone (the readiness decision already made them lighter), and the planner's safety floors apply after this.
 */
export function intentEffort(effort: Effort, readiness: Pick<ReadinessCheckIn, "effortIntent" | "pain">, option: AdaptivePlanOption, focus: TrainingFocus | undefined): Effort {
  const intent = normalizeEffortIntent(readiness.effortIntent);
  if (intent === 3 || option.id === "recovery") return effort;
  if (intent <= 2) {
    const rir = Math.min(5, effort.rir + 1);
    return { rir, rpe: Math.min(effort.rpe, 10 - rir), zone: ZONE_DOWN[effort.zone] };
  }
  if (option.id !== "planned" || readiness.pain || (focus !== "strength" && focus !== "hypertrophy")) return effort;
  const rir = Math.max(1, effort.rir - 1);
  const zone: Effort["zone"] = intent === 5 && focus === "strength" ? "heavy" : effort.zone;
  return { rir, rpe: Math.min(9, 10 - rir), zone };
}

/** Set change from the effort intent: -1 for a light session, +1 on main lifts for a hard one when time allows. */
export function intentSetDelta(readiness: Pick<ReadinessCheckIn, "effortIntent" | "pain">, option: AdaptivePlanOption, exercise: Pick<Exercise, "mainLift">, timeBudgetMin: number, protectedHit: boolean) {
  const intent = normalizeEffortIntent(readiness.effortIntent);
  if (intent <= 2) return -1;
  if (intent >= 4 && exercise.mainLift && option.id === "planned" && !readiness.pain && !protectedHit && timeBudgetMin >= 45) return 1;
  return 0;
}

/**
 * Focuses the AI may choose for an exercise today. The derived focus is always allowed; strength only on a normal day
 * for a main or compound lift outside a deload; explosive only for explosive exercises in a strength or explosive block;
 * lighter days, pain and the return ramp allow no strength or explosive work at all.
 */
export function allowedFocuses(exercise: Exercise, derived: TrainingFocus, blockId: TrainingBlockId, option: AdaptivePlanOption, readiness: Pick<ReadinessCheckIn, "pain">, returnRamp = false): TrainingFocus[] {
  if (derived === "recovery" || derived === "prehab") return [derived];
  const role = exerciseRole(exercise);
  if (role === "conditioning") return ["endurance"];
  const allowed = new Set<TrainingFocus>([derived, "hypertrophy", "endurance"]);
  const normalDay = option.id === "planned" && !readiness.pain && !returnRamp;
  if (normalDay && blockId !== "deload" && role !== "isolation") allowed.add("strength");
  if (normalDay && exercise.goals.includes("explosive") && (blockId === "explosive" || blockId === "strength")) allowed.add("explosive");
  if (!normalDay) { allowed.delete("strength"); allowed.delete("explosive"); }
  return [...allowed];
}

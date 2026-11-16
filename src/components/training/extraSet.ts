import { buildIllnessPolicy, type ExerciseEntry, type NextSetCoachResponse, type ReadinessCheckIn } from "../../features/training/types";

/**
 * Why an extra set (beyond the planned sets) must not be offered, or undefined when the user may add one.
 * Extra work never bypasses illness, pain or a stop decision from the next-set safety check.
 */
export function getExtraSetBlockReason({ entry, readiness, suggestion }: {
  entry: Pick<ExerciseEntry, "sets">;
  readiness?: Pick<ReadinessCheckIn, "illnessLevel" | "illnessSymptomsSevere"> | null;
  suggestion?: Pick<NextSetCoachResponse, "stopTraining" | "reason"> | null;
}): string | undefined {
  if (readiness && buildIllnessPolicy(readiness).active) return "Your illness check-in allows no extra sets today.";
  if (entry.sets.some((set) => set.completedAt && set.pain)) return "Pain was flagged on this exercise, so no extra sets today.";
  if (suggestion?.stopTraining) return suggestion.reason || "The safety check says stop this movement today.";
  return undefined;
}

import type { ExerciseEntry, SetEntry } from "./types";

const performanceSetTypes = new Set<SetEntry["type"]>(["working", "backoff", "dropset", "superset", "amrap", "explosive"]);

export function countsTowardPlannedWork(set: Pick<SetEntry, "type">) {
  return set.type !== "warmup";
}

export function countsTowardPerformance(set: Pick<SetEntry, "type" | "reps">) {
  return performanceSetTypes.has(set.type) && set.reps > 0;
}

export function getPlannedWorkSetCount(entry: Pick<ExerciseEntry, "sets">) {
  return entry.sets.filter(countsTowardPlannedWork).length;
}

export function getCompletedPlannedWorkSetCount(entry: Pick<ExerciseEntry, "sets">) {
  return entry.sets.filter((set) => Boolean(set.completedAt) && countsTowardPlannedWork(set)).length;
}

export function getCompletedWarmupCount(entry: Pick<ExerciseEntry, "sets">) {
  return entry.sets.filter((set) => Boolean(set.completedAt) && set.type === "warmup").length;
}

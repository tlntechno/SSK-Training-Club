import type { WorkoutFlowState } from "./trainingUiTypes";

const WORKOUT_FLOW_STORAGE_KEY = "ssk-training-workout-flow";

export function defaultWorkoutFlow(workoutSessionId: string): WorkoutFlowState {
  return {
    workoutSessionId,
    phase: "idle",
    expandedSetId: null
  };
}

export function readWorkoutFlow(workoutSessionId: string): WorkoutFlowState {
  if (typeof window === "undefined") {
    return defaultWorkoutFlow(workoutSessionId);
  }

  try {
    const parsed = JSON.parse(window.localStorage.getItem(WORKOUT_FLOW_STORAGE_KEY) ?? "null") as WorkoutFlowState | null;
    if (parsed?.workoutSessionId === workoutSessionId && parsed.phase) {
      return { ...defaultWorkoutFlow(workoutSessionId), ...parsed };
    }
  } catch {
    // Ignore stale flow state and start clean.
  }

  return defaultWorkoutFlow(workoutSessionId);
}

export function writeWorkoutFlow(flow: WorkoutFlowState) {
  if (typeof window === "undefined") {
    return;
  }

  window.localStorage.setItem(WORKOUT_FLOW_STORAGE_KEY, JSON.stringify(flow));
}

export function clearWorkoutFlow() {
  if (typeof window === "undefined") {
    return;
  }

  window.localStorage.removeItem(WORKOUT_FLOW_STORAGE_KEY);
}

export function clearStoredWorkoutFlow() {
  if (typeof localStorage === "undefined") {
    return;
  }

  localStorage.removeItem(WORKOUT_FLOW_STORAGE_KEY);
}

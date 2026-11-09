import type {
  CoachChatResponse,
  ExercisePreviewResponse,
  NextSetCoachResponse,
  SetEntry,
  WorkoutSession
} from "@/features/training/types";

export interface ActiveRestTimer {
  alertId?: string;
  cueId?: string;
  workoutSessionId: string;
  exerciseEntryId: string;
  exerciseName: string;
  setId: string;
  setNumber: number;
  durationSec: number;
  reason?: string;
  startedAt: number;
  pausedAt?: number;
  remainingSec?: number;
  status: "running" | "paused";
}

export type CoachChatMessage = {
  id: string;
  role: "user" | "assistant";
  question?: string;
  response?: CoachChatResponse;
  text?: string;
};

export type AiProgressState = {
  stage: "queued" | "generating" | "validating";
  elapsedSec: number;
};

export type NextSetSuggestionState = {
  contextKey?: string;
  busy: boolean;
  response?: NextSetCoachResponse;
  message?: string;
};

export type ExercisePreviewState = {
  busy: boolean;
  response?: ExercisePreviewResponse;
  message?: string;
};

export type ExercisePickerTab = "similar" | "all";

export type ExercisePickerState =
  | {
      mode: "replace";
      entryId: string;
      sourceExerciseId: string;
      initialTab: ExercisePickerTab;
    }
  | {
      mode: "add";
      afterEntryId?: string;
      sourceExerciseId?: string;
      initialTab: ExercisePickerTab;
    };

export type WorkoutFlowPhase = "idle" | "warmup" | "exercise" | "postSession";

export type WorkoutFlowState = {
  workoutSessionId: string;
  phase: WorkoutFlowPhase;
  activeEntryId?: string;
  expandedSetId?: string | null;
  feedbackTarget?: { entryId: string; setId: string };
  startedAt?: string;
  warmupDone?: boolean;
  lastUpdatedAt?: string;
};

export type WorkoutPostSession = NonNullable<WorkoutSession["postSession"]>;
export type DraftSetPatch = Partial<SetEntry>;

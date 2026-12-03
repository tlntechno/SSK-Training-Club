"use client";

import { useRef, useState } from "react";
import type { Exercise, ExercisePreviewResponse } from "@/features/training/types";
import type { ExercisePreviewState } from "./trainingUiTypes";

/**
 * How-to previews per exercise, toggled open and closed (2026-12-02: shared so the AMRAP runner shows the same preview
 * as a set-by-set workout). Falls back to the exercise's own technique cues when no preview can be loaded.
 */
export function useExercisePreviews() {
  const [states, setStates] = useState<Record<string, ExercisePreviewState>>({});
  const tokens = useRef<Record<string, string>>({});
  const localCues = (exercise: Exercise): ExercisePreviewResponse => ({
    ok: true,
    preview: { exerciseId: exercise.id, source: "local", title: exercise.name, instructions: exercise.techniqueCues, attribution: "Local technique cues" },
    message: "Preview unavailable; showing local cues."
  });
  const toggle = async (exercise: Exercise) => {
    if (states[exercise.id]) {
      tokens.current[exercise.id] = "";
      setStates((current) => { const next = { ...current }; delete next[exercise.id]; return next; });
      return;
    }
    const token = `${exercise.id}-${Date.now()}`;
    tokens.current[exercise.id] = token;
    setStates((current) => ({ ...current, [exercise.id]: { busy: true, message: "Loading preview..." } }));
    let response: ExercisePreviewResponse;
    try {
      response = (await (await fetch(`/api/training/exercise-preview?exerciseId=${encodeURIComponent(exercise.id)}`)).json()) as ExercisePreviewResponse;
    } catch {
      response = localCues(exercise);
    }
    setStates((current) => (tokens.current[exercise.id] === token ? { ...current, [exercise.id]: { busy: false, response, message: response.message } } : current));
  };
  return { states, toggle };
}

const KNOWN_KEY = "spark-known-exercises";

/** Exercises the user said they already know ("I've done these before"), kept on this device. */
export function readKnownExercises(): Set<string> {
  try {
    const parsed = JSON.parse(localStorage.getItem(KNOWN_KEY) ?? "[]");
    return new Set(Array.isArray(parsed) ? parsed.filter((item) => typeof item === "string") : []);
  } catch {
    return new Set();
  }
}

export function markExercisesKnown(ids: string[]) {
  try { localStorage.setItem(KNOWN_KEY, JSON.stringify([...new Set([...readKnownExercises(), ...ids])].slice(-400))); } catch { /* best effort */ }
}

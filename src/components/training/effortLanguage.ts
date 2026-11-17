import { useSyncExternalStore } from "react";

/**
 * How effort is shown while training (per device):
 * - plain: "2 left in the tank" instead of RIR, no RPE field.
 * - technical: RIR and RPE as before.
 * - ratingOnly: no reps-left field in the set log; the after-set rating fills reps left for the coach.
 */
export type EffortLanguage = "plain" | "technical" | "ratingOnly";

export const effortLanguageOptions: { id: EffortLanguage; label: string; detail: string }[] = [
  { id: "plain", label: "Plain", detail: "\"2 left in the tank\" instead of RIR/RPE" },
  { id: "ratingOnly", label: "Rating only", detail: "No reps-left field; your set rating does the job" },
  { id: "technical", label: "RIR & RPE", detail: "Classic training terms" }
];

const STORAGE_KEY = "ssk-training-effort-language";
const DEFAULT_LANGUAGE: EffortLanguage = "plain";
const listeners = new Set<() => void>();

function read(): EffortLanguage {
  try {
    const value = localStorage.getItem(STORAGE_KEY);
    return value === "technical" || value === "ratingOnly" || value === "plain" ? value : DEFAULT_LANGUAGE;
  } catch {
    return DEFAULT_LANGUAGE;
  }
}

export function setEffortLanguage(value: EffortLanguage) {
  try { localStorage.setItem(STORAGE_KEY, value); } catch { /* storage unavailable: keep for this session only */ }
  memory = value;
  listeners.forEach((listener) => listener());
}

let memory: EffortLanguage | null = null;

export function useEffortLanguage(): EffortLanguage {
  return useSyncExternalStore(
    (listener) => { listeners.add(listener); return () => { listeners.delete(listener); }; },
    () => memory ?? (memory = read()),
    () => DEFAULT_LANGUAGE
  );
}

/** Reps left after a set: "2 RIR" or "2 left in the tank". */
export function formatReserve(rir: number, language: EffortLanguage) {
  return language === "technical" ? `${rir} RIR` : `${rir} left in the tank`;
}

/** Target effort line for an exercise or set. */
export function formatEffortTarget(rir: number, rpe: number | undefined, language: EffortLanguage) {
  return language === "technical" ? `target ${rir} RIR${rpe != null ? ` / RPE ${rpe}` : ""}` : `stop with ~${rir} left in the tank`;
}

/** Rating-only mode: turn the after-set rating into reps left for the coach (3 = on target). */
export function reserveFromRating(difficulty: number, targetRir: number) {
  return Math.max(0, Math.min(6, targetRir + (3 - difficulty)));
}

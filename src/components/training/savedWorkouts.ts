import type { CustomWorkoutDraft, CustomWorkoutTemplate } from "@/features/training/customWorkout";

/** Workouts the user saved from the builder ("Save for later"), kept on this device. Newest first, at most 20. */
const STORAGE_KEY = "ssk-training-saved-workouts";
const LIMIT = 20;

export function summarizeDraft(draft: Pick<CustomWorkoutDraft, "kind" | "durationMin" | "items">) {
  const count = `${draft.items.length} exercise${draft.items.length === 1 ? "" : "s"}`;
  return draft.kind === "amrap" ? `AMRAP ${draft.durationMin} min · ${count}` : `Sets & reps · ${count}`;
}

export function readSavedWorkouts(): CustomWorkoutTemplate[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "[]");
    return Array.isArray(parsed) ? parsed.filter((item) => item && typeof item.id === "string" && Array.isArray(item.items)) : [];
  } catch {
    return [];
  }
}

export function saveWorkoutTemplate(draft: CustomWorkoutDraft, title: string): CustomWorkoutTemplate[] {
  const template: CustomWorkoutTemplate = {
    id: `saved-${Date.now().toString(36)}`,
    title,
    kind: draft.kind,
    durationMin: draft.durationMin,
    items: draft.items.map((item) => ({ ...item })),
    summary: summarizeDraft(draft)
  };
  const next = [template, ...readSavedWorkouts().filter((item) => item.title !== title)].slice(0, LIMIT);
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(next)); } catch { /* storage unavailable */ }
  return next;
}

export function deleteSavedWorkout(id: string): CustomWorkoutTemplate[] {
  const next = readSavedWorkouts().filter((item) => item.id !== id);
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(next)); } catch { /* storage unavailable */ }
  return next;
}

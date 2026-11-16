import type { ReadinessCheckIn } from "../../features/training/types";

/**
 * Stable remount key for the Today dashboard. It must only change when a different check-in becomes
 * today's check-in (a save creates a new id, a new day creates a new default id). It must not include
 * the default check-in's `date`, which is `now` and changes on every wall-clock refresh.
 */
export function readinessRemountKey(readiness: Pick<ReadinessCheckIn, "id">) {
  return readiness.id;
}

export const CHECK_IN_DRAFT_STORAGE_KEY = "ssk-training-checkin-draft";

export type CheckInDraft = {
  dayKey: string;
  step: number;
  value: ReadinessCheckIn;
};

type DraftStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;

function defaultStorage(): DraftStorage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}

/** Unsaved check-in input for the given local day, or null. Drafts from another day are discarded. */
export function readCheckInDraft(dayKey: string, storage: DraftStorage | null = defaultStorage()): CheckInDraft | null {
  if (!storage) return null;
  try {
    const parsed = JSON.parse(storage.getItem(CHECK_IN_DRAFT_STORAGE_KEY) ?? "null") as CheckInDraft | null;
    if (!parsed || typeof parsed !== "object" || !parsed.value || typeof parsed.value !== "object") return null;
    if (parsed.dayKey !== dayKey) {
      storage.removeItem(CHECK_IN_DRAFT_STORAGE_KEY);
      return null;
    }
    return { dayKey, step: Number.isInteger(parsed.step) && parsed.step >= 0 && parsed.step <= 2 ? parsed.step : 0, value: parsed.value };
  } catch {
    return null;
  }
}

export function writeCheckInDraft(draft: CheckInDraft, storage: DraftStorage | null = defaultStorage()) {
  try {
    storage?.setItem(CHECK_IN_DRAFT_STORAGE_KEY, JSON.stringify(draft));
  } catch {
    // Storage can be unavailable (private mode); the open dialog still keeps its in-memory input.
  }
}

export function clearCheckInDraft(storage: DraftStorage | null = defaultStorage()) {
  try {
    storage?.removeItem(CHECK_IN_DRAFT_STORAGE_KEY);
  } catch {
    // Nothing to clear.
  }
}

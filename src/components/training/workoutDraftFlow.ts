import type { ExerciseEntry, PersonalLoadSetup, SetEntry } from "../../features/training/types";

/**
 * The open (editable) set for the exercise on screen. A stored id can outlive its set (exercise swapped, AI edits,
 * deleted draft, reload); such a ghost id must not count as open, or it blocks the Set 1 draft and the action dock.
 */
export function resolveOpenSetId(activeEntry: Pick<ExerciseEntry, "sets"> | undefined, expandedSetId: string | null | undefined) {
  return expandedSetId && activeEntry?.sets.some((set) => set.id === expandedSetId) ? expandedSetId : null;
}

export function autoDraftKey(entry: Pick<ExerciseEntry, "id" | "exerciseId">) {
  return `${entry.id}:${entry.exerciseId}`;
}

/**
 * Whether opening this exercise should create the editable Set 1 draft. Only an exercise with no sets at all gets
 * one, and only once per entry/exercise while the screen is mounted, so rerenders and switching back and forth
 * never duplicate it. After a reload the persisted draft itself prevents a second one.
 */
export function shouldAutoDraftFirstSet({ phase, openSetId, entry, attempted }: {
  phase: string;
  openSetId: string | null;
  entry: Pick<ExerciseEntry, "id" | "exerciseId" | "sets"> | undefined;
  attempted: ReadonlySet<string>;
}) {
  return phase === "exercise" && !openSetId && Boolean(entry) && entry!.sets.length === 0 && !attempted.has(autoDraftKey(entry!));
}

/**
 * Applies a changed personal exercise setup to the entry's unsaved draft sets only. Saved sets keep their recorded
 * values and meaning. Only toggles that actually changed move the load mode, so an exercise that supports assistance
 * natively keeps it. Values move between fields without halving or doubling.
 */
export function applyLoadSetupToDraftSets(entry: ExerciseEntry, setup: PersonalLoadSetup, previous: PersonalLoadSetup = {}): ExerciseEntry {
  const assisted = setup.assisted === true;
  const unilateral = setup.unilateral === true;
  const assistedTurnedOn = assisted && previous.assisted !== true;
  const assistedTurnedOff = !assisted && previous.assisted === true;
  const unilateralTurnedOn = unilateral && previous.unilateral !== true;
  let loadMode = entry.loadMode;
  if (assistedTurnedOn) loadMode = "assistance";
  else if (assistedTurnedOff && loadMode === "assistance") loadMode = undefined;
  if (unilateralTurnedOn && loadMode === "perHand") loadMode = undefined;
  return {
    ...entry,
    loadMode,
    sets: entry.sets.map((set) => {
      if (set.completedAt) return set;
      const rest = { ...set };
      delete rest.perSide;
      const sideMarker = unilateral ? { perSide: true } : {};
      if (assistedTurnedOn) return { ...rest, ...sideMarker, weightKg: undefined, perHandKg: undefined };
      if (assistedTurnedOff && entry.loadMode === "assistance") return { ...rest, ...sideMarker, assistanceKg: undefined };
      // A per-hand value is already one side's load: it is moved, not halved or doubled.
      if (unilateralTurnedOn && entry.loadMode === "perHand" && typeof set.perHandKg === "number") return { ...rest, ...sideMarker, weightKg: set.perHandKg, perHandKg: undefined };
      return { ...rest, ...sideMarker };
    })
  };
}

export type SetLoadBasis = { loadMode: "load" | "assistance" | "perHand"; perSide: boolean };

/**
 * What the kg field of a set means. A saved set keeps the basis it was recorded with (its own stored fields),
 * so changing the exercise setup later never reinterprets or clears history. Only unsaved drafts follow the
 * current entry/exercise setup.
 */
export function resolveSetLoadBasis(set: Pick<SetEntry, "completedAt" | "assistanceKg" | "perHandKg" | "perSide">, draftBasis: SetLoadBasis): SetLoadBasis {
  if (!set.completedAt) return draftBasis;
  const loadMode = typeof set.assistanceKg === "number" ? "assistance" : typeof set.perHandKg === "number" ? "perHand" : "load";
  return { loadMode, perSide: set.perSide === true };
}

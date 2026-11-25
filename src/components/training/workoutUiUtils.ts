import { formatReserve, type EffortLanguage } from "./effortLanguage";
import { exerciseById } from "@/features/training/seed";
import type { ExerciseEntry, SetEntry, WorkoutSession } from "@/features/training/types";
import { countsTowardPlannedWork, getCompletedPlannedWorkSetCount } from "@/features/training/setSemantics";
import type { FocusEvent, MouseEvent } from "react";

export type WorkoutEntryGroup = { id: string; type: "single" | "superset"; entries: ExerciseEntry[]; reason?: string };

export const newId = (prefix: string) => `${prefix}-${typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : Math.random().toString(36).slice(2)}`;

export function selectNumericInput(event: FocusEvent<HTMLInputElement> | MouseEvent<HTMLInputElement>) {
  event.currentTarget.select();
}

export function formatRestTime(seconds: number) {
  const minutes = Math.floor(seconds / 60);
  return `${minutes}:${String(seconds % 60).padStart(2, "0")}`;
}

/**
 * A planned load that is lighter on purpose (an easy or recovery day, or a reduced exercise) gets its own badge, so a
 * light weight never looks like a mistake (design feedback 2026-11-20).
 */
export function lighterOnPurpose(entry: Pick<ExerciseEntry, "intensityZone" | "whyReduced" | "trainingFocus">) {
  if (entry.whyReduced) return { label: "Lighter on purpose", reason: entry.whyReduced };
  // Prehab and recovery work is always light; a badge there would only be noise.
  if (entry.trainingFocus === "prehab" || entry.trainingFocus === "recovery") return undefined;
  if (entry.intensityZone === "recovery") return { label: "Lighter on purpose", reason: "Recovery work: light load, easy effort." };
  if (entry.intensityZone === "easy") return { label: "Lighter on purpose", reason: "An easier day: the load is planned lighter than usual." };
  return undefined;
}

export function formatTrainingFocus(focus?: ExerciseEntry["trainingFocus"]) {
  if (!focus) {
    return "training";
  }

  return focus === "prehab" ? "prehab" : focus;
}

export function groupWorkoutEntries(entries: ExerciseEntry[]): WorkoutEntryGroup[] {
  const groups: WorkoutEntryGroup[] = [];
  const seen = new Set<string>();

  for (const entry of entries) {
    if (seen.has(entry.id)) {
      continue;
    }

    if (entry.supersetGroupId) {
      const paired = entries.filter((item) => item.supersetGroupId === entry.supersetGroupId);
      for (const item of paired) {
        seen.add(item.id);
      }
      groups.push({
        id: entry.supersetGroupId,
        type: paired.length > 1 ? "superset" : "single",
        entries: paired,
        reason: paired.find((item) => item.supersetReason)?.supersetReason
      });
      continue;
    }

    seen.add(entry.id);
    groups.push({ id: entry.id, type: "single", entries: [entry] });
  }

  return groups;
}

export function setIsLogged(set: SetEntry) {
  return Boolean(set.completedAt);
}

export function getEntryLoggedCount(entry: ExerciseEntry) {
  return getCompletedPlannedWorkSetCount(entry);
}

export function getWorkoutLoggedCount(workout: WorkoutSession) {
  return workout.exercises.reduce((total, entry) => total + getEntryLoggedCount(entry), 0);
}

export function getWorkoutGroupProgress(group: WorkoutEntryGroup) {
  return {
    logged: group.entries.reduce((total, entry) => total + getEntryLoggedCount(entry), 0),
    planned: group.entries.reduce((total, entry) => total + entry.plannedSets, 0)
  };
}

export function getEntryWorkingRowCount(entry: ExerciseEntry) {
  return entry.sets.filter(countsTowardPlannedWork).length;
}

export function getPreferredGroupEntry(group: WorkoutEntryGroup | undefined, activeEntryId?: string | null) {
  if (!group) {
    return undefined;
  }

  return (
    group.entries.find((entry) => entry.id === activeEntryId) ??
    group.entries.find((entry) => getEntryLoggedCount(entry) < entry.plannedSets) ??
    group.entries[0]
  );
}

export function getNextWorkoutGroup(groups: WorkoutEntryGroup[], activeEntryId?: string | null) {
  const index = groups.findIndex((group) => group.entries.some((entry) => entry.id === activeEntryId));
  return index >= 0 ? groups[index + 1] : undefined;
}

/**
 * `emptyLoad` says what a missing kg value means: only a plain bodyweight movement reads as "bodyweight"; for a
 * loaded or assisted exercise an empty field is not entered yet, never a silent bodyweight set.
 */
export function formatSetSummary(set: SetEntry, emptyLoad: "bodyweight" | "load" | "assistance" = "load", effortLanguage: EffortLanguage = "technical") {
  const load = typeof set.assistanceKg === "number"
    ? `${set.assistanceKg} kg assist`
    : typeof set.perHandKg === "number"
      ? `${set.perHandKg} kg/hand (${set.weightKg ?? set.perHandKg * 2} kg total)`
      : typeof set.weightKg === "number" ? `${set.weightKg} kg` : emptyLoad === "bodyweight" ? "bodyweight" : emptyLoad === "assistance" ? "assistance not set" : "load not set";
  // Rating-only mode keeps reps left out of the set log (the rating line shows how it felt).
  const rir = effortLanguage === "ratingOnly" ? "" : ` · ${typeof set.rir === "number" ? formatReserve(set.rir, effortLanguage) : effortLanguage === "technical" ? "RIR not set" : "reps left not set"}`;
  const drop = set.drop ? ` → ${typeof set.drop.weightKg === "number" ? `${set.drop.weightKg} kg` : "drop"} x ${set.drop.reps}` : "";
  return `${load} x ${set.reps}${set.perSide ? " per side" : ""}${drop}${rir}${set.pain ? " · pain flagged" : ""}`;
}

/** The parts of a logged strength set for the two-line set row: "40 kg x 6" plus reps left and the pain flag. */
export function formatSetParts(set: SetEntry, emptyLoad: "bodyweight" | "load" | "assistance" = "load", effortLanguage: EffortLanguage = "technical") {
  const summary = formatSetSummary(set, emptyLoad, "ratingOnly").replace(" · pain flagged", "");
  return {
    main: summary,
    reserve: effortLanguage === "ratingOnly" ? undefined : typeof set.rir === "number" ? formatReserve(set.rir, effortLanguage) : undefined,
    pain: Boolean(set.pain)
  };
}

export function formatCardioSummary(set: SetEntry) {
  const duration = set.durationMin ?? (set.distanceMeters ? 0 : set.reps);
  const effort = set.effort ?? set.rpe ?? 5;
  const details = [set.distanceMeters ? `${set.distanceMeters} m` : undefined, duration ? `${duration} min` : undefined, `effort ${effort}/10`].filter(Boolean);
  if (set.watts) {
    details.push(`${set.watts} W`);
  }
  if (set.calories) {
    details.push(`${set.calories} kcal`);
  }
  return details.join(" · ");
}

export function getEntryLabel(entry: ExerciseEntry) {
  return exerciseById.get(entry.exerciseId)?.name ?? "Exercise";
}

export function getVisibleEntries(workout: WorkoutSession) {
  return workout.exercises.filter((entry) => !entry.skipped && exerciseById.has(entry.exerciseId));
}

export function getSupersetEntries(workout: WorkoutSession, entry: ExerciseEntry) {
  if (!entry.supersetGroupId) {
    return [];
  }

  return workout.exercises.filter((item) => item.supersetGroupId === entry.supersetGroupId && !item.skipped);
}

export function getNextSupersetLeg(workout: WorkoutSession, entry: ExerciseEntry) {
  const group = getSupersetEntries(workout, entry);
  const index = group.findIndex((item) => item.id === entry.id);

  if (index < 0 || index >= group.length - 1) {
    return undefined;
  }

  return group[index + 1];
}

/** An unsaved working draft after the latest saved set: the set the user is about to do next. */
export function getOpenDraftAfterLatestSaved(entry: ExerciseEntry) {
  let latestSavedIndex = -1;
  entry.sets.forEach((set, index) => { if (set.completedAt && set.type !== "warmup") latestSavedIndex = index; });
  if (latestSavedIndex < 0) return undefined;
  return entry.sets.slice(latestSavedIndex + 1).find((set) => !set.completedAt && set.type !== "warmup");
}

export function canSuggestNextSetForEntry(workout: WorkoutSession, entry: ExerciseEntry) {
  const exercise = exerciseById.get(entry.exerciseId);
  if (!exercise || exercise.category === "cardio" || exercise.category === "recovery" || entry.skipped) {
    return false;
  }

  const loggedSets = getEntryLoggedCount(entry);
  if (loggedSets >= entry.plannedSets) {
    // Past the plan only when the user explicitly opened an extra set ("Add set"): suggest that one.
    return Boolean(getOpenDraftAfterLatestSaved(entry));
  }

  const nextSupersetLeg = getNextSupersetLeg(workout, entry);
  if (nextSupersetLeg) {
    const nextSupersetLoggedSets = getEntryLoggedCount(nextSupersetLeg);
    if (loggedSets > nextSupersetLoggedSets && nextSupersetLoggedSets < nextSupersetLeg.plannedSets) {
      return false;
    }
  }

  const firstSupersetLeg = getSupersetEntries(workout, entry)[0];
  if (!nextSupersetLeg && firstSupersetLeg && loggedSets > 0 && getEntryLoggedCount(firstSupersetLeg) < firstSupersetLeg.plannedSets) {
    return false;
  }

  return true;
}

/** Whether an entry is logged per hand (2026-11-25): its mode says so, or its latest logged set was per hand. */
export function entryLogsPerHand(entry: ExerciseEntry) {
  if (entry.loadMode === "perHand") return true;
  const last = [...entry.sets].reverse().find((set) => set.completedAt && set.type !== "warmup");
  return typeof last?.perHandKg === "number";
}

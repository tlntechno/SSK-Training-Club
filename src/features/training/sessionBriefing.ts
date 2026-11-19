/**
 * Pre-workout briefing (design feedback 2026-11-18: the "Ready · full body · 59 min · 8 exercises" card was boring
 * and uninformative). Answers what the session is, how long and how hard, which muscles it works, what it goes easy
 * on, and the plan in order with sets, reps and loads. Pure: no React, no clock.
 */
import { exerciseById, trainingBlocks } from "./seed";
import { muscleLabels, type Exercise, type ExerciseEntry, type MuscleGroup, type WorkoutSession } from "./types";

export interface BriefingItem {
  /** Entry ids in this line (two or more for a superset). */
  ids: string[];
  name: string;
  detail: string;
  role: "main" | "accessory" | "superset" | "cardio";
}

export interface SessionBriefing {
  title: string;
  blockName?: string;
  why?: string;
  exerciseCount: number;
  workingSets: number;
  /** Lowest and highest planned reps-in-reserve across strength work. */
  effortRange?: [number, number];
  cardioMinutes: number;
  focusMuscles: string[];
  easyOn: string[];
  items: BriefingItem[];
}

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** Planner titles like "Do planned Upper Strength" read as instructions; the briefing shows "Upper strength". */
function cleanTitle(title: string | undefined) {
  const trimmed = title?.trim() ?? "";
  const stripped = trimmed.replace(/^do (planned |the )?/i, "");
  if (stripped === trimmed) return trimmed;
  return capitalize(stripped.toLowerCase());
}

function isCardio(exercise: Exercise | undefined, entry: ExerciseEntry) {
  return exercise?.category === "cardio" || Boolean(entry.cardioTarget);
}

function formatLoad(entry: ExerciseEntry) {
  if (entry.recommendedPerHandKg) return `${entry.recommendedPerHandKg} kg each hand`;
  if (entry.recommendedAssistanceKg) return `${entry.recommendedAssistanceKg} kg assist`;
  if (entry.recommendedWeightKg) return `${entry.recommendedWeightKg} kg`;
  return "";
}

function formatPrescription(entry: ExerciseEntry, exercise: Exercise | undefined) {
  if (isCardio(exercise, entry)) {
    const minutes = entry.cardioTarget?.durationMin ?? entry.targetRepRange[0];
    return [minutes ? `${minutes} min` : "", entry.cardioTarget?.intensity ?? ""].filter(Boolean).join(" ");
  }
  const [low, high] = entry.targetRepRange;
  const reps = low === high ? `${low}` : `${low}–${high}`;
  const unit = exercise?.doseUnit === "seconds" ? " s" : "";
  return [`${entry.plannedSets} × ${reps}${unit}`, formatLoad(entry)].filter(Boolean).join(" · ");
}

export function buildSessionBriefing(workout: WorkoutSession): SessionBriefing {
  const entries = workout.exercises.filter((entry) => !entry.skipped);
  const strength = entries.filter((entry) => !isCardio(exerciseById.get(entry.exerciseId), entry));

  const items: BriefingItem[] = [];
  for (let index = 0; index < entries.length; index += 1) {
    const entry = entries[index];
    const exercise = exerciseById.get(entry.exerciseId);
    const groupId = entry.supersetGroupId;
    if (groupId) {
      const group = entries.slice(index).filter((candidate) => candidate.supersetGroupId === groupId);
      if (group.length > 1) {
        items.push({
          ids: group.map((member) => member.id),
          name: group.map((member) => exerciseById.get(member.exerciseId)?.name ?? "Exercise").join(" + "),
          detail: `Superset · ${formatPrescription(group[0], exerciseById.get(group[0].exerciseId)).split(" · ")[0]}`,
          role: "superset"
        });
        index += group.length - 1;
        continue;
      }
    }
    items.push({
      ids: [entry.id],
      name: exercise?.name ?? "Exercise",
      detail: formatPrescription(entry, exercise),
      role: isCardio(exercise, entry) ? "cardio" : exercise?.mainLift || entry.musclePriority === "anchor" ? "main" : "accessory"
    });
  }

  // Muscles worked: primary muscles count a full set, secondary half.
  const load = new Map<MuscleGroup, number>();
  for (const entry of strength) {
    const exercise = exerciseById.get(entry.exerciseId);
    if (!exercise) continue;
    for (const muscle of exercise.primaryMuscles) load.set(muscle, (load.get(muscle) ?? 0) + entry.plannedSets);
    for (const muscle of exercise.secondaryMuscles) load.set(muscle, (load.get(muscle) ?? 0) + entry.plannedSets / 2);
  }
  const focusMuscles = [...load.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4).map(([muscle]) => muscleLabels[muscle]);

  const easy = new Set<string>();
  for (const entry of entries) {
    if (entry.musclePriority !== "protected" && entry.musclePriority !== "recovery") continue;
    for (const muscle of exerciseById.get(entry.exerciseId)?.primaryMuscles ?? []) easy.add(muscleLabels[muscle]);
  }

  const rirs = strength.map((entry) => entry.targetRir).filter((value): value is number => typeof value === "number");
  const anchor = entries.find((entry) => entry.musclePriority === "anchor" && entry.whyIncluded) ?? entries.find((entry) => entry.whyIncluded);

  return {
    title: cleanTitle(workout.title) || capitalize(workout.sessionType),
    blockName: trainingBlocks.find((block) => block.id === workout.blockId)?.name,
    why: workout.purpose === "assessment" ? "One test set per lift, so the coach learns your starting point." : workout.timeFitReason || anchor?.whyIncluded,
    exerciseCount: entries.length,
    workingSets: strength.reduce((sum, entry) => sum + entry.plannedSets, 0),
    effortRange: rirs.length ? [Math.min(...rirs), Math.max(...rirs)] : undefined,
    cardioMinutes: entries.filter((entry) => isCardio(exerciseById.get(entry.exerciseId), entry)).reduce((sum, entry) => sum + (entry.cardioTarget?.durationMin ?? 0), 0),
    focusMuscles,
    easyOn: [...easy].filter((label) => !focusMuscles.includes(label)).slice(0, 3),
    items
  };
}

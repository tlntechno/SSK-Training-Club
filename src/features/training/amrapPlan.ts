import { BUILT_IN_TEMPLATES, KETTLEBELL_WEIGHTS, amrapStationsKey, isKettlebellExercise } from "./customWorkout";
import { exerciseById, exercises } from "./seed";
import type { AmrapFinisher, AmrapFormat, BodyRegion, MuscleGroup, WorkoutSession } from "./types";

/**
 * The coach's AMRAP choice (2026-12-03). An AMRAP keeps last time's stations and order (people get used to a session;
 * owner's call), in the region that suits today: the one the user chose, else one that doesn't overlap muscles loaded
 * recently. The load moves from last time's rating: Breezy/Comfy go up a bell size (or 2 reps without a bell),
 * Just right/Tough/Brutal keep the load and aim to beat or match the rounds. "Switch it up" gives a new structure: a
 * built-in AMRAP for the region, else a circuit from kettlebell and bodyweight exercises. Pain areas drop stations;
 * illness means no AMRAP.
 */
const UPPER = new Set<MuscleGroup>(["chest", "frontDelts", "sideDelts", "rearDelts", "upperBackTraps", "lats", "biceps", "triceps", "forearmsGrip", "rotatorCuffScapula"]);
const LOWER = new Set<MuscleGroup>(["glutes", "quads", "hamstrings", "calves"]);
export const REGION_MUSCLES: Record<Exclude<BodyRegion, "full">, ReadonlySet<MuscleGroup>> = { upper: UPPER, lower: LOWER };

function stationSide(exerciseId: string): "upper" | "lower" | "core" {
  const primary = exerciseById.get(exerciseId)?.primaryMuscles ?? [];
  const upper = primary.filter((muscle) => UPPER.has(muscle)).length;
  const lower = primary.filter((muscle) => LOWER.has(muscle)).length;
  return upper === 0 && lower === 0 ? "core" : upper >= lower ? "upper" : "lower";
}

/** Upper or lower when 60%+ of the non-core stations are; otherwise full body. */
export function amrapRegion(exerciseIds: string[]): BodyRegion {
  const sides = exerciseIds.map(stationSide).filter((side) => side !== "core");
  if (!sides.length) return "full";
  const upper = sides.filter((side) => side === "upper").length / sides.length;
  return upper >= 0.6 ? "upper" : upper <= 0.4 ? "lower" : "full";
}

export interface AmrapLast {
  workout: WorkoutSession;
  rounds?: number;
  difficulty?: 1 | 2 | 3 | 4 | 5;
  region: BodyRegion;
}

/** Completed AMRAPs, newest first, with their region and result. */
export function amrapHistory(workouts: WorkoutSession[]): AmrapLast[] {
  return workouts
    .filter((workout) => workout.completed && workout.format?.kind === "amrap" && workout.exercises.length > 0)
    .sort((a, b) => (b.completedAt ?? b.date).localeCompare(a.completedAt ?? a.date))
    .map((workout) => {
      const result = (workout.format as AmrapFormat).result;
      return { workout, rounds: result?.rounds, difficulty: result?.difficulty, region: amrapRegion(workout.exercises.map((entry) => entry.exerciseId)) };
    });
}

/** The region for today's AMRAP: the user's choice, else away from recently loaded muscles, else last time's, else full. */
export function preferredAmrapRegion(input: { chosen?: BodyRegion; protectedMuscles: readonly MuscleGroup[]; last?: AmrapLast }): { region: BodyRegion; reason?: string } {
  if (input.chosen) return { region: input.chosen };
  const lowerLoaded = input.protectedMuscles.some((muscle) => LOWER.has(muscle));
  const upperLoaded = input.protectedMuscles.some((muscle) => UPPER.has(muscle));
  if (lowerLoaded && !upperLoaded) return { region: "upper", reason: "Legs were trained recently, so an upper-body AMRAP." };
  if (upperLoaded && !lowerLoaded) return { region: "lower", reason: "Upper body was trained recently, so a lower-body AMRAP." };
  return { region: input.last?.region ?? "full" };
}

/** The bell the user has been using: the most common kettlebell weight in their latest AMRAP, else 16 kg. */
function usualBell(history: AmrapLast[]) {
  const weights = history[0]?.workout.exercises.filter((entry) => isKettlebellExercise(entry.exerciseId)).map((entry) => entry.recommendedWeightKg ?? entry.sets.find((set) => typeof set.weightKg === "number")?.weightKg).filter((value): value is number => typeof value === "number") ?? [];
  if (!weights.length) return 16;
  const counts = new Map<number, number>();
  for (const weight of weights) counts.set(weight, (counts.get(weight) ?? 0) + 1);
  return [...counts.entries()].sort((a, b) => b[1] - a[1] || b[0] - a[0])[0][0];
}

function nextBell(weight: number, steps = 1) {
  const index = KETTLEBELL_WEIGHTS.findIndex((size) => size > weight);
  if (index < 0) return weight;
  return KETTLEBELL_WEIGHTS[Math.min(KETTLEBELL_WEIGHTS.length - 1, index + steps - 1)];
}

const hitsAny = (exerciseId: string, muscles: ReadonlySet<MuscleGroup>) => [...(exerciseById.get(exerciseId)?.primaryMuscles ?? []), ...(exerciseById.get(exerciseId)?.secondaryMuscles ?? [])].some((muscle) => muscles.has(muscle));

/**
 * Progress an AMRAP from last time's rating, scaled by the learned step size: Breezy/Comfy → a bell size up on
 * kettlebell stations (two when Breezy and steps have been too small), or +2 reps on stations without a bell; a learned
 * rate under 0.8 takes a rep instead of a bell. Otherwise the same load, aiming to beat (or match, after Brutal) the rounds.
 */
export function adjustAmrap(items: AmrapFinisher["items"], last: Pick<AmrapLast, "rounds" | "difficulty"> | undefined, learnedRate = 1): { items: AmrapFinisher["items"]; reason?: string } {
  if (!last?.difficulty) return { items };
  const rounds = typeof last.rounds === "number" ? `${last.rounds} round${last.rounds === 1 ? "" : "s"}` : "Last time";
  const rating = ["", "Breezy", "Comfy", "Just right", "Tough", "Brutal"][last.difficulty];
  if (last.difficulty <= 2) {
    const careful = learnedRate < 0.8;
    const steps = last.difficulty === 1 && learnedRate >= 1.5 ? 2 : 1;
    let bellFrom: number | undefined;
    let bellTo: number | undefined;
    const next = items.map((item) => {
      if (!careful && isKettlebellExercise(item.exerciseId) && typeof item.weightKg === "number") {
        const weightKg = nextBell(item.weightKg, steps);
        bellFrom ??= item.weightKg;
        bellTo ??= weightKg;
        return { ...item, weightKg };
      }
      return { ...item, reps: item.reps + (careful ? 1 : 2) };
    });
    const reason = bellFrom !== undefined && bellTo !== undefined && bellTo > bellFrom
      ? `${rounds} felt ${rating} last time, so ${bellTo} kg instead of ${bellFrom} kg.`
      : `${rounds} felt ${rating} last time, so a couple more reps per station.`;
    return { items: next, reason };
  }
  if (last.difficulty === 5) return { items, reason: `${rounds} felt Brutal last time: same load, match it before moving up.` };
  return { items, reason: `${rounds} last time (${rating}): same load, try to beat it.` };
}

export interface PickAmrapInput {
  workouts: WorkoutSession[];
  mode?: "same" | "switch";
  region?: BodyRegion;
  minutes?: number;
  protectedMuscles?: readonly MuscleGroup[];
  painAreas?: readonly MuscleGroup[];
  illness?: boolean;
  learnedRate?: number;
}

/** Kettlebell and bodyweight stations the coach can build a circuit from, per region. */
function circuitPool(region: BodyRegion) {
  return exercises.filter((exercise) => {
    const equipment = exercise.equipment.join(" ").toLowerCase();
    if (!/kettlebell|bodyweight/.test(equipment) || ["cardio", "mobility", "recovery"].includes(exercise.category) || exercise.movementPattern === "prehab") return false;
    const side = stationSide(exercise.id);
    return region === "full" || side === region || side === "core";
  });
}

export function pickAmrap(input: PickAmrapInput): AmrapFinisher | undefined {
  if (input.illness) return undefined;
  const history = amrapHistory(input.workouts);
  const pain = new Set(input.painAreas ?? []);
  const { region, reason: regionReason } = preferredAmrapRegion({ chosen: input.region, protectedMuscles: input.protectedMuscles ?? [], last: history[0] });
  const keep = (item: { exerciseId: string }) => exerciseById.has(item.exerciseId) && !hitsAny(item.exerciseId, pain);
  const minutes = (fallback: number) => Math.max(5, Math.min(40, Math.round(input.minutes ?? fallback)));
  const join = (...parts: (string | undefined)[]) => parts.filter(Boolean).join(" ") || undefined;

  // Same as last time: the latest AMRAP in this region, same stations, order and minutes, load from its rating.
  const last = history.find((item) => item.region === region);
  if (input.mode !== "switch" && last) {
    const items = last.workout.exercises.map((entry) => ({ exerciseId: entry.exerciseId, reps: entry.targetRepRange[1], weightKg: entry.recommendedWeightKg ?? entry.sets.find((set) => typeof set.weightKg === "number")?.weightKg, ...(entry.notes ? { note: entry.notes } : {}) })).filter(keep);
    if (items.length >= 2) {
      const adjusted = adjustAmrap(items, last, input.learnedRate);
      const lastMinutes = (last.workout.format as AmrapFormat).durationMin;
      return { title: (last.workout.title ?? `${lastMinutes}-min AMRAP`).replace(/ · part \d+$/, "").replace(/^\d+-min /, `${minutes(lastMinutes)}-min `), durationMin: minutes(lastMinutes), region, items: adjusted.items, reason: join(regionReason, adjusted.reason), source: "last" };
    }
  }

  // A new structure: a built-in AMRAP for the region that wasn't the last one used.
  const usedKeys = new Set(history.slice(0, 1).map((item) => amrapStationsKey(item.workout)));
  const bell = usualBell(history);
  const template = BUILT_IN_TEMPLATES.filter((item) => item.kind === "amrap" && amrapRegion(item.items.map((row) => row.exerciseId)) === region)
    .find((item) => !usedKeys.has(item.items.map((row) => row.exerciseId).sort().join("|")) && item.items.filter(keep).length >= 2);
  if (template) {
    const items = template.items.filter(keep).map((row) => ({ exerciseId: row.exerciseId, reps: row.reps, ...(isKettlebellExercise(row.exerciseId) ? { weightKg: bell } : {}), ...(row.note ? { note: row.note } : {}) }));
    return { title: template.title.replace(/^\d+-min /, `${minutes(template.durationMin)}-min `), durationMin: minutes(template.durationMin), region, items, reason: join(regionReason, input.mode === "switch" ? "Something new today." : undefined), source: "template" };
  }

  // Otherwise a circuit from the pool: different stations from last time where possible, 5 of them.
  const lastIds = new Set(history[0]?.workout.exercises.map((entry) => entry.exerciseId) ?? []);
  const pool = circuitPool(region).filter((exercise) => keep({ exerciseId: exercise.id }));
  const ordered = [...pool.filter((exercise) => !lastIds.has(exercise.id)), ...pool.filter((exercise) => lastIds.has(exercise.id))];
  const picked: typeof pool = [];
  for (const exercise of ordered) {
    if (picked.length >= 5) break;
    if (picked.some((item) => item.movementPattern === exercise.movementPattern)) continue;
    picked.push(exercise);
  }
  if (picked.length < 2) return undefined;
  const items = picked.map((exercise) => ({ exerciseId: exercise.id, reps: exercise.movementPattern === "carry" ? 20 : 10, ...(isKettlebellExercise(exercise.id) ? { weightKg: bell } : {}), ...(exercise.movementPattern === "carry" ? { note: "meters" } : {}) }));
  const label = region === "upper" ? "upper-body" : region === "lower" ? "lower-body" : "full-body";
  return { title: `${minutes(12)}-min ${label} AMRAP`, durationMin: minutes(12), region, items, reason: join(regionReason, "A new circuit from kettlebell and bodyweight moves."), source: "coach" };
}

/** The builder draft for an AMRAP finisher, so it starts like any built AMRAP. */
export function finisherDraft(finisher: AmrapFinisher) {
  return {
    title: finisher.title,
    kind: "amrap" as const,
    durationMin: finisher.durationMin,
    items: finisher.items.map((item) => ({ exerciseId: item.exerciseId, sets: 1, reps: item.reps, ...(typeof item.weightKg === "number" ? { weightKg: item.weightKg } : {}), ...(item.note ? { note: item.note } : {}) }))
  };
}

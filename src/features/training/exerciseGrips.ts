import type { Exercise, ExerciseEntry, MuscleGroup, SetEntry, WorkoutSession } from "./types";

/**
 * Grips (2026-11-24, reworked 2026-11-25). One exercise per movement ("Cable row", "Lat pulldown"); the grip says how
 * it is done today: the attachment (Bar, Angled bar, MAG, V-handle, Rope, Single handle, or none for barbells, pull-up
 * bars and machines), the width (Close/Mid/Wide) and the hands (Overhand/Underhand/Neutral).
 *
 * - The angled ends of an angled bar put the hands in the same half-turned position as a MAG, so both count as neutral:
 *   a wide MAG and a wide angled bar are the same work (the user's own example).
 * - Progress and load history follow width + hands, not the attachment: a wide neutral pull is the same work on a MAG or
 *   on another wide neutral handle, so swapping an attachment that is taken at the gym keeps the progress.
 * - Muscles follow width + hands too (a wide overhand row is upper back and rear delts, a close underhand one lats and
 *   biceps), so weekly muscle progress counts what was actually trained.
 *
 * Stored grips are strings on the entry and on each set. New grips are stored as "attachment/width/hands"
 * (e.g. "mag/wide/neutral", "none/close/overhand"). Grips saved before 2026-11-25 ("Standard", "Wide overhand",
 * "Angled mid", …) are never rewritten; each family below says what each of them means. Sets without a grip count as
 * the family's default, which is unchanged.
 */
type GripExercise = Pick<Exercise, "id" | "name" | "movementPattern" | "equipment">;

export type GripCategory = "bar" | "angled-bar" | "mag" | "v-handle" | "rope" | "single-handle";
export type GripWidth = "close" | "mid" | "wide";
export type GripHand = "overhand" | "underhand" | "neutral";
/** The implement, for movements done with more than one (rear delt fly: dumbbells, cable or machine). */
export type GripTool = "dumbbells" | "cable" | "machine" | "barbell";

/**
 * What a grip is. No attachment: the bar, rig or machine is the exercise's own. `tool` only for exercises done with
 * different implements; loads on dumbbells and on a cable stack aren't comparable, so the tool is part of progress.
 */
export interface GripSpec {
  tool?: GripTool;
  equipment?: GripCategory;
  width: GripWidth;
  hand: GripHand;
}

export const GRIP_CATEGORY_LABELS: Record<GripCategory, string> = {
  bar: "Bar",
  "angled-bar": "Angled bar",
  mag: "MAG",
  "v-handle": "V-handle",
  rope: "Rope",
  "single-handle": "Single handle"
};
export const GRIP_WIDTH_LABELS: Record<GripWidth, string> = { close: "Close", mid: "Mid", wide: "Wide" };
export const GRIP_HAND_LABELS: Record<GripHand, string> = { overhand: "Overhand", underhand: "Underhand", neutral: "Neutral" };
export const GRIP_TOOL_LABELS: Record<GripTool, string> = { dumbbells: "Dumbbells", cable: "Cable", machine: "Machine", barbell: "Barbell" };
const TOOLS = Object.keys(GRIP_TOOL_LABELS) as GripTool[];
const WIDTHS: GripWidth[] = ["close", "mid", "wide"];
const HANDS: GripHand[] = ["overhand", "underhand", "neutral"];
const CATEGORIES = Object.keys(GRIP_CATEGORY_LABELS) as GripCategory[];

type MuscleSplit = { primary: MuscleGroup[]; secondary: MuscleGroup[] };
type FamilyId = "cableRow" | "machineRow" | "barbellRow" | "pulldown" | "pullUp" | "bench" | "pushdown" | "bicepsCurl" | "straightArm" | "rearDeltFly" | "lateralRaise";
interface GripFamily {
  id: FamilyId;
  /** Every grip on offer, in display order (the default's attachment first). */
  options: GripSpec[];
  /** The stored default; sets without a grip count as this. Kept exactly as it was for older families. */
  defaultGrip: string;
  /** Grips stored before 2026-11-25 and what they mean. */
  legacy: Record<string, GripSpec>;
  /** Muscles for a width + hands, or undefined to keep the exercise's own. */
  muscles?: (spec: GripSpec) => MuscleSplit | undefined;
}

const spec = (equipment: GripCategory | undefined, width: GripWidth, hand: GripHand, tool?: GripTool): GripSpec => ({ ...(tool ? { tool } : {}), ...(equipment ? { equipment } : {}), width, hand });
const widths = (equipment: GripCategory | undefined, hand: GripHand, list: GripWidth[], tool?: GripTool) => list.map((width) => spec(equipment, width, hand, tool));

const horizontalPullMuscles = (grip: GripSpec): MuscleSplit | undefined => {
  if (grip.hand === "underhand") return { primary: ["lats", "biceps"], secondary: ["upperBackTraps"] };
  if (grip.width === "wide") return { primary: ["upperBackTraps", "rearDelts"], secondary: ["lats", "biceps"] };
  if (grip.width === "close") return { primary: ["lats", "upperBackTraps"], secondary: ["biceps", "rearDelts"] };
  return undefined;
};
const verticalPullMuscles = (grip: GripSpec): MuscleSplit | undefined => {
  if (grip.hand === "underhand" || grip.width === "close") return { primary: ["lats", "biceps"], secondary: ["upperBackTraps"] };
  if (grip.width === "wide") return { primary: ["lats", "upperBackTraps"], secondary: ["rearDelts", "biceps"] };
  if (grip.hand === "neutral") return { primary: ["lats", "biceps"], secondary: ["upperBackTraps"] };
  return { primary: ["lats"], secondary: ["biceps", "upperBackTraps"] };
};

const MAG_LEGACY = { "Angled close": spec("mag", "close", "neutral"), "Angled mid": spec("mag", "mid", "neutral"), "Angled wide": spec("mag", "wide", "neutral") };
const BAR_LEGACY = { "Close overhand": spec("bar", "close", "overhand"), "Mid overhand": spec("bar", "mid", "overhand") };

const FAMILIES: Record<FamilyId, GripFamily> = {
  cableRow: {
    id: "cableRow",
    options: [
      ...widths("v-handle", "neutral", ["close"]),
      ...widths("mag", "neutral", WIDTHS),
      ...widths("bar", "overhand", WIDTHS),
      ...widths("bar", "underhand", WIDTHS),
      ...widths("angled-bar", "neutral", ["mid", "wide"])
    ],
    // "Neutral" was the cable row's default: the close neutral handle, the same work as the V-handle.
    defaultGrip: "Neutral",
    legacy: { Neutral: spec("v-handle", "close", "neutral"), "Close (V-handle)": spec("v-handle", "close", "neutral"), "Wide overhand": spec("bar", "wide", "overhand"), Underhand: spec("bar", "mid", "underhand"), ...MAG_LEGACY, ...BAR_LEGACY },
    muscles: horizontalPullMuscles
  },
  machineRow: {
    id: "machineRow",
    options: [...widths(undefined, "neutral", ["close"]), ...widths(undefined, "overhand", ["wide"]), ...widths(undefined, "underhand", ["mid"])],
    defaultGrip: "Neutral",
    legacy: {
      Neutral: spec(undefined, "close", "neutral"), "Wide overhand": spec(undefined, "wide", "overhand"), Underhand: spec(undefined, "mid", "underhand"),
      // Offered on machine rows before 2026-11-25; the machine's own handles.
      "Close (V-handle)": spec(undefined, "close", "neutral"), "Angled close": spec(undefined, "close", "neutral"), "Angled mid": spec(undefined, "close", "neutral"), "Angled wide": spec(undefined, "close", "neutral")
    },
    muscles: horizontalPullMuscles
  },
  barbellRow: {
    id: "barbellRow",
    options: [...widths(undefined, "overhand", ["mid", "wide"]), ...widths(undefined, "underhand", ["mid"])],
    defaultGrip: "Overhand",
    legacy: { Overhand: spec(undefined, "mid", "overhand"), Underhand: spec(undefined, "mid", "underhand") },
    muscles: horizontalPullMuscles
  },
  pulldown: {
    id: "pulldown",
    options: [
      ...widths("bar", "overhand", WIDTHS),
      ...widths("bar", "underhand", ["close", "mid"]),
      ...widths("angled-bar", "neutral", ["mid", "wide"]),
      ...widths("mag", "neutral", WIDTHS),
      ...widths("v-handle", "neutral", ["close"])
    ],
    defaultGrip: "Wide overhand",
    legacy: { "Wide overhand": spec("bar", "wide", "overhand"), "Close neutral": spec("v-handle", "close", "neutral"), Underhand: spec("bar", "mid", "underhand"), "Angled bar mid": spec("angled-bar", "mid", "neutral"), "Angled bar wide": spec("angled-bar", "wide", "neutral"), ...MAG_LEGACY, ...BAR_LEGACY },
    muscles: verticalPullMuscles
  },
  pullUp: {
    id: "pullUp",
    options: [...widths(undefined, "overhand", WIDTHS), ...widths(undefined, "underhand", ["close", "mid"]), ...widths(undefined, "neutral", ["mid"])],
    defaultGrip: "Overhand",
    legacy: { Overhand: spec(undefined, "mid", "overhand"), Neutral: spec(undefined, "mid", "neutral") },
    muscles: verticalPullMuscles
  },
  bench: {
    id: "bench",
    options: widths(undefined, "overhand", WIDTHS),
    defaultGrip: "Standard",
    legacy: { Standard: spec(undefined, "mid", "overhand"), Close: spec(undefined, "close", "overhand"), Wide: spec(undefined, "wide", "overhand") },
    muscles: (grip) => grip.width === "close" ? { primary: ["triceps", "chest"], secondary: ["frontDelts"] } : grip.width === "wide" ? { primary: ["chest"], secondary: ["frontDelts", "triceps"] } : undefined
  },
  pushdown: {
    id: "pushdown",
    options: [...widths("rope", "neutral", ["mid"]), ...widths("bar", "overhand", ["close", "mid"]), ...widths("bar", "underhand", ["mid"]), ...widths("angled-bar", "overhand", ["close"])],
    defaultGrip: "Rope",
    legacy: { Rope: spec("rope", "mid", "neutral"), "Straight bar": spec("bar", "mid", "overhand"), "V-bar": spec("angled-bar", "close", "overhand") },
    muscles: (grip) => grip.hand === "underhand" ? { primary: ["triceps"], secondary: ["forearmsGrip"] } : undefined
  },
  bicepsCurl: {
    id: "bicepsCurl",
    options: [
      ...widths(undefined, "underhand", ["mid"], "dumbbells"),
      ...widths(undefined, "underhand", WIDTHS, "barbell"),
      ...widths("bar", "underhand", WIDTHS, "cable"),
      ...widths("angled-bar", "underhand", ["close", "mid"], "cable"),
      ...widths("rope", "neutral", ["mid"], "cable")
    ],
    // Sets from before tools existed were dumbbell curls (the catalog's first implement).
    defaultGrip: "dumbbells/none/mid/underhand",
    legacy: {},
    muscles: (grip) => grip.hand === "neutral" ? { primary: ["biceps", "forearmsGrip"], secondary: [] } : { primary: ["biceps"], secondary: ["forearmsGrip"] }
  },
  rearDeltFly: {
    id: "rearDeltFly",
    options: [spec(undefined, "mid", "neutral", "dumbbells"), spec("single-handle", "mid", "neutral", "cable"), spec(undefined, "mid", "neutral", "machine")],
    defaultGrip: "dumbbells/none/mid/neutral",
    legacy: {}
  },
  lateralRaise: {
    id: "lateralRaise",
    options: [spec(undefined, "mid", "neutral", "dumbbells"), spec("single-handle", "mid", "neutral", "cable"), spec(undefined, "mid", "neutral", "machine")],
    defaultGrip: "dumbbells/none/mid/neutral",
    legacy: {}
  },
  straightArm: {
    id: "straightArm",
    options: [...widths("bar", "overhand", ["mid", "wide"]), ...widths("rope", "neutral", ["mid"])],
    defaultGrip: "bar/mid/overhand",
    legacy: {}
  }
};

function familyOf(exercise: GripExercise | undefined): GripFamily | undefined {
  if (!exercise) return undefined;
  const name = `${exercise.id} ${exercise.name}`.toLowerCase();
  const uses = (pattern: RegExp) => exercise.equipment.some((item) => pattern.test(item));
  if (/single-arm|single arm|one-arm|kettlebell|scapular/.test(name)) return undefined;
  if (/straight-arm|straight arm/.test(name)) return uses(/cable/i) ? FAMILIES.straightArm : undefined;
  if (/pulldown/.test(name)) return FAMILIES.pulldown;
  if (/pull-up|pull up|chin-up|chin up/.test(name)) return FAMILIES.pullUp;
  if (/pushdown/.test(name)) return FAMILIES.pushdown;
  if (/rear delt fly|rear-delt-fly|reverse pec deck/.test(name)) return FAMILIES.rearDeltFly;
  if (exercise.id === "lateral-raise") return FAMILIES.lateralRaise;
  if (exercise.id === "biceps-curl") return FAMILIES.bicepsCurl;
  if (/bench press/.test(name.replace(/-/g, " ")) && uses(/barbell/i)) return FAMILIES.bench;
  if (exercise.movementPattern === "horizontalPull" && /row/.test(name)) {
    if (uses(/barbell/i) && !uses(/machine|cable/i)) return FAMILIES.barbellRow;
    if (uses(/cable/i)) return FAMILIES.cableRow;
    if (uses(/machine/i)) return FAMILIES.machineRow;
  }
  return undefined;
}

export const gripValue = (grip: GripSpec) => `${grip.tool ? `${grip.tool}/` : ""}${grip.equipment ?? "none"}/${grip.width}/${grip.hand}`;
const sameSpec = (a: GripSpec | undefined, b: GripSpec | undefined) => Boolean(a && b && a.width === b.width && a.hand === b.hand && (a.equipment ?? null) === (b.equipment ?? null) && (a.tool ?? null) === (b.tool ?? null));

/** Parse a stored grip for this exercise: older named grips per family, or the "attachment/width/hands" form. */
export function gripSpecOf(exercise: GripExercise | undefined, value: string | undefined): GripSpec | undefined {
  if (!value) return undefined;
  const family = familyOf(exercise);
  const named = family?.legacy[value];
  if (named) return named;
  const parts = value.split("/");
  const tool = parts.length === 4 ? parts.shift() : undefined;
  const [equipment, width, hand, extra] = parts;
  if (extra !== undefined || !width || !hand) return undefined;
  if (tool !== undefined && !TOOLS.includes(tool as GripTool)) return undefined;
  if (!WIDTHS.includes(width as GripWidth) || !HANDS.includes(hand as GripHand)) return undefined;
  if (equipment !== "none" && !CATEGORIES.includes(equipment as GripCategory)) return undefined;
  return spec(equipment === "none" ? undefined : equipment as GripCategory, width as GripWidth, hand as GripHand, tool as GripTool | undefined);
}

/** Every grip an exercise offers (stored form); undefined when the grip doesn't change the exercise. */
export function gripsFor(exercise: GripExercise | undefined): string[] | undefined {
  return familyOf(exercise)?.options.map(gripValue);
}

export const defaultGrip = (exercise: GripExercise | undefined) => familyOf(exercise)?.defaultGrip;

/** The grip a logged set was done with: the set's own, else its exercise's, else the default. */
export function gripOfSet(set: Pick<SetEntry, "grip">, entry: Pick<ExerciseEntry, "grip">, exercise: GripExercise | undefined) {
  return set.grip ?? entry.grip ?? defaultGrip(exercise);
}

/** The grip an exercise in a workout is planned with. */
export const entryGrip = (entry: Pick<ExerciseEntry, "grip">, exercise: GripExercise | undefined) => entry.grip ?? defaultGrip(exercise);

/** The coach's pick for an entry: what the plan chose, else the default. */
export const coachGripOf = (entry: Pick<ExerciseEntry, "coachGrip">, exercise: GripExercise | undefined) => entry.coachGrip ?? defaultGrip(exercise);

/**
 * The progress key: tool + width + hands. Two grips with the same key share load history and progress; the cable
 * attachment doesn't matter. A grip that can't be read keeps its own key so it never merges with anything.
 */
export function gripLoadKey(exercise: GripExercise | undefined, value: string | undefined) {
  const parsed = gripSpecOf(exercise, value);
  return parsed ? `${parsed.tool ?? ""}|${parsed.width}|${parsed.hand}` : `raw:${value ?? ""}`;
}

/** Dumbbells are logged per hand; other tools as one total. Undefined for exercises without tools. */
export function gripLoadMode(exercise: GripExercise | undefined, value: string | undefined): "perHand" | "load" | undefined {
  const tool = gripSpecOf(exercise, value)?.tool;
  return tool ? (tool === "dumbbells" ? "perHand" : "load") : undefined;
}

export const sameGripProgress = (exercise: GripExercise | undefined, a: string | undefined, b: string | undefined) => gripLoadKey(exercise, a) === gripLoadKey(exercise, b);

/** The history filter for an exercise's load: only sets with the same width + hands. */
export function gripHistoryFilter(exercise: GripExercise | undefined, value: string | undefined) {
  const fallback = defaultGrip(exercise);
  if (!value || !fallback) return undefined;
  return { value, fallback, keyOf: (grip: string) => gripLoadKey(exercise, grip) };
}

/** A readable description: "MAG · Wide · Neutral", "Close grip", "Bar · Mid · Underhand". */
export function describeGrip(exercise: GripExercise | undefined, value: string) {
  const parsed = gripSpecOf(exercise, value);
  if (!parsed) return value;
  const family = familyOf(exercise);
  const sameTool = family?.options.filter((item) => (item.tool ?? null) === (parsed.tool ?? null)) ?? [];
  // Hands only when this attachment really offers more than one (a V-handle is always neutral).
  const handChoice = !family || new Set(sameTool.filter((item) => (item.equipment ?? null) === (parsed.equipment ?? null)).map((item) => item.hand)).size > 1;
  const widthChoice = !family || new Set(sameTool.filter((item) => (item.equipment ?? null) === (parsed.equipment ?? null) && item.hand === parsed.hand).map((item) => item.width)).size > 1;
  const parts = [
    parsed.tool ? GRIP_TOOL_LABELS[parsed.tool] : null,
    parsed.equipment ? GRIP_CATEGORY_LABELS[parsed.equipment] : null,
    widthChoice ? GRIP_WIDTH_LABELS[parsed.width] : null,
    handChoice ? GRIP_HAND_LABELS[parsed.hand] : null
  ].filter((part): part is string => Boolean(part));
  if (!parsed.equipment && !parsed.tool && parts.length === 1 && widthChoice) return `${parts[0]} grip`;
  return parts.join(" · ") || GRIP_WIDTH_LABELS[parsed.width];
}

/** The exercise as done with this grip: same exercise, muscles for the width + hands. */
export function exerciseWithGrip<T extends GripExercise & Pick<Exercise, "primaryMuscles" | "secondaryMuscles">>(exercise: T, value: string | undefined): T {
  const family = familyOf(exercise);
  const parsed = gripSpecOf(exercise, value ?? family?.defaultGrip);
  // The catalog's muscles describe the exercise done its default way, so the default grip keeps them (older sets
  // without a grip count exactly as before); other widths and hands move the work.
  if (!family || !parsed || sameGripProgress(exercise, gripValue(parsed), family.defaultGrip)) return exercise;
  const split = family.muscles?.(parsed);
  if (!split) return exercise;
  // Keep the exercise's other helpers (lower back on a barbell row, abs on a pull-up) as secondary.
  const extra = [...exercise.primaryMuscles, ...exercise.secondaryMuscles].filter((muscle) => !split.primary.includes(muscle) && !split.secondary.includes(muscle) && !["lats", "upperBackTraps", "rearDelts", "biceps", "chest", "triceps", "frontDelts"].includes(muscle));
  return { ...exercise, primaryMuscles: split.primary, secondaryMuscles: [...split.secondary, ...extra] };
}

/** The exercise as planned for an entry (its current grip). */
export function entryExercise<T extends GripExercise & Pick<Exercise, "primaryMuscles" | "secondaryMuscles">>(entry: Pick<ExerciseEntry, "grip" | "sets">, exercise: T): T {
  const logged = [...entry.sets].reverse().find((set) => set.completedAt && set.grip);
  return exerciseWithGrip(exercise, logged?.grip ?? entryGrip(entry, exercise));
}

/**
 * The coach's grip for today: the user's last grip for this exercise (it was free at their gym and keeps progress
 * steady), unless another width + hands covers this week's muscle gaps better without loading protected muscles.
 */
export function chooseGrip(
  exercise: (GripExercise & Pick<Exercise, "primaryMuscles" | "secondaryMuscles">) | undefined,
  workouts: WorkoutSession[],
  muscles: { gaps?: Set<MuscleGroup>; protectedMuscles?: Set<MuscleGroup> } = {}
): string | undefined {
  const family = familyOf(exercise);
  if (!family || !exercise) return undefined;
  const last = lastGrip(exercise, workouts);
  const lastSpec = gripSpecOf(exercise, last) ?? gripSpecOf(exercise, family.defaultGrip);
  const score = (option: GripSpec) => {
    const done = exerciseWithGrip(exercise, gripValue(option));
    const gaps = muscles.gaps ?? new Set();
    const guarded = muscles.protectedMuscles ?? new Set();
    return done.primaryMuscles.filter((muscle) => gaps.has(muscle)).length * 2
      + done.secondaryMuscles.filter((muscle) => gaps.has(muscle)).length * 0.5
      - done.primaryMuscles.filter((muscle) => guarded.has(muscle)).length * 3
      + (lastSpec && option.width === lastSpec.width && option.hand === lastSpec.hand ? 1.5 : 0)
      + (lastSpec && (option.equipment ?? null) === (lastSpec.equipment ?? null) ? 0.5 : 0)
      + (lastSpec && (option.tool ?? null) === (lastSpec.tool ?? null) ? 3 : 0);
  };
  const best = family.options.reduce((top, option) => (score(option) > score(top) ? option : top), family.options[0]);
  // The same grip as last time keeps its stored form, so nothing looks changed.
  if (last && sameSpec(best, gripSpecOf(exercise, last))) return last;
  if (sameSpec(best, gripSpecOf(exercise, family.defaultGrip))) return family.defaultGrip;
  return gripValue(best);
}

function lastGrip(exercise: GripExercise, workouts: WorkoutSession[]) {
  const sorted = [...workouts].filter((workout) => workout.completed).sort((a, b) => b.date.localeCompare(a.date));
  for (const workout of sorted) {
    for (const entry of workout.exercises) {
      if (entry.exerciseId !== exercise.id) continue;
      const set = [...entry.sets].reverse().find((item) => item.completedAt);
      if (set) return gripOfSet(set, entry, exercise);
    }
  }
  return undefined;
}

/** Exercises that are a grip of another one (2026-11-25): their logged sets move there, with the grip set. */
export const MERGED_EXERCISES: Record<string, { exerciseId: string; grip: string }> = {
  "chin-up": { exerciseId: "pull-up", grip: "none/mid/underhand" },
  "neutral-grip-pulldown": { exerciseId: "lat-pulldown", grip: "v-handle/close/neutral" },
  "close-grip-bench-press": { exerciseId: "bench-press", grip: "none/close/overhand" },
  "reverse-pec-deck": { exerciseId: "rear-delt-fly", grip: "machine/none/mid/neutral" },
  "cable-curl": { exerciseId: "biceps-curl", grip: "cable/bar/mid/underhand" }
};

/** Move entries of merged exercises to their base exercise, keeping every set and saying which grip it was. */
export function migrateMergedExerciseEntry<T extends ExerciseEntry>(entry: T): T {
  const merged = MERGED_EXERCISES[entry.exerciseId];
  if (!merged) return entry;
  const grip = entry.grip ?? merged.grip;
  return { ...entry, exerciseId: merged.exerciseId, grip, coachGrip: entry.coachGrip ?? grip, sets: entry.sets.map((set) => (set.grip ? set : { ...set, grip })) };
}

export function migrateMergedExercises(workouts: WorkoutSession[]): WorkoutSession[] {
  return workouts.map((workout) => (workout.exercises.some((entry) => MERGED_EXERCISES[entry.exerciseId])
    ? { ...workout, exercises: workout.exercises.map(migrateMergedExerciseEntry) }
    : workout));
}

export interface GripPickerOption {
  key: string;
  label: string;
  /** The stored grip this option switches to. */
  value: string;
  selected: boolean;
  /** Part of the coach's pick. */
  coach: boolean;
  category?: GripCategory;
}
export interface GripPickerGroup {
  kind: "tool" | "category" | "width" | "hand";
  label: string;
  options: GripPickerOption[];
}

/** The option among `items` closest to `prefer` (attachment, hands, then width), in the family's order. */
function closest(items: GripSpec[], prefer: GripSpec) {
  const score = (item: GripSpec) => ((item.equipment ?? null) === (prefer.equipment ?? null) ? 4 : 0) + (item.hand === prefer.hand ? 2 : 0) + (item.width === prefer.width ? 1 : 0);
  return items.reduce((best, item) => (score(item) > score(best) ? item : best), items[0]);
}

/** Only the choices that exist for this exercise: attachment (if more than one), width and hands for it. */
export function gripPicker(exercise: GripExercise | undefined, current: string | undefined, coach?: string): GripPickerGroup[] {
  const family = familyOf(exercise);
  const selected = gripSpecOf(exercise, current);
  if (!family || !selected) return [];
  const coachSpec = gripSpecOf(exercise, coach ?? family.defaultGrip);
  const options = family.options.some((item) => sameSpec(item, selected)) ? family.options : [...family.options, selected];
  const store = (item: GripSpec) => (sameSpec(item, selected) && current ? current : gripValue(item));
  const groups: GripPickerGroup[] = [];

  const toolKeys = [...new Set(options.map((item) => item.tool).filter((tool): tool is GripTool => Boolean(tool)))];
  if (toolKeys.length > 1) {
    groups.push({
      kind: "tool",
      label: "Tool",
      options: toolKeys.map((tool) => ({ key: tool, label: GRIP_TOOL_LABELS[tool], value: store(closest(options.filter((item) => item.tool === tool), selected)), selected: selected.tool === tool, coach: coachSpec?.tool === tool }))
    });
  }
  const sameToolOptions = options.filter((item) => (item.tool ?? null) === (selected.tool ?? null));
  const equipmentKeys = [...new Set(sameToolOptions.map((item) => item.equipment ?? "none"))];
  if (equipmentKeys.length > 1) {
    groups.push({
      kind: "category",
      label: "Attachment",
      options: equipmentKeys.map((key) => {
        const members = sameToolOptions.filter((item) => (item.equipment ?? "none") === key);
        const target = members.find((item) => sameSpec(item, selected)) ?? closest(members, selected);
        const category = key === "none" ? undefined : key as GripCategory;
        return { key, label: category ? GRIP_CATEGORY_LABELS[category] : "Standard", value: store(target), selected: (selected.equipment ?? "none") === key, coach: (coachSpec?.equipment ?? "none") === key, ...(category ? { category } : {}) };
      })
    });
  }
  const sameEquipment = sameToolOptions.filter((item) => (item.equipment ?? null) === (selected.equipment ?? null));
  const sameHands = sameEquipment.filter((item) => item.hand === selected.hand);
  const widthList = WIDTHS.filter((width) => sameHands.some((item) => item.width === width));
  if (widthList.length > 1) {
    groups.push({
      kind: "width",
      label: "Width",
      options: widthList.map((width) => ({ key: width, label: GRIP_WIDTH_LABELS[width], value: store(sameHands.find((item) => item.width === width)!), selected: selected.width === width, coach: coachSpec?.width === width }))
    });
  }
  const handList = HANDS.filter((hand) => sameEquipment.some((item) => item.hand === hand));
  if (handList.length > 1) {
    groups.push({
      kind: "hand",
      label: "Hands",
      options: handList.map((hand) => ({ key: hand, label: GRIP_HAND_LABELS[hand], value: store(closest(sameEquipment.filter((item) => item.hand === hand), selected)), selected: selected.hand === hand, coach: coachSpec?.hand === hand }))
    });
  }
  return groups;
}

/** For the AI plan: the grips an exercise offers, as stored values with readable names. */
export function gripCatalog(exercise: GripExercise | undefined) {
  const family = familyOf(exercise);
  if (!family) return undefined;
  return family.options.map((item) => ({ grip: gripValue(item), name: describeGrip(exercise, gripValue(item)) }));
}

/** An AI-chosen grip is kept only when the exercise offers it. */
export function validGripFor(exercise: GripExercise | undefined, value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const family = familyOf(exercise);
  const parsed = gripSpecOf(exercise, value);
  return family && parsed && family.options.some((item) => sameSpec(item, parsed)) ? gripValue(parsed) : undefined;
}

export const gripEquipmentOf = (exercise: GripExercise | undefined, value: string | undefined) => gripSpecOf(exercise, value)?.equipment;

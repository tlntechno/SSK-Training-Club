import type { Exercise, ExerciseEntry, SetEntry } from "./types";

/**
 * Grips for exercises where the grip changes what the lift is (2026-11-24: a wide-grip row and a close-grip row
 * shouldn't share one load history). Worked out from the exercise itself, so library and personal exercises get
 * grips too. The first grip is the default; sets logged before grips existed count as the default.
 *
 * Stored grips are plain strings and are the history keys: a set's `grip`, an entry's `grip`, the load-history filter
 * and the AI context all compare these exact strings. They are never renamed. The picker (2026-11-25, approved
 * equipment artwork) shows each stored grip as separate choices: equipment (Bar, Angled bar, MAG, V-handle, Rope,
 * Single handle), width (Close/Mid/Wide) and hands (Overhand/Underhand/Neutral). That is a view over the stored
 * strings, described per exercise family below; a choice in the picker always resolves to one stored string.
 */
type GripExercise = Pick<Exercise, "id" | "name" | "movementPattern" | "equipment">;

export type GripCategory = "bar" | "angled-bar" | "mag" | "v-handle" | "rope" | "single-handle";
export type GripWidth = "close" | "mid" | "wide";
export type GripHand = "overhand" | "underhand" | "neutral";

/** One stored grip and what it means. Without a category it is shown by its own name (no equipment assumed). */
export interface GripChoice {
  value: string;
  category?: GripCategory;
  width?: GripWidth;
  hand?: GripHand;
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
const WIDTH_ORDER: GripWidth[] = ["close", "mid", "wide"];

const choice = (value: string, category?: GripCategory, width?: GripWidth, hand?: GripHand): GripChoice => ({ value, ...(category ? { category } : {}), ...(width ? { width } : {}), ...(hand ? { hand } : {}) });

/*
 * Stored values from before 2026-11-25 keep their exact strings and defaults. Notes on their meaning:
 * - "Standard" on bench is the normal bar width, shown as Bar · Mid; the key stays "Standard".
 * - "Overhand"/"Underhand" carry no width; they are not assumed to be Mid.
 * - "Neutral", "Close neutral" and "V-bar" don't say which equipment they were, so they keep their own name.
 * - "Angled close/mid/wide" were added for the user's gym photo of the ergonomic cable attachments, which is MAG;
 *   they are shown as MAG and stay their own keys. "Angled bar …" (the round lat bar) is a new, separate key.
 * - "Close (V-handle)" (rows) and "V-bar" (pushdowns) belong to different exercises and are never the same key.
 * New combinations added on 2026-11-25 get new readable strings; they start with no history of their own.
 */
const BAR_OVERHAND_WIDTHS = [choice("Close overhand", "bar", "close", "overhand"), choice("Mid overhand", "bar", "mid", "overhand")];
const MAG = [choice("Angled close", "mag", "close"), choice("Angled mid", "mag", "mid"), choice("Angled wide", "mag", "wide")];

const CABLE_ROW: GripChoice[] = [
  choice("Neutral", undefined, undefined, "neutral"),
  choice("Close (V-handle)", "v-handle"),
  choice("Wide overhand", "bar", "wide", "overhand"),
  ...BAR_OVERHAND_WIDTHS,
  choice("Underhand", "bar", undefined, "underhand"),
  ...MAG
];
/** Machine rows have the machine's own handles: no cable attachments, so no equipment pictures. */
const MACHINE_ROW: GripChoice[] = [
  choice("Neutral", undefined, undefined, "neutral"),
  choice("Wide overhand", undefined, "wide", "overhand"),
  choice("Underhand", undefined, undefined, "underhand")
];
const BARBELL_ROW: GripChoice[] = [choice("Overhand", "bar", undefined, "overhand"), choice("Underhand", "bar", undefined, "underhand")];
const PULLDOWN: GripChoice[] = [
  choice("Wide overhand", "bar", "wide", "overhand"),
  ...BAR_OVERHAND_WIDTHS,
  choice("Underhand", "bar", undefined, "underhand"),
  choice("Angled bar mid", "angled-bar", "mid"),
  choice("Angled bar wide", "angled-bar", "wide"),
  ...MAG,
  choice("Close neutral", undefined, "close", "neutral")
];
const PULL_UP: GripChoice[] = [choice("Overhand", undefined, undefined, "overhand"), choice("Neutral", undefined, undefined, "neutral")];
const BENCH: GripChoice[] = [choice("Standard", "bar", "mid"), choice("Close", "bar", "close"), choice("Wide", "bar", "wide")];
const PUSHDOWN: GripChoice[] = [choice("Rope", "rope"), choice("Straight bar", "bar"), choice("V-bar")];

/** The stored grips an exercise offers, first is the default; undefined when the exercise has no grip choice. */
export function gripChoicesFor(exercise: GripExercise | undefined): GripChoice[] | undefined {
  if (!exercise) return undefined;
  const name = `${exercise.id} ${exercise.name}`.toLowerCase();
  const uses = (pattern: RegExp) => exercise.equipment.some((item) => pattern.test(item));
  if (/single-arm|single arm|one-arm|kettlebell|straight-arm/.test(name)) return undefined;
  if (/pulldown/.test(name)) return PULLDOWN;
  if (/pull-up|pull up/.test(name)) return PULL_UP;
  if (/pushdown/.test(name)) return PUSHDOWN;
  if (/bench press/.test(name.replace(/-/g, " ")) && uses(/barbell/i)) return BENCH;
  if (exercise.movementPattern === "horizontalPull" && /row/.test(name)) {
    if (uses(/barbell/i) && !uses(/machine|cable/i)) return BARBELL_ROW;
    if (uses(/cable/i)) return CABLE_ROW;
    if (uses(/machine/i)) return MACHINE_ROW;
  }
  return undefined;
}

export function gripsFor(exercise: GripExercise | undefined): string[] | undefined {
  return gripChoicesFor(exercise)?.map((item) => item.value);
}

export const defaultGrip = (exercise: GripExercise | undefined) => gripsFor(exercise)?.[0];

/** The grip a logged set was done with: the set's own, else its exercise's, else the default. */
export function gripOfSet(set: Pick<SetEntry, "grip">, entry: Pick<ExerciseEntry, "grip">, exercise: GripExercise | undefined) {
  return set.grip ?? entry.grip ?? defaultGrip(exercise);
}

/** The grip an exercise in a workout is planned with. */
export const entryGrip = (entry: Pick<ExerciseEntry, "grip">, exercise: GripExercise | undefined) => entry.grip ?? defaultGrip(exercise);

/** What a stored grip means for this exercise. Unknown strings stay readable as themselves. */
export function gripChoiceOf(exercise: GripExercise | undefined, value: string): GripChoice {
  return gripChoicesFor(exercise)?.find((item) => item.value === value) ?? { value };
}

/** A readable description, e.g. "MAG · Mid" or "Bar · Wide · Overhand"; a grip without equipment keeps its name. */
export function describeGrip(exercise: GripExercise | undefined, value: string) {
  const item = gripChoiceOf(exercise, value);
  if (!item.category) return value;
  return [GRIP_CATEGORY_LABELS[item.category], item.width ? GRIP_WIDTH_LABELS[item.width] : null, item.hand ? GRIP_HAND_LABELS[item.hand] : null].filter(Boolean).join(" · ");
}

export interface GripPickerOption {
  key: string;
  label: string;
  /** The stored grip this option switches to. */
  value: string;
  selected: boolean;
  category?: GripCategory;
}
export interface GripPickerGroup {
  kind: "grip" | "category" | "width" | "hand";
  label: string;
  options: GripPickerOption[];
}

const groupKey = (item: GripChoice) => item.category ?? `value:${item.value}`;

/** The first of `items` matching the most of `prefer`, in order of the list (so the family's order breaks ties). */
function closest(items: GripChoice[], prefer: Partial<Pick<GripChoice, "width" | "hand">>) {
  const score = (item: GripChoice) => (prefer.hand && item.hand === prefer.hand ? 2 : 0) + (prefer.width && item.width === prefer.width ? 1 : 0);
  return items.reduce((best, item) => (score(item) > score(best) ? item : best), items[0]);
}

/**
 * The picker for one exercise and its current stored grip: only the groups with a real choice are returned.
 * - No equipment in the family (pull-ups, machine rows): one row of named grips.
 * - Otherwise equipment cards (grips without equipment get a named card), then width and hands for that equipment.
 * A grip that is not in the family any more (an older plan) is still listed and selected, never dropped.
 */
export function gripPicker(exercise: GripExercise | undefined, current: string | undefined): GripPickerGroup[] {
  const family = gripChoicesFor(exercise);
  if (!family || !current) return [];
  const items = family.some((item) => item.value === current) ? family : [...family, { value: current }];
  const selected = items.find((item) => item.value === current)!;

  if (items.every((item) => !item.category)) {
    return [{ kind: "grip", label: "Grip", options: items.map((item) => ({ key: item.value, label: item.value, value: item.value, selected: item.value === current })) }];
  }

  const groups: GripPickerGroup[] = [];
  const keys = [...new Set(items.map(groupKey))];
  if (keys.length > 1) {
    groups.push({
      kind: "category",
      label: "Equipment",
      options: keys.map((key) => {
        const members = items.filter((item) => groupKey(item) === key);
        const target = members.some((item) => item.value === current) ? selected : closest(members, selected);
        const category = members[0].category;
        return { key, label: category ? GRIP_CATEGORY_LABELS[category] : members[0].value, value: target.value, selected: key === groupKey(selected), ...(category ? { category } : {}) };
      })
    });
  }
  if (!selected.category) return groups;

  const sameEquipment = items.filter((item) => item.category === selected.category);
  const sameHands = sameEquipment.filter((item) => item.hand === selected.hand);
  const widths = WIDTH_ORDER.filter((width) => sameHands.some((item) => item.width === width));
  if (widths.length > 1) {
    groups.push({
      kind: "width",
      label: "Width",
      options: widths.map((width) => {
        const target = sameHands.find((item) => item.width === width)!;
        return { key: width, label: GRIP_WIDTH_LABELS[width], value: target.value, selected: selected.width === width };
      })
    });
  }
  const hands = [...new Set(sameEquipment.map((item) => item.hand).filter((hand): hand is GripHand => Boolean(hand)))];
  if (hands.length > 1) {
    groups.push({
      kind: "hand",
      label: "Hands",
      options: hands.map((hand) => {
        const target = selected.hand === hand ? selected : closest(sameEquipment.filter((item) => item.hand === hand), { width: selected.width });
        return { key: hand, label: GRIP_HAND_LABELS[hand], value: target.value, selected: selected.hand === hand };
      })
    });
  }
  return groups;
}

import { buildSetPrescriptionSnapshot } from "./loadPrescription";
import { estimateWorkoutDuration } from "./planner";
import { exerciseById } from "./seed";
import { defaultGrip, gripLoadMode } from "./exerciseGrips";
import type { AmrapFormat, ExerciseEntry, MovementPattern, SessionType, SetEntry, TrainingBlockId, TrainingFocus, WorkoutSession } from "./types";

/** Standard competition/cast kettlebell sizes, shown as quick picks in the builder. */
export const KETTLEBELL_WEIGHTS = [8, 12, 16, 20, 24, 28, 32] as const;

export type CustomWorkoutKind = "sets" | "amrap";

/** One exercise in the builder. For AMRAP, sets is ignored and reps means reps per round. */
export interface CustomWorkoutItem {
  exerciseId: string;
  sets: number;
  reps: number;
  weightKg?: number;
  /** Short qualifier shown with the reps, e.g. "5/side" or "each direction". */
  note?: string;
  /** The coach sets sets, reps, weight and rest for this exercise when the workout starts (2026-11-24). */
  coach?: boolean;
}

/** Builder rows the coach prescribes: sets & reps workouts only, strength exercises only. */
export const coachCanPrescribe = (item: CustomWorkoutItem, kind: CustomWorkoutKind) => kind === "sets" && exerciseById.get(item.exerciseId)?.category !== "cardio";

export interface CustomWorkoutDraft {
  title: string;
  kind: CustomWorkoutKind;
  /** AMRAP time cap in minutes. */
  durationMin: number;
  items: CustomWorkoutItem[];
}

export interface CustomWorkoutTemplate extends CustomWorkoutDraft {
  id: string;
  /** Short line under the name in the template list. */
  summary: string;
  /** Plain guidance shown with the template (e.g. bell weight by level). */
  guidance?: string[];
  /** What the template is for, matching the builder's first question. */
  goal?: CustomWorkoutGoal;
}

/** The builder's first question: what are you looking to do today? */
export type CustomWorkoutGoal = "lift" | "amrap" | "cardio";

/** The goal a template answers (saved workouts carry none: inferred from format and exercises). */
export function templateGoal(template: CustomWorkoutTemplate): CustomWorkoutGoal {
  if (template.goal) return template.goal;
  if (template.kind === "amrap") return "amrap";
  return template.items.length > 0 && template.items.every((item) => exerciseById.get(item.exerciseId)?.category === "cardio") ? "cardio" : "lift";
}

export const BUILT_IN_TEMPLATES: CustomWorkoutTemplate[] = [
  {
    id: "kb-amrap-20-beginner",
    goal: "amrap",
    title: "20-min kettlebell AMRAP",
    summary: "7 stations · one bell · beginner friendly",
    kind: "amrap",
    durationMin: 20,
    guidance: ["Beginner bell: 8–12 kg", "Intermediate bell: 16–20 kg", "One bell for every station"],
    items: [
      { exerciseId: "kettlebell-bent-over-row", sets: 1, reps: 10, weightKg: 20 },
      { exerciseId: "kettlebell-clean", sets: 1, reps: 10, weightKg: 20 },
      { exerciseId: "kettlebell-crush-press", sets: 1, reps: 10, weightKg: 20 },
      { exerciseId: "kettlebell-swing", sets: 1, reps: 10, weightKg: 20 },
      { exerciseId: "kettlebell-around-the-world", sets: 1, reps: 10, weightKg: 20, note: "each direction" },
      { exerciseId: "kettlebell-reverse-lunge", sets: 1, reps: 10, weightKg: 20, note: "5/side" },
      { exerciseId: "kettlebell-horn-push-up", sets: 1, reps: 10, weightKg: 20 }
    ]
  },
  {
    // Saved from a post (2026-12-02): an upper-body complex with one bell, 6 reps of each move back to back.
    id: "kb-upper-complex",
    goal: "amrap",
    title: "Upper-body kettlebell complex",
    summary: "5 moves · one bell · 6 reps each",
    kind: "amrap",
    durationMin: 15,
    guidance: ["Start lighter than you think: form first, load second", "One bell for the whole complex, rest as needed between rounds", "Builds shoulders, arms, chest, upper back and core stability"],
    items: [
      { exerciseId: "kettlebell-pullover-triceps-extension", sets: 1, reps: 6, weightKg: 12 },
      { exerciseId: "kettlebell-curl-press-out", sets: 1, reps: 6, weightKg: 12 },
      { exerciseId: "kettlebell-crush-curl-to-press", sets: 1, reps: 6, weightKg: 12 },
      { exerciseId: "kettlebell-upright-row", sets: 1, reps: 6, weightKg: 12 },
      { exerciseId: "kettlebell-halo", sets: 1, reps: 6, weightKg: 12, note: "alternate direction" }
    ]
  },
  {
    id: "kb-amrap-12-swing-squat",
    goal: "amrap",
    title: "12-min swing & squat AMRAP",
    summary: "3 stations · short and sweaty",
    kind: "amrap",
    durationMin: 12,
    items: [
      { exerciseId: "kettlebell-swing", sets: 1, reps: 15, weightKg: 20 },
      { exerciseId: "goblet-squat", sets: 1, reps: 10, weightKg: 20 },
      { exerciseId: "kettlebell-horn-push-up", sets: 1, reps: 8, weightKg: 20 }
    ]
  },
  {
    id: "lift-upper-push-pull",
    goal: "lift",
    title: "Upper push & pull",
    summary: "5 exercises · bench, rows, press",
    kind: "sets",
    durationMin: 0,
    items: [
      { exerciseId: "bench-press", sets: 4, reps: 6 },
      { exerciseId: "chest-supported-row", sets: 4, reps: 8 },
      { exerciseId: "overhead-press", sets: 3, reps: 8 },
      { exerciseId: "lat-pulldown", sets: 3, reps: 10 },
      { exerciseId: "face-pull", sets: 2, reps: 15 }
    ]
  },
  {
    id: "lift-lower-strength",
    goal: "lift",
    title: "Lower body strength",
    summary: "4 exercises · squat, hinge, single leg",
    kind: "sets",
    durationMin: 0,
    items: [
      { exerciseId: "back-squat", sets: 4, reps: 5 },
      { exerciseId: "romanian-deadlift", sets: 3, reps: 8 },
      { exerciseId: "bulgarian-split-squat", sets: 3, reps: 8 },
      { exerciseId: "pallof-press", sets: 2, reps: 12 }
    ]
  },
  {
    id: "lift-full-body-dumbbells",
    goal: "lift",
    title: "Full body with dumbbells",
    summary: "4 exercises · quick and simple",
    kind: "sets",
    durationMin: 0,
    items: [
      { exerciseId: "goblet-squat", sets: 3, reps: 10 },
      { exerciseId: "dumbbell-bench-press", sets: 3, reps: 10 },
      { exerciseId: "single-arm-dumbbell-row", sets: 3, reps: 10 },
      { exerciseId: "push-up", sets: 2, reps: 12 }
    ]
  },
  {
    id: "cardio-easy-run",
    goal: "cardio",
    title: "Easy run",
    summary: "30 min · conversational pace",
    kind: "sets",
    durationMin: 0,
    items: [{ exerciseId: "easy-run", sets: 1, reps: 30 }]
  },
  {
    id: "cardio-crosstrainer",
    goal: "cardio",
    title: "Crosstrainer, steady",
    summary: "25 min · easy, after or instead of lifting",
    kind: "sets",
    durationMin: 0,
    items: [{ exerciseId: "crosstrainer-easy", sets: 1, reps: 25 }]
  },
  {
    id: "cardio-intervals",
    goal: "cardio",
    title: "Run intervals",
    summary: "20 min · hard bursts with easy jogs",
    kind: "sets",
    durationMin: 0,
    items: [{ exerciseId: "run-intervals", sets: 1, reps: 20 }]
  }
];

const upperPatterns = new Set<MovementPattern>(["horizontalPush", "verticalPush", "horizontalPull", "verticalPull", "armIsolation", "shoulderIsolation"]);
const lowerPatterns = new Set<MovementPattern>(["squat", "hinge", "singleLeg", "calf"]);

function sessionTypeFor(items: CustomWorkoutItem[], kind: CustomWorkoutKind): SessionType {
  if (kind === "amrap") return "full body";
  const patterns = items.map((item) => exerciseById.get(item.exerciseId)?.movementPattern).filter((pattern): pattern is MovementPattern => Boolean(pattern));
  if (patterns.length && patterns.every((pattern) => pattern === "cardio")) return "cardio";
  const upper = patterns.filter((pattern) => upperPatterns.has(pattern)).length;
  const lower = patterns.filter((pattern) => lowerPatterns.has(pattern)).length;
  if (upper > 0 && lower === 0) return "upper strength";
  if (lower > 0 && upper === 0) return "lower strength";
  return "full body";
}

function focusFor(exerciseId: string, kind: CustomWorkoutKind, reps: number): TrainingFocus {
  if (kind === "amrap") return "endurance";
  const goals = exerciseById.get(exerciseId)?.goals ?? [];
  // Strength means 6 reps or fewer (2026-11-25); more reps on a strength exercise is hypertrophy work.
  if (goals.includes("strength") && reps <= 6) return "strength";
  return goals.includes("hypertrophy") || goals.includes("strength") ? "hypertrophy" : goals[0] ?? "hypertrophy";
}

export function isKettlebellExercise(exerciseId: string) {
  return (exerciseById.get(exerciseId)?.equipment ?? []).some((item) => /kettlebell/i.test(item));
}

/** Title used when the user leaves the name empty. */
export function defaultCustomTitle(draft: Pick<CustomWorkoutDraft, "kind" | "durationMin" | "items">) {
  if (draft.kind !== "amrap") return "My workout";
  const allKettlebell = draft.items.length > 0 && draft.items.every((item) => isKettlebellExercise(item.exerciseId));
  return `${draft.durationMin}-min ${allKettlebell ? "kettlebell " : ""}AMRAP`;
}

/**
 * A workout from the builder. Sets & reps run in the normal guided flow (with the next-set coach); AMRAP runs in the
 * AMRAP screen. Nothing is logged here: every set array starts empty.
 */
export function buildCustomWorkout(draft: CustomWorkoutDraft, { blockId, now = new Date(), newId }: { blockId: TrainingBlockId; now?: Date; newId: (prefix: string) => string }): WorkoutSession {
  const amrap = draft.kind === "amrap";
  const exercises: ExerciseEntry[] = draft.items.filter((item) => exerciseById.has(item.exerciseId)).map((item) => {
    const exercise = exerciseById.get(item.exerciseId)!;
    const reps = Math.max(1, Math.round(item.reps));
    // Cardio in a sets workout is one timed log; "reps" is minutes.
    if (!amrap && exercise.category === "cardio") {
      const hard = /interval|tempo/.test(exercise.id);
      return {
        id: newId("entry"),
        exerciseId: item.exerciseId,
        plannedSets: 1,
        targetRepRange: [reps, reps] as [number, number],
        sets: [],
        targetRpe: hard ? 8 : 4,
        intensityZone: hard ? "heavy" as const : "easy" as const,
        trainingFocus: "endurance" as const,
        cardioTarget: { durationMin: reps, intensity: hard ? "hard" as const : "easy" as const },
        notes: item.note,
        whyIncluded: "You picked this in the workout builder."
      };
    }
    const sets = amrap ? 1 : Math.max(1, Math.min(10, Math.round(item.sets)));
    const weight = typeof item.weightKg === "number" && item.weightKg > 0 ? item.weightKg : undefined;
    return {
      id: newId("entry"),
      exerciseId: item.exerciseId,
      plannedSets: sets,
      targetRepRange: [reps, reps],
      sets: [],
      recommendedWeightKg: weight,
      // The default tool decides how the load is logged (dumbbells per hand, 2026-11-25).
      ...(gripLoadMode(exercise, defaultGrip(exercise)) === "perHand" ? { loadMode: "perHand" as const } : {}),
      targetRir: amrap ? undefined : 2,
      targetRpe: amrap ? undefined : 8,
      intensityZone: "moderate",
      trainingFocus: focusFor(item.exerciseId, draft.kind, reps),
      restSeconds: amrap ? 0 : exercise.suggestedRestSeconds[0] || undefined,
      notes: item.note,
      whyIncluded: amrap ? "Station in your AMRAP circuit." : "You picked this in the workout builder.",
      weightReason: weight ? "The weight you chose in the builder." : undefined
    };
  });
  const title = draft.title.trim() || defaultCustomTitle(draft);
  const durationMin = Math.max(1, Math.min(60, Math.round(draft.durationMin)));
  const workout: WorkoutSession = {
    id: newId("workout"),
    date: now.toISOString(),
    title,
    sessionType: sessionTypeFor(draft.items, draft.kind),
    blockId,
    exercises,
    completed: false,
    builtBy: "user",
    sessionIntent: amrap ? "mixed" : sessionTypeFor(draft.items, draft.kind) === "cardio" ? "cardio" : "strength",
    ...(amrap ? { format: { kind: "amrap" as const, durationMin, cursor: 0, roundTimes: [], pausedMs: 0 } } : {})
  };
  const estimatedDurationMin = amrap ? durationMin : estimateWorkoutDuration(workout);
  return { ...workout, estimatedDurationMin, durationMin: estimatedDurationMin };
}

/** The builder form for an existing template or saved workout. */
export function draftFromTemplate(template: CustomWorkoutDraft): CustomWorkoutDraft {
  return { title: template.title, kind: template.kind, durationMin: template.durationMin, items: template.items.map((item) => ({ ...item })) };
}

// ---------- AMRAP clock and progress ----------

/** Working time so far (ms), excluding pauses; frozen once finished early. */
export function amrapElapsedMs(format: AmrapFormat, now: number) {
  if (!format.startedAt) return 0;
  const end = format.endedAt ? Date.parse(format.endedAt) : now;
  const pausedNow = format.pausedAt ? Math.max(0, end - Date.parse(format.pausedAt)) : 0;
  return Math.max(0, Math.min(format.durationMin * 60000, end - Date.parse(format.startedAt) - (format.pausedMs ?? 0) - pausedNow));
}

export function amrapRemainingMs(format: AmrapFormat, now: number) {
  return Math.max(0, format.durationMin * 60000 - amrapElapsedMs(format, now));
}

export function amrapIsOver(format: AmrapFormat, now: number) {
  return Boolean(format.endedAt) || (Boolean(format.startedAt) && amrapRemainingMs(format, now) <= 0);
}

export function startAmrap(format: AmrapFormat, now: number): AmrapFormat {
  return { ...format, startedAt: new Date(now).toISOString(), pausedAt: undefined, pausedMs: 0, cursor: 0, roundTimes: [], endedAt: undefined, result: undefined };
}

export function toggleAmrapPause(format: AmrapFormat, now: number): AmrapFormat {
  if (!format.startedAt || format.endedAt) return format;
  if (format.pausedAt) return { ...format, pausedAt: undefined, pausedMs: (format.pausedMs ?? 0) + Math.max(0, now - Date.parse(format.pausedAt)) };
  return { ...format, pausedAt: new Date(now).toISOString() };
}

/**
 * Station done: move to the next one; finishing the last station completes a round. With `restMs` the finished round
 * starts a suggested rest (2026-12-02), shown until the user taps to start the next round.
 */
export function advanceAmrap(format: AmrapFormat, stations: number, now: number, restMs = 0): AmrapFormat {
  if (!format.startedAt || stations <= 0 || amrapIsOver(format, now) || format.pausedAt) return format;
  // Done during a rest starts the next round; it doesn't tick off a station.
  if (amrapIsResting(format)) return endAmrapRest(format, now);
  const ended = format;
  const cursor = (ended.cursor ?? 0) + 1;
  if (cursor < stations) return { ...ended, cursor };
  const elapsed = amrapElapsedMs(ended, now);
  return { ...ended, cursor: 0, roundTimes: [...(ended.roundTimes ?? []), elapsed], ...(restMs > 0 ? { restStartedAtMs: elapsed, restSuggestedMs: restMs } : {}) };
}

export const amrapIsResting = (format: AmrapFormat) => typeof format.restStartedAtMs === "number";

/** Rest left of the suggestion (ms; 0 when it's time to go). */
export function amrapRestLeftMs(format: AmrapFormat, now: number) {
  if (!amrapIsResting(format)) return 0;
  return Math.max(0, (format.restSuggestedMs ?? 0) - (amrapElapsedMs(format, now) - format.restStartedAtMs!));
}

/** Start the next round: the rest taken is kept per round, so round times can leave it out. */
export function endAmrapRest(format: AmrapFormat, now: number): AmrapFormat {
  if (!amrapIsResting(format)) return format;
  const rounds = format.roundTimes?.length ?? 0;
  const rests = Array.from({ length: rounds }, (_, index) => format.rests?.[index] ?? 0);
  if (rounds > 0) rests[rounds - 1] = Math.max(0, amrapElapsedMs(format, now) - format.restStartedAtMs!);
  return { ...format, rests, restStartedAtMs: undefined, restSuggestedMs: undefined };
}

/** Work time of each finished round (ms), without the rest taken before it. */
export function amrapRoundWorkTimes(format: Pick<AmrapFormat, "roundTimes" | "rests">) {
  const times = format.roundTimes ?? [];
  return times.map((at, index) => Math.max(0, at - (index === 0 ? 0 : times[index - 1] + (format.rests?.[index - 1] ?? 0))));
}

/** A finished AMRAP with the same stations: how long its first round took and how hard it felt. */
export interface AmrapHistoryRound { firstRoundMs: number; difficulty?: number }

export const amrapStationsKey = (workout: Pick<WorkoutSession, "exercises">) => workout.exercises.map((entry) => entry.exerciseId).sort().join("|");

export function amrapHistoryFor(workout: Pick<WorkoutSession, "exercises" | "id">, workouts: WorkoutSession[]): AmrapHistoryRound[] {
  const key = amrapStationsKey(workout);
  return workouts
    .filter((item) => item.completed && item.id !== workout.id && item.format?.kind === "amrap" && amrapStationsKey(item) === key)
    .map((item) => ({ firstRoundMs: amrapRoundWorkTimes(item.format as AmrapFormat)[0] ?? 0, difficulty: (item.format as AmrapFormat).result?.difficulty }))
    .filter((item) => item.firstRoundMs >= 10000);
}

/**
 * Suggested rest after a round (2026-12-02). A short base rest, scaled by how hard the first round was for this user:
 * a first round much faster than their usual one (same stations), or earlier sessions rated Tough/Brutal, earn a bit
 * more. On top, how much the latest round slowed down against the first: a fading pace means more rest. Kept between
 * 10 s and 90 s, none in the last minute, and never more than a quarter of the time left.
 */
export function suggestAmrapRest(format: AmrapFormat, history: AmrapHistoryRound[], remainingMs: number): { ms: number; reason: string } {
  const works = amrapRoundWorkTimes(format);
  const first = works[0] ?? 0;
  const last = works[works.length - 1] ?? 0;
  // No rest in the last minute, or after rounds tapped through too fast to be real (under 15 s).
  if (remainingMs < 60000 || first < 15000 || last < 15000) return { ms: 0, reason: "" };
  const usual = history.map((item) => item.firstRoundMs).sort((a, b) => a - b)[Math.floor(history.length / 2)];
  const intensity = usual ? Math.max(0.7, Math.min(1.5, usual / first)) : 1;
  const rated = history.filter((item) => typeof item.difficulty === "number");
  const feltHard = rated.length ? rated.reduce((total, item) => total + (item.difficulty ?? 3), 0) / rated.length >= 4 : false;
  const slowdown = works.length > 1 ? Math.max(0, Math.min(0.6, last / first - 1)) : 0;
  const raw = 20000 * intensity * (feltHard ? 1.25 : 1) + first * slowdown * 0.75;
  const ms = Math.round(Math.max(10000, Math.min(90000, raw, remainingMs / 4)) / 5000) * 5000;
  const reason = slowdown >= 0.1
    ? `Round ${works.length} took ${Math.round(slowdown * 100)}% longer than round 1.`
    : usual && intensity >= 1.15 ? "Faster than you usually start this one." : works.length === 1 ? "First round done: a short breather keeps the pace." : "Pace is holding.";
  return { ms, reason };
}

/** Undo the last station (stepping back into the previous round when needed). */
export function undoAmrap(source: AmrapFormat, stations: number): AmrapFormat {
  // Undo during a rest takes back the round that started it.
  const format = amrapIsResting(source) ? { ...source, restStartedAtMs: undefined, restSuggestedMs: undefined } : source;
  const cursor = format.cursor ?? 0;
  if (cursor > 0) return { ...format, cursor: cursor - 1 };
  const rounds = format.roundTimes ?? [];
  if (!rounds.length || stations <= 0) return format;
  return { ...format, cursor: stations - 1, roundTimes: rounds.slice(0, -1), rests: format.rests?.slice(0, Math.max(0, rounds.length - 1)) };
}

export function finishAmrapEarly(format: AmrapFormat, now: number): AmrapFormat {
  if (!format.startedAt || format.endedAt) return format;
  const paused = format.pausedAt ? { pausedAt: undefined, pausedMs: (format.pausedMs ?? 0) + Math.max(0, now - Date.parse(format.pausedAt)) } : {};
  return { ...format, ...paused, endedAt: new Date(now).toISOString() };
}

/** Reps already done in the unfinished round (the stations before the cursor). */
export function amrapPartialReps(workout: WorkoutSession) {
  const cursor = workout.format?.cursor ?? 0;
  return workout.exercises.slice(0, cursor).reduce((total, entry) => total + entry.targetRepRange[0], 0);
}

/** Average round time and the rounds the current pace projects for the full time cap. */
export function amrapPace(format: AmrapFormat, now: number) {
  const rounds = format.roundTimes ?? [];
  if (!rounds.length) return undefined;
  const averageMs = rounds[rounds.length - 1] / rounds.length;
  const remaining = amrapRemainingMs(format, now);
  return { averageMs, projectedRounds: Math.floor(rounds.length + remaining / averageMs) };
}

export function formatAmrapResult(format: AmrapFormat | undefined) {
  if (!format?.result) return undefined;
  const { rounds, extraReps } = format.result;
  return `${rounds} round${rounds === 1 ? "" : "s"}${extraReps ? ` + ${extraReps} rep${extraReps === 1 ? "" : "s"}` : ""} in ${format.durationMin} min`;
}

const reserveForDifficulty: Record<1 | 2 | 3 | 4 | 5, number> = { 1: 5, 2: 4, 3: 4, 4: 3, 5: 2 };
const sessionRpeForDifficulty: Record<1 | 2 | 3 | 4 | 5, 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10> = { 1: 4, 2: 5, 3: 7, 4: 8, 5: 10 };

/**
 * The finished AMRAP as logged sets: every station gets one set per completed round (the bell and reps per round),
 * and the extra reps fill the next round's stations in order. Rounds are rarely near-failure on their own, so reserve
 * comes from the overall effort: only Tough/Brutal sessions count the rounds as hard sets. Nothing beyond what the
 * user reported is created.
 */
export function buildAmrapLog(workout: WorkoutSession, { rounds, extraReps, difficulty, note, completedAt, newId }: {
  rounds: number;
  extraReps: number;
  difficulty?: 1 | 2 | 3 | 4 | 5;
  note?: string;
  completedAt: Date;
  newId: (prefix: string) => string;
}): WorkoutSession {
  if (workout.format?.kind !== "amrap") return workout;
  const safeRounds = Math.max(0, Math.min(200, Math.floor(rounds)));
  let remaining = Math.max(0, Math.floor(extraReps));
  const rir = difficulty ? reserveForDifficulty[difficulty] : 4;
  const at = completedAt.toISOString();
  const exercises = workout.exercises.map((entry) => {
    const target = entry.targetRepRange[0];
    const prescription = buildSetPrescriptionSnapshot(entry, workout);
    const set = (reps: number, label: string): SetEntry => ({
      id: newId("set"),
      type: "working",
      weightKg: entry.recommendedWeightKg,
      reps,
      rir,
      rpe: 10 - rir,
      restSeconds: 0,
      pain: false,
      completedAt: at,
      notes: label,
      prescription
    });
    const sets = Array.from({ length: safeRounds }, (_, index) => set(target, `AMRAP round ${index + 1}`));
    const partial = Math.min(remaining, target);
    if (partial > 0) {
      sets.push(set(partial, `AMRAP round ${safeRounds + 1} (partial)`));
      remaining -= partial;
    }
    return { ...entry, plannedSets: Math.max(1, sets.length), sets };
  });
  return {
    ...workout,
    exercises,
    format: { ...workout.format, result: { rounds: safeRounds, extraReps: Math.max(0, Math.floor(extraReps)), difficulty } },
    postSession: { ...workout.postSession, ...(difficulty ? { sessionRpe: sessionRpeForDifficulty[difficulty] } : {}), ...(note?.trim() ? { note: note.trim().slice(0, 500) } : {}) }
  };
}

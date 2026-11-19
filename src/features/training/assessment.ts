/**
 * Starting point test (user request 2026-11-19): one full-body session that measures roughly how strong a new user is
 * in every movement pattern, plus a short steady cardio test for fitness. Deterministic, not AI-generated, so the
 * baseline is comparable. Each lift ramps up, then one test set of 6-10 reps stopping with 2 reps left; the existing
 * load estimates (loadPrescription.ts) turn weight, reps and RIR into a strength level. Pure: no React, no storage.
 */
import { ASSESSMENT_PATTERNS, isBodyweightExercise } from "./calibrationBasics";
import { limitationPenalty, locationAllowsExercise } from "./profileSetup";
import { estimateStartingLoad } from "./startingLoad";
import type { Exercise, ExerciseEntry, MovementPattern, TrainingBlockId, UserProfile, WorkoutSession } from "./types";

export { ASSESSMENT_PATTERNS } from "./calibrationBasics";
export const ASSESSMENT_TITLE = "Starting point test";
export const ASSESSMENT_CARDIO_MINUTES = 6;

export const assessmentPatternLabels: Record<string, string> = {
  squat: "Squat (legs)",
  hinge: "Hip hinge (glutes, hamstrings, back)",
  horizontalPush: "Press (chest, triceps)",
  horizontalPull: "Row (upper back, biceps)",
  verticalPush: "Overhead press (shoulders)",
  verticalPull: "Pull-down (lats)",
  singleLeg: "Single leg (legs, balance)",
  core: "Core"
};

/** Safest good test choice first, per training place. Anything else in the catalog is a fallback. */
const PREFERRED: Record<"gym" | "home" | "kettlebells", Partial<Record<MovementPattern, string[]>>> = {
  gym: {
    squat: ["leg-press", "hack-squat", "back-squat"],
    hinge: ["romanian-deadlift", "trap-bar-deadlift"],
    horizontalPush: ["bench-press", "incline-dumbbell-press"],
    horizontalPull: ["chest-supported-row", "cable-row", "barbell-row"],
    verticalPush: ["overhead-press"],
    verticalPull: ["lat-pulldown", "pull-up", "chin-up"],
    singleLeg: ["split-squat"],
    core: ["pallof-press", "forearm-plank-scissor-kicks"]
  },
  home: {
    squat: ["back-squat", "front-squat"],
    hinge: ["romanian-deadlift", "conventional-deadlift"],
    horizontalPush: ["bench-press", "incline-dumbbell-press"],
    horizontalPull: ["barbell-row", "chest-supported-row"],
    verticalPush: ["overhead-press"],
    verticalPull: ["pull-up", "chin-up"],
    singleLeg: ["split-squat"],
    core: ["forearm-plank-scissor-kicks", "pallof-press"]
  },
  kettlebells: {
    hinge: ["kettlebell-clean"],
    horizontalPush: ["kettlebell-horn-push-up", "kettlebell-crush-press"],
    horizontalPull: ["kettlebell-bent-over-row"],
    singleLeg: ["kettlebell-reverse-lunge"],
    core: ["kettlebell-around-the-world", "forearm-plank-scissor-kicks"]
  }
};

/** Isolation moves share a pattern with the big lifts but say little about overall strength. */
const NOT_A_TEST = new Set(["leg-extension", "lying-seated-leg-curl", "cable-fly", "standing-cable-fly", "high-to-low-cable-fly", "low-to-high-cable-fly", "pec-deck", "straight-arm-pulldown", "hip-thrust", "spiderman-crawl", "mountain-climber"]);

function placeKey(profile: Pick<UserProfile, "trainingLocation">) {
  return profile.trainingLocation === "homeGym" ? "home" : profile.trainingLocation === "kettlebells" ? "kettlebells" : "gym";
}

/** The exercise that tests a pattern for this user, or undefined when nothing suitable fits their place and limits. */
export function pickAssessmentExercise(pattern: MovementPattern, profile: Pick<UserProfile, "trainingLocation" | "limitationAreas">, catalog: Exercise[]) {
  const usable = (exercise: Exercise) =>
    exercise.movementPattern === pattern && !exercise.legacyOnly && !NOT_A_TEST.has(exercise.id) &&
    locationAllowsExercise(profile.trainingLocation, exercise) && limitationPenalty(profile.limitationAreas, exercise) < 20;
  const byId = new Map(catalog.map((exercise) => [exercise.id, exercise]));
  for (const id of PREFERRED[placeKey(profile)][pattern] ?? []) {
    const exercise = byId.get(id);
    if (exercise && usable(exercise)) return exercise;
  }
  const risk = { low: 0, medium: 1, high: 2 } as const;
  return catalog.filter(usable).sort((a, b) => limitationPenalty(profile.limitationAreas, a) - limitationPenalty(profile.limitationAreas, b) || risk[a.riskLevel] - risk[b.riskLevel])[0];
}

/** The patterns the test can measure for this user (their place and limits can rule some out). */
export function assessmentPatterns(profile: Pick<UserProfile, "trainingLocation" | "limitationAreas">, catalog: Exercise[]) {
  return ASSESSMENT_PATTERNS.filter((pattern) => pickAssessmentExercise(pattern, profile, catalog));
}

export function pickAssessmentCardio(profile: Pick<UserProfile, "trainingLocation" | "cardioPreferences" | "runsPerWeek">, catalog: Exercise[]) {
  const byId = new Map(catalog.map((exercise) => [exercise.id, exercise]));
  const prefs = profile.cardioPreferences ?? [];
  const order = [
    ...(prefs.includes("crosstrainer") ? ["crosstrainer-easy"] : []),
    ...(prefs.includes("running") || (profile.runsPerWeek ?? 0) > 0 ? ["easy-run"] : []),
    "crosstrainer-easy", "easy-run", "walk"
  ];
  for (const id of order) {
    const exercise = byId.get(id);
    if (exercise && locationAllowsExercise(profile.trainingLocation, exercise)) return exercise;
  }
  return byId.get("walk");
}

const isBodyweight = isBodyweightExercise;
const isTimedCore = (exercise: Exercise) => exercise.movementPattern === "core" && (exercise.doseUnit === "seconds" || /plank|crawl/.test(exercise.id));

function liftNote(exercise: Exercise) {
  if (isTimedCore(exercise)) {
    return "What to do: one easy practice round (tap Warmup), then one steady test set. How hard: stop when form starts to slip, about 2 reps or 10 seconds before you'd have to stop. Avoid: holding your breath or arching your lower back. Log: the reps or seconds and how many you had left.";
  }
  if (isBodyweight(exercise)) {
    return "What to do: one easy practice set (tap Warmup), then one test set. How hard: stop when 2 more clean reps would be possible. Avoid: grinding or bouncing reps. Log: the reps you did and how many you had left (RIR).";
  }
  return "What to do: warm up with the Warmup button (light for 8-10 reps, then medium for 5). The warm-ups also test the suggested weight: if the medium set felt very easy or hard, adjust before the test set. Then one test set. How hard: pick a weight you can lift 6-10 times and stop when 2 more reps would be possible. Avoid: going to failure or maxing out today. Log: the weight, the reps, and how many reps you had left (RIR).";
}

/** Minutes the test takes: the general warm-up, each lift (warm-up sets, test set, rest) and the cardio test. */
export const ASSESSMENT_MINUTES = { warmup: 8, lift: 6, bodyweight: 4, cardio: 8 } as const;
export const ASSESSMENT_TIME_OPTIONS = [20, 30, 45, 60, 75, 90] as const;

const liftMinutes = (exercise: Exercise) => (isBodyweight(exercise) || isTimedCore(exercise) ? ASSESSMENT_MINUTES.bodyweight : ASSESSMENT_MINUTES.lift);

export interface AssessmentPlan {
  /** Movement patterns tested today, in order, with their exercise. */
  today: Array<{ pattern: MovementPattern; exercise: Exercise }>;
  /** Patterns left for the next time. */
  later: MovementPattern[];
  cardioToday: Exercise | null;
  /** The cardio test is still needed but didn't fit today. */
  cardioLater: boolean;
  minutes: number;
}

/**
 * What fits in today's time (design feedback 2026-11-19): the test takes the patterns still unknown, in order, until
 * the time runs out, then the cardio test if it fits. The rest continues next time. At least one lift is always
 * tested, so a short session still moves the test forward.
 */
export function planAssessment(
  profile: Pick<UserProfile, "trainingLocation" | "limitationAreas" | "cardioPreferences" | "runsPerWeek">,
  catalog: Exercise[],
  { minutes, patterns = ASSESSMENT_PATTERNS, cardioNeeded = true }: { minutes: number; patterns?: MovementPattern[]; cardioNeeded?: boolean }
): AssessmentPlan {
  const available = patterns
    .map((pattern) => ({ pattern, exercise: pickAssessmentExercise(pattern, profile, catalog) }))
    .filter((item): item is { pattern: MovementPattern; exercise: Exercise } => Boolean(item.exercise));
  const cardio = cardioNeeded ? pickAssessmentCardio(profile, catalog) ?? null : null;
  let left = Math.max(0, minutes - ASSESSMENT_MINUTES.warmup);
  const today: AssessmentPlan["today"] = [];
  for (const item of available) {
    const cost = liftMinutes(item.exercise);
    if (today.length > 0 && cost > left) break;
    today.push(item);
    left -= cost;
  }
  const cardioToday = cardio && left >= ASSESSMENT_MINUTES.cardio ? cardio : null;
  const used = ASSESSMENT_MINUTES.warmup + today.reduce((sum, item) => sum + liftMinutes(item.exercise), 0) + (cardioToday ? ASSESSMENT_MINUTES.cardio : 0);
  return {
    today,
    later: available.slice(today.length).map((item) => item.pattern),
    cardioToday,
    cardioLater: Boolean(cardio && !cardioToday),
    minutes: used
  };
}

/**
 * The test workout for this user. Nothing is logged here: every set array starts empty. One test set per lift with
 * full strength rest; warm-up sets come from the normal Warmup button, never from the plan (a planned warm-up made
 * every following set a warm-up too). With `minutes`, only what fits today is included; the rest comes next time.
 */
export function buildAssessmentWorkout(
  profile: Pick<UserProfile, "trainingLocation" | "limitationAreas" | "cardioPreferences" | "runsPerWeek"> & Partial<Pick<UserProfile, "weightKg" | "experience">>,
  catalog: Exercise[],
  { blockId, now = new Date(), newId, minutes = 90, patterns, cardioNeeded = true }: { blockId: TrainingBlockId; now?: Date; newId: (prefix: string) => string; minutes?: number; patterns?: MovementPattern[]; cardioNeeded?: boolean }
): WorkoutSession {
  const plan = planAssessment(profile, catalog, { minutes, patterns, cardioNeeded });
  const exercises: ExerciseEntry[] = plan.today.map(({ pattern, exercise }) => {
    const easy = isBodyweight(exercise) || isTimedCore(exercise);
    // A first guess for the test set (Grok round 1: new users had to invent every weight).
    const estimate = easy ? undefined : estimateStartingLoad(exercise, profile, { reps: 8, rir: 2 });
    return {
      id: newId("entry"),
      exerciseId: exercise.id,
      plannedSets: 1,
      plannedSetTypes: ["working"],
      targetRepRange: isTimedCore(exercise) ? [8, 12] : [6, 10],
      sets: [],
      targetRir: 2,
      targetRpe: 8,
      intensityZone: "moderate",
      trainingFocus: "strength",
      restSeconds: easy ? 90 : 150,
      restReason: easy ? "Enough rest to give the test set a fair go." : "A full strength rest so the test set shows what you can really do.",
      notes: liftNote(exercise),
      whyIncluded: `Measures your starting strength for ${assessmentPatternLabels[pattern].toLowerCase()}.`,
      ...(estimate
        ? { recommendedWeightKg: estimate.weightKg, weightReason: estimate.reason, loadSource: "estimate" as const, progressionRule: "Warm up below this weight, then pick the test weight that feels right for 6-10 reps with 2 left." }
        : { progressionRule: "No load suggestion yet: this set sets your starting point." })
    };
  });
  if (plan.cardioToday) {
    exercises.push({
      id: newId("entry"),
      exerciseId: plan.cardioToday.id,
      plannedSets: 1,
      targetRepRange: [ASSESSMENT_CARDIO_MINUTES, ASSESSMENT_CARDIO_MINUTES],
      sets: [],
      targetRpe: 7,
      intensityZone: "moderate",
      trainingFocus: "endurance",
      cardioTarget: { durationMin: ASSESSMENT_CARDIO_MINUTES, intensity: "moderate" },
      notes: `What to do: ${ASSESSMENT_CARDIO_MINUTES} minutes at a steady pace you could keep for 20 minutes. How hard: you can speak in short sentences (effort 7 of 10). Avoid: sprinting at the start. Log: minutes, distance or average watts, and your effort.`,
      whyIncluded: "Measures your starting fitness."
    });
  }
  const part = plan.later.length || plan.cardioLater;
  return {
    id: newId("workout"),
    date: now.toISOString(),
    title: part ? `${ASSESSMENT_TITLE} (part)` : ASSESSMENT_TITLE,
    sessionType: "full body",
    blockId,
    exercises,
    completed: false,
    purpose: "assessment",
    sessionIntent: "strength",
    timeBudgetMin: minutes,
    estimatedDurationMin: plan.minutes,
    durationMin: plan.minutes
  };
}

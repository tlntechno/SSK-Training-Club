/**
 * Starting point test (user request 2026-11-19): one full-body session that measures roughly how strong a new user is
 * in every movement pattern, plus a short steady cardio test for fitness. Deterministic, not AI-generated, so the
 * baseline is comparable. Each lift ramps up, then one test set of 6-10 reps stopping with 2 reps left; the existing
 * load estimates (loadPrescription.ts) turn weight, reps and RIR into a strength level. Pure: no React, no storage.
 */
import { ASSESSMENT_PATTERNS, isBodyweightExercise } from "./calibrationBasics";
import { limitationPenalty, locationAllowsExercise } from "./profileSetup";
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
    return "What to do: one easy practice round, then one steady test set. How hard: stop when form starts to slip, about 2 reps or 10 seconds before you'd have to stop. Avoid: holding your breath or arching your lower back. Log: the reps or seconds and how many you had left.";
  }
  if (isBodyweight(exercise)) {
    return "What to do: one easy practice set, then one test set. How hard: stop when 2 more clean reps would be possible. Avoid: grinding or bouncing reps. Log: the reps you did and how many you had left (RIR).";
  }
  return "What to do: 2 ramp-up sets (light for 8-10 reps, then medium for 5), then one test set. How hard: pick a weight you can lift 6-10 times and stop when 2 more reps would be possible. Avoid: going to failure or maxing out today. Log: the weight, the reps, and how many reps you had left (RIR).";
}

/**
 * The test workout for this user. Nothing is logged here: every set array starts empty. Lifts come first in a
 * sensible order (big lower body, presses and pulls, single leg, core), then the cardio test.
 */
export function buildAssessmentWorkout(
  profile: Pick<UserProfile, "trainingLocation" | "limitationAreas" | "cardioPreferences" | "runsPerWeek">,
  catalog: Exercise[],
  { blockId, now = new Date(), newId }: { blockId: TrainingBlockId; now?: Date; newId: (prefix: string) => string }
): WorkoutSession {
  const exercises: ExerciseEntry[] = [];
  for (const pattern of ASSESSMENT_PATTERNS) {
    const exercise = pickAssessmentExercise(pattern, profile, catalog);
    if (!exercise) continue;
    const easyFirst = isBodyweight(exercise) || isTimedCore(exercise);
    exercises.push({
      id: newId("entry"),
      exerciseId: exercise.id,
      plannedSets: easyFirst ? 2 : 3,
      plannedSetTypes: easyFirst ? ["warmup", "working"] : ["warmup", "warmup", "working"],
      targetRepRange: isTimedCore(exercise) ? [8, 12] : [6, 10],
      sets: [],
      targetRir: 2,
      targetRpe: 8,
      intensityZone: "moderate",
      trainingFocus: "strength",
      restSeconds: easyFirst ? 60 : 120,
      notes: liftNote(exercise),
      whyIncluded: `Measures your starting strength for ${assessmentPatternLabels[pattern].toLowerCase()}.`,
      progressionRule: "No load suggestion yet: this set sets your starting point."
    });
  }
  const cardio = pickAssessmentCardio(profile, catalog);
  if (cardio) {
    exercises.push({
      id: newId("entry"),
      exerciseId: cardio.id,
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
  const workout: WorkoutSession = {
    id: newId("workout"),
    date: now.toISOString(),
    title: ASSESSMENT_TITLE,
    sessionType: "full body",
    blockId,
    exercises,
    completed: false,
    purpose: "assessment",
    sessionIntent: "strength",
    estimatedDurationMin: 50,
    durationMin: 50
  };
  return workout;
}

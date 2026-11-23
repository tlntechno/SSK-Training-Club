#!/usr/bin/env node
// First-login setup, starting point test and "coach is learning you" (user request 2026-11-19).
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { runInNewContext } from "node:vm";
import ts from "typescript";

const root = fileURLToPath(new URL("..", import.meta.url));
const require = createRequire(import.meta.url);
const cache = new Map();
function load(path) {
  const filename = resolve(root, path);
  if (cache.has(filename)) return cache.get(filename);
  const testModule = { exports: {} };
  cache.set(filename, testModule.exports);
  const code = ts.transpileModule(readFileSync(filename, "utf8"), { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS } }).outputText;
  runInNewContext(code, {
    module: testModule, exports: testModule.exports,
    require: (id) => (id.startsWith(".") ? load(resolve(dirname(filename), `${id}.ts`)) : id.startsWith("@/") ? load(resolve(root, "src", `${id.slice(2)}.ts`)) : require(id)),
    console, Date, setTimeout, clearTimeout
  }, { filename });
  cache.set(filename, testModule.exports);
  return testModule.exports;
}

const seed = load("src/features/training/seed.ts");
const assessment = load("src/features/training/assessment.ts");
const calibration = load("src/features/training/coachCalibration.ts");
const aiCoach = load("src/features/training/aiCoach.ts");
const basics = load("src/features/training/calibrationBasics.ts");
const catalog = seed.exercises;
const byId = new Map(catalog.map((exercise) => [exercise.id, exercise]));
let counter = 0;
const newId = (prefix) => `${prefix}-${++counter}`;
const now = new Date("2026-11-19T12:00:00");

// Starting point test: every pattern, fitting the place and the user's limits.
for (const trainingLocation of ["fullGym", "homeGym", "varies"]) {
  const workout = assessment.buildAssessmentWorkout({ trainingLocation, cardioPreferences: ["crosstrainer"] }, catalog, { blockId: "cutRecomp", now, newId });
  const patterns = workout.exercises.map((entry) => byId.get(entry.exerciseId)?.movementPattern);
  for (const pattern of assessment.ASSESSMENT_PATTERNS) assert.ok(patterns.includes(pattern), `${trainingLocation}: the test covers ${pattern}`);
  assert.ok(patterns.includes("cardio"), `${trainingLocation}: the test ends with a cardio test`);
  assert.equal(workout.purpose, "assessment");
  assert.equal(workout.completed, false);
  assert.ok(workout.exercises.every((entry) => entry.sets.length === 0), "the test never invents logged sets");
  assert.ok(workout.exercises.filter((entry) => byId.get(entry.exerciseId)?.category !== "cardio").every((entry) => entry.targetRir === 2 && /How hard:/.test(entry.notes) && /Log:/.test(entry.notes)), "every lift says how hard and how to log");
}
{
  const home = assessment.buildAssessmentWorkout({ trainingLocation: "homeGym" }, catalog, { blockId: "cutRecomp", now, newId });
  assert.ok(home.exercises.every((entry) => !byId.get(entry.exerciseId).equipment.some((item) => /machine|cable/.test(item))), "a home gym test uses no machines or cables");
  const kettlebells = assessment.buildAssessmentWorkout({ trainingLocation: "kettlebells" }, catalog, { blockId: "cutRecomp", now, newId });
  assert.ok(kettlebells.exercises.length >= 5, "kettlebells and bodyweight still give a test");
  assert.ok(assessment.assessmentPatterns({ trainingLocation: "kettlebells" }, catalog).length < 8, "patterns with nothing suitable are left out");
  const knee = assessment.buildAssessmentWorkout({ trainingLocation: "fullGym", limitationAreas: ["knee", "lowerBack"] }, catalog, { blockId: "cutRecomp", now, newId });
  assert.ok(knee.exercises.every((entry) => byId.get(entry.exerciseId).riskLevel !== "high"), "an old knee or back keeps high-risk lifts out of the test");
}

// Design feedback 2026-11-19: no planned warm-ups (they made every next set a warm-up), full strength rest, and only
// what fits today's time; the rest continues next time.
{
  const full = assessment.buildAssessmentWorkout({ trainingLocation: "fullGym" }, catalog, { blockId: "cutRecomp", now, newId, minutes: 90 });
  assert.ok(full.exercises.every((entry) => !(entry.plannedSetTypes ?? []).includes("warmup")), "the test never plans warm-up sets");
  assert.ok(full.exercises.filter((entry) => byId.get(entry.exerciseId).category !== "cardio" && !byId.get(entry.exerciseId).equipment.every((item) => /bodyweight|mat|pull-up bar/.test(item))).every((entry) => entry.restSeconds >= 120), "loaded test sets get a full strength rest");
  const short = assessment.planAssessment({ trainingLocation: "fullGym" }, catalog, { minutes: 30 });
  assert.equal(short.today.length, 3, "30 minutes: warm-up plus three lifts");
  assert.equal(short.cardioToday, null, "no room for the cardio test in 30 minutes");
  assert.ok(short.later.length === 5 && short.cardioLater, "the rest waits for next time");
  const tiny = assessment.planAssessment({ trainingLocation: "fullGym" }, catalog, { minutes: 5 });
  assert.equal(tiny.today.length, 1, "even a very short session tests one lift");
  const rest = assessment.buildAssessmentWorkout({ trainingLocation: "fullGym" }, catalog, { blockId: "cutRecomp", now, newId, minutes: 90, patterns: ["verticalPull", "core"], cardioNeeded: false });
  assert.equal(rest.exercises.map((entry) => byId.get(entry.exerciseId).movementPattern).join(","), "verticalPull,core", "continuing tests only what's left");
  assert.match(assessment.buildAssessmentWorkout({ trainingLocation: "fullGym" }, catalog, { blockId: "cutRecomp", now, newId, minutes: 30 }).title, /\(part\)/, "a partial test says so");
}

// Starting weights for first-timers (Grok round 1): a conservative estimate, said to be one.
{
  const startingLoad = load("src/features/training/startingLoad.ts");
  const planner = load("src/features/training/planner.ts");
  const leg = startingLoad.estimateStartingLoad(byId.get("leg-press"), { weightKg: 110, experience: "some" });
  assert.ok(leg && leg.weightKg >= 80 && leg.weightKg <= 140 && leg.weightKg % 5 === 0, `leg press estimate is sane and on a 5 kg step (${leg?.weightKg})`);
  assert.match(leg.reason, /This is an estimate. Feel it out carefully with a warm-up set and adjust/);
  const bench = startingLoad.estimateStartingLoad(byId.get("bench-press"), { weightKg: 110, experience: "new" });
  assert.ok(bench.weightKg >= 20 && bench.weightKg % 2.5 === 0 && bench.weightKg < 50, `a new lifter's bench estimate stays light (${bench.weightKg})`);
  assert.ok(startingLoad.estimateStartingLoad(byId.get("bench-press"), { weightKg: 110, experience: "experienced" }).weightKg > bench.weightKg, "more experience, higher estimate");
  assert.equal(startingLoad.estimateStartingLoad(byId.get("split-squat"), { weightKg: 110 }), undefined, "no guess for dumbbell work");
  assert.equal(startingLoad.estimateStartingLoad(byId.get("leg-press"), { weightKg: 0 }), undefined, "no guess without a body weight");
  const test = assessment.buildAssessmentWorkout({ trainingLocation: "fullGym", weightKg: 110, experience: "some" }, catalog, { blockId: "cutRecomp", now, newId, minutes: 90 });
  const legEntry = test.exercises.find((entry) => entry.exerciseId === "leg-press");
  assert.equal(legEntry.loadSource, "estimate", "the test's leg press gets an estimated starting weight");
  assert.equal(legEntry.recommendedWeightKg, leg.weightKg);
  // The workout estimate counts the test's warm-up sets before they are logged, so it doesn't grow during the session.
  const before = planner.estimateWorkoutDuration(test, catalog);
  const withWarmups = { ...test, exercises: test.exercises.map((entry, index) => index === 0 ? { ...entry, sets: [{ id: "w1", type: "warmup", reps: 10, weightKg: 40, pain: false, completedAt: now.toISOString() }, { id: "w2", type: "warmup", reps: 5, weightKg: 80, pain: false, completedAt: now.toISOString() }] } : entry) };
  assert.ok(Math.abs(planner.estimateWorkoutDuration(withWarmups, catalog) - before) <= 2, "logging the planned warm-ups barely changes the estimate");
  // The header shows the planned estimate: one warm-up and one longer test set per lift (Grok round 2) leave it alone.
  const plannedBefore = planner.buildPlannedWorkoutTiming(test, catalog).durationMin;
  const allLogged = { ...test, exercises: test.exercises.map((entry) => ({ ...entry, sets: [
    { id: `${entry.id}-w`, type: "warmup", reps: 8, weightKg: 20, pain: false, restSeconds: 90, completedAt: now.toISOString() },
    { id: `${entry.id}-t`, type: "working", reps: 11, weightKg: 60, rir: 2, pain: false, restSeconds: 210, completedAt: now.toISOString() }
  ] })) };
  assert.equal(planner.buildPlannedWorkoutTiming(allLogged, catalog).durationMin, plannedBefore, "the planned estimate stays put while logging");
  const extraSet = { ...allLogged, exercises: allLogged.exercises.map((entry, index) => index === 0 ? { ...entry, sets: [...entry.sets, { id: "x", type: "working", reps: 8, weightKg: 60, pain: false, completedAt: now.toISOString() }] } : entry) };
  assert.ok(planner.buildPlannedWorkoutTiming(extraSet, catalog).durationMin >= plannedBefore, "a set beyond the plan can add time");
}

// Calibration: empty -> after the test -> calibrated.
const profile = { heightCm: 198, weightKg: 112, trainingLocation: "fullGym" };
const empty = calibration.getCoachCalibration({ profile, workouts: [], cardio: [], readiness: [] }, catalog, now);
assert.equal(empty.level, "learning");
assert.equal(empty.percent, 4, "a new account with height and weight starts at 4%");
assert.equal(empty.workoutsLeft, 3, "a new account has about 3 workouts left");
assert.match(empty.nextStep, /starting point test/);

const day = (offset, hour = 10) => new Date(now.getTime() - offset * 86_400_000 + (hour - 12) * 3_600_000).toISOString();
const rated = (exerciseId, when, extra = {}) => ({ id: newId("set"), type: "working", reps: 8, rir: 2, weightKg: 60, pain: false, completedAt: when, ...extra });
const logTest = (when) => {
  const test = assessment.buildAssessmentWorkout(profile, catalog, { blockId: "cutRecomp", now: new Date(when), newId });
  return {
    ...test, completed: true, completedAt: when,
    exercises: test.exercises.map((entry) => ({
      ...entry,
      sets: byId.get(entry.exerciseId).category === "cardio"
        ? [{ id: newId("set"), type: "working", reps: 6, durationMin: 6, distanceMeters: 1200, effort: 7, pain: false, completedAt: when }]
        : [{ id: newId("set"), type: "warmup", reps: 10, weightKg: 20, pain: false, completedAt: when }, rated(entry.exerciseId, when)]
    }))
  };
};
const checkIn = (when) => ({ id: newId("readiness"), date: when, sleepQuality: 4, soreness: 2, motivation: 4, stress: 2, pain: false, energy: 4 });
const afterTest = calibration.getCoachCalibration({ profile, workouts: [logTest(day(3))], cardio: [], readiness: [checkIn(day(3, 9))] }, catalog, now);
assert.equal(afterTest.assessmentDone, true);
assert.equal(afterTest.unmappedPatterns.length, 0, "the test measures every pattern");
assert.equal(afterTest.items.find((item) => item.id === "fitness").done, true, "the test's cardio piece measures fitness");
assert.equal(afterTest.percent, 81, "after the test: test 25 + strength 35 + fitness 15 + basics 4 + 1 of 3 check-ins 2");
assert.equal(afterTest.workoutsLeft, 2, "after the test: 2 workouts left (confirmation and check-ins)");
assert.match(afterTest.nextStep, /again on another day/);

const confirm = {
  id: "workout-confirm", date: day(1), completed: true, completedAt: day(1), sessionType: "full body", blockId: "cutRecomp",
  exercises: ["leg-press", "romanian-deadlift", "bench-press", "chest-supported-row"].map((exerciseId) => ({ id: newId("entry"), exerciseId, plannedSets: 1, targetRepRange: [6, 10], sets: [rated(exerciseId, day(1))] }))
};
const full = calibration.getCoachCalibration({ profile, workouts: [confirm, logTest(day(3))], cardio: [], readiness: [checkIn(day(3, 9)), checkIn(day(1, 9)), checkIn(day(0, 9))] }, catalog, now);
assert.equal(full.level, "calibrated");
assert.equal(full.percent, 100);
assert.equal(full.workoutsLeft, 0);
assert.equal(calibration.workoutsLeftLabel(full), "Coach calibrated");
assert.equal(calibration.workoutsLeftLabel({ level: "learning", workoutsLeft: 1 }), "1 workout left");

// A partial test: started, the rest continues next time.
{
  const partTest = assessment.buildAssessmentWorkout(profile, catalog, { blockId: "cutRecomp", now: new Date(day(2)), newId, minutes: 30 });
  const loggedPart = { ...partTest, completed: true, completedAt: day(2), exercises: partTest.exercises.map((entry) => ({ ...entry, sets: [rated(entry.exerciseId, day(2))] })) };
  const partial = calibration.getCoachCalibration({ profile, workouts: [loggedPart], cardio: [], readiness: [] }, catalog, now);
  assert.equal(partial.assessmentStarted, true);
  assert.equal(partial.assessmentDone, false);
  assert.equal(partial.testPatternsLeft.length, 5, "five movements are left after a 30-minute part");
  assert.match(partial.nextStep, /Continue the starting point test: 5 movements left/);
  assert.match(partial.items.find((item) => item.id === "assessment").detail, /5 of 8 movements left/);
}

// "Mostly log my own sets" (user decision 2026-11-19): no test item, learning only from logged workouts, a longer estimate.
{
  const own = calibration.getCoachCalibration({ profile: { ...profile, calibrationMode: "ownTraining" }, workouts: [], cardio: [], readiness: [] }, catalog, now);
  assert.equal(own.ownTraining, true);
  assert.equal(own.items.some((item) => item.id === "assessment"), false, "no starting point test item");
  assert.equal(own.items.reduce((sum, item) => sum + item.weight, 0), 100, "the weights still add up to 100");
  assert.ok(own.workoutsLeft > empty.workoutsLeft, "learning from own training takes longer than the test");
  assert.match(own.nextStep, /Train as usual and log weight, reps and reps left/);
  const ownDone = calibration.getCoachCalibration({ profile: { ...profile, calibrationMode: "ownTraining" }, workouts: [confirm, { ...logTest(day(4)), purpose: undefined }], cardio: [], readiness: [checkIn(day(3, 9)), checkIn(day(1, 9)), checkIn(day(0, 9))] }, catalog, now);
  assert.equal(ownDone.level, "calibrated", "own training reaches 100% once every pattern is measured and confirmed");
  // 2026-11-20: a test that was started can be skipped; what it measured still counts. Starting the test from
  // own training switches the mode back explicitly (in the app), not by the test merely existing.
  const skippedAfterStart = calibration.getCoachCalibration({ profile: { ...profile, calibrationMode: "ownTraining" }, workouts: [logTest(day(2))], cardio: [], readiness: [] }, catalog, now);
  assert.equal(skippedAfterStart.ownTraining, true, "skipping after starting the test stays on own training");
  assert.equal(skippedAfterStart.items.some((item) => item.id === "assessment"), false, "the test item is gone");
  assert.ok(skippedAfterStart.percent > own.percent, "what the started test measured still counts");
  const switched = calibration.getCoachCalibration({ profile: { ...profile, calibrationMode: "assessment" }, workouts: [logTest(day(2))], cardio: [], readiness: [] }, catalog, now);
  assert.equal(switched.ownTraining, false, "doing the test after all switches back to the test path");
}

// A warm-up or a set without effort teaches nothing; old sets fall out of the window.
assert.equal(basics.isRatedSet({ type: "warmup", reps: 8, rir: 2, weightKg: 40 }, byId.get("bench-press")), false);
assert.equal(basics.isRatedSet({ type: "working", reps: 8, weightKg: 40 }, byId.get("bench-press")), false);
assert.equal(basics.isRatedSet({ type: "working", reps: 8, rir: 2 }, byId.get("pull-up")), true, "bodyweight sets need no load");
const stale = calibration.getCoachCalibration({ profile, workouts: [logTest(day(60))], cardio: [], readiness: [] }, catalog, now);
assert.equal(stale.unmappedPatterns.length, 8, "sets older than 6 weeks don't count");
assert.equal(stale.assessmentStarted, true, "an old test still counts as started");
assert.equal(stale.assessmentDone, false, "but the movements it measured have to be measured again");
assert.match(stale.nextStep, /Continue the starting point test: 8 movements left/);

// A long training history counts as the test.
const history = calibration.getCoachCalibration({ profile, workouts: [confirm, { ...logTest(day(4)), purpose: undefined }], cardio: [], readiness: [] }, catalog, now);
assert.equal(history.items.find((item) => item.id === "assessment").detail, "Covered by your training history");

// AI planning limits while learning: sent to the AI and enforced locally.
const learningContext = { pain: { avoidPatterns: [], avoidCardioTypes: [], protectedMuscles: [], globalPain: false }, cardio: { hardCardioCovered: false }, returnRamp: { active: false, targetRirFloor: 2 }, calibration: basics.buildCalibrationContext([], byId, now) };
const limits = aiCoach.buildCoachPlanningLimits(undefined, catalog, undefined, learningContext);
assert.deepEqual(JSON.parse(JSON.stringify(limits.learning)), { startingPointKnown: false, prioritizePatterns: [...basics.ASSESSMENT_PATTERNS], limitedPatterns: "all", minimumRir: 2, maximumRpe: 8, noHeavyIntensity: true }, "the AI gets the learning limits");
assert.ok(limits.instructions.some((line) => /learning/.test(line)), "the AI is told how to use them");
const calibratedContext = { ...learningContext, calibration: basics.buildCalibrationContext([confirm, logTest(day(3))], byId, now) };
assert.equal(aiCoach.buildCoachPlanningLimits(undefined, catalog, undefined, calibratedContext).learning, undefined, "no learning limits once the starting point is known");
const draft = (entry) => ({ completed: false, title: "Full body", sessionType: "full body", blockId: "cutRecomp", exercises: [{ id: "e1", exerciseId: "bench-press", plannedSets: 3, targetRepRange: [5, 8], sets: [], ...entry }] });
const review = (context, entry) => aiCoach.presentRejectedCoachDraftResponse({ source: "ai", workoutDraft: draft(entry), explanation: ["x"], confidence: 0.7 }, undefined, catalog, undefined, context);
const issue = (context, entry) => review(context, entry)?.rejectedDraftIssue;
assert.equal(review(learningContext, { intensityZone: "heavy", targetRir: 1, targetRpe: 9 }).previewOnly, true, "a learning-limit conflict stays review-only");
assert.equal(issue(learningContext, { intensityZone: "heavy", targetRir: 1, targetRpe: 9 }), "learning_too_aggressive", "a heavy set before the starting point is known is rejected");
assert.notEqual(issue(learningContext, { intensityZone: "moderate", targetRir: 2, targetRpe: 8 }), "learning_too_aggressive", "a test-style set is fine");
assert.notEqual(issue(calibratedContext, { intensityZone: "heavy", targetRir: 1, targetRpe: 9 }), "learning_too_aggressive", "heavy work is allowed once calibrated");
assert.match(aiCoach.friendlyCoachDraftValidationMessage("learning_too_aggressive"), /starting point/);

console.log("Onboarding tests passed: starting point test per place and limits, calibration percent and workouts left, rated sets, learning limits for the AI.");

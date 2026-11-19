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

// A warm-up or a set without effort teaches nothing; old sets fall out of the window.
assert.equal(basics.isRatedSet({ type: "warmup", reps: 8, rir: 2, weightKg: 40 }, byId.get("bench-press")), false);
assert.equal(basics.isRatedSet({ type: "working", reps: 8, weightKg: 40 }, byId.get("bench-press")), false);
assert.equal(basics.isRatedSet({ type: "working", reps: 8, rir: 2 }, byId.get("pull-up")), true, "bodyweight sets need no load");
const stale = calibration.getCoachCalibration({ profile, workouts: [logTest(day(60))], cardio: [], readiness: [] }, catalog, now);
assert.equal(stale.unmappedPatterns.length, 8, "sets older than 6 weeks don't count");
assert.equal(stale.assessmentDone, true, "the test itself still counts as done");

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

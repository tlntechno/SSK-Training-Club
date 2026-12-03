#!/usr/bin/env node
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const build = mkdtempSync(join(tmpdir(), "ssk-feedback-tests-"));
try {
  const compiled = spawnSync(process.execPath, [
    join(root, "node_modules/typescript/bin/tsc"), "--ignoreConfig", "--target", "ES2022", "--module", "commonjs",
    "--moduleResolution", "node", "--ignoreDeprecations", "6.0", "--strict", "--skipLibCheck", "--outDir", build,
    join(root, "src/features/training/planner.ts"), join(root, "src/features/training/aiCoach.ts")
  ], { cwd: root, encoding: "utf8" });
  assert.equal(compiled.status, 0, compiled.stdout + compiled.stderr);
  const require = createRequire(import.meta.url);
  const { buildDeterministicNextSetSuggestion } = require(join(build, "planner.js"));
  const { sanitizeNextSetCoachRequest, sanitizeCoachDraftRequest, validateNextSetCoachResponse } = require(join(build, "aiCoach.js"));
  const { normalizeSetFeedback } = require(join(build, "types.js"));
  const { exercises, demoProfile: profile } = require(join(build, "seed.js"));
  const exercise = exercises.find((item) => item.id === "bench-press");
  assert.ok(exercise);
  const readiness = { id: "today", date: "2026-10-15T10:00:00Z", pain: false, sleepQuality: 5, energy: 5, soreness: 1, motivation: 5, stress: 1 };
  const set = { id: "set", type: "working", reps: 6, weightKg: 100, rir: 4, rpe: 6, pain: false };
  const entry = { id: "entry", exerciseId: exercise.id, targetRepRange: [4, 6], plannedSets: 3, trainingFocus: "strength", intensityZone: "heavy", targetRir: 2, targetRpe: 8, recommendedWeightKg: 100, sets: [set] };
  const suggest = (feedback, changes = {}, state = readiness, prescription = entry) => buildDeterministicNextSetSuggestion(exercise, { ...prescription, sets: [{ ...set, ...changes, feedback }] }, state);

  const easy = suggest({ difficulty: 1, repQuality: "smooth", capacity: "more" });
  // User decision 2026-11-17: "Easy" on a strength set is a significant jump; today's load ceiling still caps it.
  assert.ok(easy.recommendedWeightKg >= 105, `Easy strength feedback gives a significant jump, got ${easy.recommendedWeightKg}`);
  assert.ok(easy.recommendedWeightKg <= 112.5, `and stays within one bounded jump, got ${easy.recommendedWeightKg}`);
  const easyHypertrophy = suggest({ difficulty: 1 }, { reps: 10 }, readiness, { ...entry, targetRepRange: [8, 12], trainingFocus: "hypertrophy", intensityZone: "moderate", targetRir: 2 });
  assert.ok(easyHypertrophy.recommendedWeightKg >= 100 && easyHypertrophy.recommendedWeightKg < easy.recommendedWeightKg, `Hypertrophy moves less than strength, got ${easyHypertrophy.recommendedWeightKg}`);
  assert.match(easyHypertrophy.reason, /muscle-building|load ceiling/, "the reason names the jump or the ceiling that holds it");
  const easyPrehab = suggest({ difficulty: 1 }, { type: "prehab", reps: 15, weightKg: 10 }, readiness, { ...entry, targetRepRange: [12, 20], trainingFocus: "prehab", intensityZone: "easy", targetRir: 3, recommendedWeightKg: 10 });
  assert.equal(easyPrehab.recommendedWeightKg, 10, "Easy prehab keeps the load");
  // Truly missing reserve (no RIR and no RPE), an all-out set, or pain: easy feedback cannot add load.
  for (const changes of [{ rir: undefined, rpe: undefined }, { rir: 0, rpe: 10 }, { pain: true }]) {
    assert.ok((suggest({ difficulty: 1 }, changes).recommendedWeightKg ?? 0) <= 100, "Easy feedback cannot override missing reserve, fatigue or pain");
  }
  // 2026-12-03: ratings are judged against the aim; less capacity or grindy reps still ease off.
  for (const [feedback, changes] of [[{ difficulty: 5 }, { reps: 3 }], [{ difficulty: 3, capacity: "less" }, {}], [{ difficulty: 2, repQuality: "grindy" }, {}]]) {
    const next = suggest(feedback, changes);
    assert.ok(next.recommendedWeightKg <= 100);
    assert.ok(next.targetRir >= 3);
    assert.ok(next.targetReps >= 4 && next.targetReps <= 6);
  }
  // Phone feedback 2026-11-17: an easy, high-reserve set must never get a lighter suggestion (the plate-step rounding
  // of the load ceiling did that: 39 kg x 12 at 6 in reserve -> 37.5 kg); an easy rating with 2+ extra reps in reserve
  // earns at least one step, and thumbs feedback that suggestions felt too light allows two.
  const row = exercises.find((item) => item.id === "seated-machine-row");
  const rowEntry = { id: "row", exerciseId: row.id, targetRepRange: [12, 12], plannedSets: 2, trainingFocus: "hypertrophy", intensityZone: "easy", targetRir: 4, targetRpe: 6, recommendedWeightKg: 30, sets: [{ id: "r1", type: "working", weightKg: 39, reps: 12, rir: 6, rpe: 4, completedAt: "x", feedback: { difficulty: 1 } }] };
  const rowNext = buildDeterministicNextSetSuggestion(row, rowEntry, readiness);
  assert.ok(rowNext.recommendedWeightKg > 39, `easy high-reserve row goes up, got ${rowNext.recommendedWeightKg}`);
  const rowEager = buildDeterministicNextSetSuggestion(row, rowEntry, readiness, { bias: 2 });
  assert.ok(rowEager.recommendedWeightKg > rowNext.recommendedWeightKg, `too-light feedback allows a bigger jump, got ${rowEager.recommendedWeightKg}`);
  const rowJustRight = buildDeterministicNextSetSuggestion(row, { ...rowEntry, sets: [{ ...rowEntry.sets[0], rir: 4, rpe: 6, feedback: { difficulty: 3 } }] }, readiness);
  assert.ok(rowJustRight.recommendedWeightKg >= 39, `an on-target set is never cut below the load just lifted, got ${rowJustRight.recommendedWeightKg}`);
  const hard = suggest({ difficulty: 5, preferredFocus: "explosive" }, { reps: 3, rir: 0, rpe: 10 });
  assert.ok(hard.recommendedWeightKg <= 90);
  assert.ok(hard.targetRir >= 4);
  assert.ok(hard.targetRpe <= 6);
  assert.equal(hard.setType, "working");
  assert.match(hard.caution, /planned focus/);
  assert.ok(suggest({ difficulty: 1 }, {}, { ...readiness, energy: 1 }).recommendedWeightKg > 100, "A low check-in no longer blocks a jump the set itself earned");
  assert.ok(suggest({ difficulty: 2, capacity: "same" }).recommendedWeightKg <= 100);
  const perHand = suggest({ difficulty: 5 }, { perHandKg: 50 }, readiness, { ...entry, loadMode: "perHand", recommendedPerHandKg: 50 });
  assert.equal(perHand.recommendedPerHandKg * 2, perHand.recommendedWeightKg);
  const assisted = suggest({ difficulty: 5 }, { assistanceKg: 30, reps: 3 }, readiness, { ...entry, loadMode: "assistance", recommendedAssistanceKg: 30 });
  assert.ok(assisted.recommendedAssistanceKg >= 35, "Hard feedback increases assistance, never decreases it");
  assert.equal(assisted.recommendedWeightKg, undefined);

  // Max strength: a hard set with every rep made holds; on target holds; Breezy jumps about 12.5%.
  const maxEntry = { ...entry, targetRir: 1, targetRpe: 9 };
  const brutalMade = suggest({ difficulty: 5 }, { rir: 0, rpe: 10 }, readiness, maxEntry);
  assert.equal(brutalMade.recommendedWeightKg, 100, `Brutal with every rep made holds the load, got ${brutalMade.recommendedWeightKg}`);
  assert.match(brutalMade.reason, /where this set should be/);
  assert.equal(suggest({ difficulty: 4 }, { rir: 1, rpe: 9 }, readiness, maxEntry).recommendedWeightKg, 100, "Tough on max strength is on target: same load");
  assert.equal(suggest({ difficulty: 4 }, { rir: 1, rpe: 9 }, { ...readiness, energy: 1, sleepQuality: 1 }, maxEntry).recommendedWeightKg, 100, "A low check-in does not cut an on-target set");
  const breezyMax = suggest({ difficulty: 1 }, { rir: 4, rpe: 6 }, readiness, maxEntry);
  assert.ok(breezyMax.recommendedWeightKg >= 112.5, `Breezy on max strength jumps about 12.5%, got ${breezyMax.recommendedWeightKg}`);
  const hypFail = { ...entry, targetRepRange: [8, 12], trainingFocus: "hypertrophy", intensityZone: "moderate", targetRir: 0, targetRpe: 10 };
  assert.equal(suggest({ difficulty: 5 }, { reps: 10, rir: 0, rpe: 10 }, readiness, hypFail).recommendedWeightKg, 100, "Brutal on a to-failure set is on target");
  // The last planned set goes to failure when the plan says so.
  const lastSetEntry = { ...maxEntry, lastSetTargetRir: 0, sets: [{ ...set, rir: 1, rpe: 9, completedAt: "x", feedback: { difficulty: 4 } }, { ...set, id: "s2", rir: 1, rpe: 9, completedAt: "x", feedback: { difficulty: 4 } }] };
  const lastNext = buildDeterministicNextSetSuggestion(exercise, lastSetEntry, readiness);
  assert.equal(lastNext.targetRir, 0, "The last planned set targets failure");
  assert.match(lastNext.reason, /Last set: go all out/);

  const stopped = suggest({ difficulty: 1 }, {}, { ...readiness, illnessLevel: 2 });
  assert.equal(stopped.stopTraining, true);
  assert.equal(stopped.targetReps, 0);
  assert.equal(validateNextSetCoachResponse(easy, stopped), null);
  assert.equal(validateNextSetCoachResponse({ ...hard, targetReps: 20 }, hard), null);
  assert.equal(validateNextSetCoachResponse({ ...hard, targetRpe: 9 }, hard), null);
  assert.equal(validateNextSetCoachResponse({ ...hard, targetRir: 1 }, hard), null);
  assert.equal(validateNextSetCoachResponse({ ...hard, setType: "explosive" }, hard), null);
  assert.equal(validateNextSetCoachResponse({ ...hard, targetRir: null }, hard).targetRir, hard.targetRir);

  const feedback = { difficulty: 4, repQuality: "mixed", capacity: "less", preferredFocus: "recovery" };
  const logged = { ...set, feedback };
  const nextRequest = { exercise, targetRepRange: [4, 6], plannedSets: 3, currentSets: [logged], previousSets: [{ set: logged }], readiness, deterministic: hard };
  const sanitized = sanitizeNextSetCoachRequest(nextRequest);
  assert.deepEqual(sanitized.currentSets[0].feedback, feedback);
  assert.deepEqual(sanitized.previousSets[0].set.feedback, feedback);
  assert.match(sanitized.feedbackGuidance.join(" "), /does not replace/);
  const draftRequest = { profile, readiness, recentWorkouts: [{ date: readiness.date, exercises: [{ ...entry, sets: [logged] }] }], recentCardio: [], recentRecovery: [], recentMetrics: [], availableExerciseCatalog: exercises };
  assert.deepEqual(sanitizeCoachDraftRequest(draftRequest).recentWorkouts[0].exercises[0].sets[0].feedback, feedback);
  assert.equal(normalizeSetFeedback({ difficulty: 6 }), undefined);
  assert.equal(normalizeSetFeedback({ difficulty: "1" }), undefined);
  assert.equal(normalizeSetFeedback({ difficulty: 2, preferredFocus: "unsafe", repQuality: "invalid" }).preferredFocus, undefined);
  assert.equal(entry.trainingFocus, "strength", "Feedback never mutates the current focus");
  const prehab = { ...entry, trainingFocus: "prehab", intensityZone: "easy", targetRepRange: [15, 20], targetRir: 4, sets: [{ ...set, type: "prehab", reps: 18, feedback: { difficulty: 3 } }] };
  assert.equal(buildDeterministicNextSetSuggestion(exercise, prehab, readiness).setType, "prehab", "Rating prehab never turns the next set into performance work");
  console.log("Set feedback tests passed: fatigue, RIR-confirmed progression, load modes, AI context and hard safety limits.");
} finally {
  rmSync(build, { recursive: true, force: true });
}

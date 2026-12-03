#!/usr/bin/env node

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const build = mkdtempSync(join(tmpdir(), "ssk-load-tests-"));

try {
  const compiled = spawnSync(process.execPath, [
    join(root, "node_modules/typescript/bin/tsc"), "--ignoreConfig",
    "--target", "ES2022", "--module", "commonjs", "--moduleResolution", "node",
    "--ignoreDeprecations", "6.0", "--strict", "--skipLibCheck",
    "--outDir", build, "--rootDir", join(root, "src/features/training"),
    join(root, "src/features/training/loadPrescription.ts")
  ], { cwd: root, encoding: "utf8" });
  assert.equal(compiled.status, 0, compiled.stdout + compiled.stderr);
  const require = createRequire(import.meta.url);
  const { getExerciseHistorySamples, selectContextualLoadReference, getContextualLoadCeiling } = require(join(build, "loadPrescription.js"));
  const desired = { setType: "working", trainingFocus: "strength", intensityZone: "heavy", targetRepRange: [4, 6], targetRir: 2, loadMode: "load" };
  const exercise = { primaryMuscles: ["chest"], secondaryMuscles: ["triceps"] };
  const readiness = { pain: false, muscleSoreness: [], painAreas: [] };
  const sample = (set = {}, prescription = {}, completedAt = "2026-10-14T12:00:00Z") => ({
    workoutId: "history", exerciseId: "bench-press", sessionType: "upper strength", completedAt,
    set: { id: "logged", type: "working", reps: 20, weightKg: 40, rir: 3, pain: false, ...set },
    prescription: { trainingFocus: "hypertrophy", intensityZone: "easy", targetRepRange: [15, 20], loadMode: "load", ...prescription }
  });
  const ceiling = (reference, changes = {}) => getContextualLoadCeiling({ exercise, reference, readiness, trainingFocus: "strength", intensityZone: "heavy", targetRepRange: [4, 6], targetRir: 2, ...changes });

  const prehab = sample({ type: "prehab" }, { trainingFocus: "prehab" });
  const workout = { id: "history", completed: true, date: prehab.completedAt, sessionType: "upper strength", exercises: [{ exerciseId: "bench-press", ...prehab.prescription, sets: [prehab.set] }] };
  const history = getExerciseHistorySamples([workout], "bench-press");
  assert.equal(history.length, 1, "Completed prehab sets can supply fallback load history");
  const repeatedEntryHistory = getExerciseHistorySamples([{ ...workout, exercises: [...workout.exercises, { ...workout.exercises[0], sets: [{ ...prehab.set, id: "later-context", reps: 6, weightKg: 50 }] }] }], "bench-press");
  assert.equal(repeatedEntryHistory.length, 2, "Separate entries for the same movement keep all actual training contexts");
  const reference = selectContextualLoadReference(history, desired);
  assert.equal(reference.match, "fallback");
  const translated = ceiling(reference);
  assert.ok(translated.maxWeightKg > 40, "High-rep prehab translates to a heavier fewer-rep load");
  assert.ok(translated.maxWeightKg < 55, "High-rep extrapolation remains calibrated, not an unlimited Epley jump");
  assert.equal(history[0].set.weightKg, 40, "Translation never rewrites the logged load");
  assert.equal(history[0].set.type, "prehab", "Prehab is not relabeled as performance work");

  const working = sample({ id: "working", weightKg: 60, reps: 10 }, {}, "2026-10-13T12:00:00Z");
  assert.equal(selectContextualLoadReference([prehab, working], desired).sample.set.id, "working", "Useful performance work outranks newer prehab fallback");
  assert.equal(selectContextualLoadReference([working, prehab], { ...desired, setType: "prehab", trainingFocus: "prehab", intensityZone: "easy" }).sample.set.type, "prehab", "Prehab remains eligible for its own exact prescription");
  const exact = sample({ id: "exact", reps: 6, weightKg: 80 }, desired, "2026-10-12T12:00:00Z");
  assert.equal(selectContextualLoadReference([working, exact], desired).sample.set.id, "exact", "Exact strength history beats fallback");
  const newerExact = { ...exact, completedAt: "2026-10-15T12:00:00Z", set: { ...exact.set, id: "newer" } };
  assert.equal(selectContextualLoadReference([exact, newerExact], desired).sample.set.id, "newer", "Recency is respected within a tier even for unsorted input");

  const select = (set, prescription) => selectContextualLoadReference([sample(set, prescription)], desired);
  assert.ok(select({ reps: 8, rir: 4 }).estimatedOneRepMax > select({ reps: 8, rir: 0 }).estimatedOneRepMax, "Actual RIR informs capacity");
  assert.equal(select({ reps: 8, rir: undefined, rpe: 7 }).estimatedOneRepMax, select({ reps: 8, rir: 3 }).estimatedOneRepMax, "Actual RPE supplies missing RIR");
  assert.equal(select({ reps: 8, rir: 100 }).estimatedOneRepMax, select({ reps: 8, rir: 5 }).estimatedOneRepMax, "Large reserve values cannot inflate capacity without bound");
  assert.equal(select({ reps: 100 }).estimatedOneRepMax, select({ reps: 60 }).estimatedOneRepMax, "Extreme rep counts cannot inflate capacity without bound");
  assert.equal(select({ reps: 8, rir: undefined }).estimatedOneRepMax, select({ reps: 8, rir: 0 }).estimatedOneRepMax, "Unknown effort does not invent reserve");
  assert.equal(select({ reps: 8, rir: 2, rpe: 10 }).estimatedOneRepMax, select({ reps: 8, rir: 2 }).estimatedOneRepMax, "Explicit logged RIR takes precedence over RPE");

  const same = ceiling(reference, { targetRepRange: [15, 20], targetRir: 3 });
  assert.ok(Math.abs(same.maxWeightKg - 40) < 0.1, "Calibrated source and target formulas round-trip the same rep and effort target");
  const legacyReference = { ...reference, estimatedOneRepMax: 40 * (1 + 23 / 30) };
  assert.equal(ceiling(legacyReference, { targetRepRange: [15, 20], targetRir: 3 }).maxWeightKg, same.maxWeightKg, "Active-set untapered estimates use the same calibrated ceiling");
  assert.ok(ceiling(select({ reps: 6, weightKg: 100, rir: 2 }), { targetRepRange: [12, 15], targetRir: 3 }).maxWeightKg < 100, "Strength history translates downward for higher reps");
  assert.ok(ceiling(reference, { targetRir: 4 }).maxWeightKg < translated.maxWeightKg, "More target reserve lowers working load");
  for (const [intensityZone, cap] of [["heavy", 0.95], ["moderate", 0.82], ["easy", 0.72], ["recovery", 0.6]]) {
    assert.ok(ceiling(reference, { intensityZone }).maxWeightKg <= reference.estimatedOneRepMax * cap, `${intensityZone} ceiling is retained`);
  }
  const sore = ceiling(reference, { readiness: { ...readiness, muscleSoreness: [{ muscle: "chest", severity: "sore" }] } });
  assert.ok(sore.maxWeightKg < translated.maxWeightKg);
  assert.ok(sore.rirFloor >= 2, "Sore keeps two in reserve (2026-12-03)");
  const mild = ceiling(reference, { readiness: { ...readiness, muscleSoreness: [{ muscle: "chest", severity: "mild" }] } });
  assert.ok(mild.maxWeightKg < translated.maxWeightKg && mild.maxWeightKg > sore.maxWeightKg, "Mild soreness trims a little, less than sore");
  assert.equal(mild.rirFloor, 2, "Mild soreness adds no reserve floor");
  assert.ok(ceiling(reference, { targetRir: 0 }).maxWeightKg >= ceiling(reference, { targetRir: 1 }).maxWeightKg, "A set to failure may use more of the estimate");
  assert.ok(ceiling(reference, { readiness: { ...readiness, muscleSoreness: [{ muscle: "triceps", severity: "verySore" }] } }).maxWeightKg > 0, "Secondary-muscle soreness caps load without treating it as primary-muscle exclusion");
  for (const signals of [{ pain: true }, { painAreas: ["chest"] }, { muscleSoreness: [{ muscle: "chest", severity: "verySore" }] }]) {
    assert.equal(ceiling(reference, { readiness: { ...readiness, ...signals } }).maxWeightKg, undefined, "Pain and very sore strength work remain blocked");
  }
  for (const invalid of [{ pain: true }, { type: "warmup" }, { reps: 0 }, { reps: NaN }, { weightKg: Infinity }, { weightKg: -10 }]) {
    assert.equal(select(invalid), undefined, "Unsafe or invalid history is not used");
  }
  assert.equal(select({}, { loadMode: "perHand" }), undefined, "Total-load history does not cross an explicit per-hand mode boundary");
  const assistance = sample({ assistanceKg: 35, weightKg: 77 }, { loadMode: "assistance" });
  assert.equal(selectContextualLoadReference([assistance], desired), undefined, "Assistance history never becomes external-load history");
  const assistedReference = selectContextualLoadReference([assistance], { ...desired, loadMode: "assistance" });
  assert.equal(assistedReference.estimatedOneRepMax, undefined, "Assistance is not interpreted as lifted weight even if weightKg is also present");
  assert.equal(ceiling(assistedReference).maxWeightKg, undefined, "No external-load ceiling reverses assistance direction");
  const inferredAssistance = { ...assistance, prescription: { ...assistance.prescription, loadMode: undefined } };
  assert.equal(selectContextualLoadReference([inferredAssistance], desired), undefined, "Legacy assistance fields still establish the mode boundary");
  const perHand = sample({ weightKg: 40, perHandKg: 20 }, { loadMode: "perHand" });
  const perHandReference = selectContextualLoadReference([perHand], { ...desired, loadMode: "perHand" });
  assert.ok(ceiling(perHandReference).maxWeightKg > 40, "Compatible per-hand history translates using canonical total load, not twice that load");
  assert.ok(ceiling(perHandReference).maxWeightKg < 55);
  const { countsTowardPerformance } = require(join(build, "setSemantics.js"));
  assert.equal(countsTowardPerformance(prehab.set), false, "Prehab fallback does not change shared performance-set semantics");
  assert.equal(ceiling(undefined).reliable, false, "Missing history remains an uncalibrated first session");
  console.log("Load prescription tests passed: prehab fallback, calibrated rep/RIR translation, compatibility and safety ceilings.");
} finally {
  rmSync(build, { recursive: true, force: true });
}

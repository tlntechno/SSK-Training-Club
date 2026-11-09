#!/usr/bin/env node
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, mkdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const build = mkdtempSync(join(tmpdir(), "ssk-personal-exercise-"));
try {
  const compiled = spawnSync(process.execPath, [join(root, "node_modules/typescript/bin/tsc"), "--ignoreConfig", "--target", "ES2022", "--module", "commonjs", "--moduleResolution", "node", "--ignoreDeprecations", "6.0", "--strict", "--skipLibCheck", "--types", "node", "--outDir", build, join(root, "src/features/training/seed.ts"), join(root, "src/features/training/backupValidation.ts"), join(root, "src/features/training/planner.ts"), join(root, "src/features/training/serverSyncStore.ts")], { cwd: root, encoding: "utf8" });
  assert.equal(compiled.status, 0, compiled.stdout + compiled.stderr);
  const require = createRequire(import.meta.url);
  const { makePersonalExerciseDefinition } = require(join(build, "exerciseOverrides.js"));
  const { assertTrainingBackup } = require(join(build, "backupValidation.js"));
  const { createDemoData, exerciseById, mergeCustomExercises, getBaseExercise } = require(join(build, "seed.js"));
  const { supportsAssistanceLogging } = require(join(build, "planner.js"));
  const { normalizeTrainingBackup } = require(join(build, "adaptiveCoach.js"));
  const base = exerciseById.get("cable-lateral-raise");
  assert.ok(base);
  const original = structuredClone(base);
  const definition = { ...makePersonalExerciseDefinition(base), name: "Single-arm cable lateral raise", techniqueCues: ["One arm at a time"], loggingNotes: "12 reps per arm; record stack kg" };
  const backup = normalizeTrainingBackup(createDemoData());
  const history = JSON.stringify(backup.workouts);
  const preferences = JSON.stringify(backup.profile.exercisePreferences);
  for (const version of [1, 2, 3]) {
    assertTrainingBackup({ ...backup, version });
    assertTrainingBackup({ ...backup, version, personalExerciseDefinitions: [definition] });
  }
  for (const invalid of [null, {}, [definition, definition], [{ ...definition, id: "" }], [{ ...definition, name: " " }], [{ ...definition, riskLevel: "low" }], [{ ...definition, weightKg: 10 }], [{ ...definition, guidance: { setup: "x" } }], [{ ...definition, techniqueCues: [100] }], [{ ...definition, loggingNotes: "x".repeat(2001) }], [{ ...definition, guidance: { ...definition.guidance, sourceUrl: "javascript:alert(1)" } }]]) {
    assert.throws(() => assertTrainingBackup({ ...backup, personalExerciseDefinitions: invalid }));
  }
  mergeCustomExercises([], [definition]);
  const personal = exerciseById.get(base.id);
  assert.equal(personal.name, definition.name);
  assert.equal(personal.id, base.id);
  for (const key of ["riskLevel", "mainLift", "equipment", "primaryMuscles", "suggestedRepRange", "suggestedRestSeconds", "warnings"]) assert.deepEqual(personal[key], original[key]);
  assert.deepEqual(base, original, "Original seed object stays unchanged");
  assert.deepEqual(getBaseExercise(base.id), original);
  personal.techniqueCues.push("Independent personal array");
  assert.deepEqual(base, original);
  assert.equal(JSON.stringify(backup.workouts), history);
  assert.equal(JSON.stringify(backup.profile.exercisePreferences), preferences);

  const assisted = [...exerciseById.values()].find((exercise) => supportsAssistanceLogging(exercise));
  assert.ok(assisted);
  mergeCustomExercises([], [{ ...makePersonalExerciseDefinition(assisted), name: "My renamed movement" }]);
  assert.equal(supportsAssistanceLogging(exerciseById.get(assisted.id)), true, "Personal name cannot disable assistance logging");
  mergeCustomExercises();
  assert.deepEqual(exerciseById.get(base.id), original, "Reset/default merge removes personal name and cues");
  const { writeTrainingSyncRecord, readTrainingSyncRecord } = require(join(build, "serverSyncStore.js"));
  const { personalExerciseDefinitionsContent, PersonalExerciseSyncConflict } = require(join(build, "personalExerciseSync.js"));
  const syncDirectory = mkdtempSync(join(tmpdir(), "ssk-exercise-sync-"));
  const originalDirectory = process.cwd();
  const originalNetlify = process.env.NETLIFY;
  const originalContext = process.env.NETLIFY_BLOBS_CONTEXT;
  delete process.env.NETLIFY; delete process.env.NETLIFY_BLOBS_CONTEXT;
  try {
    process.chdir(syncDirectory);
    assert.throws(() => assertTrainingBackup({ ...backup, personalExerciseDefinitions: [definition], personalExerciseDefinitionsRevision: 42 }));
    assert.throws(() => assertTrainingBackup({ ...backup, personalExerciseDefinitionsRevision: "orphan-revision" }));
    assert.throws(() => assertTrainingBackup({ ...backup, personalExerciseDefinitions: [{ ...definition, id: "__personal_exercise_sync__" }] }));
    const legacy = await writeTrainingSyncRecord(backup);
    assert.equal(legacy.backup.personalExerciseDefinitions, undefined);
    const deviceA = await writeTrainingSyncRecord({ ...backup, personalExerciseDefinitions: [definition], personalExerciseDefinitionsRevision: null });
    assert.ok(deviceA.backup.personalExerciseDefinitionsRevision);
    const deviceB = structuredClone((await readTrainingSyncRecord()).backup);
    assert.deepEqual(deviceB.personalExerciseDefinitions, [definition], "Another device reads the same personal definition");
    const removed = await writeTrainingSyncRecord({ ...deviceA.backup, personalExerciseDefinitions: [] });
    assert.notEqual(removed.backup.personalExerciseDefinitionsRevision, deviceA.backup.personalExerciseDefinitionsRevision);
    await assert.rejects(() => writeTrainingSyncRecord(deviceB), PersonalExerciseSyncConflict, "An older device cannot resurrect a reset override");
    assert.deepEqual((await readTrainingSyncRecord()).backup, removed.backup, "Conflicting snapshot leaves the server copy unchanged");
    const oldPayload = await writeTrainingSyncRecord(backup);
    assert.deepEqual(oldPayload.backup.personalExerciseDefinitions, [], "Missing extension from an old client preserves the clear");
    assert.equal(oldPayload.backup.personalExerciseDefinitionsRevision, removed.backup.personalExerciseDefinitionsRevision);
    await assert.rejects(() => writeTrainingSyncRecord({ ...backup, personalExerciseDefinitions: [definition] }), PersonalExerciseSyncConflict, "A snapshot without a revision cannot overwrite a versioned clear");
    const reapplied = await writeTrainingSyncRecord({ ...oldPayload.backup, personalExerciseDefinitions: [definition] });
    const oldClient = await writeTrainingSyncRecord(backup);
    assert.deepEqual(oldClient.backup.personalExerciseDefinitions, [definition], "An old client also cannot discard an active override");
    assert.equal(oldClient.backup.personalExerciseDefinitionsRevision, reapplied.backup.personalExerciseDefinitionsRevision);
    const attempts = await Promise.allSettled(["Device A edit", "Device B edit"].map((name) => writeTrainingSyncRecord({ ...oldClient.backup, personalExerciseDefinitions: [{ ...definition, name }] })));
    assert.equal(attempts.filter((item) => item.status === "fulfilled").length, 1, "Concurrent edits from one revision have one winner");
    assert.equal(attempts.filter((item) => item.status === "rejected" && item.reason instanceof PersonalExerciseSyncConflict).length, 1);
    const beforeInvalid = (await readTrainingSyncRecord()).backup;
    await assert.rejects(() => writeTrainingSyncRecord({ ...beforeInvalid, personalExerciseDefinitions: [{ ...definition, riskLevel: "low" }] }));
    assert.deepEqual((await readTrainingSyncRecord()).backup, beforeInvalid, "Invalid extension never writes the server snapshot");
    assert.equal(JSON.stringify(beforeInvalid.workouts), history);
    assert.equal(JSON.stringify(beforeInvalid.profile.exercisePreferences), preferences);
    assert.equal(personalExerciseDefinitionsContent([definition]), personalExerciseDefinitionsContent([{ loggingNotes: definition.loggingNotes, techniqueCues: definition.techniqueCues, name: definition.name, id: definition.id, guidance: definition.guidance }]));
    const reset = await writeTrainingSyncRecord({ ...beforeInvalid, workouts: [], personalExerciseDefinitions: [] });
    assert.deepEqual(reset.backup.personalExerciseDefinitions, []);
    await assert.rejects(() => writeTrainingSyncRecord(beforeInvalid), PersonalExerciseSyncConflict, "Full reset remains cleared against the older snapshot");
    assert.deepEqual((await readTrainingSyncRecord()).backup.workouts, []);
    // Exercise the installed adapter contract with a fully synthetic Blobs implementation.
    // The temporary package exists only inside this disposable compilation directory.
    const mockPath = join(build, "node_modules", "@netlify", "blobs");
    mkdirSync(mockPath, { recursive: true });
    writeFileSync(join(mockPath, "index.js"), 'exports.getStore = (options) => { globalThis.__sskBlobOptions = options; return globalThis.__sskBlobStore; };');
    let blobRecord = null; let etag = 0; let rejectCas = false; let omitEtag = false; let writes = 0;
    globalThis.__sskBlobStore = {
      get: async (_key, options) => { assert.equal(options.consistency, "strong"); return blobRecord; },
      getWithMetadata: async (_key, options) => { assert.equal(options.consistency, "strong"); return blobRecord ? { data: structuredClone(blobRecord), etag: omitEtag ? undefined : String(etag) } : null; },
      setJSON: async (_key, value, conditions) => {
        if (blobRecord) assert.equal(conditions.onlyIfMatch, String(etag)); else assert.equal(conditions.onlyIfNew, true);
        if (rejectCas) return { modified: false };
        blobRecord = structuredClone(value); etag += 1; writes += 1; return { modified: true, etag: String(etag) };
      }
    };
    process.env.NETLIFY = "synthetic-test";
    const cloudFirst = await writeTrainingSyncRecord({ ...backup, personalExerciseDefinitions: [definition], personalExerciseDefinitionsRevision: null });
    assert.deepEqual(globalThis.__sskBlobOptions, { name: "training-companion-sync", consistency: "strong" });
    const cloudClear = await writeTrainingSyncRecord({ ...cloudFirst.backup, personalExerciseDefinitions: [] });
    await assert.rejects(() => writeTrainingSyncRecord(cloudFirst.backup), PersonalExerciseSyncConflict);
    assert.deepEqual(blobRecord.backup.personalExerciseDefinitions, []);
    rejectCas = true;
    await assert.rejects(() => writeTrainingSyncRecord({ ...cloudClear.backup, personalExerciseDefinitions: [definition] }), PersonalExerciseSyncConflict, "An ETag race fails without overwriting the winning server record");
    assert.deepEqual(blobRecord, cloudClear);
    rejectCas = false; omitEtag = true;
    await assert.rejects(() => writeTrainingSyncRecord(cloudClear.backup), /could not be versioned/);
    assert.equal(writes, 2, "Missing ETag never falls back to an unconditional write");
    delete globalThis.__sskBlobStore; delete globalThis.__sskBlobOptions;
  } finally {
    process.chdir(originalDirectory);
    if (originalNetlify === undefined) delete process.env.NETLIFY; else process.env.NETLIFY = originalNetlify;
    if (originalContext === undefined) delete process.env.NETLIFY_BLOBS_CONTEXT; else process.env.NETLIFY_BLOBS_CONTEXT = originalContext;
    rmSync(syncDirectory, { recursive: true, force: true });
  }
  console.log("Personal exercise domain checks passed: legacy/new backups, invalid allowlist/limits/duplicates, stable identity/history/preferences, seed isolation, reset, synced round-trip, legacy preservation, persistent clear, stale/concurrent rejection and invalid sync atomicity and stubbed strong-read/ETag CAS failures.");
} finally { rmSync(build, { recursive: true, force: true }); }

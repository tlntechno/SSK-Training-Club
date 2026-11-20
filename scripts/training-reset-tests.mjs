#!/usr/bin/env node
// Negative control-flow tests execute the actual TSX callbacks, without starting a browser.
// Timers, React render boundaries, transport and local cleanup are synthetic and controlled.
import fs from "node:fs";
import vm from "node:vm";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
const root = fileURLToPath(new URL("..", import.meta.url));
const require = createRequire(import.meta.url);
const ts = require(join(root, "node_modules/typescript"));
const file = join(root, "src/components/training/TrainingApp.tsx");
const source = fs.readFileSync(file, "utf8");
const ast = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
const functions = new Map(); let autoEffect;
function visit(node) {
  if (ts.isFunctionDeclaration(node) && ["syncContentHash", "persistMergedRecords", "readSyncEpoch", "writeSyncEpoch"].includes(node.name?.text)) functions.set(node.name.text, node.getText(ast));
  if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && ["pushTrainingBackup", "adoptServerBackup", "resetLocalData", "importBackup", "persistPersonalExerciseDefinition", "publishImportedTrainingData", "exportBackup", "SYNC_EPOCH_KEY"].includes(node.name.text)) functions.set(node.name.text, `const ${node.getText(ast)};`);
  if (ts.isCallExpression(node) && node.expression.getText(ast) === "useEffect" && node.arguments[0]?.getText(ast).includes("const syncHash = syncContentHash(data)")) autoEffect = node.arguments[0].getText(ast);
  ts.forEachChild(node, visit);
}
visit(ast); assert.equal(functions.size, 12); assert.ok(autoEffect);
const transpile = (text, module = ts.ModuleKind.None) => ts.transpileModule(text, { compilerOptions: { target: ts.ScriptTarget.ES2022, module } }).outputText;
const syncModule = { exports: {} };
vm.runInNewContext(transpile(fs.readFileSync(join(root, "src/features/training/personalExerciseSync.ts"), "utf8"), ts.ModuleKind.CommonJS), { module: syncModule, exports: syncModule.exports });
const { personalExerciseDefinitionsContent, reconcilePersonalExerciseSync } = syncModule.exports;
const mergeModule = { exports: {} };
vm.runInNewContext(transpile(fs.readFileSync(join(root, "src/features/training/syncMerge.ts"), "utf8"), ts.ModuleKind.CommonJS), { module: mergeModule, exports: mergeModule.exports });
const { mergeTrainingBackups } = mergeModule.exports;
const definition = { id: "cable-lateral-raise", name: "Synthetic personal raise", techniqueCues: [], loggingNotes: "12 per arm; stack kg" };
const fresh = () => ({ version: 3, profile: { id: "local-user", name: "" }, workouts: [], cardio: [], recovery: [], metrics: [], readiness: [], coachNotes: [], customExercises: [], coachProviderConfig: {}, gamification: {}, personalExerciseDefinitions: [], personalExerciseDefinitionsRevision: null });
const original = { ...fresh(), profile: { id: "local-user", name: "Synthetic" }, workouts: [{ id: "synthetic-history" }], personalExerciseDefinitions: [definition], personalExerciseDefinitionsRevision: "revision-1" };
const deferred = () => { let resolve; const promise = new Promise((done) => { resolve = done; }); return { promise, resolve }; };
const flush = async () => { for (let index = 0; index < 40; index += 1) await Promise.resolve(); };
const plain = (value) => JSON.parse(JSON.stringify(value));
function harness(options = {}) {
  const normal = deferred(); const cleanup = deferred(); const localWrite = deferred(); const firstLoad = deferred();
  let remote = { updatedAt: "initial", backup: structuredClone(original) }; let revision = 1;
  const timers = new Map(); const posts = []; const attempts = []; const metadata = []; const notices = [];
  let nextTimer = 0; let cleanupCalls = 0; let navigated = false; let imports = 0; let localData = structuredClone(original); let library = structuredClone(original); let lastExport; let loads = 0;
  const context = {
    structuredClone, console, personalExerciseDefinitionsContent, Blob, mergeTrainingBackups,
    get dataRef() { return { current: context.data }; },
    localStorage: (() => { const values = new Map(); return { getItem: (key) => values.get(key) ?? null, setItem: (key, value) => values.set(key, String(value)), removeItem: (key) => values.delete(key) }; })(),
    async saveWorkout() {}, async saveCardio() {}, async saveRecovery() {}, async saveBodyMetric() {}, async saveReadinessCheckIn() {}, async saveCoachNote() {}, async saveCustomExercise() {}, async saveProfile() {}, async saveCoachProviderConfig() {}, async saveGamification() {},
    URL: { createObjectURL(blob) { lastExport = blob; return "synthetic-blob"; }, revokeObjectURL() {} }, document: { createElement() { return { click() {} }; } },
    authState: { status: "authenticated" }, data: structuredClone(original), navigator: { onLine: true },
    syncReadyRef: { current: true }, lastSyncHashRef: { current: "" }, personalExerciseSyncRevisionRef: { current: "revision-1" },
    personalCommitRef: { current: 0 }, personalPublishedRef: { current: 0 }, importCommitRef: { current: 0 }, importPublishedRef: { current: 0 },
    syncResetInProgressRef: { current: false }, syncGenerationRef: { current: 0 }, syncWritesRef: { current: new Set() },
    window: { setTimeout(fn, ms) { const id = ++nextTimer; timers.set(id, { fn, ms }); return id; }, clearTimeout(id) { timers.delete(id); }, location: { replace() { navigated = true; } } },
    createFreshTrainingData: fresh, setNotice(message) { notices.push(message); }, setSyncState() {},
    async pushServerTrainingBackup(backup) {
      const reset = backup.workouts.length === 0 && backup.personalExerciseDefinitions.length === 0;
      attempts.push({ kind: reset ? "reset" : "normal", backup: structuredClone(backup) });
      if (!reset && options.blockNormal) await normal.promise;
      if (!reset && options.failNormal) throw new Error("Synthetic normal transport failure");
      if (reset && options.failReset) throw new Error("Synthetic reset conflict");
      const reconciled = reconcilePersonalExerciseSync(backup, remote.backup, () => `revision-${++revision}`);
      posts.push({ kind: reset ? "reset" : "normal", backup: structuredClone(backup) });
      remote = { updatedAt: String(revision), backup: structuredClone(reconciled) };
      return structuredClone(remote);
    },
    async importTrainingBackup(value) { imports += 1; if (options.blockImport) await localWrite.promise; localData = structuredClone(value); },
    async loadTrainingData() { loads += 1; if (options.blockFirstLoad && loads === 1) await firstLoad.promise; if (options.failLoad) throw new Error("Synthetic refresh failure"); return structuredClone(localData); },
    async savePersonalExerciseDefinition(value, id) { if (options.blockPersonalSave) await localWrite.promise; localData.personalExerciseDefinitions = [...localData.personalExerciseDefinitions.filter((item) => item.id !== id), ...(value ? [value] : [])]; },
    async savePersonalExerciseSyncRevision(value) { metadata.push(value); localData.personalExerciseDefinitionsRevision = value; },
    setData(value) { context.data = typeof value === "function" ? value(context.data) : value; },
    async clearTrainingRuntimeState() { cleanupCalls += 1; await cleanup.promise; },
    async deleteTrainingDatabase() { if (options.failDelete) throw new Error("Synthetic blocked database"); localData = fresh(); },
    async resetTrainingData() { if (options.failFallback) throw new Error("Synthetic disk failure"); localData = fresh(); return fresh(); },
    activateCustomExerciseLibrary(value) { library = structuredClone(value); }, setAiCoachResponse() {}, setAiCoachNotice() {}, setWorkoutAiResponse() {}, setWorkoutAiNotice() {}, setLibraryAiResponse() {}, setLibraryAiNotice() {}, activeRestTimer: null,
    setActiveRestTimer() {}, setNextSetSuggestions() {}, clearWorkoutFlow() {}, recommendTrainingBlock() { return "strength"; }, setActiveBlockId() {}, setDraftWorkout() {}, createPersonalizedDraftFromData() { return {}; }, trainingNow: new Date(), setActiveTab() {}
  };
  vm.createContext(context);
  vm.runInContext(transpile(`${[...functions.values()].join("\n")}\nglobalThis.reset = resetLocalData; globalThis.importBackup = importBackup; globalThis.savePersonal = persistPersonalExerciseDefinition; globalThis.exportBackup = exportBackup; globalThis.push = pushTrainingBackup; globalThis.hash = syncContentHash; globalThis.autoEffect = (data) => (${autoEffect})();`), context);
  context.lastSyncHashRef.current = context.hash(context.data);
  return { context, posts, attempts, metadata, notices, timers, get library() { return library; }, get lastExport() { return lastExport; }, releaseFirstLoad: firstLoad.resolve, get remote() { return remote; }, get cleanupCalls() { return cleanupCalls; }, get navigated() { return navigated; }, get imports() { return imports; }, get localData() { return localData; }, releaseLocalWrite: localWrite.resolve, releaseNormal: normal.resolve, releaseCleanup: cleanup.resolve,
    queueChangedSnapshot() { context.data = { ...context.data, personalExerciseDefinitions: [{ ...definition, name: "Pending normal edit" }] }; context.autoEffect(context.data); assert.equal(timers.size, 1); },
    fireTimers() { const queued = [...timers.values()]; timers.clear(); for (const timer of queued) { assert.equal(timer.ms, 1400); timer.fn(); } }
  };
}

// Approved oracle: once clear is acknowledged, delayed local cleanup cannot re-publish old data.
{
  const h = harness(); const reset = h.context.reset(); await flush();
  assert.deepEqual(h.remote.backup.personalExerciseDefinitions, []); assert.deepEqual(h.remote.backup.workouts, []);
  assert.deepEqual(plain(h.context.data.workouts), []); assert.deepEqual(plain(h.context.data.personalExerciseDefinitions), []);
  assert.equal(h.metadata.length, 0, "Reset never stamps retained durable data with the clear revision");
  h.context.autoEffect(h.context.data); h.fireTimers(); await flush();
  assert.equal(h.posts.length, 1, "No autosync during arbitrarily delayed cleanup, including >1400ms");
  h.releaseCleanup(); await reset; assert.equal(h.navigated, true);
}
// A timeout from the pre-reset render still captures OLD data; it must be fenced even without React cleanup.
{
  const h = harness(); h.queueChangedSnapshot(); const reset = h.context.reset(); await flush();
  h.fireTimers(); await flush(); assert.deepEqual(h.posts.map((post) => post.kind), ["reset"]);
  assert.deepEqual(h.remote.backup.workouts, []); h.releaseCleanup(); await reset;
}
// A request already on the wire completes BEFORE clear; its callbacks cannot stamp the old copy.
for (const failNormal of [false, true]) {
  const h = harness({ blockNormal: true, failNormal }); h.queueChangedSnapshot(); h.fireTimers();
  assert.equal(h.context.syncWritesRef.current.size, 1);
  const reset = h.context.reset(); await flush(); assert.equal(h.posts.length, 0, "Clear waits for the old in-flight request");
  h.releaseNormal(); await flush();
  assert.deepEqual(h.posts.map((post) => post.kind), failNormal ? ["reset"] : ["normal", "reset"]);
  assert.deepEqual(h.remote.backup.personalExerciseDefinitions, []); assert.deepEqual(h.remote.backup.workouts, []);
  assert.equal(h.metadata.length, 0); assert.equal(h.context.syncWritesRef.current.size, 0);
  h.releaseCleanup(); await reset;
}
// A rejected reset POST preserves local content and its safe revision relation, and permits later retry.
{
  const h = harness({ failReset: true }); await h.context.reset();
  assert.deepEqual(plain(h.context.data), original); assert.deepEqual(h.remote.backup, original);
  assert.equal(h.cleanupCalls, 0); assert.equal(h.navigated, false);
  assert.equal(h.context.syncResetInProgressRef.current, false); assert.equal(h.context.syncReadyRef.current, true);
  assert.equal(h.context.personalExerciseSyncRevisionRef.current, "revision-1");
  assert.ok(h.notices.at(-1).includes("any completed saves have been kept"));
}
// If both cleanup paths fail after the server clear, the reset barrier remains until reload.
{
  const h = harness({ failDelete: true, failFallback: true }); h.releaseCleanup(); await h.context.reset();
  assert.deepEqual(h.remote.backup.workouts, []); assert.deepEqual(plain(h.context.data.workouts), []);
  assert.equal(h.context.syncResetInProgressRef.current, true); assert.equal(h.context.syncReadyRef.current, false);
  h.context.autoEffect(h.context.data); h.fireTimers(); await flush(); assert.equal(h.posts.length, 1);
  assert.ok(h.notices.at(-1).includes("changes will stay unsynced"));
}
// A successful local fallback resumes only the empty acknowledged copy; an obsolete timeout stays fenced afterwards.
{
  const h = harness({ failDelete: true }); h.queueChangedSnapshot(); h.releaseCleanup(); await h.context.reset();
  assert.equal(h.context.syncResetInProgressRef.current, false); assert.equal(h.context.syncReadyRef.current, true);
  assert.deepEqual(plain(h.context.data.workouts), []); assert.deepEqual(plain(h.context.data.personalExerciseDefinitions), []);
  assert.equal(h.context.data.personalExerciseDefinitionsRevision, h.remote.backup.personalExerciseDefinitionsRevision);
  h.fireTimers(); h.context.autoEffect(h.context.data); h.fireTimers(); await flush(); assert.equal(h.posts.length, 1);
}
// A failed reset also fences a captured timer after reopening normal sync.
{
  const h = harness({ failReset: true }); h.queueChangedSnapshot(); const before = plain(h.context.data);
  await h.context.reset(); h.fireTimers(); await flush();
  assert.deepEqual(plain(h.context.data), before); assert.equal(h.posts.length, 0);
  await h.context.push(h.context.data); assert.equal(h.posts.length, 1, "A later explicit normal request is permitted");
}
// If an older normal request committed while reset waited, a failed clear retains its real acknowledgement only.
{
  const h = harness({ blockNormal: true, failReset: true }); h.queueChangedSnapshot(); h.fireTimers();
  const before = plain(h.context.data); const reset = h.context.reset(); await flush(); h.releaseNormal(); await reset;
  assert.deepEqual(plain(h.context.data.workouts), before.workouts);
  assert.deepEqual(plain(h.context.data.personalExerciseDefinitions), before.personalExerciseDefinitions);
  assert.equal(h.context.data.personalExerciseDefinitionsRevision, h.remote.backup.personalExerciseDefinitionsRevision);
  assert.equal(h.context.syncResetInProgressRef.current, false); assert.equal(h.cleanupCalls, 0);
}
// File reading may finish after a successful fallback has reopened sync. The old generation must not import.
{
  const h = harness({ failDelete: true }); const fileRead = deferred();
  const importing = h.context.importBackup({ size: 100, text: () => fileRead.promise });
  h.releaseCleanup(); await h.context.reset(); fileRead.resolve(JSON.stringify(original)); await importing;
  assert.equal(h.imports, 0); assert.deepEqual(h.localData.workouts, []); assert.deepEqual(h.remote.backup.workouts, []);
}
// An import or personal save already writing local storage settles before clear, without publishing an obsolete render.
for (const personal of [false, true]) {
  const h = harness(personal ? { blockPersonalSave: true } : { blockImport: true });
  const writing = personal ? h.context.savePersonal(definition.id, { ...definition, name: "Pending saved name" }) : h.context.importBackup({ size: 100, text: async () => JSON.stringify(original) });
  await flush(); assert.equal(h.context.syncWritesRef.current.size, 1);
  const reset = h.context.reset(); await flush(); assert.equal(h.posts.length, 0);
  h.releaseLocalWrite(); await writing; await flush(); h.releaseCleanup(); await reset;
  assert.deepEqual(h.localData.personalExerciseDefinitions, []); assert.deepEqual(h.remote.backup.personalExerciseDefinitions, []);
  assert.deepEqual(plain(h.context.data.personalExerciseDefinitions), []);
}
// Approved P2 oracle: a committed local write stays authoritative if the later server reset is rejected.
for (const personal of [false, true]) {
  const h = harness(personal ? { blockPersonalSave: true, failReset: true } : { blockImport: true, failReset: true });
  const imported = { ...structuredClone(original), profile: { id: "local-user", name: "Imported profile" }, workouts: [{ id: "imported-history" }], personalExerciseDefinitions: [{ ...definition, name: "Committed imported name" }], personalExerciseDefinitionsRevision: "import-revision" };
  const writing = personal ? h.context.savePersonal(definition.id, { ...definition, name: "Committed personal name" }) : h.context.importBackup({ size: 100, text: async () => JSON.stringify(imported) });
  await flush(); const reset = h.context.reset(); await flush(); h.releaseLocalWrite(); await writing; await reset;
  const expectedName = personal ? "Committed personal name" : "Committed imported name";
  assert.equal(h.context.data.personalExerciseDefinitions[0].name, expectedName);
  assert.equal(h.localData.personalExerciseDefinitions[0].name, expectedName);
  assert.equal(h.library.personalExerciseDefinitions[0].name, expectedName);
  assert.equal(h.context.syncResetInProgressRef.current, false);
  if (!personal) {
    assert.deepEqual(plain(h.context.data.workouts), imported.workouts);
    assert.equal(h.context.personalExerciseSyncRevisionRef.current, "import-revision", "Recovery preserves the imported copy's revision rather than granting an unrelated acknowledgement");
  }
  h.context.exportBackup(); const exported = JSON.parse(await h.lastExport.text());
  assert.equal(exported.personalExerciseDefinitions[0].name, expectedName);
  assert.deepEqual(exported.workouts, personal ? original.workouts : imported.workouts);
  h.context.autoEffect(h.context.data); h.fireTimers(); await flush();
  const later = h.attempts.filter((attempt) => attempt.kind === "normal").at(-1);
  assert.equal(later.backup.personalExerciseDefinitions[0].name, expectedName, "Later autosync attempts the committed data, never the old definition");
  if (!personal) assert.deepEqual(later.backup.workouts, imported.workouts);
  await h.context.savePersonal(definition.id, { ...h.context.data.personalExerciseDefinitions[0], loggingNotes: "Later note" });
  assert.equal(h.localData.personalExerciseDefinitions[0].name, expectedName, "A later edit keeps the recovered personal name");
}
// The import may already be durable when reset starts, while its UI reload is still pending.
{
  const h = harness({ blockFirstLoad: true, failReset: true });
  const imported = { ...structuredClone(original), workouts: [{ id: "already-imported-history" }] };
  const importing = h.context.importBackup({ size: 100, text: async () => JSON.stringify(imported) });
  await flush(); assert.equal(h.context.importCommitRef.current, 1); assert.equal(h.context.importPublishedRef.current, 0);
  await h.context.reset(); assert.deepEqual(plain(h.context.data.workouts), imported.workouts);
  h.releaseFirstLoad(); await importing; assert.deepEqual(plain(h.context.data.workouts), imported.workouts);
}
// If recovery cannot refresh a committed write, keep the barrier and block stale editing/export instead of reopening it.
{
  const h = harness({ blockPersonalSave: true, failReset: true, failLoad: true });
  const saving = h.context.savePersonal(definition.id, { ...definition, name: "Durable but not refreshed" });
  await flush(); const reset = h.context.reset(); await flush(); h.releaseLocalWrite(); await saving; await reset;
  assert.equal(h.localData.personalExerciseDefinitions[0].name, "Durable but not refreshed");
  assert.equal(h.context.syncResetInProgressRef.current, true); assert.equal(h.context.syncReadyRef.current, false);
  h.context.exportBackup(); assert.equal(h.lastExport, undefined);
  await assert.rejects(() => h.context.savePersonal(definition.id, definition), /reset is in progress/);
  assert.ok(h.notices.some((notice) => notice.includes("Reload before editing, syncing or exporting")));
}
console.log("Training reset control-flow checks passed: delayed cleanup, captured old timer, successful/failed in-flight writes, rejected reset, failed cleanup barrier and safe fallback, delayed import and pending personal save, rejected-reset commit recovery, current export/autosync, late import publication and blocked failed refresh without resurrection.");

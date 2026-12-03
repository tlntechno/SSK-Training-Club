#!/usr/bin/env node
// Focused regressions for the 2026-11-16 PWA fixes (R1-R7). No browser, no network, no AI provider calls:
// pure domain/UI-state modules plus server-rendered component markup (react-dom/server).
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import Module, { createRequire } from "node:module";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
// Build inside node_modules/.cache so compiled components resolve react/lucide-react from this project.
mkdirSync(join(root, "node_modules/.cache"), { recursive: true });
const build = mkdtempSync(join(root, "node_modules/.cache/ssk-pwa-fixes-"));
const src = (path) => join(root, "src", path);
let failures = 0;
const results = [];
const pendingAsync = [];
const testAsync = (name, fn) => pendingAsync.push(async () => {
  try { await fn(); results.push(`ok   ${name}`); }
  catch (error) { failures += 1; results.push(`FAIL ${name}\n     ${error?.stack?.split("\n").slice(0, 3).join("\n     ")}`); }
});
const test = (name, fn) => {
  try { fn(); results.push(`ok   ${name}`); }
  catch (error) { failures += 1; results.push(`FAIL ${name}\n     ${error?.stack?.split("\n").slice(0, 3).join("\n     ")}`); }
};

try {
  // Components import their stylesheets; type them as modules and load them as empty modules.
  writeFileSync(join(build, "css.d.ts"), 'declare module "*.css";\n');
  writeFileSync(join(build, "empty-style.js"), "module.exports = {};\n");
  writeFileSync(join(build, "tsconfig.json"), JSON.stringify({
    compilerOptions: {
      target: "ES2022", module: "commonjs", moduleResolution: "node", jsx: "react-jsx", strict: true, skipLibCheck: true,
      esModuleInterop: true, ignoreDeprecations: "6.0", rootDir: src(""), outDir: join(build, "out"), types: ["node"],
      baseUrl: root, paths: { "@/*": ["src/*"] }, typeRoots: [join(root, "node_modules/@types")]
    },
    files: [
      "components/training/checkInDraft.ts", "components/training/autoNextSet.ts", "components/training/suggestionCalibration.ts", "components/training/restFloatPlacement.ts",
      "components/training/workoutDraftFlow.ts", "components/training/nextSetDispatch.ts", "components/training/keyboardInset.ts", "components/training/WorkoutNextActions.tsx", "components/training/NextSetSuggestionPanel.tsx", "components/training/WorkoutCheckIn.tsx",
      "features/training/planner.ts", "features/training/exerciseOverrides.ts", "features/training/backupValidation.ts",
      "features/training/aiCoach.ts", "features/training/workoutIntegrity.ts", "features/training/adaptiveCoach.ts", "features/training/personalExerciseSync.ts"
    ].map(src).concat(join(build, "css.d.ts"))
  }));
  const compiled = spawnSync(process.execPath, [join(root, "node_modules/typescript/bin/tsc"), "-p", join(build, "tsconfig.json")], { cwd: root, encoding: "utf8" });
  assert.equal(compiled.status, 0, compiled.stdout + compiled.stderr);

  // Resolve the app's "@/..." alias to the compiled output; everything else comes from node_modules.
  const out = join(build, "out");
  const originalResolve = Module._resolveFilename;
  Module._resolveFilename = function resolve(request, ...rest) {
    if (request.endsWith(".css")) return join(build, "empty-style.js");
    return originalResolve.call(this, request.startsWith("@/") ? join(out, request.slice(2)) : request, ...rest);
  };
  const require = createRequire(join(root, "package.json"));
  const load = (path) => require(join(out, path));

  const { readinessRemountKey, readCheckInDraft, writeCheckInDraft, clearCheckInDraft, CHECK_IN_DRAFT_STORAGE_KEY } = load("components/training/checkInDraft.js");
  const { createAutoNextSetScheduler, AUTO_NEXT_SET_DELAY_MS } = load("components/training/autoNextSet.js");
  const { resolveOpenSetId, shouldAutoDraftFirstSet, autoDraftKey, applyLoadSetupToDraftSets, resolveSetLoadBasis } = load("components/training/workoutDraftFlow.js");
  const { getTodaysReadiness } = load("features/training/adaptiveCoach.js");
  const { buildDeterministicNextSetSuggestion, resolveEntryLoadMode, supportsAssistanceLogging, supportsPerHandLogging, logsPerSide } = load("features/training/planner.js");
  const { isPersonalExerciseDefinition, applyPersonalExerciseDefinition, makePersonalExerciseDefinition } = load("features/training/exerciseOverrides.js");
  const { assertTrainingBackup } = load("features/training/backupValidation.js");
  const { sanitizeNextSetCoachRequest } = load("features/training/aiCoach.js");
  const { validLoggedSet, completedWorkoutEntries, replaceWorkoutExercise } = load("features/training/workoutIntegrity.js");
  const { exercises, createDemoData } = load("features/training/seed.js");
  const { normalizeTrainingBackup } = load("features/training/adaptiveCoach.js");
  const { formatSetSummary } = load("components/training/workoutUiUtils.js");
  const React = require("react");
  const { renderToStaticMarkup } = require("react-dom/server");

  const memoryStorage = () => {
    const values = new Map();
    return { getItem: (key) => values.get(key) ?? null, setItem: (key, value) => values.set(key, String(value)), removeItem: (key) => values.delete(key), values };
  };
  const byName = (name) => { const found = exercises.find((item) => item.name === name); assert.ok(found, name); return found; };

  // ---------------- R1 check-in stays open ----------------
  test("R1: dashboard remount key is stable across 30 s wall-clock and visibility refreshes without a saved check-in (>20 s open)", () => {
    const start = new Date("2026-11-16T12:52:00");
    const keys = [0, 15, 25, 30, 60, 90].map((seconds) => readinessRemountKey(getTodaysReadiness([], new Date(start.getTime() + seconds * 1000))));
    assert.equal(new Set(keys).size, 1, `key changed while the check-in was open: ${keys.join(", ")}`);
    // The previous key also contained the default check-in's date (= now), so every refresh remounted the dashboard.
    const oldKey = (readiness) => `${readiness.id}-${readiness.date}`;
    assert.notEqual(oldKey(getTodaysReadiness([], start)), oldKey(getTodaysReadiness([], new Date(start.getTime() + 30000))), "repro: old key changes after 30 s");
  });
  test("R1: saving a check-in or a new day still produces a new key", () => {
    const now = new Date("2026-11-16T12:52:00");
    const saved = { ...getTodaysReadiness([], now), id: "readiness-saved-1", date: now.toISOString(), sleepQuality: 5 };
    assert.notEqual(readinessRemountKey(getTodaysReadiness([saved], now)), readinessRemountKey(getTodaysReadiness([], now)));
    assert.notEqual(readinessRemountKey(getTodaysReadiness([], new Date("2026-11-17T08:00:00"))), readinessRemountKey(getTodaysReadiness([], now)));
  });
  test("R1: unsaved check-in input survives a reload for the same day, is dropped on another day, cleared explicitly", () => {
    const storage = memoryStorage();
    const value = { ...getTodaysReadiness([], new Date("2026-11-16T12:52:00")), sleepQuality: 5, note: "knee ok" };
    writeCheckInDraft({ dayKey: "2026-11-16", step: 2, value }, storage);
    assert.deepEqual(readCheckInDraft("2026-11-16", storage), { dayKey: "2026-11-16", step: 2, value });
    assert.equal(readCheckInDraft("2026-11-17", storage), null);
    assert.equal(storage.values.has(CHECK_IN_DRAFT_STORAGE_KEY), false, "stale draft removed");
    writeCheckInDraft({ dayKey: "2026-11-16", step: 9, value }, storage);
    assert.equal(readCheckInDraft("2026-11-16", storage).step, 0, "invalid step is clamped");
    clearCheckInDraft(storage);
    assert.equal(readCheckInDraft("2026-11-16", storage), null);
    storage.setItem(CHECK_IN_DRAFT_STORAGE_KEY, "{not json");
    assert.equal(readCheckInDraft("2026-11-16", storage), null);
  });
  test("R1: WorkoutCheckIn restores the unsaved draft (values and step) when it mounts again", () => {
    const { WorkoutCheckIn } = load("components/training/WorkoutCheckIn.js");
    const storage = memoryStorage();
    const initial = getTodaysReadiness([], new Date("2026-11-16T12:52:00"));
    writeCheckInDraft({ dayKey: "2026-11-16", step: 1, value: { ...initial, note: "Draft note kept", timeAvailableMin: 45 } }, storage);
    globalThis.window = { localStorage: storage };
    try {
      const html = renderToStaticMarkup(React.createElement(WorkoutCheckIn, { initial, dayKey: "2026-11-16", aiEnabled: false, onClose() {}, onSave() {} }));
      assert.match(html, /Draft note kept/);
      assert.match(html, /value="45"/);
      assert.match(html, /<small>2 \/ 4<\/small>/);
    } finally { delete globalThis.window; }
  });

  // ---------------- R3 Set 1 ready on a new exercise ----------------
  const draftSet = (id, extra = {}) => ({ id, type: "working", reps: 8, weightKg: 50, rir: 2, rpe: 8, pain: false, ...extra });
  const savedSet = (id, extra = {}) => draftSet(id, { completedAt: "2026-11-16T12:40:00.000Z", ...extra });
  test("R3: a ghost open-set id (set gone) neither blocks Set 1 drafting nor counts as an open set", () => {
    const entry = { id: "e-dip", exerciseId: "russian-dip", sets: [] };
    assert.equal(resolveOpenSetId(entry, "set-from-previous-exercise"), null);
    assert.equal(shouldAutoDraftFirstSet({ phase: "exercise", openSetId: resolveOpenSetId(entry, "set-from-previous-exercise"), entry, attempted: new Set() }), true);
  });
  test("R3: swapping an exercise drops its unsaved draft; the replacement gets a fresh Set 1 (no AI needed)", () => {
    const workout = { id: "w", date: "2026-11-16", sessionType: "full body", completed: false, exercises: [{ id: "e1", exerciseId: "triceps-pushdown", plannedSets: 3, targetRepRange: [8, 12], sets: [savedSet("s1"), draftSet("d1")] }] };
    const replaced = replaceWorkoutExercise(workout, "e1", { id: "x", exerciseId: "russian-dip", plannedSets: 2, targetRepRange: [3, 8], sets: [] }, "kept");
    const entry = replaced.exercises.find((item) => item.id === "e1");
    const openSetId = resolveOpenSetId(entry, "d1");
    assert.equal(openSetId, null);
    assert.equal(shouldAutoDraftFirstSet({ phase: "exercise", openSetId, entry, attempted: new Set([autoDraftKey({ id: "e1", exerciseId: "triceps-pushdown" })]) }), true);
  });
  test("R3: no duplicate drafts on rerender, switching back, or reload", () => {
    const attempted = new Set();
    const empty = { id: "e2", exerciseId: "russian-dip", sets: [] };
    assert.equal(shouldAutoDraftFirstSet({ phase: "exercise", openSetId: null, entry: empty, attempted }), true);
    attempted.add(autoDraftKey(empty));
    assert.equal(shouldAutoDraftFirstSet({ phase: "exercise", openSetId: null, entry: empty, attempted }), false, "rerender before state lands");
    const withDraft = { ...empty, sets: [draftSet("d2")] };
    assert.equal(shouldAutoDraftFirstSet({ phase: "exercise", openSetId: null, entry: withDraft, attempted: new Set() }), false, "reload/back: persisted draft prevents a second");
    assert.equal(resolveOpenSetId(withDraft, "d2"), "d2");
    assert.equal(shouldAutoDraftFirstSet({ phase: "warmup", openSetId: null, entry: empty, attempted: new Set() }), false);
  });
  test("R3: a draft is not a logged set (no stats, no completed work, no auto suggestion)", () => {
    const set = draftSet("d3");
    assert.equal(validLoggedSet(set), false);
    assert.deepEqual(completedWorkoutEntries({ exercises: [{ id: "e", exerciseId: "x", sets: [set] }] }), []);
  });

  // ---------------- R4 debounced auto suggestion ----------------
  const fakeTimers = () => {
    let now = 0; let nextId = 1; const queue = new Map();
    return {
      setTimeout: (callback, ms) => { const id = nextId++; queue.set(id, { at: now + ms, callback }); return id; },
      clearTimeout: (id) => { queue.delete(id); },
      advance(ms) {
        const target = now + ms;
        for (;;) {
          const due = [...queue.entries()].filter(([, t]) => t.at <= target).sort((a, b) => a[1].at - b[1].at)[0];
          if (!due) break;
          queue.delete(due[0]); now = due[1].at; due[1].callback();
        }
        now = target;
      },
      pending: () => queue.size
    };
  };
  const ratedWorkout = (feedback, extra = {}) => ({
    id: "w1", completed: false,
    exercises: [
      { id: "chest", exerciseId: "machine-chest-press", sets: [savedSet("c1", { feedback })], ...extra.chest },
      { id: "dip", exerciseId: "russian-dip", sets: [savedSet("d1", { feedback: { difficulty: 4 } })] }
    ]
  });
  const harness = (initialWorkout) => {
    const timers = fakeTimers();
    const live = { workout: initialWorkout, activeEntryId: "chest", suggestions: new Set() };
    const requests = [];
    const scheduler = createAutoNextSetScheduler({
      timers,
      getLive: () => ({ workout: live.workout, activeEntryId: live.activeEntryId, hasSuggestion: (id) => live.suggestions.has(id) }),
      request: (entry) => { requests.push(entry); live.suggestions.add(entry.id); }
    });
    return { timers, live, requests, scheduler };
  };
  const target = { workoutId: "w1", entryId: "chest", setId: "c1" };

  test("R4: rating triggers exactly one suggestion after the documented 1200 ms delay, using the latest saved rating", () => {
    assert.equal(AUTO_NEXT_SET_DELAY_MS, 1200);
    const h = harness(ratedWorkout({ difficulty: 1 }));
    h.scheduler.schedule(target);
    h.timers.advance(800);
    h.live.workout = ratedWorkout({ difficulty: 3 }); // user changes the rating before the delay ends
    h.scheduler.schedule(target);
    h.timers.advance(1199);
    assert.equal(h.requests.length, 0, "debounced: nothing before 1200 ms after the last change");
    h.timers.advance(1);
    assert.equal(h.requests.length, 1);
    assert.equal(h.requests[0].id, "chest");
    assert.deepEqual(h.requests[0].sets[0].feedback, { difficulty: 3 }, "live context at fire time, not the first tap");
    h.timers.advance(10000);
    assert.equal(h.requests.length, 1, "idempotent: no second request for the same rating");
  });
  test("R4: switching exercise or workout cancels; the other exercise's rating is never used", () => {
    const h = harness(ratedWorkout({ difficulty: 1 }));
    h.scheduler.schedule(target);
    h.live.activeEntryId = "dip";
    h.timers.advance(2000);
    assert.equal(h.requests.length, 0);
    const h2 = harness(ratedWorkout({ difficulty: 1 }));
    h2.scheduler.schedule(target);
    h2.live.workout = { ...ratedWorkout({ difficulty: 1 }), id: "w2" };
    h2.timers.advance(2000);
    assert.equal(h2.requests.length, 0);
    const h3 = harness(ratedWorkout({ difficulty: 1 }));
    h3.scheduler.schedule(target);
    h3.scheduler.cancel(); // unmount / explicit exercise change
    h3.timers.advance(2000);
    assert.equal(h3.requests.length, 0);
    assert.equal(h3.timers.pending(), 0);
  });
  test("R4: deleted, un-saved, cleared or superseded sets do not trigger", () => {
    for (const mutate of [
      (w) => ({ ...w, exercises: w.exercises.map((e) => e.id === "chest" ? { ...e, sets: [] } : e) }),
      (w) => ({ ...w, exercises: w.exercises.map((e) => e.id === "chest" ? { ...e, sets: [{ ...e.sets[0], completedAt: undefined }] } : e) }),
      (w) => ({ ...w, exercises: w.exercises.map((e) => e.id === "chest" ? { ...e, sets: [{ ...e.sets[0], feedback: undefined }] } : e) }),
      (w) => ({ ...w, exercises: w.exercises.map((e) => e.id === "chest" ? { ...e, sets: [...e.sets, savedSet("c2")] } : e) })
    ]) {
      const h = harness(ratedWorkout({ difficulty: 2 }));
      h.scheduler.schedule(target);
      h.live.workout = mutate(h.live.workout);
      h.timers.advance(1200);
      assert.equal(h.requests.length, 0);
    }
  });
  test("R4: a manual suggestion during the delay wins; no second reserved call", () => {
    const h = harness(ratedWorkout({ difficulty: 2 }));
    h.scheduler.schedule(target);
    h.live.suggestions.add("chest"); // manual "Suggest next set" created a suggestion/request
    h.timers.advance(1200);
    assert.equal(h.requests.length, 0);
  });
  test("R4/image 8: 'easy' + matching RIR gives at most one small step and keeps target RIR floors (documented, unchanged)", () => {
    const press = byName("Machine chest press");
    const entry = { id: "chest", exerciseId: press.id, targetRepRange: [8, 12], plannedSets: 3, trainingFocus: "hypertrophy", intensityZone: "moderate", targetRir: 2, targetRpe: 8, recommendedWeightKg: 50, sets: [savedSet("c1", { weightKg: 50, reps: 8, rir: 4, rpe: 6, feedback: { difficulty: 1 } })] };
    const readiness = { id: "r", date: "2026-11-16T10:00:00Z", pain: false, sleepQuality: 4, energy: 4, soreness: 2, motivation: 4, stress: 2 };
    const next = buildDeterministicNextSetSuggestion(press, entry, readiness);
    // Hypertrophy + Easy: a moderate jump (user decision 2026-11-17); the readiness load ceiling still caps it.
    assert.ok(next.recommendedWeightKg > 50 && next.recommendedWeightKg <= 55, `got ${next.recommendedWeightKg}`);
    assert.ok(next.targetReps >= 8 && next.targetReps <= 12);
    assert.ok(next.targetRir >= 2, "target RIR never drops below the planned floor");
    const ill = buildDeterministicNextSetSuggestion(press, entry, { ...readiness, illnessLevel: 2 });
    assert.equal(ill.stopTraining, true, "illness protection unchanged");
  });

  test("R4 (Grok): an easy rating keeps today's soreness floor explanation; no extra 'next time' hint in the panel", () => {
    const press = byName("Machine chest press");
    const entry = { id: "chest", exerciseId: press.id, targetRepRange: [8, 12], plannedSets: 3, trainingFocus: "hypertrophy", intensityZone: "moderate", targetRir: 2, targetRpe: 8, recommendedWeightKg: 50, sets: [savedSet("c1", { weightKg: 50, reps: 10, rir: 4, rpe: 6, feedback: { difficulty: 1 } })] };
    const sore = { id: "r", date: "2026-11-16T10:00:00Z", pain: false, sleepQuality: 4, energy: 4, soreness: 3, motivation: 4, stress: 2, muscleSoreness: press.primaryMuscles.map((muscle) => ({ muscle, severity: "sore" })) };
    const next = buildDeterministicNextSetSuggestion(press, entry, sore);
    assert.equal(next.stopTraining, false, "sore (not pain) still allows a set");
    // 2026-12-03: "sore" keeps two in reserve and trims the load (was three).
    assert.ok(next.targetRir >= 2, `soreness floor kept: ${next.targetRir}`);
    assert.match(next.reason, /Sore muscles cap today's load/, `protective reason kept: ${next.reason}`);
    assert.match(next.reason, /easy|Hold the load/, "and one feedback-aware explanation");
    const pained = buildDeterministicNextSetSuggestion(press, { ...entry, sets: [savedSet("c1", { weightKg: 50, reps: 10, rir: 4, pain: true, feedback: { difficulty: 1 } })] }, { ...sore, muscleSoreness: [] });
    assert.ok((pained.recommendedWeightKg ?? 0) < 50 || pained.stopTraining, "pain guard unchanged");
    const { NextSetSuggestionPanel: Panel } = load("components/training/NextSetSuggestionPanel.js");
    const html = renderToStaticMarkup(React.createElement(Panel, { entry, state: { contextKey: "k", setId: "c1", busy: false, response: { ...next, source: "rules" } }, fallbackProgression: "Progress next time: add the smallest jump or 1-2 reps.", onApply() {} }));
    assert.match(html, /Sore muscles cap today&#x27;s load|Sore muscles cap today.s load/, "panel renders the suggestion");
    assert.doesNotMatch(html, /Progress next time/);
  });

  // ---------------- R5 Add set after the planned sets ----------------
  const { WorkoutNextActions } = load("components/training/WorkoutNextActions.js");
  const press = byName("Machine chest press");
  const actions = (props) => renderToStaticMarkup(React.createElement(WorkoutNextActions, {
    workout: { id: "w", exercises: [] }, allWorkDone: false, onStartSet() {}, onAddExtraSet() {}, onDuplicate() {}, onRestLast() {},
    onStartNextSuperset() {}, onStartNextRound() {}, onMoveNext() {}, onSkip() {}, onSuggestNext() {}, onApplyNext() {}, onPostSession() {}, ...props
  }));
  const pressEntry = (sets) => ({ id: "chest", exerciseId: press.id, plannedSets: 2, targetRepRange: [8, 12], sets });
  test("R5: after the planned sets an explicit 'Add set' sits next to 'Next exercise'", () => {
    const entry = pressEntry([savedSet("a"), savedSet("b")]);
    const html = actions({ workout: { id: "w", exercises: [entry] }, entry, nextVisibleEntry: { id: "dip", exerciseId: "russian-dip", sets: [] } });
    assert.match(html, /data-testid="next-exercise-prompt"/);
    assert.match(html, /data-testid="add-extra-set-machine-chest-press"[^>]*>.*Add set/);
    assert.doesNotMatch(html, /add-extra-set-machine-chest-press"[^>]*disabled/);
  });
  test("R5: the last exercise offers 'Add set' beside the post-session check", () => {
    const entry = pressEntry([savedSet("a"), savedSet("b")]);
    const html = actions({ workout: { id: "w", exercises: [entry] }, entry, allWorkDone: true });
    assert.match(html, /Post-session check/);
    assert.match(html, /Add set/);
  });
  test("R5: not offered before the planned sets are done, while a set is open, or for cardio", () => {
    const partial = pressEntry([savedSet("a")]);
    assert.doesNotMatch(actions({ workout: { id: "w", exercises: [partial] }, entry: partial }), /Add set/);
    const done = pressEntry([savedSet("a"), savedSet("b"), draftSet("c")]);
    assert.doesNotMatch(actions({ workout: { id: "w", exercises: [done] }, entry: done, expandedSetId: "c" }), /Add set/);
    assert.doesNotMatch(actions({ workout: { id: "w", exercises: [done] }, entry: pressEntry([savedSet("a"), savedSet("b")]), isCardio: true }), /Add set/);
  });
  test("R5 (user decision): manual Add set is always visible and clickable, with no block or explanation", () => {
    // Pain flag, stop suggestion: the manual button stays enabled and no reason text appears.
    const painEntry = pressEntry([savedSet("a"), savedSet("b", { pain: true })]);
    const stopState = { contextKey: "k", busy: false, response: { stopTraining: true, reason: "Rest now.", targetReps: 0, targetRir: 4, setType: "working", source: "rules" } };
    const html = actions({ workout: { id: "w", exercises: [painEntry] }, entry: painEntry, allWorkDone: true, nextSetState: stopState });
    assert.match(html, /data-testid="add-extra-set-machine-chest-press"/);
    assert.doesNotMatch(html, /add-extra-set-machine-chest-press"[^>]*disabled/);
    assert.doesNotMatch(html, /no extra sets|extra-set-blocked/);
    const screen = readFileSync(src("components/training/GuidedWorkoutScreen.tsx"), "utf8");
    assert.doesNotMatch(screen, /getExtraSetBlockReason|extraSetBlockedReason/, "no readiness/soreness/illness gate on the manual button");
    // 2026-11-17: Add set also asks for a suggestion for that set when the last saved set is rated (no gate).
    assert.match(screen, /onAddExtraSet=\{\(\) => startUserSet\(activeEntry\)\}/, "click adds an editable draft in the same exercise");
  });
  test("R6: the dock no longer carries the rest timer (it floats separately)", () => {
    const source = readFileSync(src("components/training/GuidedWorkoutScreen.tsx"), "utf8");
    const dockProp = source.slice(source.indexOf("restTimer={"), source.indexOf("onStartSet={"));
    assert.doesNotMatch(dockProp, /<RestTimer/);
    assert.match(source, /className="training-rest-float"/);
    const css = readFileSync(src("components/training/setFeedback.css"), "utf8");
    assert.match(css, /\.training-rest-float \{ --rest-float-fallback-bottom: calc\(max\(12px, env\(safe-area-inset-bottom\)\) \+ 78px\); position: fixed;[^}]*bottom: var\(--rest-float-bottom, var\(--rest-float-fallback-bottom\)\)/);
    assert.match(css, /\.training-workout-dock--editing \{ position: static;/);
    assert.match(css, /padding-bottom: calc\(12px \+ var\(--rest-float-height, 0px\)\)/);
  });
  test("R7: dark page background and status-bar strip are scoped to the training app only", () => {
    const css = readFileSync(src("components/training/training-premium.css"), "utf8");
    assert.match(css, /html:has\(\.training-app\), body:has\(\.training-app\) \{ background: var\(--sp-bg\);/, "page background follows the palette base (warm carbon since 2026-11-18)");
    assert.match(css, /\.training-app\.training-premium::before \{[^}]*position: fixed;[^}]*height: var\(--training-safe-top\);[^}]*pointer-events: none;/);
    assert.doesNotMatch(css, /(^|\n)\s*(html|body)\s*\{/, "no unscoped html/body rule");
    assert.match(css, /--training-safe-top: calc\(env\(safe-area-inset-top, 0px\) \+ clamp\(0px, env\(safe-area-inset-top, 0px\) \* 1000, 14px\)\);/, "strip, header and navigator share the inset plus a 14 px margin only when an inset exists");
    assert.match(css, /\.training-navigation__top \{ --training-header-row: 96px; box-sizing: border-box;[^}]*height: calc\(var\(--training-header-row\) \+ var\(--training-safe-top\)\); padding-top: var\(--training-safe-top\);/, "header row keeps its full height below the inset");
    assert.match(css, /\.training-app\.training-premium \.training-flow-timeline \{ background: var\(--training-bg\); -webkit-backdrop-filter: none; backdrop-filter: none; \}/, "navigator is opaque, no blur");
    assert.match(css, /scroll-margin-top: calc\(max\(6px, var\(--training-safe-top\)\) \+ 88px\)/);
  });

  // ---------------- R2 assisted / unilateral setup ----------------
  const dip = byName("Russian dip");
  const pullUp = byName("Pull-up");
  const dumbbell = exercises.find((item) => item.equipment.some((eq) => eq.toLowerCase().startsWith("dumbbell")) && item.category !== "cardio");
  test("R2: setup toggles persist in the personal definition; old definitions and backups stay valid", () => {
    const definition = { ...makePersonalExerciseDefinition(dip), assisted: true, unilateral: false };
    assert.equal(isPersonalExerciseDefinition(definition), true);
    assert.equal(isPersonalExerciseDefinition(makePersonalExerciseDefinition(dip)), true, "definition without flags (older format)");
    assert.equal(isPersonalExerciseDefinition({ ...definition, assisted: "yes" }), false);
    assert.equal(isPersonalExerciseDefinition({ ...definition, weightKg: 40 }), false, "allowlist still strict");
    const backup = normalizeTrainingBackup(createDemoData());
    assertTrainingBackup({ ...backup, personalExerciseDefinitions: [definition] });
    assertTrainingBackup(JSON.parse(JSON.stringify({ ...backup, personalExerciseDefinitions: [definition] })));
    const applied = applyPersonalExerciseDefinition(dip, JSON.parse(JSON.stringify(definition)));
    assert.deepEqual(applied.personalLoadSetup, { assisted: true });
    assert.deepEqual(makePersonalExerciseDefinition(applied).assisted, true, "editor reopens with the saved toggle");
  });
  test("R2: assisted setup makes kg mean assistance; old Russian-dip total-load history keeps its meaning", () => {
    const assistedDip = applyPersonalExerciseDefinition(dip, { ...makePersonalExerciseDefinition(dip), assisted: true });
    assert.equal(supportsAssistanceLogging(dip), false);
    assert.equal(supportsAssistanceLogging(assistedDip), true);
    assert.equal(resolveEntryLoadMode({}, assistedDip), "assistance");
    assert.equal(resolveEntryLoadMode({ loadMode: "load" }, assistedDip), "load", "explicit Total choice is respected");
    assert.equal(resolveEntryLoadMode({ loadMode: "assistance" }, dip), "load", "no silent assistance without the toggle");
    const entry = { id: "dip", exerciseId: dip.id, loadMode: "assistance", targetRepRange: [3, 8], plannedSets: 2, trainingFocus: "strength", targetRir: 2, targetRpe: 8, recommendedWeightKg: 47 };
    const clean = buildDeterministicNextSetSuggestion(assistedDip, { ...entry, sets: [savedSet("s", { weightKg: undefined, assistanceKg: 40, reps: 8, rir: 2, rpe: 8 })] });
    assert.equal(clean.recommendedWeightKg, undefined, "never a total-load suggestion for assisted work");
    assert.ok(clean.recommendedAssistanceKg < 40, "progression lowers assistance");
    const hard = buildDeterministicNextSetSuggestion(assistedDip, { ...entry, sets: [savedSet("s", { weightKg: undefined, assistanceKg: 40, reps: 2, rir: 0, rpe: 10 })] });
    assert.ok(hard.recommendedAssistanceKg > 40, "struggling adds assistance");
    assert.equal(buildDeterministicNextSetSuggestion(assistedDip, { ...entry, sets: [] }).recommendedWeightKg, undefined, "first set: the old 47 kg is not offered as assistance or load");
    const ill = buildDeterministicNextSetSuggestion(assistedDip, { ...entry, sets: [savedSet("s", { weightKg: undefined, assistanceKg: 40 })] }, { id: "r", date: "x", pain: false, sleepQuality: 3, soreness: 3, motivation: 3, stress: 3, illnessLevel: 3 });
    assert.equal(ill.stopTraining, true, "illness still stops");
    const oldSet = savedSet("old", { weightKg: 47, notes: "Assisted" });
    const migrated = applyLoadSetupToDraftSets({ ...entry, loadMode: undefined, sets: [oldSet, draftSet("draft", { weightKg: 47 })] }, { assisted: true }, {});
    assert.deepEqual(migrated.sets[0], oldSet, "saved history is not rewritten");
    assert.equal(migrated.sets[1].weightKg, undefined, "open draft cannot silently save 47 kg as load");
    assert.equal(migrated.loadMode, "assistance");
  });
  test("R2 (Grok): a saved 40 kg load set keeps its basis after turning on Assisted; only new drafts use assistance", () => {
    const assistedBasis = { loadMode: "assistance", perSide: false };
    const old = savedSet("old", { weightKg: 40, notes: "Assisted" });
    assert.deepEqual(resolveSetLoadBasis(old, assistedBasis), { loadMode: "load", perSide: false }, "editor shows Total load 40 kg, not an empty assistance field");
    assert.deepEqual(resolveSetLoadBasis(savedSet("a", { weightKg: undefined, assistanceKg: 40 }), { loadMode: "load", perSide: false }).loadMode, "assistance");
    assert.deepEqual(resolveSetLoadBasis(savedSet("p", { perHandKg: 20, weightKg: 40 }), { loadMode: "load", perSide: true }), { loadMode: "perHand", perSide: false }, "old per-hand set is not reread as per side");
    assert.deepEqual(resolveSetLoadBasis(draftSet("d"), assistedBasis), assistedBasis, "new draft follows the explicit setup");
    const source = readFileSync(src("components/training/GuidedWorkoutScreen.tsx"), "utf8");
    assert.match(source, /resolveSetLoadBasis\(set, \{ loadMode: resolveEntryLoadMode\(entry, exercise\)/, "composer binds to the set's own basis");
    assert.match(source, /\(assistanceCapable \|\| perHandCapable\) && !set\.completedAt/, "mode switch is not offered on saved sets");
  });
  test("R2: one-arm setup logs per side without halving or doubling", () => {
    assert.ok(dumbbell);
    const oneArm = applyPersonalExerciseDefinition(dumbbell, { ...makePersonalExerciseDefinition(dumbbell), unilateral: true });
    assert.equal(supportsPerHandLogging(dumbbell), true);
    assert.equal(supportsPerHandLogging(oneArm), false, "no per-hand x2 conversion for one-arm work");
    assert.equal(logsPerSide(oneArm), true);
    assert.equal(resolveEntryLoadMode({ loadMode: "perHand" }, oneArm), "load");
    const moved = applyLoadSetupToDraftSets({ id: "e", exerciseId: dumbbell.id, loadMode: "perHand", sets: [draftSet("d", { perHandKg: 20, weightKg: 40 }), savedSet("s", { perHandKg: 20, weightKg: 40 })] }, { unilateral: true }, {});
    assert.equal(moved.sets[0].weightKg, 20, "per-hand 20 kg stays 20 kg per side (not 40, not 10)");
    assert.equal(moved.sets[0].perSide, true);
    assert.equal(moved.sets[1].weightKg, 40, "saved set untouched");
    assert.equal(moved.sets[1].perSide, undefined);
    assert.match(formatSetSummary(savedSet("x", { weightKg: 20, reps: 12, perSide: true })), /20 kg x 12 per side/);
    const nativePull = applyLoadSetupToDraftSets({ id: "p", exerciseId: pullUp.id, loadMode: "assistance", sets: [] }, { unilateral: true }, {});
    assert.equal(nativePull.loadMode, "assistance", "a natively assisted pull-up keeps assistance when only 'one side' changes");
  });
  test("R2: AI next-set context carries the load meaning (assistance mode, per-side sets)", () => {
    const sanitized = sanitizeNextSetCoachRequest({ exercise: { id: dip.id }, loadMode: "assistance", targetRepRange: [3, 8], plannedSets: 2, currentSets: [savedSet("s", { assistanceKg: 40, weightKg: undefined, perSide: true })], previousSets: [], readiness: {}, deterministic: {} });
    assert.equal(sanitized.loadMode, "assistance");
    assert.equal(sanitized.currentSets[0].perSide, true);
    assert.ok(sanitized.feedbackGuidance.some((line) => /less assistance is harder/.test(line)));
  });

  // ---------------- Follow-up after Grok's final review ----------------
  const { dispatchNextSetSuggestion, clearStaleBusySuggestion } = load("components/training/nextSetDispatch.js");
  const { withPendingFeedback, prunePendingFeedback } = load("components/training/autoNextSet.js");
  const { nextSetContextKey } = load("features/training/workoutIntegrity.js");
  const { computeRestFloatPlacement, attachRestFloatPlacement, computeRevealScroll } = load("components/training/restFloatPlacement.js");
  const { computeKeyboardInset, attachKeyboardInset, KEYBOARD_MIN_INSET_PX } = load("components/training/keyboardInset.js");
  const { validateNextSetCoachResponse } = load("features/training/aiCoach.js");

  test("Follow-up 1: very sore + easy + RIR 4 keeps the stop, its reason and no load (no progression text)", () => {
    const pressEx = byName("Machine chest press");
    const entry = { id: "chest", exerciseId: pressEx.id, targetRepRange: [8, 12], plannedSets: 3, trainingFocus: "hypertrophy", intensityZone: "moderate", targetRir: 2, targetRpe: 8, recommendedWeightKg: 50, sets: [savedSet("c1", { weightKg: 50, reps: 10, rir: 4, rpe: 6, feedback: { difficulty: 1, repQuality: "smooth", capacity: "more" } })] };
    const verySore = { id: "r", date: "2026-11-16T10:00:00Z", pain: false, sleepQuality: 4, energy: 4, soreness: 3, motivation: 4, stress: 2, muscleSoreness: pressEx.primaryMuscles.map((muscle) => ({ muscle, severity: "verySore" })) };
    const next = buildDeterministicNextSetSuggestion(pressEx, entry, verySore);
    assert.equal(next.stopTraining, true);
    assert.equal(next.recommendedWeightKg, undefined, "no load while stopped");
    assert.match(next.reason, /^Do not load this movement/);
    assert.doesNotMatch(next.reason, /small load step|felt easy|Hold the load/);
    // Pain on the set: stop reason preserved too (previously overwritten by the easy-feedback text).
    const pained = buildDeterministicNextSetSuggestion(pressEx, { ...entry, sets: [{ ...entry.sets[0], pain: true }] }, { ...verySore, muscleSoreness: [] });
    assert.equal(pained.stopTraining, true);
    assert.match(pained.reason, /^Pain was flagged on this set\. Stop this movement/);
    assert.equal(pained.recommendedWeightKg, undefined, "pain stop: no load");
    assert.doesNotMatch(pained.reason, /reduce load|small load step|felt easy/);
    // Illness path unchanged.
    const ill = buildDeterministicNextSetSuggestion(pressEx, entry, { ...verySore, muscleSoreness: [], illnessLevel: 2 });
    assert.equal(ill.stopTraining, true);
    assert.match(ill.reason, /illness/);
    // Sore (non-stop) still gets the protective floor plus one feedback-aware sentence.
    const sore = buildDeterministicNextSetSuggestion(pressEx, entry, { ...verySore, muscleSoreness: pressEx.primaryMuscles.map((muscle) => ({ muscle, severity: "sore" })) });
    assert.equal(sore.stopTraining, false);
    assert.match(sore.reason, /Sore muscles cap today's load/);
    assert.match(sore.reason, /felt easy|Hold the load/);
  });

  // Mirrors TrainingApp's wiring: save -> requestNextSetSuggestion(..., "save"), rating -> scheduler -> "rating",
  // button -> "manual"; updateSet clears + aborts the entry's suggestion. Real planner, scheduler, dispatch helper and
  // validator; only fetch is a fake provider (no network).
  const flush = () => new Promise((resolve) => setImmediate(resolve));
  const appHarness = ({ mode = "claudeNative", dailyLimit = 3, initialCount = 0, autoRespond = true, deferCommit = false, overlay = true, staleCleanup = true } = {}) => {
    const timers = fakeTimers();
    const pressEx = byName("Machine chest press");
    const state = {
      workout: { id: "w1", completed: false, exercises: [{ id: "chest", exerciseId: pressEx.id, targetRepRange: [8, 12], plannedSets: 3, trainingFocus: "hypertrophy", intensityZone: "moderate", targetRir: 2, targetRpe: 8, recommendedWeightKg: 50, sets: [draftSet("c1", { weightKg: 50, reps: 10, rir: 3 })] }] },
      activeEntryId: "chest", suggestions: {}, controllers: {}, dailyCount: initialCount, queue: [], pending: new Map()
    };
    const calls = [];
    const fakePost = (rawBody, signal) => new Promise((resolve, reject) => {
      const body = JSON.parse(rawBody);
      const call = { body, settled: false };
      calls.push(call);
      const respond = () => { if (call.settled) return; call.settled = true; resolve({ ok: true, json: async () => ({ ok: true, configured: true, response: { ...body.request.deterministic, source: "ai", reason: "Fake provider reply." } }) }); };
      call.respond = respond;
      signal.addEventListener("abort", () => { if (!call.settled) { call.settled = true; reject(Object.assign(new Error("aborted"), { name: "AbortError" })); } });
      if (autoRespond) queueMicrotask(respond);
    });
    const entryNow = () => state.workout.exercises.find((item) => item.id === "chest");
    // TrainingApp.updateSet: the abort is immediate, the state updates commit later (React batching).
    const applyPatch = (patch) => {
      delete state.suggestions.chest;
      state.workout = { ...state.workout, exercises: state.workout.exercises.map((entry) => entry.id === "chest" ? { ...entry, sets: entry.sets.map((set) => set.id === "c1" ? { ...set, ...patch } : set) } : entry) };
    };
    const updateSet = (patch) => {
      state.controllers.chest?.abort(); delete state.controllers.chest;
      if (deferCommit) state.queue.push(() => applyPatch(patch)); else applyPatch(patch);
    };
    const commit = () => { for (const apply of state.queue.splice(0)) apply(); prunePendingFeedback(state.workout, state.pending); };
    const request = async (entry, trigger) => {
      state.controllers[entry.id]?.abort();
      const controller = new AbortController();
      state.controllers[entry.id] = controller;
      const workoutId = state.workout.id;
      const contextKey = nextSetContextKey(state.workout, entry, null);
      const deterministic = buildDeterministicNextSetSuggestion(pressEx, { ...entry, sets: entry.sets.filter((set) => set.completedAt) });
      return dispatchNextSetSuggestion({
        trigger, mode, deterministic, timeoutMs: 15000, dailyLimit,
        readDailyCount: () => state.dailyCount, incrementDailyCount: () => { state.dailyCount += 1; },
        post: fakePost, signal: controller.signal,
        buildRequest: () => ({ exercise: { id: pressEx.id }, targetRepRange: entry.targetRepRange, plannedSets: entry.plannedSets, currentSets: entry.sets.filter((set) => set.completedAt), previousSets: [], readiness: {}, deterministic }),
        validate: validateNextSetCoachResponse,
        isCurrent: (allowAborted = false) => {
          const live = state.workout.exercises.find((item) => item.id === entry.id);
          return (allowAborted || !controller.signal.aborted) && state.controllers[entry.id] === controller && state.workout.id === workoutId && Boolean(live && nextSetContextKey(state.workout, live, null) === contextKey);
        },
        // React applies queued updates in event order: while a commit is pending, publish joins the queue.
        publish: (value) => { const apply = () => { state.suggestions[entry.id] = { contextKey, ...value }; }; if (deferCommit && state.queue.length) state.queue.push(apply); else apply(); }
      }).then((outcome) => {
        const superseded = Boolean(state.controllers[entry.id]) && state.controllers[entry.id] !== controller;
        if (staleCleanup && outcome === "stale" && !superseded) state.suggestions = clearStaleBusySuggestion(state.suggestions, entry.id, contextKey);
        return outcome;
      });
    };
    const scheduler = createAutoNextSetScheduler({
      timers,
      getLive: () => ({ workout: state.workout, activeEntryId: state.activeEntryId, hasSuggestion: (id) => Boolean(state.suggestions[id]) }),
      request: (entry) => { state.lastAuto = request(entry, "rating"); }
    });
    return {
      timers, state, calls, scheduler,
      save: async () => { updateSet({ completedAt: "2026-11-16T12:00:00.000Z" }); await request(entryNow(), "save"); },
      // The pre-fix startRest asked the provider on Save (any non-"save" trigger behaves like that).
      saveOldFlow: async () => { updateSet({ completedAt: "2026-11-16T12:00:00.000Z" }); await request(entryNow(), "manual"); },
      rate: (difficulty) => { state.pending.set("c1", { difficulty }); updateSet({ feedback: { difficulty } }); scheduler.schedule({ workoutId: state.workout.id, entryId: "chest", setId: "c1" }); },
      // GuidedWorkoutScreen: live committed entry plus ratings still pending commit (overlay=false = old closure).
      manual: (wait = true) => { scheduler.cancel(); const flight = request(overlay ? withPendingFeedback(entryNow(), state.pending) : entryNow(), "manual"); return wait ? flight : flight; },
      commit,
      settle: async () => { await flush(); await state.lastAuto; await flush(); }
    };
  };

  testAsync("Follow-up 2: Save -> Rate makes ONE provider request after 1200 ms with the latest confirmed rating", async () => {
    const h = appHarness();
    await h.save();
    assert.equal(h.calls.length, 0, "Save alone does not call the provider (local suggestion only)");
    assert.equal(h.state.suggestions.chest.busy, false);
    h.rate(1);
    h.timers.advance(700);
    h.rate(2); // corrected tap
    h.timers.advance(1199);
    assert.equal(h.calls.length, 0);
    h.timers.advance(1);
    await h.settle();
    assert.equal(h.calls.length, 1, "exactly one provider request");
    assert.deepEqual(h.calls[0].body.request.currentSets.at(-1).feedback, { difficulty: 2 }, "request built from the latest rating");
    assert.equal(h.state.dailyCount, 1);
    assert.match(h.state.suggestions.chest.message, /AI next-set suggestion ready/);
    h.timers.advance(5000); await h.settle();
    assert.equal(h.calls.length, 1, "no second call");
  });
  testAsync("Follow-up 2: repro of the old flow: a provider call on Save plus the rating call = two requests", async () => {
    const h = appHarness();
    await h.saveOldFlow();
    h.rate(1); h.timers.advance(1200); await h.settle();
    assert.equal(h.calls.length, 2, "documents why the save-time provider call was removed");
  });
  testAsync("Follow-up 2: manual Suggest works without a rating; manual during the delay replaces the automatic call", async () => {
    const h = appHarness();
    await h.save();
    await h.manual();
    assert.equal(h.calls.length, 1, "manual without rating reaches the provider");
    const h2 = appHarness();
    await h2.save();
    h2.rate(3);
    h2.timers.advance(500);
    await h2.manual();
    h2.timers.advance(2000); await h2.settle();
    assert.equal(h2.calls.length, 1, "one request: the manual one");
  });
  testAsync("Follow-up 2: session/exercise switch cancels the pending call; a stale configured reply is counted but not shown", async () => {
    const h = appHarness();
    await h.save();
    h.rate(2);
    h.scheduler.cancel(); // unmount on session switch (GuidedWorkoutScreen is keyed by workout id)
    h.timers.advance(2000); await h.settle();
    assert.equal(h.calls.length, 0);
    const h2 = appHarness({ autoRespond: false });
    await h2.save();
    h2.rate(2);
    h2.timers.advance(1200); await flush();
    assert.equal(h2.calls.length, 1);
    h2.state.workout = { ...h2.state.workout, id: "w2" }; // session changed while the provider was answering
    h2.calls[0].respond(); await h2.settle();
    assert.equal(h2.state.dailyCount, 1, "true accounting: the configured provider answered, so it counts");
    assert.notEqual(h2.state.suggestions.chest?.message, "AI next-set suggestion ready.", "stale reply is not shown");
  });
  testAsync("Follow-up 2: abort before any reply is not counted (documented gap); limit, rules-only and stop never dispatch", async () => {
    const h = appHarness({ autoRespond: false });
    await h.save();
    h.rate(1);
    h.timers.advance(1200); await flush();
    assert.equal(h.calls.length, 1);
    h.rate(2); // changing the rating aborts the in-flight request before any reply
    h.timers.advance(1200); await flush();
    assert.equal(h.calls.length, 2);
    h.calls[1].respond(); await h.settle();
    assert.equal(h.state.dailyCount, 1, "only the answered call is counted; the aborted one may still have been charged server-side");
    for (const options of [{ dailyLimit: 3, initialCount: 3 }, { mode: "rulesOnly" }]) {
      const blocked = appHarness(options);
      await blocked.save(); blocked.rate(1); blocked.timers.advance(1200); await blocked.settle();
      await blocked.manual();
      assert.equal(blocked.calls.length, 0, JSON.stringify(options));
    }
  });
  test("Follow-up 2: product wiring uses the triggers (save = local, rating = auto, button = manual)", () => {
    const app = readFileSync(src("components/training/TrainingApp.tsx"), "utf8");
    const screen = readFileSync(src("components/training/GuidedWorkoutScreen.tsx"), "utf8");
    // Save/rest never requests or shows a suggestion; it only clears (and aborts) the previous one.
    const startRest = app.slice(app.indexOf("const startRest = "), app.indexOf("const pauseRestTimer"));
    assert.doesNotMatch(startRest, /requestNextSetSuggestion/);
    assert.match(startRest, /clearNextSetSuggestion\(entry\.id\);\n  \};/);
    assert.match(app, /dispatchNextSetSuggestion\(\{\s*trigger,/);
    assert.match(app, /if \(result\.configured\)|incrementDailyCount: \(\) => incrementDailyAiRequestCount\(trainingNow\)/);
    assert.match(screen, /liveRef\.current\.request\(entry, "rating"\)/);
    assert.match(app, /if \(outcome === "stale" && !superseded\) setNextSetSuggestions\(\(current\) => clearStaleBusySuggestion\(current, entry\.id, contextKey\)\)/, "TrainingApp clears its own stale busy placeholder");
    assert.match(screen, /onSuggestNextSet\(withPendingFeedback\(liveEntry, pendingFeedbackRef\.current\), "manual"\)/);
  });

  test("Follow-up 3: keyboard inset calculation", () => {
    assert.equal(computeKeyboardInset({ layoutHeight: 844, visualHeight: 844, visualOffsetTop: 0 }), 0);
    assert.equal(computeKeyboardInset({ layoutHeight: 844, visualHeight: 800, visualOffsetTop: 0 }), 0, `toolbar jitter < ${KEYBOARD_MIN_INSET_PX}px`);
    assert.equal(computeKeyboardInset({ layoutHeight: 844, visualHeight: 508, visualOffsetTop: 0 }), 336);
    assert.equal(computeKeyboardInset({ layoutHeight: 844, visualHeight: 508, visualOffsetTop: 120 }), 216, "scrolled visual viewport");
    assert.equal(computeKeyboardInset({ layoutHeight: 844, visualHeight: Number.NaN, visualOffsetTop: 0 }), 0);
  });
  test("Follow-up 3: keyboard inset follows resize/scroll and cleans up", () => {
    const listeners = new Map();
    const eventTarget = () => ({ addEventListener: (type, fn) => listeners.set(`${type}`, [...(listeners.get(type) ?? []), fn]), removeEventListener: (type, fn) => listeners.set(type, (listeners.get(type) ?? []).filter((item) => item !== fn)) });
    const viewport = { ...eventTarget(), height: 844, offsetTop: 0 };
    const win = { addEventListener() {}, removeEventListener() {}, innerHeight: 844, visualViewport: viewport };
    const props = new Map(); const attrs = new Map();
    const target = { style: { setProperty: (key, value) => props.set(key, value), removeProperty: (key) => props.delete(key) }, setAttribute: (key, value) => attrs.set(key, value), removeAttribute: (key) => attrs.delete(key) };
    const cleanup = attachKeyboardInset(target, win);
    assert.equal(attrs.has("data-keyboard"), false);
    viewport.height = 500; listeners.get("resize").forEach((fn) => fn());
    assert.equal(attrs.get("data-keyboard"), "open");
    assert.equal(props.get("--training-keyboard-inset"), "344px");
    viewport.offsetTop = 100; listeners.get("scroll").forEach((fn) => fn());
    assert.equal(props.get("--training-keyboard-inset"), "244px");
    viewport.height = 844; viewport.offsetTop = 0; listeners.get("resize").forEach((fn) => fn());
    assert.equal(attrs.has("data-keyboard"), false);
    viewport.height = 500; listeners.get("resize").forEach((fn) => fn());
    cleanup();
    assert.equal(attrs.has("data-keyboard"), false, "cleanup clears the state");
    assert.equal(props.has("--training-keyboard-inset"), false);
    assert.equal((listeners.get("resize") ?? []).length + (listeners.get("scroll") ?? []).length, 0, "listeners removed");
    assert.doesNotThrow(() => attachKeyboardInset(target, { innerHeight: 1, addEventListener() {}, removeEventListener() {} })(), "no visualViewport: no-op");
  });
  test("Follow-up 3: no focus rule hides the rest timer or navigation; keyboard rules lift the timer and reserve space", () => {
    const css = readFileSync(src("components/training/setFeedback.css"), "utf8") + readFileSync(src("components/training/training-premium.css"), "utf8");
    assert.doesNotMatch(css, /:focus\)[^{]*\{[^}]*display:\s*none/, "no focus-based hiding");
    assert.doesNotMatch(css, /training-rest-float[^{]*\{[^}]*display:\s*none/);
    assert.match(css, /\.training-app\[data-keyboard="open"\] \.training-rest-float \{ --rest-float-fallback-bottom: calc\(var\(--training-keyboard-inset, 0px\) \+ 8px\); \}/);
    assert.match(css, /\.training-app\[data-keyboard="open"\] \.training-flow-main \{ padding-bottom: calc\(12px \+ var\(--rest-float-height, 0px\) \+ var\(--training-keyboard-inset, 0px\)\); \}/);
    const screen = readFileSync(src("components/training/GuidedWorkoutScreen.tsx"), "utf8");
    assert.match(screen, /attachKeyboardInset\(screenRef\.current\?\.closest<HTMLElement>\("\.training-app"\), window\)/);
  });

  test("Follow-up 4: sync fingerprint includes assisted/unilateral, backward compatible for definitions without them", () => {
    const { personalExerciseDefinitionsContent, reconcilePersonalExerciseSync } = load("features/training/personalExerciseSync.js");
    const base = makePersonalExerciseDefinition(dip);
    const legacy = JSON.stringify([{ id: base.id, name: base.name, techniqueCues: base.techniqueCues, loggingNotes: base.loggingNotes, guidance: base.guidance ? { setup: base.guidance.setup, execution: base.guidance.execution, breathing: base.guidance.breathing, mistakes: base.guidance.mistakes, tips: base.guidance.tips } : undefined }]);
    assert.equal(personalExerciseDefinitionsContent([base]), legacy, "old definitions keep their exact fingerprint");
    assert.equal(personalExerciseDefinitionsContent([{ ...base, assisted: false, unilateral: undefined }]), legacy, "false/absent are equal");
    assert.notEqual(personalExerciseDefinitionsContent([{ ...base, assisted: true }]), legacy);
    assert.notEqual(personalExerciseDefinitionsContent([{ ...base, unilateral: true }]), personalExerciseDefinitionsContent([{ ...base, assisted: true }]));
    const previous = { personalExerciseDefinitions: [base], personalExerciseDefinitionsRevision: "rev-1" };
    const toggled = reconcilePersonalExerciseSync({ personalExerciseDefinitions: [{ ...base, assisted: true }], personalExerciseDefinitionsRevision: "rev-1" }, previous, () => "rev-2");
    assert.equal(toggled.personalExerciseDefinitionsRevision, "rev-2", "turning on Assisted is a real change that syncs");
    const same = reconcilePersonalExerciseSync({ personalExerciseDefinitions: [{ ...base, assisted: false }], personalExerciseDefinitionsRevision: "rev-1" }, previous, () => "rev-X");
    assert.equal(same.personalExerciseDefinitionsRevision, "rev-1", "no spurious revision for an unchanged legacy definition");
  });

  // ---------------- Follow-up after Grok's browser review ----------------
  testAsync("Browser fix 1: Hard rating + Suggest in the same event turn (before commit) asks with Hard and never sticks on Checking", async () => {
    const h = appHarness({ deferCommit: true, autoRespond: false });
    await h.save(); h.commit();
    h.rate(2); h.commit();
    h.rate(3);                 // event 1: rating tap, React has not committed yet
    const flight = h.manual(); // event 2: Suggest tap in the same turn
    assert.equal(h.calls.length, 1);
    assert.deepEqual(h.calls[0].body.request.currentSets.at(-1).feedback, { difficulty: 3 }, "request uses the pending Hard rating, not the rendered Moderate");
    h.commit();                // rating commits after the request started
    h.calls[0].respond(); assert.equal(await flight, "shown");
    assert.equal(h.state.suggestions.chest.busy, false);
    assert.match(h.state.suggestions.chest.message, /AI next-set suggestion ready/);
    assert.equal(h.state.dailyCount, 1);
    h.timers.advance(3000); await h.settle();
    assert.equal(h.calls.length, 1, "the cancelled 1200 ms timer adds no second call");
  });
  testAsync("Browser fix 1: repro of the old closure: stale request and a stuck 'Checking...' without the fixes", async () => {
    const old = appHarness({ deferCommit: true, autoRespond: false, overlay: false, staleCleanup: false });
    await old.save(); old.commit(); old.rate(2); old.commit();
    old.rate(3); const flight = old.manual(); old.commit();
    assert.deepEqual(old.calls[0].body.request.currentSets.at(-1).feedback, { difficulty: 2 }, "repro: old rating sent");
    old.calls[0].respond(); assert.equal(await flight, "stale");
    assert.equal(old.state.suggestions.chest?.busy, true, "repro: busy stays true");
    // With only the stale cleanup (still old closure) the placeholder is removed instead of sticking.
    const cleaned = appHarness({ deferCommit: true, autoRespond: false, overlay: false });
    await cleaned.save(); cleaned.commit(); cleaned.rate(2); cleaned.commit();
    cleaned.rate(3); const flight2 = cleaned.manual(); cleaned.commit();
    cleaned.calls[0].respond(); assert.equal(await flight2, "stale");
    assert.equal(cleaned.state.suggestions.chest, undefined, "no stuck busy");
    assert.equal(cleaned.state.dailyCount, 1, "the configured stale reply is still counted");
  });
  testAsync("Browser fix 1: a newer request wins over an older flight; cancel mid-flight leaves no busy state", async () => {
    const h = appHarness({ autoRespond: false });
    await h.save(); h.rate(3);
    const first = h.manual();
    const second = h.manual();
    assert.equal(await first, "stale", "older flight aborted by the newer request");
    h.calls[1].respond(); assert.equal(await second, "shown");
    assert.match(h.state.suggestions.chest.message, /AI next-set suggestion ready/);
    assert.equal(h.state.suggestions.chest.busy, false);
    assert.equal(h.state.dailyCount, 1, "aborted older flight not counted (documented gap)");
    const c = appHarness({ autoRespond: false });
    await c.save(); c.rate(4);
    const flight = c.manual();
    c.state.controllers.chest.abort(); delete c.state.controllers.chest; delete c.state.suggestions.chest; // exercise switch / clear
    assert.equal(await flight, "stale");
    assert.equal(c.state.suggestions.chest, undefined);
  });

  test("Browser fix 2: pain on the last set is a stop with one stop reason and no load (illness/very sore unchanged)", () => {
    const bench = byName("Machine chest press");
    const entry = { id: "e", exerciseId: bench.id, targetRepRange: [8, 12], plannedSets: 3, trainingFocus: "hypertrophy", targetRir: 2, targetRpe: 8, recommendedWeightKg: 50 };
    for (const feedback of [undefined, { difficulty: 1 }, { difficulty: 4 }]) {
      const next = buildDeterministicNextSetSuggestion(bench, { ...entry, sets: [savedSet("p", { weightKg: 50, reps: 10, rir: 3, pain: true, feedback })] }, { id: "r", date: "x", pain: false, sleepQuality: 4, soreness: 2, motivation: 4, stress: 2 });
      assert.equal(next.stopTraining, true);
      assert.equal(next.recommendedWeightKg, undefined);
      assert.match(next.reason, /^Pain was flagged on this set\. Stop this movement for today/);
      assert.doesNotMatch(next.reason, /reduce load|small load step|easy/);
    }
    const assisted = applyPersonalExerciseDefinition(dip, { ...makePersonalExerciseDefinition(dip), assisted: true });
    const assistedPain = buildDeterministicNextSetSuggestion(assisted, { id: "d", exerciseId: dip.id, loadMode: "assistance", targetRepRange: [3, 8], plannedSets: 2, sets: [savedSet("a", { weightKg: undefined, assistanceKg: 40, pain: true })] });
    assert.equal(assistedPain.stopTraining, true);
    assert.equal(assistedPain.recommendedAssistanceKg, undefined, "no assistance load on a pain stop either");
    assert.match(assistedPain.reason, /^Pain was flagged on this set/);
  });

  test("Browser fix 4: rest-timer placement at 390x844, 844x390, 1280x900 and with a keyboard", () => {
    const expanded = 244; // expanded height measured in Grok's browser run
    const phone = computeRestFloatPlacement({ viewportHeight: 844, navRect: { top: 762, bottom: 832 } });
    assert.deepEqual(phone, { bottom: 90, maxHeight: 388 });
    assert.ok(844 - phone.bottom <= 762 - 8 + 8 && 844 - phone.bottom < 762, "timer bottom edge sits above the nav");
    const landscape = computeRestFloatPlacement({ viewportHeight: 390, navRect: { top: 308, bottom: 378 } });
    assert.equal(landscape.bottom, 90);
    assert.ok(landscape.maxHeight < expanded, `capped below the 244 px expanded height: ${landscape.maxHeight}`);
    const landscapeTop = 390 - landscape.bottom - landscape.maxHeight;
    assert.ok(landscapeTop >= 72, `at least 72 px of title/form stay visible above it: ${landscapeTop}`);
    assert.ok(390 - landscape.bottom <= 308, "never on the nav");
    const desktop = computeRestFloatPlacement({ viewportHeight: 900, navRect: { top: 24, bottom: 68 } });
    assert.equal(desktop.bottom, 16, "top nav on desktop: timer near the bottom edge");
    assert.ok(desktop.maxHeight >= expanded, "expanded timer (with Rest alerts) fits: no clipping");
    assert.ok(900 - desktop.bottom - expanded >= 68 + 72, "and stays clear of the top nav and title");
    const keyboard = computeRestFloatPlacement({ viewportHeight: 844, navRect: { top: 762, bottom: 832 }, keyboardInset: 336 });
    assert.equal(keyboard.bottom, 344, "rides just above the keyboard");
    assert.ok(keyboard.maxHeight <= Math.floor((844 - 336) * 0.46), "uses at most 46% of the visible area");
    assert.equal(computeRestFloatPlacement({ viewportHeight: 200, navRect: { top: 130, bottom: 190 } }).maxHeight, 56, "tiny screen: the summary row (collapse, time, Skip) always fits");
    assert.deepEqual(computeRestFloatPlacement({ viewportHeight: 700, navRect: null }), { bottom: 16, maxHeight: 322 });
  });
  test("Browser fix 4: placement follows resize/orientation/viewport changes and cleans up; Skip row stays pinned", () => {
    const listeners = new Map();
    const on = (type, fn) => listeners.set(type, [...(listeners.get(type) ?? []), fn]);
    const off = (type, fn) => listeners.set(type, (listeners.get(type) ?? []).filter((item) => item !== fn));
    const viewport = { addEventListener: (t, f) => on(`vv-${t}`, f), removeEventListener: (t, f) => off(`vv-${t}`, f), height: 844, offsetTop: 0 };
    const win = { addEventListener: on, removeEventListener: off, innerHeight: 844, visualViewport: viewport };
    let nav = { top: 762, bottom: 832 };
    const props = new Map();
    const target = { style: { setProperty: (k, v) => props.set(k, v), removeProperty: (k) => props.delete(k) } };
    const cleanup = attachRestFloatPlacement(target, { win, measureNav: () => nav, keyboardInset: () => 0 });
    assert.equal(props.get("--rest-float-bottom"), "90px");
    win.innerHeight = 390; nav = { top: 308, bottom: 378 }; listeners.get("orientationchange").forEach((fn) => fn());
    assert.equal(props.get("--rest-float-max"), "179px");
    win.innerHeight = 900; nav = { top: 24, bottom: 68 }; listeners.get("resize").forEach((fn) => fn());
    assert.equal(props.get("--rest-float-bottom"), "16px");
    cleanup();
    assert.equal(props.size, 0);
    assert.equal([...listeners.values()].flat().length, 0);
    const css = readFileSync(src("components/training/setFeedback.css"), "utf8");
    assert.match(css, /max-height: min\(var\(--rest-float-max, 46dvh\)/);
    assert.match(css, /\.training-rest-timer__summary \{ position: sticky; top: -8px;/);
    assert.match(css, /\.training-rest-float \.training-rest-timer \{ margin: 0; padding: 8px 10px 12px; \}/, "bottom padding: status line not clipped");
    const screen = readFileSync(src("components/training/GuidedWorkoutScreen.tsx"), "utf8");
    assert.match(screen, /attachRestFloatPlacement\(float, \{/);
  });

  test("R3 bonus: an empty load is 'load not set' / 'assistance not set', bodyweight only for bodyweight movements", () => {
    const empty = draftSet("e", { weightKg: undefined, reps: 6, rir: 2 });
    assert.match(formatSetSummary(empty), /^load not set x 6/);
    assert.match(formatSetSummary(empty, "assistance"), /^assistance not set x 6/);
    assert.match(formatSetSummary(empty, "bodyweight"), /^bodyweight x 6/);
    assert.match(formatSetSummary(savedSet("w", { weightKg: 50, reps: 5 })), /^50 kg x 5/);
    const screen = readFileSync(src("components/training/GuidedWorkoutScreen.tsx"), "utf8");
    assert.match(screen, /formatSetParts\(set, emptyLoadMeaning\(entry, set, exercise\), effortLanguage\)/);
  });

  test("Design feedback: rounded-rectangle ratings, shadow instead of dock border, Coach chat inside Tools", () => {
    const premium = readFileSync(src("components/training/training-premium.css"), "utf8");
    assert.match(premium, /\.training-premium \.training-set-feedback__segments button \{ border-radius: 12px; \}/);
    const feedbackCss = readFileSync(src("components/training/setFeedback.css"), "utf8");
    assert.match(feedbackCss, /\.training-workout-dock \{ border: 0; box-shadow: 0 6px 18px #00000040; \}/);
    const screen = readFileSync(src("components/training/GuidedWorkoutScreen.tsx"), "utf8");
    const toolsStart = screen.indexOf('<div className="training-workout-tools__body">');
    const toolsEnd = screen.indexOf("</details>", screen.indexOf('<dl className="training-workout-timing"'));
    const chat = screen.indexOf("<CoachChatPanel");
    assert.ok(toolsStart > 0 && chat > toolsStart && chat < toolsEnd, "CoachChatPanel renders inside the top Tools panel");
    assert.equal(screen.split("<CoachChatPanel").length - 1, 1, "rendered once (no leftover bottom panel)");
    // Saved-set feedback lives inside the set editor (Edit), not under the compact saved row.
    const compactRow = screen.slice(screen.indexOf('className="training-compact-set-row"'), screen.indexOf("if (isCardio) {", screen.indexOf('className="training-compact-set-row"')));
    assert.doesNotMatch(compactRow, /renderInlineFeedback/);
    assert.match(screen, /\{set\.completedAt \? renderInlineFeedback\(entry, set, displayLabel\) : null\}/, "still editable inside the open set");
    // Set options: fluid two-column grid, no fixed minimum widths that overflow the card.
    assert.match(feedbackCss, /\.training-app \.training-set-options__body \{ grid-template-columns: repeat\(2, minmax\(0, 1fr\)\); \}/);
    assert.match(feedbackCss, /\.training-set-options__body \.training-set-field--notes,\n\.training-app \.training-set-options__body \.training-delete-set \{ grid-column: 1 \/ -1; \}/);
  });

  const screen0 = () => readFileSync(src("components/training/GuidedWorkoutScreen.tsx"), "utf8");
  test("Builder browser: an opened set editor scrolls Save out from under the nav/timer (case seen at 390x844)", () => {
    // Observed: Save 769-817 under nav 762 with the collapsed timer at 675; a tap hit the nav.
    const delta = computeRevealScroll({ target: { top: 769, bottom: 817 }, viewportHeight: 844, overlayTops: [762, 675], keepTop: 400 });
    assert.equal(delta, 150, "Save ends 8 px above the timer");
    assert.equal(817 - delta <= 675 - 8, true);
    assert.equal(computeRevealScroll({ target: { top: 300, bottom: 348 }, viewportHeight: 844, overlayTops: [762, 675] }), 0, "already clear");
    assert.equal(computeRevealScroll({ target: { top: 900, bottom: 948 }, viewportHeight: 844, overlayTops: [762] }), 0, "below the fold: heading focus is not disturbed");
    // Explicit Edit (seen in the browser): composer top 591, Save 908-956 below the fold, timer at 675.
    assert.equal(computeRevealScroll({ target: { top: 908, bottom: 956 }, viewportHeight: 844, overlayTops: [762, 675], keepTop: 591, allowBelowFold: true }), 289, "explicit Edit brings Save above the timer");
    assert.match(screen0(), /revealOpenSetRef\.current = true;/);
    assert.equal(computeRevealScroll({ target: { top: 769, bottom: 817 }, viewportHeight: 844, overlayTops: [762, 675], keepTop: 120 }), 48, "never pushes the set header above 72 px");
    const screen = readFileSync(src("components/training/GuidedWorkoutScreen.tsx"), "utf8");
    assert.match(screen, /computeRevealScroll\(\{ target: save\.getBoundingClientRect\(\)/);
  });
  test("Builder browser: a stop card shows no rest advice under 'Rest today'", () => {
    const { NextSetSuggestionPanel: Panel } = load("components/training/NextSetSuggestionPanel.js");
    const entry = { id: "b", exerciseId: byName("Machine chest press").id, plannedSets: 3, targetRepRange: [8, 12], sets: [savedSet("a", { pain: true })] };
    const stop = { stopTraining: true, reason: "Pain was flagged on this set. Stop this movement for today; do not load it again.", restReason: "Isolation/accessory set: shorter rest is enough.", caution: "Swap to a pain-free movement or rest it.", targetReps: 0, targetRir: 4, setType: "working", source: "rules" };
    const html = renderToStaticMarkup(React.createElement(Panel, { entry, state: { contextKey: "k", setId: "a", busy: false, response: stop }, onApply() {} }));
    assert.match(html, /Rest today/);
    assert.match(html, /Pain was flagged on this set/);
    assert.doesNotMatch(html, /shorter rest is enough/);
    assert.doesNotMatch(html, />Apply</, "no Apply on a stop");
  });
  test("Coach calibration: the set done with a suggestion grades it; clear misses count double, unclear ones ask", () => {
    const { judgeSuggestionOutcome, computeSuggestionBias } = load("components/training/suggestionCalibration.js");
    // A cut that then felt breezy: the coach was too cautious, weighted double.
    assert.deepEqual(judgeSuggestionOutcome({ suggestedWeightKg: 40, weightKg: 40, reps: 12, suggestedReps: 12, difficulty: 1, direction: "down" }), { verdict: "tooLight", weight: 2 });
    // The user went much heavier and it was still easy: too light, double.
    assert.deepEqual(judgeSuggestionOutcome({ suggestedWeightKg: 40, weightKg: 47.5, reps: 12, suggestedReps: 12, difficulty: 2, direction: "up" }), { verdict: "tooLight", weight: 2 });
    // An increase that turned brutal: too heavy, double.
    assert.deepEqual(judgeSuggestionOutcome({ suggestedWeightKg: 50, weightKg: 50, reps: 8, suggestedReps: 10, difficulty: 5, direction: "up" }), { verdict: "tooHeavy", weight: 2 });
    // Spot on.
    assert.deepEqual(judgeSuggestionOutcome({ suggestedWeightKg: 50, weightKg: 50, reps: 10, suggestedReps: 10, difficulty: 3, direction: "hold" }), { verdict: "good", weight: 1 });
    // Big change, middling rating: unclear, so the coach asks.
    assert.deepEqual(judgeSuggestionOutcome({ suggestedWeightKg: 50, weightKg: 60, reps: 10, suggestedReps: 10, difficulty: 3, direction: "up" }), { ask: true });
    // Weighted votes move the bias further.
    const at = "2026-11-18T10:00:00Z";
    assert.equal(computeSuggestionBias([{ at, exerciseId: "x", action: "applied", verdict: "tooLight", weight: 2 }]), 2);
    assert.equal(computeSuggestionBias([{ at, exerciseId: "x", action: "applied", verdict: "tooLight" }]), 1);
  });
  for (const run of pendingAsync) await run();
} catch (error) {
  failures += 1;
  results.push(`FAIL setup\n     ${error?.stack ?? error}`);
} finally {
  rmSync(build, { recursive: true, force: true });
}

console.log(results.join("\n"));
if (failures) {
  console.error(`${failures} PWA fix test(s) failed`);
  process.exit(1);
}
console.log(`PWA fix tests passed (${results.length})`);

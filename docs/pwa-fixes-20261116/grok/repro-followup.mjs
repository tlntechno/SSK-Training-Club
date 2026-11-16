// Focused follow-up repro. Compiles current sources to a temp dir, then prints domain results.
// Does not write app data, product sources, or call a provider.
import { spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import Module, { createRequire } from "node:module";

const root = "/Users/pthzxe/Documents/SSK Training Club";
const build = mkdtempSync(join(tmpdir(), "ssk-grok-followup-"));
const src = (path) => join(root, "src", path);
writeFileSync(join(build, "tsconfig.json"), JSON.stringify({
  compilerOptions: {
    target: "ES2022", module: "commonjs", moduleResolution: "node", jsx: "react-jsx", strict: false,
    skipLibCheck: true, esModuleInterop: true, ignoreDeprecations: "6.0",
    rootDir: src(""), outDir: join(build, "out"), types: ["node"],
    baseUrl: root, paths: { "@/*": ["src/*"] }, typeRoots: [join(root, "node_modules/@types")]
  },
  files: [
    "components/training/autoNextSet.ts",
    "components/training/workoutDraftFlow.ts",
    "features/training/planner.ts",
    "features/training/exerciseOverrides.ts",
    "features/training/personalExerciseSync.ts"
  ].map(src)
}));
const compiled = spawnSync(process.execPath, [join(root, "node_modules/typescript/bin/tsc"), "-p", join(build, "tsconfig.json")], { cwd: root, encoding: "utf8" });
if (compiled.status !== 0) {
  console.error(compiled.stdout + compiled.stderr);
  process.exit(1);
}
const out = join(build, "out");
const originalResolve = Module._resolveFilename;
Module._resolveFilename = function resolve(request, ...rest) {
  return originalResolve.call(this, request.startsWith("@/") ? join(out, request.slice(2)) : request, ...rest);
};
const require = createRequire(join(root, "package.json"));
const load = (path) => require(join(out, path));

const { createAutoNextSetScheduler } = load("components/training/autoNextSet.js");
const { resolveSetLoadBasis, applyLoadSetupToDraftSets } = load("components/training/workoutDraftFlow.js");
const { buildDeterministicNextSetSuggestion } = load("features/training/planner.js");
const { isPersonalExerciseDefinition, makePersonalExerciseDefinition } = load("features/training/exerciseOverrides.js");
const { personalExerciseDefinitionsContent, reconcilePersonalExerciseSync } = load("features/training/personalExerciseSync.js");
const { exercises } = load("features/training/seed.js");

const press = exercises.find((item) => item.name === "Machine chest press");
const dip = exercises.find((item) => item.name === "Russian dip");
const saved = (extra) => ({ id: "s", type: "working", reps: 12, weightKg: 40, rir: 4, rpe: 6, pain: false, completedAt: "2026-11-16T18:00:00.000Z", ...extra });

const oldSet = saved({ weightKg: 40, notes: "Assisted" });
const afterToggle = applyLoadSetupToDraftSets(
  { id: "e", exerciseId: dip.id, loadMode: undefined, targetRepRange: [3, 8], plannedSets: 2, sets: [oldSet, { ...saved({ weightKg: 40 }), id: "draft", completedAt: undefined }] },
  { assisted: true },
  {}
);
console.log("R2_TOGGLE", JSON.stringify({
  savedWeight: afterToggle.sets[0].weightKg,
  savedAssistance: afterToggle.sets[0].assistanceKg,
  savedSameObject: afterToggle.sets[0] === oldSet,
  draftWeight: afterToggle.sets[1].weightKg,
  entryMode: afterToggle.loadMode,
  editBasis: resolveSetLoadBasis(afterToggle.sets[0], { loadMode: "assistance", perSide: true })
}));

const verySore = buildDeterministicNextSetSuggestion(press, {
  id: "chest", exerciseId: press.id, plannedSets: 3, targetRepRange: [8, 12], trainingFocus: "hypertrophy",
  intensityZone: "moderate", targetRir: 2, targetRpe: 8, recommendedWeightKg: 54,
  sets: [saved({ weightKg: 54, feedback: { difficulty: 1 } })]
}, {
  id: "r", date: "2026-11-16T10:00:00.000Z", pain: false, sleepQuality: 4, energy: 4, soreness: 2,
  motivation: 4, stress: 2, illnessLevel: 0, muscleSoreness: [{ muscle: "chest", severity: "verySore" }]
});
console.log("R4_VERY_SORE", JSON.stringify({
  stop: verySore.stopTraining, kg: verySore.recommendedWeightKg, reps: verySore.targetReps, rir: verySore.targetRir,
  reason: verySore.reason, keepsDoNotLoad: /Do not load/.test(verySore.reason), invitesStep: /small load step/.test(verySore.reason)
}));

const flagged = makePersonalExerciseDefinition(dip, "", { assisted: true });
const headAllowlist = new Set(["id", "name", "techniqueCues", "guidance", "loggingNotes"]);
const rejectedByHead = Object.keys(flagged).some((key) => !headAllowlist.has(key));
console.log("R2_OLD_BUNDLE", JSON.stringify({
  currentAccepts: isPersonalExerciseDefinition(flagged),
  headAllowlistRejects: rejectedByHead,
  fingerprintIgnoresFlag: personalExerciseDefinitionsContent([flagged]) === personalExerciseDefinitionsContent([{ ...flagged, assisted: undefined }])
}));
const previous = { personalExerciseDefinitions: [flagged], personalExerciseDefinitionsRevision: "rev-1" };
const stripped = { personalExerciseDefinitions: [makePersonalExerciseDefinition(dip, "")], personalExerciseDefinitionsRevision: "rev-1" };
const reconciled = reconcilePersonalExerciseSync(stripped, previous, () => "rev-2");
console.log("R2_SYNC_STRIP", JSON.stringify({
  keptAssisted: reconciled.personalExerciseDefinitions[0].assisted === true,
  revision: reconciled.personalExerciseDefinitionsRevision
}));

// Models the order in TrainingApp.requestNextSetSuggestion: abort the previous controller,
// return with no count when nothing is fetched, and count a response that already completed
// even if a later rating has made that context stale. An abort after dispatch is not counted.
function providerSession() {
  let current = null;
  const log = [];
  let count = 0;
  return {
    log,
    count: () => count,
    start(label) {
      current?.abort();
      const controller = {
        aborted: false,
        abort() {
          if (this.aborted) return;
          this.aborted = true;
          log.push({ label, event: "aborted-after-dispatch", counted: false });
        }
      };
      current = controller;
      log.push({ label, event: "dispatch" });
      return {
        finish() {
          if (controller.aborted) return;
          count += 1;
          log.push({ label, event: "completed", counted: true, count, stale: label === "save-unrated" });
        }
      };
    },
    skip(label) { log.push({ label, event: "no-dispatch", counted: false }); }
  };
}

const timers = (() => {
  let now = 0; let nextId = 1; const queue = new Map();
  return {
    setTimeout: (cb, ms) => { const id = nextId++; queue.set(id, { at: now + ms, cb }); return id; },
    clearTimeout: (id) => queue.delete(id),
    advance(ms) {
      const target = now + ms;
      for (;;) {
        const due = [...queue.entries()].filter(([, item]) => item.at <= target).sort((a, b) => a[1].at - b[1].at)[0];
        if (!due) break;
        queue.delete(due[0]); now = due[1].at; due[1].cb();
      }
      now = target;
    }
  };
})();

function workout(feedback) {
  return { id: "w", completed: false, exercises: [{ id: "chest", sets: [saved(feedback ? { feedback } : {})] }] };
}

const slow = providerSession();
let live = workout();
const slowScheduler = createAutoNextSetScheduler({
  timers,
  getLive: () => ({ workout: live, activeEntryId: "chest", hasSuggestion: () => false }),
  request: () => { slow.start("rating").finish(); }
});
slow.start("save-unrated");
live = workout({ difficulty: 1 });
slowScheduler.schedule({ workoutId: "w", entryId: "chest", setId: "s" });
timers.advance(1199);
const before = slow.log.length;
timers.advance(1);
console.log("R4_SAVE_THEN_RATE_SLOW", JSON.stringify({
  dispatches: slow.log.filter((item) => item.event === "dispatch").length,
  counted: slow.count(),
  ratingWaited1200: before < slow.log.length,
  log: slow.log
}));

const fast = providerSession();
const saveCall = fast.start("save-unrated");
saveCall.finish();
fast.start("rating").finish();
console.log("R4_SAVE_COMPLETES_BEFORE_RATING", JSON.stringify({ counted: fast.count(), log: fast.log }));

const skipped = providerSession();
skipped.skip("rules-only-or-stop");
console.log("R4_NO_DISPATCH", JSON.stringify({ counted: skipped.count(), log: skipped.log }));

rmSync(build, { recursive: true, force: true });

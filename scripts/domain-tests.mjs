#!/usr/bin/env node

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const rootDir = fileURLToPath(new URL("..", import.meta.url));
const buildDir = join(rootDir, ".training-test-build");

if (existsSync(buildDir)) {
  rmSync(buildDir, { recursive: true, force: true });
}

const tsc = spawnSync(
  process.execPath,
  [
    join(rootDir, "node_modules", "typescript", "bin", "tsc"),
    "--ignoreConfig",
    "--target",
    "ES2022",
    "--module",
    "commonjs",
    "--moduleResolution",
    "node",
    "--ignoreDeprecations",
    "6.0",
    "--lib",
    "ES2022,DOM",
    "--strict",
    "--skipLibCheck",
    "--esModuleInterop",
    "--outDir",
    buildDir,
    "--rootDir",
    join(rootDir, "src", "features", "training"),
    join(rootDir, "src", "features", "training", "types.ts"),
    join(rootDir, "src", "features", "training", "seed.ts"),
    join(rootDir, "src", "features", "training", "scoring.ts"),
    join(rootDir, "src", "features", "training", "planner.ts"),
    join(rootDir, "src", "features", "training", "substitutions.ts"),
    join(rootDir, "src", "features", "training", "adaptiveCoach.ts"),
    join(rootDir, "src", "features", "training", "storage.ts")
  ],
  { cwd: rootDir, encoding: "utf8" }
);

if (tsc.status !== 0) {
  console.error(tsc.stdout);
  console.error(tsc.stderr);
  process.exit(tsc.status ?? 1);
}

const require = createRequire(import.meta.url);
const { exercises, exerciseById } = require(join(buildDir, "seed.js"));
const { scoreMuscleStimulus } = require(join(buildDir, "scoring.js"));
const { buildWeeklyPlan, recommendProgression, suggestRestSeconds } = require(join(buildDir, "planner.js"));
const { suggestSubstitutions } = require(join(buildDir, "substitutions.js"));
const { buildAdaptiveCoachDecision, normalizeTrainingBackup } = require(join(buildDir, "adaptiveCoach.js"));
const { createFreshTrainingData } = require(join(buildDir, "storage.js"));

const bench = exerciseById.get("bench-press");
const legPress = exerciseById.get("leg-press");
const lateralRaise = exerciseById.get("lateral-raise");
assert.ok(bench, "Bench press seed exists");
assert.ok(legPress, "Leg press seed exists");
assert.ok(lateralRaise, "Lateral raise seed exists");

const workout = {
  id: "test-workout",
  date: new Date().toISOString(),
  sessionType: "upper strength",
  blockId: "cutRecomp",
  completed: true,
  exercises: [
    {
      id: "bench-entry",
      exerciseId: "bench-press",
      plannedSets: 4,
      targetRepRange: [4, 6],
      sets: [
        { id: "s1", type: "working", weightKg: 100, reps: 6, rir: 2, rpe: 8, pain: false },
        { id: "s2", type: "working", weightKg: 100, reps: 6, rir: 1, rpe: 9, pain: false },
        { id: "s3", type: "working", weightKg: 100, reps: 5, rir: 1, rpe: 9, pain: false }
      ]
    }
  ]
};

const scores = scoreMuscleStimulus([workout], exercises);
const chestScore = scores.find((score) => score.muscle === "chest");
assert.ok(chestScore.hardSets >= 3, "Bench press contributes hard sets to chest");
assert.notEqual(chestScore.status, "undertrained", "Three hard chest sets reaches at least minimum status");

const substitutions = suggestSubstitutions(legPress, exercises, { fatigued: false, preferSameEquipment: true });
const substitutionNames = substitutions.map((suggestion) => suggestion.exercise.name);
assert.ok(substitutionNames.includes("Hack squat"), "Leg press can swap to hack squat");
assert.ok(substitutionNames.includes("Front squat") || substitutionNames.includes("Split squat"), "Leg press swap keeps quad pattern");

assert.equal(suggestRestSeconds(bench), 210, "Heavy bench defaults to long rest");
assert.equal(suggestRestSeconds(lateralRaise), 75, "Isolation work defaults to shorter rest");
assert.equal(suggestRestSeconds(bench, "explosive"), 150, "Explosive sets keep enough rest for speed");

const profile = {
  id: "test-user",
  heightCm: 198,
  weightKg: 112,
  estimatedBodyFatRange: "20-30%",
  primaryGoals: ["strength", "health", "fatLoss"],
  bodyCompMode: "cut",
  weeklyTrainingAvailability: 4,
  preferredTrainingSplit: "3-day full body",
  cardioPreferences: ["running", "crosstrainer"],
  recoveryPreferences: ["sauna", "cold shower"],
  injuryNotes: "",
  updatedAt: new Date().toISOString()
};
const plan = buildWeeklyPlan(profile, "cutRecomp", new Date("2026-06-15T10:00:00Z"));
assert.equal(plan.days.length, 7, "Planner creates a full week");
assert.equal(plan.days.filter((day) => day.type === "cardio").length, 2, "Planner schedules two cardio days");
assert.ok(plan.days.some((day) => day.type === "recovery"), "Planner keeps a low recovery day");

const progression = recommendProgression(bench, {
  ...workout.exercises[0],
  sets: [
    { id: "p1", type: "working", weightKg: 100, reps: 6, rir: 2, rpe: 8, pain: false },
    { id: "p2", type: "working", weightKg: 100, reps: 6, rir: 2, rpe: 8, pain: false },
    { id: "p3", type: "working", weightKg: 100, reps: 6, rir: 1, rpe: 8.5, pain: false }
  ]
});
assert.match(progression, /add 2.5 kg/i, "Progression recommends a sensible bench increment");

const now = new Date("2026-06-15T10:00:00Z");
const emptyScores = scoreMuscleStimulus([], exercises, now);
const readiness = (patch) => ({
  id: "readiness-test",
  date: now.toISOString(),
  sleepQuality: 3,
  soreness: 3,
  motivation: 3,
  stress: 3,
  pain: false,
  ...patch
});
const adaptiveInput = {
  profile,
  activeBlockId: "cutRecomp",
  plan,
  workouts: [],
  cardio: [],
  recovery: [],
  metrics: [{ id: "metric-test", date: now.toISOString(), recoveryRating: 3 }],
  readiness: readiness({ sleepQuality: 5, soreness: 1, motivation: 5, stress: 1 }),
  muscleScores: emptyScores,
  now
};

const highDecision = buildAdaptiveCoachDecision(adaptiveInput);
assert.equal(highDecision.recommendedOptionId, "planned", "80-100 readiness selects the planned session");
assert.ok(highDecision.readiness.value >= 80, "High check-in lands in the ready threshold");
assert.equal(highDecision.options.length, 3, "Adaptive coach exposes the three approved plan options");

const cautionDecision = buildAdaptiveCoachDecision({
  ...adaptiveInput,
  readiness: readiness({ sleepQuality: 3, soreness: 3, motivation: 3, stress: 3 })
});
assert.equal(cautionDecision.recommendedOptionId, "planned", "60-79 readiness still keeps planned work");
assert.match(cautionDecision.explanation.join(" "), /cap dropsets/i, "Caution readiness explains fatigue caps");

const modifyDecision = buildAdaptiveCoachDecision({
  ...adaptiveInput,
  readiness: readiness({ sleepQuality: 2, soreness: 4, motivation: 2, stress: 4 })
});
assert.equal(modifyDecision.recommendedOptionId, "easier", "40-59 readiness selects easier strength");
assert.ok(modifyDecision.readiness.value >= 40 && modifyDecision.readiness.value < 60, "Modify scenario lands in threshold");

const painDecision = buildAdaptiveCoachDecision({
  ...adaptiveInput,
  readiness: readiness({ sleepQuality: 5, soreness: 1, motivation: 5, stress: 1, pain: true })
});
assert.equal(painDecision.recommendedOptionId, "recovery", "Pain flag overrides high readiness toward recovery");
assert.ok(painDecision.warnings.some((warning) => /Pain was flagged/i.test(warning)), "Pain flag produces a visible warning");

const lowerTomorrowPlan = {
  ...plan,
  days: plan.days.map((day, index) => (index === 1 ? { ...day, type: "lower strength", mainGoal: "Heavy lower tomorrow" } : day))
};
const conflictDecision = buildAdaptiveCoachDecision({
  ...adaptiveInput,
  plan: lowerTomorrowPlan,
  cardio: [{ id: "hard-run", date: now.toISOString(), type: "running", durationMin: 22, rpe: 9, intensity: "hard", intervals: true }]
});
assert.ok(conflictDecision.conflict, "Hard cardio before lower day creates a conflict warning");
assert.ok(conflictDecision.warnings.some((warning) => /Skip intervals/i.test(warning)), "Lower/cardio conflict tells the user what to avoid");

const fatiguedScores = emptyScores.map((score) =>
  score.muscle === "quads" ? { ...score, hardSets: 16, fatigueScore: 17, status: "overdoing" } : score
);
const fatigueDecision = buildAdaptiveCoachDecision({
  ...adaptiveInput,
  muscleScores: fatiguedScores
});
assert.ok(fatigueDecision.fatigueMuscles.includes("quads"), "High fatigue zones feed the decision preview");
assert.ok(fatigueDecision.readiness.factors.some((factor) => factor.id === "muscle-fatigue"), "High fatigue adds a readiness factor");

const v1Backup = {
  version: 1,
  exportedAt: now.toISOString(),
  profile,
  workouts: [],
  cardio: [],
  recovery: [],
  metrics: []
};
const normalized = normalizeTrainingBackup(v1Backup, now);
assert.equal(normalized.version, 2, "V1 backups upgrade to V2");
assert.equal(normalized.readiness.length, 0, "Missing V1 readiness imports as an empty V2 store");
assert.equal(normalized.coachNotes.length, 0, "Missing V1 coach notes import as an empty V2 store");
assert.equal(normalized.coachProviderConfig.mode, "rulesOnly", "Provider config defaults to rules-only");
assert.equal(normalized.coachProviderConfig.enabled, false, "Provider interface never enables live calls by default");

const fresh = createFreshTrainingData(now);
assert.equal(fresh.version, 2, "Fresh local data uses V2 backup shape");
assert.equal(fresh.profile.name, "", "Fresh local profile does not pre-fill a personal name");
assert.equal(fresh.profile.heightCm, 0, "Fresh local profile does not pre-fill height");
assert.equal(fresh.profile.weightKg, 0, "Fresh local profile does not pre-fill body weight");
assert.equal(fresh.workouts.length, 0, "Fresh local data starts without workout history");
assert.equal(fresh.cardio.length, 0, "Fresh local data starts without cardio history");
assert.equal(fresh.recovery.length, 0, "Fresh local data starts without recovery history");
assert.equal(fresh.metrics.length, 0, "Fresh local data starts without body metrics");
assert.equal(fresh.readiness.length, 0, "Fresh local data starts without saved readiness check-ins");
assert.equal(fresh.coachNotes.length, 0, "Fresh local data starts without saved coach notes");
assert.equal(fresh.coachProviderConfig.mode, "rulesOnly", "Fresh local data keeps the rules-only coach provider");

const storageSource = readFileSync(join(rootDir, "src", "features", "training", "storage.ts"), "utf8");
assert.match(storageSource, /const DB_VERSION = 2;/, "IndexedDB storage is bumped to v2");
assert.match(storageSource, /"readiness"/, "Storage migration includes readiness store");
assert.match(storageSource, /"coachNotes"/, "Storage migration includes coach notes store");
assert.match(storageSource, /"coachProvider"/, "Storage migration includes provider settings store");
assert.match(storageSource, /normalizeTrainingBackup/, "Backup import/export path normalizes V1 and V2 data");
assert.match(storageSource, /createFreshTrainingData/, "Storage exposes a fresh first-run data factory");
assert.match(storageSource, /resetTrainingData/, "Storage exposes a reset helper");
assert.match(storageSource, /loadDemoTrainingData/, "Storage keeps demo loading explicit");
assert.doesNotMatch(storageSource, /const data = createDemoData\(\);[\s\S]*await putMany\(db, "profile", \[data\.profile\]\);/, "First-run storage does not auto-seed demo data");

const resetSource = readFileSync(join(rootDir, "src", "app", "training", "reset", "page.tsx"), "utf8");
assert.match(resetSource, /indexedDB\.deleteDatabase\("ssk-training-companion"\)/, "Reset route clears the training IndexedDB database");
assert.match(resetSource, /training-companion-/, "Reset route still clears training caches");

console.log("Training domain tests passed: scoring, substitutions, rest, planner, progression and adaptive coach.");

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
    join(rootDir, "src", "features", "training", "workoutIntegrity.ts"),
    join(rootDir, "src", "features", "training", "exercisePreview.ts"),
    join(rootDir, "src", "features", "training", "exerciseLibraryAi.ts"),
    join(rootDir, "src", "features", "training", "seed.ts"),
    join(rootDir, "src", "features", "training", "scoring.ts"),
    join(rootDir, "src", "features", "training", "restAlertCues.ts"),
    join(rootDir, "src", "features", "training", "readinessFreshness.ts"),
    join(rootDir, "src", "features", "training", "trainingContext.ts"),
    join(rootDir, "src", "features", "training", "planner.ts"),
    join(rootDir, "src", "features", "training", "ratingOutcome.ts"),
    join(rootDir, "src", "features", "training", "amrapPlan.ts"),
    join(rootDir, "src", "features", "training", "substitutions.ts"),
    join(rootDir, "src", "features", "training", "adaptiveCoach.ts"),
    join(rootDir, "src", "features", "training", "customWorkout.ts"),
    join(rootDir, "src", "features", "training", "profileSetup.ts"),
    join(rootDir, "src", "features", "training", "sessionBriefing.ts"),
    join(rootDir, "src", "features", "training", "progressSummary.ts"),
    join(rootDir, "src", "features", "training", "aiCoach.ts"),
    join(rootDir, "src", "features", "training", "aiCosts.ts"),
    join(rootDir, "src", "features", "training", "storage.ts"),
    join(rootDir, "src", "features", "training", "syncMerge.ts"),
    join(rootDir, "src", "features", "training", "workoutPace.ts"),
    join(rootDir, "src", "features", "training", "calibrationRewardRules.ts"),
    join(rootDir, "src", "features", "training", "exerciseGrips.ts"),
    join(rootDir, "src", "features", "training", "trainingLedger.ts"),
    join(rootDir, "src", "features", "training", "aiStats.ts")
  ],
  { cwd: rootDir, encoding: "utf8" }
);

if (tsc.status !== 0) {
  console.error(tsc.stdout);
  console.error(tsc.stderr);
  process.exit(tsc.status ?? 1);
}

const require = createRequire(import.meta.url);
const { freeExerciseDbExerciseIdByLocalId, getFreeExerciseDbExerciseId, hasTrustedExternalExerciseNameMatch } = require(join(buildDir, "exercisePreview.js"));
const { exercises, exerciseById, mergeCustomExercises, trainingBlocks } = require(join(buildDir, "seed.js"));
const { LIBRARY_EXERCISE_RESPONSE_SCHEMA, buildCustomExerciseId, validateLibraryExerciseAiResponse } = require(join(buildDir, "exerciseLibraryAi.js"));
const { buildRecentMuscleRecovery, calculateVolumeLoad, getSetTargetDeviationPct, scoreMuscleStimulus, summarizeWeeklyCardio } = require(join(buildDir, "scoring.js"));
const { countsTowardPerformance, countsTowardPlannedWork, getCompletedPlannedWorkSetCount } = require(join(buildDir, "setSemantics.js"));
const { buildTrainingContext, deriveActiveCycleBlock, nextTrainingBlock, trainingBlockTargets } = require(join(buildDir, "trainingContext.js"));
const { buildDeterministicNextSetSuggestion, buildPersonalizedWorkoutDraft, buildSetTargetSnapshot, buildWeeklyPlan, buildWorkoutWarmupPlan, createManualExerciseEntry, estimateWorkoutDuration, generateWarmupSets, getRecentAssistancePreference, recommendProgression, suggestRestRecommendation, suggestRestSeconds, supportsPerHandLogging } = require(join(buildDir, "planner.js"));
const { buildTrainingDurationPolicy } = require(join(buildDir, "durationPolicy.js"));
const { getCrossedRestAlertCue, getInitialRestAlertCue, getRestAlertSoundTiming, restAlertCues, restAlertSoundCues, restSoundClockAction } = require(join(buildDir, "restAlertCues.js"));
const { isReadinessCheckInFresh, localDateKey } = require(join(buildDir, "readinessFreshness.js"));
const { suggestSubstitutions } = require(join(buildDir, "substitutions.js"));
const { buildAdaptiveCoachDecision, normalizeTrainingBackup } = require(join(buildDir, "adaptiveCoach.js"));
const { formatCardioType } = require(join(buildDir, "types.js"));
const { createFreshTrainingData } = require(join(buildDir, "storage.js"));
const { estimateAiCost, estimateAiSessionCost, formatAiCostRange } = require(join(buildDir, "aiCosts.js"));
const { createDefaultGamificationState, completeMomentumQuest, getMomentumTotals, redeemMomentumReward, normalizeGamificationState, setHabitEnabled, removeMomentumQuest, addCatalogReward, awardCalibrationPoints, HABIT_CATALOG } = require(join(buildDir, "gamification.js"));
const { getContextualLoadCeiling, getExerciseHistorySamples, selectContextualLoadReference } = require(join(buildDir, "loadPrescription.js"));
const { buildRulesCoachChatResponse, buildRulesFallbackResponse, COACH_CHAT_RESPONSE_SCHEMA, friendlyCoachDraftValidationMessage, getCoachDraftValidationIssue, getCoachModelForMode, sanitizeCoachChatRequest, sanitizeCoachDraftRequest, sanitizeNextSetCoachRequest, validateCoachAdviceResponse, validateCoachChatResponse, validateCoachDraftResponse, validateNextSetCoachResponse, validateReviewableRejectedCoachDraftResponse, NEXT_SET_RESPONSE_SCHEMA, TRAINING_COACH_RESPONSE_SCHEMA } = require(join(buildDir, "aiCoach.js"));

const bench = exerciseById.get("bench-press");
const deadlift = exerciseById.get("conventional-deadlift");
const legPress = exerciseById.get("leg-press");
const lateralRaise = exerciseById.get("lateral-raise");
const farmerWalk = exerciseById.get("farmer-s-walk");
const crosstrainer = exerciseById.get("crosstrainer-easy");
const facePull = exerciseById.get("face-pull");
const overheadPress = exerciseById.get("overhead-press");
const pullUp = exerciseById.get("pull-up");
const requestedFavoriteExerciseIds = [
  "standing-cable-fly",
  "high-to-low-cable-fly",
  "low-to-high-cable-fly",
  "single-arm-cable-row",
  "kneeling-high-pulley-row",
  "straight-arm-pulldown",
  "ab-crunch-machine",
  "exercise-ball-crunch",
  "russian-dip",
  "spiderman-crawl",
  "mountain-climber",
  "forearm-plank-foam-roller-step-over",
  "forearm-plank-scissor-kicks"
];
assert.ok(bench, "Bench press seed exists");
assert.ok(deadlift, "Conventional deadlift seed exists");
assert.ok(legPress, "Leg press seed exists");
assert.ok(lateralRaise, "Lateral raise seed exists");
assert.ok(farmerWalk, "Farmer's walk seed exists");
assert.ok(crosstrainer, "Crosstrainer seed exists");
assert.ok(facePull, "Face pull seed exists");
assert.ok(overheadPress, "Overhead press seed exists");
assert.ok(pullUp, "Pull-up seed exists");
for (const exerciseId of requestedFavoriteExerciseIds) {
  assert.ok(exerciseById.get(exerciseId), `${exerciseId} is seeded in the exercise library`);
}

const freshnessCheckIn = {
  id: "freshness-check-in",
  date: new Date(2026, 7, 28, 8, 0).toISOString(),
  sleepQuality: 4,
  soreness: 2,
  motivation: 4,
  stress: 2,
  pain: false
};
const freshnessWorkout = {
  id: "freshness-workout",
  date: new Date(2026, 7, 28, 9, 0).toISOString(),
  sessionType: "full body",
  blockId: "cutRecomp",
  exercises: [],
  completed: true,
  completedAt: new Date(2026, 7, 28, 10, 0).toISOString(),
  postSession: { sessionRpe: 7 }
};
assert.equal(isReadinessCheckInFresh({ readiness: [freshnessCheckIn], workouts: [], now: new Date(2026, 7, 28, 9, 0) }), true, "A same-day check-in stays fresh before a completed workout");
assert.equal(isReadinessCheckInFresh({ readiness: [freshnessCheckIn], workouts: [freshnessWorkout], now: new Date(2026, 7, 28, 10, 59) }), true, "A pre-workout check-in stays fresh for 59 minutes after the post-session check");
assert.equal(isReadinessCheckInFresh({ readiness: [freshnessCheckIn], workouts: [freshnessWorkout], now: new Date(2026, 7, 28, 11, 0) }), false, "A pre-workout check-in is stale at exactly 60 minutes");
assert.equal(isReadinessCheckInFresh({ readiness: [{ ...freshnessCheckIn, id: "later-check-in", date: new Date(2026, 7, 28, 11, 1).toISOString() }], workouts: [freshnessWorkout], now: new Date(2026, 7, 28, 12, 0) }), true, "A check-in saved after the workout resets freshness");
assert.equal(isReadinessCheckInFresh({ readiness: [freshnessCheckIn], workouts: [], now: new Date(2026, 7, 29, 0, 1) }), false, "Freshness does not cross local midnight");
assert.equal(isReadinessCheckInFresh({ readiness: [freshnessCheckIn], workouts: [{ ...freshnessWorkout, postSession: undefined }], now: new Date(2026, 7, 28, 12, 0) }), true, "A workout without a post-session check does not start the freshness countdown");
assert.equal(localDateKey(new Date(2026, 7, 28, 23, 59)), "2026-08-28", "Readiness freshness uses the local calendar date");

assert.equal(formatCardioType("rowing"), "Rowing", "Rowing has a human-readable cardio label");
assert.equal(formatCardioType("stairClimber"), "Stair climber", "Stair climber has a human-readable cardio label");
assert.equal(formatCardioType("skiErg"), "SkiErg", "SkiErg has a human-readable cardio label");
const expandedCardioSummary = summarizeWeeklyCardio([
  { id: "row", date: new Date().toISOString(), type: "rowing", durationMin: 20, rpe: 6, intensity: "moderate", intervals: false },
  { id: "stairs", date: new Date().toISOString(), type: "stairClimber", durationMin: 15, rpe: 8, intensity: "hard", intervals: true },
  { id: "ski", date: new Date().toISOString(), type: "skiErg", durationMin: 10, rpe: 4, intensity: "easy", intervals: false }
], new Date());
assert.equal(expandedCardioSummary.totalMinutes, 45, "New cardio types count toward weekly duration");
assert.equal(expandedCardioSummary.hardMinutes, 15, "New cardio types count toward weekly intensity totals");
assert.equal(expandedCardioSummary.runs, 0, "New cardio types do not change run counters");
assert.equal(expandedCardioSummary.crosstrainer, 0, "New cardio types do not change crosstrainer counters");
assert.ok(exerciseById.get("high-to-low-cable-fly").equipment.includes("cable"), "High-to-low cable fly is available as cable chest work");
assert.ok(exerciseById.get("low-to-high-cable-fly").primaryMuscles.includes("chest"), "Low-to-high cable fly targets chest");
assert.ok(exerciseById.get("straight-arm-pulldown").primaryMuscles.includes("lats"), "Straight-arm pulldown adds efficient cable lat work");
assert.ok(exerciseById.get("single-arm-cable-row").primaryMuscles.includes("upperBackTraps"), "Single-arm cable row adds cable upper-back work");
assert.ok(exerciseById.get("ab-crunch-machine").equipment.includes("machine"), "Ab crunch machine matches available gym equipment");
assert.ok(exerciseById.get("exercise-ball-crunch").equipment.includes("pilates ball"), "Exercise ball crunch supports the user's pilates ball preference");
assert.ok(exerciseById.get("russian-dip").warnings.some((warning) => /wrist|shoulder/i.test(warning)), "Russian dip carries wrist/shoulder caution");
assert.ok(exerciseById.get("forearm-plank-foam-roller-step-over").equipment.includes("foam roller"), "Foam-roller plank step-over matches the described setup");

const aiCatalog = exercises.map((exercise) => ({
  id: exercise.id,
  name: exercise.name,
  category: exercise.category,
  movementPattern: exercise.movementPattern,
  primaryMuscles: exercise.primaryMuscles,
  secondaryMuscles: exercise.secondaryMuscles,
  equipment: exercise.equipment,
  riskLevel: exercise.riskLevel,
  mainLift: exercise.mainLift,
  goals: exercise.goals,
  suggestedRepRange: exercise.suggestedRepRange,
  suggestedRestSeconds: exercise.suggestedRestSeconds,
  suitableForDropsets: exercise.suitableForDropsets,
  suitableForSupersets: exercise.suitableForSupersets
}));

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
assert.deepEqual([chestScore.targetMin, chestScore.targetMax], [6, 10], "Cut/recomp chest coverage uses its phase target range");
const hypertrophyChestScore = scoreMuscleStimulus([workout], exercises, new Date(), "hypertrophy").find((score) => score.muscle === "chest");
assert.deepEqual([hypertrophyChestScore.targetMin, hypertrophyChestScore.targetMax], [10, 14], "Hypertrophy support raises the intended chest volume range");

const substitutions = suggestSubstitutions(legPress, exercises, { fatigued: false, preferSameEquipment: true });
const substitutionNames = substitutions.map((suggestion) => suggestion.exercise.name);
assert.ok(substitutionNames.includes("Hack squat"), "Leg press can swap to hack squat");
assert.ok(substitutionNames.includes("Front squat") || substitutionNames.includes("Split squat"), "Leg press swap keeps quad pattern");

assert.equal(suggestRestSeconds(bench), 210, "Heavy bench defaults to long rest");
assert.equal(suggestRestSeconds(lateralRaise), 75, "Isolation work defaults to shorter rest");
assert.equal(suggestRestSeconds(bench, "explosive"), 150, "Explosive sets keep enough rest for speed");
assert.match(suggestRestRecommendation(bench, "working", "strength").reason, /Heavy strength set/i, "Heavy strength rests explain force-output priority");
assert.match(suggestRestRecommendation(lateralRaise, "dropset", "hypertrophy").reason, /Dropset/i, "Dropset rests explain the short accessory reset");
const pairedBenchRest = suggestRestRecommendation(bench, "superset", "strength", true);
assert.ok(pairedBenchRest.seconds >= 180, "Strength supersets still keep a sensible long rest");
assert.match(pairedBenchRest.reason, /paired|superset/i, "Superset rest explains the paired-work adjustment");
assert.equal(hasTrustedExternalExerciseNameMatch("Overhead press", "Clean and pulls"), false, "Preview matching rejects unrelated external names despite similar training category");
assert.equal(hasTrustedExternalExerciseNameMatch("Bench press", "Barbell Bench Press"), true, "Preview matching accepts strong external name matches");
assert.equal(getFreeExerciseDbExerciseId("cable-fly"), "Flat_Bench_Cable_Flyes", "Cable fly maps to flat cable fly instead of incline cable fly");
assert.equal(getFreeExerciseDbExerciseId("high-to-low-cable-fly"), "Cable_Crossover", "High-to-low cable fly maps to cable crossover media");
assert.equal(getFreeExerciseDbExerciseId("low-to-high-cable-fly"), "Low_Cable_Crossover", "Low-to-high cable fly maps to low cable crossover media");
assert.equal(getFreeExerciseDbExerciseId("straight-arm-pulldown"), "Straight-Arm_Pulldown", "Straight-arm pulldown maps to matching Free Exercise DB media");
assert.equal(getFreeExerciseDbExerciseId("ab-crunch-machine"), "Ab_Crunch_Machine", "Ab crunch machine maps to matching machine media");
assert.equal(getFreeExerciseDbExerciseId("exercise-ball-crunch"), "Exercise_Ball_Crunch", "Exercise ball crunch maps to matching ball media");
assert.equal(getFreeExerciseDbExerciseId("spiderman-crawl"), "Spider_Crawl", "Spiderman crawl maps to spider crawl media");
assert.equal(getFreeExerciseDbExerciseId("mountain-climber"), "Mountain_Climbers", "Mountain climber maps to matching conditioning media");
assert.equal(getFreeExerciseDbExerciseId("russian-dip"), undefined, "Russian dip stays local because Free Exercise DB lacks a true Russian dip media match");
assert.equal(getFreeExerciseDbExerciseId("forearm-plank-scissor-kicks"), undefined, "Forearm plank scissor kicks stay local instead of showing lying scissor kick media");
assert.equal(getFreeExerciseDbExerciseId("overhead-press"), "Standing_Military_Press", "Overhead press maps to the standing press media entry");
assert.equal(getFreeExerciseDbExerciseId("pec-deck"), "Butterfly", "Pec deck maps to the matching machine fly media entry");
assert.ok(Object.keys(freeExerciseDbExerciseIdByLocalId).length >= 50, "Seeded exercise library has broad explicit Free Exercise DB coverage");

const plannedEntry = (exerciseId, plannedSets = 3) => ({
  id: `${exerciseId}-planned`,
  exerciseId,
  plannedSets,
  targetRepRange: [6, 10],
  sets: []
});

const shoulderWarmup = buildWorkoutWarmupPlan({
  sessionType: "upper strength",
  exercises: [plannedEntry("overhead-press", 4), plannedEntry("lateral-raise", 3), plannedEntry("face-pull", 2)]
});
const shoulderWarmupText = shoulderWarmup.steps.map((step) => `${step.tool} ${step.label} ${step.cue}`).join(" ");
assert.match(shoulderWarmup.title, /shoulder|press/i, "Shoulder-heavy workouts get shoulder-specific warmup title");
assert.match(shoulderWarmupText, /stick|dowel/i, "Shoulder-heavy workouts suggest stick or dowel prep");
assert.match(shoulderWarmupText, /band external rotations/i, "Shoulder-heavy workouts suggest band cuff prep");
assert.match(shoulderWarmupText, /Ramp Overhead press/i, "Shoulder-heavy workouts ramp the planned main lift");

const lowerWarmup = buildWorkoutWarmupPlan({
  sessionType: "lower strength",
  exercises: [plannedEntry("conventional-deadlift", 3), plannedEntry("leg-press", 4)]
});
const lowerWarmupText = lowerWarmup.steps.map((step) => `${step.tool} ${step.label} ${step.cue}`).join(" ");
assert.match(lowerWarmup.title, /hip|knee|lower/i, "Lower-heavy workouts get lower-body warmup title");
assert.match(lowerWarmupText, /kettlebell/i, "Lower-heavy workouts suggest kettlebell prep");
assert.match(lowerWarmupText, /Bodyweight squat/i, "Lower-heavy workouts suggest bodyweight squat prep");
assert.doesNotMatch(lowerWarmupText, /Band external rotations/i, "Lower-heavy workouts do not default to shoulder cuff prep");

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

const contextBundle = ({ workouts = [], cardio = [], recovery = [], metrics = adaptiveInput.metrics, readinessPatch = {}, nowDate = now, muscleScores, activeBlockId = "cutRecomp" } = {}) => {
  const nextReadiness = readiness({ date: nowDate.toISOString(), ...readinessPatch });
  const nextMuscleScores = muscleScores ?? scoreMuscleStimulus(workouts, exercises, nowDate);
  const trainingContext = buildTrainingContext({
    profile,
    activeBlockId,
    workouts,
    cardio,
    recovery,
    metrics,
    readiness: nextReadiness,
    muscleScores: nextMuscleScores,
    now: nowDate
  });

  return { readiness: nextReadiness, muscleScores: nextMuscleScores, trainingContext };
};

const highDecision = buildAdaptiveCoachDecision(adaptiveInput);
assert.equal(highDecision.recommendedOptionId, "planned", "80-100 readiness selects the planned session");
assert.ok(highDecision.readiness.value >= 80, "High check-in lands in the ready threshold");
assert.equal(highDecision.options.length, 4, "Adaptive coach exposes planned, easier, short add-on, and recovery options");

const cardioDayPlan = { ...plan, days: [{ ...plan.days[0], type: "cardio", mainGoal: "Optional easy crosstrainer or walk", estimatedDurationMin: 30, fatigueRating: 1 }, ...plan.days.slice(1)] };
const cardioDayDefault = buildAdaptiveCoachDecision({ ...adaptiveInput, plan: cardioDayPlan });
assert.equal(cardioDayDefault.options.find((option) => option.id === "planned").sessionType, "cardio", "Without an effort intent a planned cardio day stays cardio");
const cardioDayHeavy = buildAdaptiveCoachDecision({ ...adaptiveInput, plan: cardioDayPlan, readiness: { ...adaptiveInput.readiness, effortIntent: 5 } });
const heavyPlanned = cardioDayHeavy.options.find((option) => option.id === "planned");
assert.equal(cardioDayHeavy.recommendedOptionId, "planned", "Heavy intent keeps the planned option on a ready day");
assert.notEqual(heavyPlanned.sessionType, "cardio", "Heavy intent turns a planned easy-cardio day into strength work");
const heavyPainDecision = buildAdaptiveCoachDecision({ ...adaptiveInput, plan: cardioDayPlan, readiness: { ...adaptiveInput.readiness, effortIntent: 5, pain: true } });
assert.equal(heavyPainDecision.recommendedOptionId, "recovery", "Heavy intent never overrides a pain flag");
const lightDecision = buildAdaptiveCoachDecision({ ...adaptiveInput, readiness: { ...adaptiveInput.readiness, effortIntent: 1 } });
assert.equal(lightDecision.recommendedOptionId, "easier", "Very light intent selects the lower-fatigue variant");

const plannedOption = highDecision.options.find((option) => option.id === "planned");
const easierOption = highDecision.options.find((option) => option.id === "easier");
const addonOption = highDecision.options.find((option) => option.id === "addon");
const recoveryOption = highDecision.options.find((option) => option.id === "recovery");
assert.ok(plannedOption, "Planned option exists");
assert.ok(easierOption, "Easier option exists");
assert.ok(addonOption, "Short add-on option exists");
assert.ok(recoveryOption, "Recovery option exists");

const freshDraft = buildPersonalizedWorkoutDraft({
  ...adaptiveInput,
  blockId: "cutRecomp",
  option: plannedOption,
  readinessScore: highDecision.readiness
});
assert.ok(freshDraft.exercises.length >= 4, "Fresh user still gets a useful starter workout suggestion");
assert.notEqual(freshDraft.estimatedDurationMin, 35, "Fresh planned workouts no longer inherit the old 35-minute floor");
assert.equal(freshDraft.durationMin, estimateWorkoutDuration(freshDraft), "Fresh draft duration comes from planned work and rest");
assert.ok(freshDraft.exercises.every((entry) => entry.whyIncluded && entry.targetRir && entry.targetRpe), "Personalized draft carries reasons and target effort");
assert.ok(freshDraft.exercises.every((entry) => entry.sets.length === 0), "Suggested workouts do not fake completed set logs");
const freshMainLift = freshDraft.exercises.find((entry) => exerciseById.get(entry.exerciseId)?.mainLift && entry.trainingFocus === "strength");
assert.ok(!freshMainLift || freshMainLift.plannedSets >= 3, "Normal main strength lifts keep at least three working sets");
assert.notEqual(generateWarmupSets(freshDraft.exercises[0].recommendedWeightKg ?? 0)[1].weightKg, 40, "Fresh warmups do not fall back to hardcoded 100 kg");
const freshHeavyLowerCount = freshDraft.exercises.filter((entry) => {
  const exercise = exerciseById.get(entry.exerciseId);
  return exercise?.mainLift && (exercise.movementPattern === "squat" || exercise.movementPattern === "hinge" || exercise.movementPattern === "singleLeg");
}).length;
assert.ok(freshHeavyLowerCount <= 1, "Fresh full-body drafts avoid stacking multiple heavy lower anchors");
const fourSetBenchDuration = estimateWorkoutDuration({
  id: "duration-four-sets",
  date: now.toISOString(),
  sessionType: "upper strength",
  blockId: "strength",
  completed: false,
  exercises: [plannedEntry("bench-press", 4), plannedEntry("cable-row", 3)]
});
const twoSetBenchDuration = estimateWorkoutDuration({
  id: "duration-two-sets",
  date: now.toISOString(),
  sessionType: "upper strength",
  blockId: "strength",
  completed: false,
  exercises: [plannedEntry("bench-press", 2), plannedEntry("cable-row", 2)]
});
assert.ok(fourSetBenchDuration > twoSetBenchDuration, "Duration responds to planned set count before any rows are logged");
const warmupDuration = estimateWorkoutDuration({
  id: "duration-with-warmup",
  date: now.toISOString(),
  sessionType: "upper strength",
  blockId: "strength",
  completed: false,
  exercises: [{ ...plannedEntry("bench-press", 3), sets: [{ id: "warmup-row", type: "warmup", weightKg: 40, reps: 8, pain: false }] }]
});
const noWarmupDuration = estimateWorkoutDuration({
  id: "duration-without-warmup",
  date: now.toISOString(),
  sessionType: "upper strength",
  blockId: "strength",
  completed: false,
  exercises: [plannedEntry("bench-press", 3)]
});
assert.ok(warmupDuration >= noWarmupDuration, "Warmup rows add time without replacing planned working sets");
const { buildWorkoutTiming, getWorkoutRestAfterSet, getEntryRestRecommendation } = require(join(buildDir, "planner.js"));
const timingEntry = { ...plannedEntry("biceps-curl", 3), targetRepRange: [10, 10], restSeconds: 90, targetRir: 3, targetRpe: 7 };
const timingWorkout = (entries) => ({ sessionType: "full body", exercises: entries });
const exactTiming = buildWorkoutTiming(timingWorkout([timingEntry]));
assert.equal(exactTiming.workSeconds, 120, "Three ten-rep accessory sets each take 10 seconds setup plus 30 seconds work");
assert.equal(exactTiming.restSeconds, 180, "Three sets have two rests, never a rest after the final set");
assert.equal(exactTiming.transitionSeconds, 0);
assert.equal(exactTiming.totalSeconds, exactTiming.warmupSeconds + 300);
assert.equal(exactTiming.durationMin, Math.ceil(exactTiming.totalSeconds / 60), "Minute display rounds up rather than understating time in five-minute buckets");
assert.equal(buildWorkoutTiming(timingWorkout([{ ...timingEntry, restSeconds: 180 }])).restSeconds, 360);
assert.equal(buildWorkoutTiming(timingWorkout([{ ...timingEntry, targetRepRange: [20, 20] }])).workSeconds, 210, "Higher reps take more time");
const slowSet = { id: "slow", type: "working", reps: 10, tempo: "3-1-1-0", restSeconds: 150, pain: false };
const slowTiming = buildWorkoutTiming(timingWorkout([{ ...timingEntry, sets: [slowSet] }]));
assert.equal(slowTiming.workSeconds, 140, "Explicit tempo changes the actual set, without slowing all future sets");
assert.equal(slowTiming.restSeconds, 240, "Per-set rest overrides the entry's default");
const lastSet = { id: "last", type: "working", reps: 10, rir: 3, rpe: 7, restSeconds: 180, pain: false, completedAt: now.toISOString() };
const finishedEntry = { ...timingEntry, plannedSets: 1, sets: [lastSet] };
const unrelatedEntry = { ...plannedEntry("leg-extension", 1), targetRir: 3, targetRpe: 7 };
assert.ok(exerciseById.has(unrelatedEntry.exerciseId));
const shortTransition = getWorkoutRestAfterSet(timingWorkout([finishedEntry, unrelatedEntry]), finishedEntry, lastSet);
assert.equal(shortTransition.kind, "transition");
assert.ok(shortTransition.seconds < 180 && shortTransition.seconds >= 45, "Non-interfering work uses a shorter transition with time to set up");
assert.match(shortTransition.reason, /Non-competing/);
const overlappingEntry = { ...plannedEntry("hammer-curl", 1) };
assert.ok(exerciseById.has(overlappingEntry.exerciseId));
assert.equal(getWorkoutRestAfterSet(timingWorkout([finishedEntry, overlappingEntry]), finishedEntry, lastSet).seconds, 180, "Shared primary muscles retain recovery");
assert.equal(getWorkoutRestAfterSet(timingWorkout([finishedEntry, plannedEntry("cable-row", 1)]), finishedEntry, lastSet).seconds, 180, "Primary-to-secondary muscle overlap also retains recovery");
const hardLastSet = { ...lastSet, rpe: 9 };
const hardFinished = { ...finishedEntry, sets: [hardLastSet] };
assert.equal(getWorkoutRestAfterSet(timingWorkout([hardFinished, unrelatedEntry]), hardFinished, hardLastSet).seconds, 180, "A demanding last set does not get rushed just because the next muscle differs");
const systemicSet = { ...lastSet, rpe: 8 };
const systemicEntry = { ...finishedEntry, exerciseId: "trap-bar-deadlift", intensityZone: "heavy", targetRpe: 8, sets: [systemicSet] };
assert.equal(getWorkoutRestAfterSet(timingWorkout([systemicEntry, plannedEntry("bench-press", 1)]), systemicEntry, systemicSet).seconds, 120, "Heavy whole-body fatigue retains a longer transition even with unrelated target muscles");
assert.equal(getWorkoutRestAfterSet(timingWorkout([finishedEntry]), finishedEntry, lastSet).seconds, 0, "No timer is needed after finishing the workout");
const unfinishedEntry = { ...timingEntry, sets: [lastSet] };
assert.equal(getWorkoutRestAfterSet(timingWorkout([unfinishedEntry, unrelatedEntry]), unfinishedEntry, lastSet).seconds, 180, "Work remaining on the same exercise keeps the full per-set rest");
const pairA = { ...timingEntry, plannedSets: 2, supersetGroupId: "timing-pair", supersetRestSeconds: 90, restSeconds: undefined };
const pairB = { ...unrelatedEntry, plannedSets: 3, targetRepRange: [10, 10], supersetGroupId: "timing-pair", supersetRestSeconds: 90 };
const timingCatalog = [
  { ...exerciseById.get(pairA.exerciseId), equipment: ["station-a"] },
  { ...exerciseById.get(pairB.exerciseId), equipment: ["station-b"] }
];
const unequalPair = buildWorkoutTiming(timingWorkout([pairA, pairB]), timingCatalog);
assert.equal(unequalPair.workSeconds, 200, "Unequal supersets count two plus three sets, not six sets");
assert.equal(unequalPair.restSeconds, 180, "Superset rounds and the unpaired final repeat each get recovery");
assert.equal(unequalPair.transitionSeconds, 60, "Two short station changes are counted separately from round rest");
const firstPairSet = { ...lastSet, restSeconds: 90 };
const savedPairA = { ...pairA, sets: [firstPairSet] };
assert.equal(getWorkoutRestAfterSet(timingWorkout([savedPairA, pairB]), savedPairA, firstPairSet, timingCatalog).seconds, 30, "First superset leg gets a short non-competing changeover");
const savedPairB = { ...pairB, sets: [{ ...firstPairSet, id: "pair-b" }] };
assert.equal(getWorkoutRestAfterSet(timingWorkout([savedPairA, savedPairB]), savedPairB, savedPairB.sets[0], timingCatalog).seconds, 90, "End of the round keeps the pair's full rest");
const longPairA = { ...savedPairA, sets: [{ ...firstPairSet, restSeconds: 150 }] };
assert.equal(getWorkoutRestAfterSet(timingWorkout([longPairA, savedPairB]), savedPairB, savedPairB.sets[0], timingCatalog).seconds, 150, "Round recovery honors a longer per-set rest on either leg");
const cardioTiming = buildWorkoutTiming(timingWorkout([{ ...plannedEntry("crosstrainer-easy", 2), sets: [
  { id: "walk-1", type: "working", reps: 3, durationMin: 3, pain: false },
  { id: "walk-2", type: "working", reps: 5, durationMin: 5, pain: false }
] }]));
assert.equal(cardioTiming.workSeconds, 480, "Multiple cardio bouts sum their actual durations");
assert.equal(cardioTiming.restSeconds, 0, "Continuous cardio has no invented strength rest");
assert.equal(buildWorkoutTiming(timingWorkout([])).durationMin, 0, "Rest-only plans do not invent a ten-minute workout");
assert.equal(buildWorkoutTiming(timingWorkout([{ ...timingEntry, skipped: true }])).durationMin, 0);
assert.equal(getEntryRestRecommendation(timingEntry, exerciseById.get(timingEntry.exerciseId)).seconds, 90);
const warmupProgressEntry = {
  ...plannedEntry("bench-press", 3),
  sets: [
    { id: "warmup-complete", type: "warmup", weightKg: 40, reps: 8, pain: false, completedAt: now.toISOString() },
    { id: "working-complete", type: "working", weightKg: 80, reps: 6, pain: false, completedAt: now.toISOString() }
  ]
};
assert.equal(getCompletedPlannedWorkSetCount(warmupProgressEntry), 1, "Warmups never advance planned working-set progress");
assert.equal(warmupProgressEntry.sets.filter(countsTowardPlannedWork).length, 1, "Only non-warmup rows occupy planned work slots");
assert.equal(warmupProgressEntry.sets.filter(countsTowardPerformance).length, 1, "Warmups never become performance evidence");
assert.equal(calculateVolumeLoad({ exercises: [warmupProgressEntry] }), 480, "Warmup load is excluded from completed external-load volume");
const freshFullBodyDraft = buildPersonalizedWorkoutDraft({
  ...adaptiveInput,
  blockId: "cutRecomp",
  option: { ...plannedOption, sessionType: "full body" },
  readinessScore: highDecision.readiness
});
const freshMainLiftCount = freshFullBodyDraft.exercises.filter((entry) => exerciseById.get(entry.exerciseId)?.mainLift).length;
assert.ok(freshMainLiftCount <= 3, "Fresh full-body drafts use accessories after the main lower/push/pull anchors");
const plannedDropsetEntries = freshDraft.exercises.filter((entry) => entry.plannedSetTypes?.includes("dropset"));
assert.ok(plannedDropsetEntries.length <= 1, "Planned dropsets are occasional, not a default style");
if (plannedDropsetEntries.length === 1) {
  const dropsetEntry = plannedDropsetEntries[0];
  const dropsetExercise = exerciseById.get(dropsetEntry.exerciseId);
  assert.equal(dropsetEntry.plannedSetTypes.at(-1), "dropset", "Planned dropsets only mark the final set");
  assert.ok(dropsetExercise?.suitableForDropsets && !dropsetExercise.mainLift && dropsetExercise.riskLevel === "low", "Planned dropsets stay on low-risk accessories");
  assert.match(`${dropsetEntry.notes} ${freshDraft.notes}`, /optional|stop before form breaks|fatigue/i, "Dropset copy tells the user it is optional and form-limited");
}

const fiftyMinuteDecision = buildAdaptiveCoachDecision({
  ...adaptiveInput,
  readiness: readiness({ sleepQuality: 5, soreness: 1, motivation: 5, stress: 1, timeAvailableMin: 50 })
});
const fiftyMinutePlanned = fiftyMinuteDecision.options.find((option) => option.id === "planned");
assert.equal(fiftyMinutePlanned?.estimatedDurationMin, 50, "Available time caps the planned recommendation duration");
assert.match(fiftyMinuteDecision.explanation.join(" "), /50 min/i, "Time-fitted recommendation explains the session cap");
const fiftyMinuteDraft = buildPersonalizedWorkoutDraft({
  ...adaptiveInput,
  blockId: "cutRecomp",
  option: fiftyMinutePlanned,
  readiness: readiness({ sleepQuality: 5, soreness: 1, motivation: 5, stress: 1, timeAvailableMin: 50 }),
  readinessScore: fiftyMinuteDecision.readiness
});
assert.ok(fiftyMinuteDraft.durationMin > 0 && fiftyMinuteDraft.durationMin <= 55, "50-minute draft fits the time without padding a shorter prescription");
assert.equal(fiftyMinuteDraft.estimatedDurationMin, estimateWorkoutDuration(fiftyMinuteDraft), "Draft duration uses the shared deterministic estimator");
assert.equal(fiftyMinuteDraft.timeBudgetMin, 50, "Draft retains the selected time separately from its honest estimate");
assert.ok(fiftyMinuteDraft.exercises.length <= 5, "50-minute draft fits optional work before changing the session goal");
assert.ok(fiftyMinuteDraft.exercises.every((entry) => entry.trainingFocus), "Draft entries expose exercise training focus");
const fiftySupersetEntries = fiftyMinuteDraft.exercises.filter((entry) => entry.supersetGroupId);
assert.ok(fiftySupersetEntries.length === 0 || fiftySupersetEntries.length === 2, "Time-fitted draft creates at most one superset pair");
if (fiftySupersetEntries.length === 2) {
  const first = exerciseById.get(fiftySupersetEntries[0].exerciseId);
  const second = exerciseById.get(fiftySupersetEntries[1].exerciseId);
  assert.ok(!(first?.mainLift && second?.mainLift), "Moderate supersets never pair two demanding main lifts");
  assert.ok(fiftySupersetEntries.every((entry) => entry.supersetRestSeconds >= 90 && entry.restReason), "Superset metadata carries a policy-based paired rest target with explanation");
}
const normalTimeDecision = buildAdaptiveCoachDecision({
  ...adaptiveInput,
  readiness: readiness({ sleepQuality: 5, soreness: 1, motivation: 5, stress: 1, timeAvailableMin: 65 })
});
const normalTimeDraft = buildPersonalizedWorkoutDraft({
  ...adaptiveInput,
  blockId: "cutRecomp",
  option: normalTimeDecision.options.find((option) => option.id === "planned"),
  readiness: readiness({ sleepQuality: 5, soreness: 1, motivation: 5, stress: 1, timeAvailableMin: 65 }),
  readinessScore: normalTimeDecision.readiness
});
assert.equal(normalTimeDraft.exercises.filter((entry) => entry.supersetGroupId).length, 0, "Normal-length plans default to straight sets instead of automatic supersets");

const ninetyMinuteReadiness = readiness({ sleepQuality: 5, soreness: 1, motivation: 5, stress: 1, energy: 5, timeAvailableMin: 90 });
const ninetyMinuteDecision = buildAdaptiveCoachDecision({ ...adaptiveInput, readiness: ninetyMinuteReadiness });
const ninetyMinuteOption = ninetyMinuteDecision.options.find((option) => option.id === "planned");
const ninetyMinuteDraft = buildPersonalizedWorkoutDraft({
  ...adaptiveInput,
  blockId: "cutRecomp",
  option: ninetyMinuteOption,
  readiness: ninetyMinuteReadiness,
  readinessScore: ninetyMinuteDecision.readiness
});
assert.equal(buildTrainingDurationPolicy(90).preferredMin, 90, "A 90-minute preference is not collapsed to the template duration");
assert.equal(ninetyMinuteDraft.timeBudgetMin, 90, "The draft preserves the entered 90-minute preference");
assert.equal(ninetyMinuteDraft.exercises.filter((entry) => entry.supersetGroupId).length, 0, "Long workouts stay on straight sets instead of being shortened through supersets");
assert.ok(ninetyMinuteDraft.exercises.length >= normalTimeDraft.exercises.length, "Longer preferences allow at least as much useful work as a normal session");

assert.deepEqual(restAlertCues.map((cue) => cue.thresholdSec), [120, 60, 30, 10, 3, 2, 1, 0], "Rest alerts cover spoken milestones and the final countdown");
assert.equal(getInitialRestAlertCue(60)?.phrase, "1 minute remaining", "A rest beginning exactly on a milestone announces its starting duration");
assert.equal(getCrossedRestAlertCue(121, 119.8, 180, new Set())?.phrase, "2 minutes remaining", "A normal timer tick announces the crossed two-minute milestone");
assert.equal(getCrossedRestAlertCue(65, 28, 180, new Set())?.phrase, "30 seconds remaining", "A delayed browser tick announces only the most current milestone");
assert.equal(getCrossedRestAlertCue(3.2, 2.8, 180, new Set())?.phrase, "3", "The final spoken countdown begins at three seconds");
assert.equal(getCrossedRestAlertCue(0.2, 0, 180, new Set())?.phrase, "Go", "The spoken countdown finishes with Go at zero");
assert.equal(getCrossedRestAlertCue(31, 29, 180, new Set(["voice-30"])), undefined, "Pause or resume does not repeat an already played cue");
assert.deepEqual(restAlertSoundCues.map((cue) => [cue.id, cue.durationSec, cue.timing]), [
  ["uplifter", 9.6, "end-at-zero"],
  ["riser", 1.714271, "end-at-zero"],
  ["completion-drum", 2.541458, "start-at-zero"]
], "Rest sounds preserve their measured durations and zero-point anchors");
assert.equal(restAlertSoundCues[0].volumeScale, 0.7, "The long uplifter plays at 70% of the configured alert volume");
// Design feedback 2026-11-19: alerts stayed silent, then all played at once after iOS suspended audio.
assert.equal(restSoundClockAction({ scheduled: true, audioRunning: true, lagSec: 0.05, remainingSec: 40, needsReschedule: false }), "keep", "Sounds on time are kept");
assert.equal(restSoundClockAction({ scheduled: true, audioRunning: false, lagSec: 0, remainingSec: 40, needsReschedule: false }), "cancel", "Suspended audio cancels the queued sounds so they can't all play later");
assert.equal(restSoundClockAction({ scheduled: false, audioRunning: false, lagSec: 0, remainingSec: 30, needsReschedule: true }), "wait", "While audio is suspended nothing is scheduled");
assert.equal(restSoundClockAction({ scheduled: false, audioRunning: true, lagSec: 0, remainingSec: 30, needsReschedule: true }), "reschedule", "Audio back: only what is still ahead is scheduled again");
assert.equal(restSoundClockAction({ scheduled: true, audioRunning: true, lagSec: 3, remainingSec: 20, needsReschedule: false }), "reschedule", "A lagging audio clock is rebuilt from the real finish time");
assert.equal(restSoundClockAction({ scheduled: false, audioRunning: true, lagSec: 0, remainingSec: 0.2, needsReschedule: true }), "wait", "Nothing is scheduled once the rest is over");
assert.deepEqual(getRestAlertSoundTiming(restAlertSoundCues[0], 180), { delaySec: 170.4, offsetSec: 0 }, "The uplifter ends when a normal rest reaches zero");
assert.deepEqual(getRestAlertSoundTiming(restAlertSoundCues[1], 180), { delaySec: 178.285729, offsetSec: 0 }, "The short riser ends when a normal rest reaches zero");
assert.deepEqual(getRestAlertSoundTiming(restAlertSoundCues[2], 180), { delaySec: 180, offsetSec: 0 }, "The drum begins when rest reaches zero");
assert.deepEqual(getRestAlertSoundTiming(restAlertSoundCues[0], 5), { delaySec: 0, offsetSec: 4.6 }, "A short rest starts partway through the uplifter so its ending remains aligned");

const mostlyCoveredScores = emptyScores.map((score) => ({
  ...score,
  hardSets: score.muscle === "sideDelts" ? 0 : 7,
  fatigueScore: score.muscle === "sideDelts" ? 0 : 6,
  status: score.muscle === "sideDelts" ? "undertrained" : "productive"
}));
const sideDeltDraft = buildPersonalizedWorkoutDraft({
  ...adaptiveInput,
  blockId: "hypertrophy",
  option: { ...plannedOption, sessionType: "full body" },
  readinessScore: highDecision.readiness,
  muscleScores: mostlyCoveredScores
});
assert.ok(sideDeltDraft.exercises.some((entry) => entry.exerciseId === "lateral-raise" || entry.exerciseId === "machine-lateral-raise" || entry.exerciseId === "overhead-press"), "Undertrained muscles influence exercise selection");

const cautionDecision = buildAdaptiveCoachDecision({
  ...adaptiveInput,
  readiness: readiness({ sleepQuality: 3, soreness: 3, motivation: 3, stress: 3 })
});
// 2026-12-03: a neutral check-in (all 3s) is a normal day, not "caution": the user's input steers.
assert.equal(cautionDecision.recommendedOptionId, "planned", "A neutral check-in keeps planned work");
assert.equal(cautionDecision.readiness.value, 80, "A neutral check-in scores 80");
assert.equal(cautionDecision.options.find((option) => option.id === "planned").intensity, "normal", "A neutral check-in runs at normal intensity");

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

const protectedLowerDraft = buildPersonalizedWorkoutDraft({
  ...adaptiveInput,
  blockId: "cutRecomp",
  option: { ...plannedOption, sessionType: "full body" },
  readinessScore: fatigueDecision.readiness,
  muscleScores: fatiguedScores
});
assert.ok(!protectedLowerDraft.exercises.some((entry) => exerciseById.get(entry.exerciseId)?.primaryMuscles.includes("quads")), "High-fatigue quads are avoided when other lower patterns are available");

const easierDraft = buildPersonalizedWorkoutDraft({
  ...adaptiveInput,
  blockId: "cutRecomp",
  option: easierOption,
  readinessScore: modifyDecision.readiness,
  readiness: readiness({ sleepQuality: 2, soreness: 4, motivation: 2, stress: 4 })
});
// 2026-12-03: easier is a smaller step down (3 in reserve, RPE 7), still real work; never closer to failure than that.
assert.ok(easierDraft.exercises.every((entry) => (entry.targetRir ?? 0) >= 3 && (entry.targetRpe ?? 10) <= 7 && entry.intensityZone !== "heavy"), "Easier work keeps at least three reps in reserve at RPE 7 or less");
assert.ok(easierDraft.exercises.every((entry) => entry.plannedSets <= 3), "Easier readiness trims volume");
assert.ok(easierDraft.exercises.every((entry) => !entry.plannedSetTypes?.includes("dropset")), "Low-readiness easier drafts do not schedule dropsets");

const recentBenchDraft = buildPersonalizedWorkoutDraft({
  ...adaptiveInput,
  blockId: "cutRecomp",
  option: { ...plannedOption, sessionType: "upper strength" },
  readinessScore: highDecision.readiness,
  workouts: [workout]
});
const recommendedBench = recentBenchDraft.exercises.find((entry) => entry.exerciseId === "bench-press");
assert.ok(recommendedBench?.recommendedWeightKg && recommendedBench.recommendedWeightKg <= 100, "The newest useful set prevents progression when the latest reps fell below the earlier top set");
assert.match(recommendedBench.weightReason, /reduced load estimate|repeat|target/i, "Recommended load explains why the latest context does not justify progression");

const hypertrophyBenchDraft = buildPersonalizedWorkoutDraft({
  ...adaptiveInput,
  blockId: "hypertrophy",
  option: { ...plannedOption, sessionType: "upper volume" },
  readinessScore: highDecision.readiness,
  workouts: [workout]
});
const hypertrophyBench = hypertrophyBenchDraft.exercises.find((entry) => entry.exerciseId === "bench-press");
assert.ok(hypertrophyBench?.recommendedWeightKg && hypertrophyBench.recommendedWeightKg < 100, "Higher-rep hypertrophy bench load is capped below the recent 6-rep strength load");
assert.match(hypertrophyBench.weightReason, /higher-rep hypertrophy|lower estimate|translated.*rep range/i, "Hypertrophy load explains why strength weight was reduced");

const contextualDeadliftWorkout = {
  id: "context-deadlift-strength",
  title: "Heavy deadlift",
  date: now.toISOString(),
  completedAt: now.toISOString(),
  sessionType: "lower strength",
  blockId: "strength",
  completed: true,
  exercises: [{
    id: "context-deadlift-entry",
    exerciseId: "conventional-deadlift",
    plannedSets: 3,
    targetRepRange: [3, 6],
    trainingFocus: "strength",
    intensityZone: "heavy",
    targetRir: 1,
    sets: [{ id: "context-deadlift-set", type: "working", weightKg: 120, reps: 6, rir: 1, rpe: 9, pain: false, completedAt: now.toISOString() }]
  }]
};
const deadliftHistory = getExerciseHistorySamples([contextualDeadliftWorkout], "conventional-deadlift");
const recoveryReference = selectContextualLoadReference(deadliftHistory, { setType: "working", trainingFocus: "recovery", intensityZone: "recovery", targetRepRange: [10, 12], targetRir: 4 });
const recoveryCeiling = getContextualLoadCeiling({ exercise: deadlift, reference: recoveryReference, targetRepRange: [10, 12], targetRir: 4, intensityZone: "recovery", readiness: readiness({ muscleSoreness: [] }), trainingFocus: "recovery" });
assert.ok(recoveryCeiling.maxWeightKg < 120, "A six-rep strength deadlift produces a substantially lower recovery load ceiling");
assert.equal(recoveryCeiling.targetReps, 10, "Recovery prescriptions begin at the lower end of today's rep range");
const soreRecoveryCeiling = getContextualLoadCeiling({ exercise: deadlift, reference: recoveryReference, targetRepRange: [10, 12], targetRir: 4, intensityZone: "recovery", readiness: readiness({ muscleSoreness: [{ muscle: "hamstrings", severity: "sore" }] }), trainingFocus: "recovery" });
assert.ok(soreRecoveryCeiling.maxWeightKg < recoveryCeiling.maxWeightKg, "Primary-muscle soreness further lowers the contextual load ceiling");

const recentLowerWorkout = {
  id: "recent-lower-history",
  date: now.toISOString(),
  sessionType: "lower strength",
  blockId: "cutRecomp",
  completed: true,
  exercises: [
    {
      id: "recent-deadlift-entry",
      exerciseId: "conventional-deadlift",
      plannedSets: 3,
      targetRepRange: [3, 6],
      sets: [
        { id: "recent-dl-1", type: "working", weightKg: 150, reps: 5, rir: 1, rpe: 9, pain: false },
        { id: "recent-dl-2", type: "working", weightKg: 145, reps: 5, rir: 1, rpe: 9, pain: false }
      ]
    }
  ]
};
const upperAfterLowerHistoryDraft = buildPersonalizedWorkoutDraft({
  ...adaptiveInput,
  blockId: "cutRecomp",
  option: { ...plannedOption, sessionType: "upper strength" },
  readinessScore: highDecision.readiness,
  workouts: [recentLowerWorkout]
});
assert.ok(
  !upperAfterLowerHistoryDraft.exercises.some((entry) => {
    const exercise = exerciseById.get(entry.exerciseId);
    return exercise && ["squat", "hinge", "singleLeg"].includes(exercise.movementPattern);
  }),
  "Upper strength drafts do not pull in lower-body lifts even when lower history has strong progression data"
);

const painWorkout = {
  ...workout,
  id: "pain-workout",
  exercises: [
    {
      ...workout.exercises[0],
      sets: [
        { id: "pain-1", type: "working", weightKg: 100, reps: 4, rir: 0, rpe: 10, pain: true }
      ]
    }
  ]
};
const painDraft = buildPersonalizedWorkoutDraft({
  ...adaptiveInput,
  blockId: "cutRecomp",
  option: { ...easierOption, sessionType: "upper strength" },
  readinessScore: painDecision.readiness,
  readiness: readiness({ sleepQuality: 4, soreness: 2, motivation: 4, stress: 2, pain: true }),
  workouts: [painWorkout]
});
const painBench = painDraft.exercises.find((entry) => entry.exerciseId === "bench-press");
assert.ok(!painBench || !painBench.recommendedWeightKg || painBench.recommendedWeightKg <= 95, "Pain flags block aggressive load progression");

const cleanNextSet = buildDeterministicNextSetSuggestion(bench, {
  ...recentBenchDraft.exercises.find((entry) => entry.exerciseId === "bench-press"),
  exerciseId: "bench-press",
  plannedSets: 4,
  targetRepRange: [3, 6],
  recommendedWeightKg: 102.5,
  targetRir: 1,
  targetRpe: 8.5,
  trainingFocus: "strength",
  sets: [{ id: "clean", type: "working", weightKg: 100, reps: 6, rir: 2, rpe: 8, pain: false }]
});
assert.ok(cleanNextSet.recommendedWeightKg >= 100, "Next-set fallback uses previous set data to keep or progress load");
assert.equal(cleanNextSet.shouldApplyAutomatically, false, "Next-set fallback is review-only");
assert.match(cleanNextSet.restReason, /strength|rest/i, "Next-set fallback includes a rest explanation");

const easyDeadliftNextSet = buildDeterministicNextSetSuggestion(deadlift, {
  exerciseId: "conventional-deadlift",
  plannedSets: 3,
  targetRepRange: [3, 6],
  recommendedWeightKg: 100,
  targetRir: 1,
  targetRpe: 8.5,
  trainingFocus: "strength",
  sets: [{ id: "easy-dl", type: "working", weightKg: 100, reps: 6, rir: 4, rpe: 6, pain: false }]
});
assert.equal(easyDeadliftNextSet.recommendedWeightKg, 110, "High-reserve heavy hinge sets get a meaningful percentage-aware jump");
assert.equal(easyDeadliftNextSet.targetReps, 6, "High-reserve heavy hinge sets keep reps instead of dropping to triples");

const lightAccessoryNextSet = buildDeterministicNextSetSuggestion(lateralRaise, {
  exerciseId: "lateral-raise",
  plannedSets: 3,
  targetRepRange: [12, 25],
  recommendedWeightKg: 8,
  targetRir: 2,
  targetRpe: 8,
  trainingFocus: "hypertrophy",
  sets: [{ id: "easy-lateral", type: "working", weightKg: 8, reps: 25, rir: 4, rpe: 6.5, pain: false }]
});
assert.equal(lightAccessoryNextSet.recommendedWeightKg, 9, "Light isolation work uses the smallest practical jump when reserve is high");
assert.ok((lightAccessoryNextSet.recommendedWeightKg - 8) / 8 <= 0.14, "Light isolation jumps are capped by percentage change");

const assistedPullUpEntry = {
  exerciseId: "pull-up",
  plannedSets: 3,
  targetRepRange: [5, 8],
  loadMode: "assistance",
  recommendedAssistanceKg: 35,
  targetRir: 2,
  targetRpe: 8,
  trainingFocus: "strength",
  sets: [{ id: "assisted-clean", type: "working", assistanceKg: 35, reps: 8, rir: 3, rpe: 7, pain: false }]
};
const assistedPullUpNextSet = buildDeterministicNextSetSuggestion(pullUp, assistedPullUpEntry);
assert.equal(assistedPullUpNextSet.recommendedWeightKg, undefined, "Assistance suggestions do not masquerade as external load");
assert.ok(assistedPullUpNextSet.recommendedAssistanceKg < 35, "Clean assisted pull-ups progress by reducing assistance");
assert.match(recommendProgression(pullUp, assistedPullUpEntry), /reduce assistance/i, "Exercise progression explains that lower assistance is progress");
assert.deepEqual(
  getRecentAssistancePreference("pull-up", [{ ...workout, id: "assistance-history", exercises: [{ ...assistedPullUpEntry, id: "assisted-history-entry" }] }]),
  { loadMode: "assistance", assistanceKg: 35 },
  "Later sessions remember the most recent load mode and assistance for the exercise"
);
const inclineDumbbellPress = exerciseById.get("incline-dumbbell-press");
assert.equal(supportsPerHandLogging(inclineDumbbellPress), true, "Dumbbell exercises support per-hand logging");
const perHandEntry = {
  id: "per-hand-entry",
  exerciseId: "incline-dumbbell-press",
  plannedSets: 3,
  targetRepRange: [6, 10],
  loadMode: "perHand",
  recommendedWeightKg: 50,
  recommendedPerHandKg: 25,
  targetRir: 2,
  sets: []
};
const perHandTarget = buildSetTargetSnapshot(perHandEntry, "working");
assert.equal(perHandTarget.perHandKg, 25, "Per-hand targets keep the value shown to the user");
assert.equal(perHandTarget.weightKg, 50, "Per-hand targets normalize to combined load for progression and volume");
assert.equal(getSetTargetDeviationPct({ ...perHandTarget, id: "per-hand-set", type: "working", reps: 10, pain: false }), 0, "A per-hand set performed as suggested scores against the combined target without a false penalty");
const perHandNextSet = buildDeterministicNextSetSuggestion(inclineDumbbellPress, {
  ...perHandEntry,
  sets: [{ id: "per-hand-clean", type: "working", perHandKg: 25, weightKg: 50, reps: 10, rir: 3, rpe: 7, pain: false }]
});
assert.equal(perHandNextSet.recommendedWeightKg, (perHandNextSet.recommendedPerHandKg ?? 0) * 2, "Per-hand next-set suggestions remain consistent with normalized total load");

const targetShortfallWorkouts = [
  {
    ...workout,
    id: "target-shortfall-latest",
    date: "2026-06-14T08:00:00Z",
    exercises: [{ ...workout.exercises[0], sets: [
      { id: "shortfall-a1", type: "working", weightKg: 90, reps: 6, rir: 2, rpe: 8, pain: false, suggestedWeightKg: 100, suggestedReps: 6 },
      { id: "shortfall-a2", type: "working", weightKg: 90, reps: 6, rir: 2, rpe: 8, pain: false, suggestedWeightKg: 100, suggestedReps: 6 }
    ] }]
  },
  {
    ...workout,
    id: "target-shortfall-previous",
    date: "2026-06-07T08:00:00Z",
    exercises: [{ ...workout.exercises[0], sets: [
      { id: "shortfall-b1", type: "working", weightKg: 90, reps: 6, rir: 2, rpe: 8, pain: false, suggestedWeightKg: 100, suggestedReps: 6 },
      { id: "shortfall-b2", type: "working", weightKg: 90, reps: 6, rir: 2, rpe: 8, pain: false, suggestedWeightKg: 100, suggestedReps: 6 }
    ] }]
  }
];
const targetShortfallBundle = contextBundle({ workouts: targetShortfallWorkouts });
const targetShortfallTrend = targetShortfallBundle.trainingContext.performance.fallingDetected.find((trend) => trend.exerciseId === "bench-press");
assert.equal(targetShortfallTrend?.sustainedTargetShortfall, true, "Two consecutive 5% target misses are detected as a falling lift");
// 2026-12-03: detected, offered in the heads-up, but not applied until the user takes "a bit easier".
assert.equal(targetShortfallBundle.trainingContext.performance.falling.length, 0, "A falling lift isn't applied without the user's choice");
assert.ok(contextBundle({ workouts: targetShortfallWorkouts, readinessPatch: { headsUp: "easier" } }).trainingContext.performance.falling.some((trend) => trend.exerciseId === "bench-press"), "Taking 'a bit easier' applies it");
const cutShortfallDecision = buildAdaptiveCoachDecision({ ...adaptiveInput, workouts: targetShortfallWorkouts, ...targetShortfallBundle });
assert.equal(cutShortfallDecision.recommendedOptionId, "planned", "One affected lift does not automatically downgrade an otherwise high-readiness cut session");
const assistanceContext = contextBundle({
  workouts: [{ ...workout, id: "assistance-only", exercises: [{ ...assistedPullUpEntry, id: "assisted-entry" }] }]
}).trainingContext;
assert.equal(assistanceContext.performance.mainLiftTrends.length, 0, "Assistance kilograms are excluded from estimated-1RM trends");

assert.deepEqual(trainingBlockTargets, {
  cutRecomp: 16,
  strength: 12,
  hypertrophy: 12,
  explosive: 8,
  workCapacity: 8,
  deload: 4
}, "Training blocks use the intended session targets");
assert.equal(nextTrainingBlock("cutRecomp"), "strength", "Cut/recomp advances to strength intensification");
assert.equal(nextTrainingBlock("strength"), "explosive", "Strength intensification advances to explosive work");
assert.equal(nextTrainingBlock("explosive"), "workCapacity", "Explosive work advances to work capacity");
assert.equal(nextTrainingBlock("workCapacity"), "deload", "Work capacity advances to deload");
assert.equal(nextTrainingBlock("deload"), "cutRecomp", "Deload returns to cut/recomp");
const completedCutBlock = Array.from({ length: trainingBlockTargets.cutRecomp }, (_, index) => ({
  ...workout,
  id: `cut-block-${index}`,
  date: new Date(now.getTime() - index * 2 * 24 * 60 * 60 * 1000).toISOString(),
  blockId: "cutRecomp"
}));
assert.equal(deriveActiveCycleBlock(profile, completedCutBlock), "strength", "A completed cut/recomp block earns the next phase even when cutting remains the profile default");
const completedCycleContext = contextBundle({ workouts: completedCutBlock, activeBlockId: "cutRecomp" }).trainingContext.cycle;
assert.equal(completedCycleContext.completedSessions, 16, "Cycle progress counts completed planned sessions in the active block");
assert.equal(completedCycleContext.sessionsRemaining, 0, "Completed blocks have no sessions remaining");
assert.equal(completedCycleContext.nextBlockId, "strength", "Cycle context exposes the next phase");
assert.ok(completedCycleContext.projectedMilestones.length >= 2, "Cycle context projects the next two phases");

const manualBench = createManualExerciseEntry(bench, "cutRecomp");
const manualCarry = createManualExerciseEntry(farmerWalk, "cutRecomp");
const manualCardio = createManualExerciseEntry(crosstrainer, "cutRecomp");
const manualPrehab = createManualExerciseEntry(facePull, "cutRecomp");
assert.equal(manualBench.plannedSets, 3, "Manual main lifts default to three working sets");
assert.equal(manualCarry.plannedSets, 2, "Manual carries default to two sets");
assert.equal(manualCardio.plannedSets, 1, "Manual cardio defaults to one simple log");
assert.equal(manualPrehab.plannedSets, 2, "Manual prehab defaults to two low-fatigue sets");
assert.equal(manualCardio.trainingFocus, "endurance", "Manual cardio gets endurance focus");
assert.equal(manualPrehab.trainingFocus, "prehab", "Manual prehab keeps prehab focus");

const painNextSet = buildDeterministicNextSetSuggestion(bench, {
  ...recentBenchDraft.exercises.find((entry) => entry.exerciseId === "bench-press"),
  exerciseId: "bench-press",
  plannedSets: 4,
  targetRepRange: [3, 6],
  recommendedWeightKg: 102.5,
  targetRir: 1,
  targetRpe: 8.5,
  trainingFocus: "strength",
  sets: [{ id: "pain-next", type: "working", weightKg: 100, reps: 3, rir: 0, rpe: 10, pain: true }]
});
// 2026-11-16 (Root R4 follow-up): pain on the last set is a stop with no load, replacing the earlier 0.9x reduction.
assert.equal(painNextSet.stopTraining, true, "Pain next-set fallback stops the movement");
assert.equal(painNextSet.recommendedWeightKg, undefined, "Pain next-set fallback suggests no load");
assert.match(painNextSet.caution, /stop|swap/i, "Pain next-set fallback includes a caution");

const morningSameDay = {
  id: "morning-same-day",
  date: now.toISOString(),
  sessionType: "full body",
  blockId: "cutRecomp",
  completed: true,
  exercises: [
    {
      id: "morning-deadlift",
      exerciseId: "conventional-deadlift",
      plannedSets: 3,
      targetRepRange: [3, 6],
      sets: [
        { id: "m-dl-1", type: "working", weightKg: 100, reps: 6, rir: 2, rpe: 8, pain: false },
        { id: "m-dl-2", type: "working", weightKg: 100, reps: 5, rir: 1, rpe: 9, pain: false },
        { id: "m-dl-3", type: "working", weightKg: 100, reps: 5, rir: 1, rpe: 9, pain: false }
      ]
    },
    {
      id: "morning-face-pull",
      exerciseId: "face-pull",
      plannedSets: 2,
      targetRepRange: [15, 25],
      sets: [
        { id: "m-fp-1", type: "working", weightKg: 20, reps: 20, rir: 2, rpe: 7, pain: false },
        { id: "m-fp-2", type: "working", weightKg: 20, reps: 18, rir: 2, rpe: 7, pain: false }
      ]
    }
  ]
};
const sameDayScores = scoreMuscleStimulus([morningSameDay], exercises, now);
const sameDayDecision = buildAdaptiveCoachDecision({
  ...adaptiveInput,
  workouts: [morningSameDay],
  muscleScores: sameDayScores
});
assert.ok(sameDayDecision.options.some((option) => option.title === "Low-interference strength"), "Same-day menu offers low-interference strength");
assert.ok(sameDayDecision.options.some((option) => option.title === "Conditioning / carry finisher"), "Same-day menu offers a useful sweat/carry finisher");
const sameDayAddonOption = sameDayDecision.options.find((option) => option.id === "addon");
assert.ok(sameDayAddonOption, "Same-day add-on option exists");
const sameDayAddonDraft = buildPersonalizedWorkoutDraft({
  ...adaptiveInput,
  option: sameDayAddonOption,
  workouts: [morningSameDay],
  muscleScores: sameDayScores,
  readinessScore: sameDayDecision.readiness
});
const sameDayAddonIds = sameDayAddonDraft.exercises.map((entry) => entry.exerciseId);
assert.ok(!sameDayAddonIds.includes("conventional-deadlift"), "Same-day add-on avoids repeating the morning deadlift");
assert.ok(!sameDayAddonIds.includes("face-pull"), "Same-day add-on avoids repeating the morning cuff/shoulder exercise");
assert.ok(
  sameDayAddonDraft.exercises.some((entry) => {
    const exercise = exerciseById.get(entry.exerciseId);
    return exercise && ["carry", "core", "armIsolation", "shoulderIsolation", "calf", "prehab"].includes(exercise.movementPattern);
  }),
  "Same-day add-on steers toward low-interference work"
);

const yesterdayHardDeadlift = {
  id: "yesterday-hard-deadlift",
  date: new Date("2026-06-14T17:00:00Z").toISOString(),
  sessionType: "full body",
  blockId: "cutRecomp",
  completed: true,
  durationMin: 75,
  postSession: { sessionRpe: 9, energyAfter: 2, pain: false },
  exercises: [
    {
      id: "yesterday-deadlift-entry",
      exerciseId: "conventional-deadlift",
      plannedSets: 3,
      targetRepRange: [3, 6],
      sets: [
        { id: "ydl-1", type: "working", weightKg: 150, reps: 6, rir: 1, rpe: 9, pain: false },
        { id: "ydl-2", type: "working", weightKg: 150, reps: 5, rir: 1, rpe: 9, pain: false },
        { id: "ydl-3", type: "working", weightKg: 150, reps: 4, rir: 0, rpe: 10, pain: false }
      ]
    },
    {
      id: "yesterday-ohp-entry",
      exerciseId: "overhead-press",
      plannedSets: 3,
      targetRepRange: [5, 8],
      sets: [
        { id: "yohp-1", type: "working", weightKg: 60, reps: 8, rir: 2, rpe: 8, pain: false },
        { id: "yohp-2", type: "working", weightKg: 60, reps: 7, rir: 1, rpe: 9, pain: false }
      ]
    }
  ]
};
const nextDayNow = new Date("2026-06-15T12:00:00Z");
const recentRecovery = buildRecentMuscleRecovery([yesterdayHardDeadlift], readiness({ date: nextDayNow.toISOString(), soreness: 3 }), exercises, nextDayNow);
assert.ok(recentRecovery.protectedMuscles.includes("hamstrings"), "Hard deadlift yesterday protects hamstrings");
assert.ok(recentRecovery.protectedMuscles.includes("glutes"), "Hard deadlift yesterday protects glutes");
assert.ok(recentRecovery.protectedMuscles.includes("lowerBack"), "Hard deadlift yesterday protects lower back");
assert.ok(recentRecovery.protectedMuscles.includes("forearmsGrip"), "Hard deadlift yesterday protects grip/forearms");

const nextDayScores = scoreMuscleStimulus([yesterdayHardDeadlift], exercises, nextDayNow);
const nextDayContextBundle = contextBundle({
  workouts: [yesterdayHardDeadlift],
  nowDate: nextDayNow,
  muscleScores: nextDayScores,
  readinessPatch: { sleepQuality: 4, soreness: 3, motivation: 4, stress: 2 }
});
assert.ok(nextDayContextBundle.trainingContext.recentExposure.excludedExerciseIds.includes("overhead-press"), "Yesterday's two-set overhead press is an excluded recent exposure");
const nextDayDecision = buildAdaptiveCoachDecision({
  ...adaptiveInput,
  workouts: [yesterdayHardDeadlift],
  muscleScores: nextDayScores,
  recentMuscleRecovery: recentRecovery,
  trainingContext: nextDayContextBundle.trainingContext,
  now: nextDayNow,
  readiness: readiness({ date: nextDayNow.toISOString(), sleepQuality: 4, soreness: 3, motivation: 4, stress: 2 })
});
assert.ok(nextDayDecision.fatigueMuscles.includes("hamstrings"), "Recent protected muscles appear in coach protection chips");
assert.match(nextDayDecision.explanation.join(" "), /last 72 hours/i, "Coach explains recent-muscle recovery constraints");
const nextDayDraft = buildPersonalizedWorkoutDraft({
  ...adaptiveInput,
  option: { ...plannedOption, sessionType: "full body" },
  workouts: [yesterdayHardDeadlift],
  muscleScores: nextDayScores,
  recentMuscleRecovery: recentRecovery,
  trainingContext: nextDayContextBundle.trainingContext,
  readinessScore: nextDayDecision.readiness,
  readiness: readiness({ date: nextDayNow.toISOString(), sleepQuality: 4, soreness: 3, motivation: 4, stress: 2 }),
  now: nextDayNow
});
const nextDayExerciseIds = nextDayDraft.exercises.map((entry) => entry.exerciseId);
assert.ok(!nextDayExerciseIds.includes("conventional-deadlift"), "Next-day draft avoids repeating yesterday's deadlift anchor");
assert.ok(!nextDayExerciseIds.includes("overhead-press"), "Next-day deterministic draft avoids repeating yesterday's overhead press");
assert.ok(!nextDayDraft.exercises.some((entry) => exerciseById.get(entry.exerciseId)?.movementPattern === "hinge" && exerciseById.get(entry.exerciseId)?.mainLift), "Next-day draft avoids heavy hinge anchors");
assert.ok(
  nextDayDraft.exercises.some((entry) => {
    const exercise = exerciseById.get(entry.exerciseId);
    return exercise && ["horizontalPush", "armIsolation", "core", "calf", "shoulderIsolation"].includes(exercise.movementPattern);
  }),
  "Next-day draft steers toward non-overlapping chest, arms, core, calves, or delts"
);

const exposureContextAt = (hoursSince, setCount, { highEffort = false, pain = false } = {}) => {
  const exposureWorkout = {
    id: `exposure-${hoursSince}-${setCount}`,
    date: new Date(nextDayNow.getTime() - hoursSince * 60 * 60 * 1000).toISOString(),
    sessionType: "upper strength",
    blockId: "cutRecomp",
    completed: true,
    postSession: { sessionRpe: highEffort ? 9 : 7, energyAfter: 3, pain },
    exercises: [{
      id: `exposure-entry-${hoursSince}`,
      exerciseId: "overhead-press",
      plannedSets: Math.max(2, setCount),
      targetRepRange: [5, 8],
      sets: Array.from({ length: setCount }, (_, index) => ({ id: `exposure-set-${index}`, type: "working", weightKg: 50, reps: 6, rir: highEffort ? 0 : 3, rpe: highEffort ? 10 : 7, pain }))
    }]
  };
  return contextBundle({ workouts: [exposureWorkout], nowDate: nextDayNow }).trainingContext;
};
assert.ok(exposureContextAt(23.9, 1).recentExposure.excludedExerciseIds.includes("overhead-press"), "Exact exercise is excluded inside 24 hours");
assert.ok(!exposureContextAt(24, 1).recentExposure.excludedExerciseIds.includes("overhead-press"), "One ordinary set recovers at the 24-hour boundary");
assert.ok(exposureContextAt(47.9, 2).recentExposure.excludedExerciseIds.includes("overhead-press"), "Two main-lift sets are excluded inside 48 hours");
assert.ok(!exposureContextAt(48, 2).recentExposure.excludedExerciseIds.includes("overhead-press"), "Ordinary main-lift work recovers at the 48-hour boundary");
assert.ok(exposureContextAt(71.9, 2, { highEffort: true }).recentExposure.excludedExerciseIds.includes("overhead-press"), "High-effort work extends exclusion inside 72 hours");
assert.ok(!exposureContextAt(72, 2, { highEffort: true }).recentExposure.excludedExerciseIds.includes("overhead-press"), "High-effort exclusion ends at the 72-hour boundary");

const soreHamstringsRecovery = buildRecentMuscleRecovery(
  [],
  readiness({
    muscleSoreness: [
      { muscle: "hamstrings", severity: "verySore" },
      { muscle: "glutes", severity: "sore" }
    ]
  }),
  exercises,
  nextDayNow
);
assert.ok(soreHamstringsRecovery.protectedMuscles.includes("hamstrings"), "Very sore muscle-specific check-in protects that muscle");
const soreDraft = buildPersonalizedWorkoutDraft({
  ...adaptiveInput,
  option: { ...plannedOption, sessionType: "full body" },
  recentMuscleRecovery: soreHamstringsRecovery,
  readiness: readiness({
    muscleSoreness: [
      { muscle: "hamstrings", severity: "verySore" },
      { muscle: "glutes", severity: "sore" }
    ]
  }),
  readinessScore: highDecision.readiness
});
assert.ok(!soreDraft.exercises.some((entry) => exerciseById.get(entry.exerciseId)?.primaryMuscles.includes("hamstrings")), "Muscle-specific soreness blocks aggressive hamstring work");

const shoulderPainContext = contextBundle({ readinessPatch: { sleepQuality: 5, soreness: 1, motivation: 5, stress: 1, pain: false, painAreas: ["rotatorCuffScapula"] } });
const shoulderPainDecision = buildAdaptiveCoachDecision({
  ...adaptiveInput,
  readiness: shoulderPainContext.readiness,
  muscleScores: shoulderPainContext.muscleScores,
  trainingContext: shoulderPainContext.trainingContext
});
// 2026-12-03: local pain routes around the area and asks about the rest (heads-up); it no longer downgrades on its own.
assert.equal(shoulderPainDecision.recommendedOptionId, "planned", "Localized shoulder pain keeps the session and routes around it");
assert.equal(shoulderPainDecision.headsUp?.kind, "localPain", "Localized pain offers a heads-up");
const shoulderEasierDecision = buildAdaptiveCoachDecision({ ...adaptiveInput, readiness: { ...shoulderPainContext.readiness, headsUp: "easier" }, muscleScores: shoulderPainContext.muscleScores, trainingContext: shoulderPainContext.trainingContext });
assert.equal(shoulderEasierDecision.recommendedOptionId, "easier", "Taking 'a bit easier' makes the rest lighter");
assert.ok(shoulderPainDecision.warnings.some((warning) => /Local pain/i.test(warning)), "Localized shoulder pain creates a visible warning");
const shoulderPainDraft = buildPersonalizedWorkoutDraft({
  ...adaptiveInput,
  option: shoulderPainDecision.options.find((option) => option.id === "easier"),
  readiness: shoulderPainContext.readiness,
  readinessScore: shoulderPainDecision.readiness,
  muscleScores: shoulderPainContext.muscleScores,
  trainingContext: shoulderPainContext.trainingContext
});
assert.ok(
  shoulderPainDraft.exercises.every((entry) => {
    const exercise = exerciseById.get(entry.exerciseId);
    return !exercise || !["horizontalPush", "verticalPush", "shoulderIsolation"].includes(exercise.movementPattern) || exercise.goals.includes("prehab");
  }),
  "Localized shoulder pain filters pressing and shoulder isolation while allowing safe prehab"
);

const lowerTodayPlan = {
  ...plan,
  days: plan.days.map((day, index) => (index === 0 ? { ...day, type: "lower strength", mainGoal: "Lower strength test" } : day))
};
const kneePainContext = contextBundle({ readinessPatch: { sleepQuality: 5, soreness: 1, motivation: 5, stress: 1, pain: false, painAreas: ["quads"] } });
const kneePainDecision = buildAdaptiveCoachDecision({
  ...adaptiveInput,
  plan: lowerTodayPlan,
  readiness: kneePainContext.readiness,
  muscleScores: kneePainContext.muscleScores,
  trainingContext: kneePainContext.trainingContext
});
const kneePainDraft = buildPersonalizedWorkoutDraft({
  ...adaptiveInput,
  option: kneePainDecision.options.find((option) => option.id === "easier"),
  readiness: kneePainContext.readiness,
  readinessScore: kneePainDecision.readiness,
  muscleScores: kneePainContext.muscleScores,
  trainingContext: kneePainContext.trainingContext
});
assert.ok(kneePainContext.trainingContext.cardio.preferLowImpact, "Knee-area pain prefers low-impact cardio");
assert.ok(!kneePainDraft.exercises.some((entry) => ["squat", "singleLeg"].includes(exerciseById.get(entry.exerciseId)?.movementPattern)), "Localized knee pain filters knee-dominant strength work");

const oldBenchWorkout = {
  ...workout,
  id: "old-bench-workout",
  date: new Date(now.getTime() - 11 * 24 * 60 * 60 * 1000).toISOString(),
  completed: true
};
// 2026-12-03: time away is offered as a heads-up; the ramp applies once the user takes "a bit easier".
const returnAskContext = contextBundle({ workouts: [oldBenchWorkout], readinessPatch: { sleepQuality: 5, soreness: 1, motivation: 5, stress: 1, pain: false } });
const returnAskDecision = buildAdaptiveCoachDecision({ ...adaptiveInput, workouts: [oldBenchWorkout], readiness: returnAskContext.readiness, muscleScores: returnAskContext.muscleScores, trainingContext: returnAskContext.trainingContext });
assert.equal(returnAskDecision.recommendedOptionId, "planned", "Time away alone doesn't downgrade the session");
assert.equal(returnAskDecision.headsUp?.kind, "timeAway", "Time away offers a heads-up");
assert.match(returnAskDecision.headsUp?.message ?? "", /No shade/);
assert.equal(returnAskContext.trainingContext.returnRamp.active, false, "The ramp isn't applied without the user's choice");
assert.equal(returnAskContext.trainingContext.returnRamp.suggested, true);
const returnContext = contextBundle({ workouts: [oldBenchWorkout], readinessPatch: { sleepQuality: 5, soreness: 1, motivation: 5, stress: 1, pain: false, headsUp: "easier" } });
const returnPlan = buildWeeklyPlan(profile, "cutRecomp", now, returnContext.trainingContext);
const returnDecision = buildAdaptiveCoachDecision({
  ...adaptiveInput,
  plan: returnPlan,
  workouts: [oldBenchWorkout],
  readiness: returnContext.readiness,
  muscleScores: returnContext.muscleScores,
  trainingContext: returnContext.trainingContext
});
const returnDraft = buildPersonalizedWorkoutDraft({
  ...adaptiveInput,
  plan: returnPlan,
  option: returnDecision.options.find((option) => option.id === returnDecision.recommendedOptionId),
  workouts: [oldBenchWorkout],
  readiness: returnContext.readiness,
  readinessScore: returnDecision.readiness,
  muscleScores: returnContext.muscleScores,
  trainingContext: returnContext.trainingContext
});
assert.ok(returnContext.trainingContext.returnRamp.level === "strong", "10+ days away creates a strong return ramp");
assert.equal(returnDecision.recommendedOptionId, "planned", "Taking 'a bit easier' after time away keeps the planned session at the re-entry dose");
assert.equal(returnContext.trainingContext.returnRamp.active, true, "…with the return ramp applied");
assert.ok(returnDraft.exercises.every((entry) => entry.intensityZone !== "heavy" && (entry.targetRir ?? 0) >= 3), "Return ramp prevents heavy-zone main work and keeps 3+ RIR");
assert.ok(!returnDraft.exercises.some((entry) => ["squat", "hinge", "singleLeg"].includes(exerciseById.get(entry.exerciseId)?.movementPattern) && exerciseById.get(entry.exerciseId)?.mainLift), "Strong return ramp avoids heavy lower anchors");

const previousBench = {
  ...workout,
  id: "previous-bench-performance",
  date: new Date(now.getTime() - 6 * 24 * 60 * 60 * 1000).toISOString(),
  completed: true
};
const fallingBench = {
  ...workout,
  id: "falling-bench-performance",
  date: new Date(now.getTime() - 1 * 24 * 60 * 60 * 1000).toISOString(),
  completed: true,
  exercises: [
    {
      ...workout.exercises[0],
      sets: [
        { id: "fall-bench-1", type: "working", weightKg: 90, reps: 4, rir: 0, rpe: 10, pain: false },
        { id: "fall-bench-2", type: "working", weightKg: 90, reps: 3, rir: 0, rpe: 10, pain: false }
      ]
    }
  ]
};
// 2026-12-03: one bad session isn't a falling lift; 2 of the last 3 are, and the lighter load applies by choice.
assert.ok(!contextBundle({ workouts: [fallingBench, previousBench] }).trainingContext.performance.fallingDetected.some((trend) => trend.exerciseId === "bench-press"), "One bad session isn't a falling lift");
const earlierBadBench = { ...fallingBench, id: "falling-bench-earlier", date: new Date(now.getTime() - 4 * 24 * 60 * 60 * 1000).toISOString() };
const fallingContext = contextBundle({ workouts: [fallingBench, earlierBadBench, previousBench], readinessPatch: { sleepQuality: 5, soreness: 1, motivation: 5, stress: 1, pain: false, headsUp: "easier" } });
const fallingDecision = buildAdaptiveCoachDecision({
  ...adaptiveInput,
  workouts: [fallingBench, earlierBadBench, previousBench],
  readiness: fallingContext.readiness,
  muscleScores: fallingContext.muscleScores,
  trainingContext: fallingContext.trainingContext
});
const fallingDraft = buildPersonalizedWorkoutDraft({
  ...adaptiveInput,
  option: { ...plannedOption, sessionType: "upper strength" },
  workouts: [fallingBench, earlierBadBench, previousBench],
  readiness: fallingContext.readiness,
  readinessScore: fallingDecision.readiness,
  muscleScores: fallingContext.muscleScores,
  trainingContext: fallingContext.trainingContext
});
const fallingBenchEntry = fallingDraft.exercises.find((entry) => entry.exerciseId === "bench-press");
assert.ok(fallingContext.trainingContext.performance.falling.some((trend) => trend.exerciseId === "bench-press"), "Two of three bad bench sessions are a falling lift, applied after 'a bit easier'");
assert.ok(!fallingBenchEntry || (fallingBenchEntry.recommendedWeightKg ?? 0) <= 87.5, "Falling performance caps bench load near 95% of the latest load");
assert.ok(!fallingBenchEntry || /Do not chase a PR/i.test(fallingBenchEntry.progressionRule ?? ""), "Falling performance blocks aggressive progression copy");

const hardCardioContext = contextBundle({
  cardio: [{ id: "hard-cardio-cap", date: now.toISOString(), type: "running", durationMin: 28, rpe: 9, intensity: "hard", intervals: true }],
  readinessPatch: { sleepQuality: 5, soreness: 1, motivation: 5, stress: 1, pain: false }
});
const hardCardioDecision = buildAdaptiveCoachDecision({
  ...adaptiveInput,
  cardio: [{ id: "hard-cardio-cap", date: now.toISOString(), type: "running", durationMin: 28, rpe: 9, intensity: "hard", intervals: true }],
  readiness: hardCardioContext.readiness,
  muscleScores: hardCardioContext.muscleScores,
  trainingContext: hardCardioContext.trainingContext
});
assert.ok(hardCardioContext.trainingContext.cardio.hardCardioCovered, "Hard cardio is marked covered after one hard run");
assert.ok(hardCardioDecision.options.every((option) => option.avoidToday?.includes("Hard cardio") || option.id === "recovery"), "Hard-cardio cap reaches the option avoid list");
assert.ok(hardCardioDecision.warnings.some((warning) => /Hard cardio is already covered/i.test(warning)), "Hard-cardio cap creates a visible warning");

const recoveryDraft = buildPersonalizedWorkoutDraft({
  ...adaptiveInput,
  blockId: "cutRecomp",
  option: recoveryOption,
  readinessScore: painDecision.readiness,
  readiness: readiness({ pain: true })
});
assert.equal(recoveryDraft.sessionType, "recovery", "Recovery option builds a recovery workout draft");
assert.ok(recoveryDraft.exercises.every((entry) => entry.intensityZone === "recovery"), "Recovery draft keeps recovery intensity");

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
assert.equal(normalized.version, 3, "V1 backups upgrade to V3");
assert.equal(normalized.readiness.length, 0, "Missing V1 readiness imports as an empty current store");
assert.equal(normalized.coachNotes.length, 0, "Missing V1 coach notes import as an empty current store");
assert.equal(normalized.gamification.id, "gamification", "Legacy backups receive a fresh Momentum state");
assert.equal(normalized.coachProviderConfig.mode, "rulesOnly", "Provider config defaults to rules-only");
assert.equal(normalized.coachProviderConfig.enabled, false, "Provider interface never enables live calls by default");
assert.deepEqual(normalized.customExercises, [], "Missing custom exercise store imports as an empty list");
const normalizedLegacyAi = normalizeTrainingBackup({
  ...v1Backup,
  version: 2,
  readiness: [],
  coachNotes: [],
  customExercises: [],
  coachProviderConfig: {
    id: "coach-provider",
    mode: "aiAssistCheap",
    enabled: true,
    providerName: "AI assist: cheap",
    model: "gpt-5.4-nano",
    dailyRequestLimit: 3,
    timeoutMs: 40000,
    updatedAt: now.toISOString()
  }
}, now);
assert.equal(normalizedLegacyAi.coachProviderConfig.model, "gpt-6-luna", "Legacy value settings migrate to the current Luna without a storage migration");
assert.equal(normalizedLegacyAi.coachProviderConfig.providerName, "AI assist: GPT-6 Luna", "Legacy provider labels migrate with the model");

const fresh = createFreshTrainingData(now);
assert.equal(fresh.version, 3, "Fresh local data uses V3 backup shape");
assert.equal(fresh.profile.name, "", "Fresh local profile does not pre-fill a personal name");
assert.equal(fresh.profile.heightCm, 0, "Fresh local profile does not pre-fill height");
assert.equal(fresh.profile.weightKg, 0, "Fresh local profile does not pre-fill body weight");
assert.equal(fresh.workouts.length, 0, "Fresh local data starts without workout history");
assert.equal(fresh.cardio.length, 0, "Fresh local data starts without cardio history");
assert.equal(fresh.recovery.length, 0, "Fresh local data starts without recovery history");
assert.equal(fresh.metrics.length, 0, "Fresh local data starts without body metrics");
assert.equal(fresh.readiness.length, 0, "Fresh local data starts without saved readiness check-ins");
assert.equal(fresh.coachNotes.length, 0, "Fresh local data starts without saved coach notes");
assert.equal(fresh.customExercises.length, 0, "Fresh local data starts without custom exercises");
assert.equal(fresh.coachProviderConfig.mode, "rulesOnly", "Fresh local data keeps the rules-only coach provider");
assert.equal(fresh.coachProviderConfig.enabled, false, "Fresh local data keeps AI assist off");

let momentumState = createDefaultGamificationState(now);
// Habits are opt-in per account (user decision 2026-11-19): a new account has only the training quests and no rewards.
assert.deepEqual(momentumState.quests.map((quest) => quest.systemKey), ["checkIn", "workout", "workoutLog", "cardio", "recovery"], "A new account starts with training quests only");
assert.equal(momentumState.rewards.length, 0, "A new account starts without rewards");
assert.equal(normalizeGamificationState(momentumState, now).quests.some((quest) => quest.category === "habit"), false, "Normalizing never adds habits back");
const ownerStyle = setHabitEnabled(setHabitEnabled(momentumState, "noCandy", true, now), "noPorn", true, now);
assert.deepEqual(normalizeGamificationState(ownerStyle, now).quests.filter((quest) => quest.enabled && quest.category === "habit").map((quest) => quest.id), ["momentum-no-candy", "momentum-no-porn"], "Stored habits are kept exactly as they are");
assert.equal(normalizeGamificationState({ ...momentumState, quests: momentumState.quests.filter((quest) => quest.id !== "momentum-cardio") }, now).quests.some((quest) => quest.id === "momentum-cardio"), true, "A missing core training quest is filled in");
assert.equal(HABIT_CATALOG.length >= 7, true, "The habit catalog offers the old habits and a few neutral ones");
{
  const withHabit = setHabitEnabled(momentumState, "noCandy", true, now);
  const earned = completeMomentumQuest(withHabit, "momentum-no-candy", new Date("2026-06-16T20:00:00Z")).state;
  const removed = removeMomentumQuest(earned, "momentum-no-candy");
  assert.equal(getMomentumTotals(removed).lifetimeXp, getMomentumTotals(earned).lifetimeXp, "Removing a habit keeps the points it earned");
  assert.equal(removed.quests.find((quest) => quest.id === "momentum-no-candy").enabled, false, "A removed habit is switched off, not deleted");
  assert.equal(setHabitEnabled(removed, "noCandy", true, now).quests.filter((quest) => quest.id === "momentum-no-candy").length, 1, "Switching a habit back on reuses it");
  assert.equal(removeMomentumQuest(earned, "momentum-workout").quests.find((quest) => quest.id === "momentum-workout").enabled, true, "Core training quests can't be removed");
  // A habit tap counts even when the activation date is later than today (it used to be silently ignored).
  const tapDay = new Date("2026-06-16T20:00:00Z");
  const future = { ...setHabitEnabled(momentumState, "noCandy", true, now), activatedAt: "2026-06-20T08:00:00.000Z" };
  const tapped = completeMomentumQuest(future, "momentum-no-candy", tapDay);
  assert.equal(tapped.awarded, 10, "A habit tap before the activation day still earns its points");
  assert.ok(new Date(tapped.state.activatedAt).getTime() <= tapDay.getTime(), "The activation date moves back to the tap");
  assert.equal(completeMomentumQuest(future, "momentum-workout", tapDay, "workout-1").awarded, 0, "Work logged before Momentum existed still earns nothing");
  const calibrated = awardCalibrationPoints(momentumState, 150, now);
  assert.equal(calibrated.awarded, 150, "Calibrating the coach awards its Momentum points");
  assert.equal(awardCalibrationPoints(calibrated.state, 150, now).awarded, 0, "The calibration points are awarded once");
}
momentumState = addCatalogReward(momentumState, "reward-gaming-night", now);
const firstMomentumAward = completeMomentumQuest(momentumState, "momentum-workout", new Date("2026-06-16T10:00:00Z"), "workout:one");
momentumState = firstMomentumAward.state;
assert.equal(firstMomentumAward.awarded, 40, "The first workout completion awards its fixed daily Momentum points");
assert.equal(completeMomentumQuest(momentumState, "momentum-workout", new Date("2026-06-16T18:00:00Z"), "workout:two").awarded, 0, "A second workout cannot duplicate the daily award");
for (const day of [17, 18, 19]) {
  momentumState = completeMomentumQuest(momentumState, "momentum-workout", new Date(`2026-06-${day}T10:00:00Z`), `workout:${day}`).state;
}
const beforeRedemption = getMomentumTotals(momentumState);
const redemption = redeemMomentumReward(momentumState, "reward-gaming-night", new Date("2026-06-19T12:00:00Z"));
assert.equal(redemption.redeemed, true, "An affordable real-life reward can be redeemed");
assert.equal(getMomentumTotals(redemption.state).lifetimeXp, beforeRedemption.lifetimeXp, "Spending points never reduces lifetime XP");
assert.equal(getMomentumTotals(redemption.state).points, beforeRedemption.points - 150, "Reward redemption only reduces spendable points");

const sanitized = sanitizeCoachDraftRequest({
  profile: { ...profile, name: "Pontus", injuryNotes: "private note", exercisePreferences: { "face-pull": "love", "bench-press": "avoid" }, exerciseVarietyPct: 30 },
  gamification: momentumState,
  readiness: readiness({}),
  recentWorkouts: [workout],
  recentCardio: [],
  recentRecovery: [],
  recentMetrics: [],
  availableExerciseCatalog: aiCatalog,
  localDecision: highDecision,
  deterministicDraft: freshDraft
});
assert.equal(sanitized.profile.name, undefined, "AI request context omits optional personal name");
assert.equal(sanitized.profile.injuryNotes, undefined, "AI request context omits raw injury notes");
assert.equal(JSON.stringify(sanitized).includes("noPorn"), false, "Gamification and private habits never enter AI planner context");
assert.equal(sanitized.profile.hasInjuryNotes, true, "AI request context keeps only minimal limitation signal");
assert.equal(sanitized.profile.exercisePreferences["face-pull"], "love");
assert.equal(sanitized.profile.exerciseVarietyPct, 30);
assert.ok(!sanitized.availableExerciseCatalog.some((exercise) => exercise.id === "bench-press" || exercise.id === "mobility"));
assert.ok(Array.isArray(sanitized.availableExerciseCatalog), "AI request context includes the active exercise catalog");
assert.ok(sanitized.availableExerciseCatalog.every((exercise) => typeof exercise.id === "string" && typeof exercise.name === "string"), "AI exercise catalog stays compact and ID-based");

const validAi = validateCoachDraftResponse(
  {
    source: "ai",
    confidence: 0.7,
    explanation: ["AI changed the exercise mix within the catalog."],
    warnings: [],
    unchangedRuleAcknowledgements: ["Kept local fatigue reductions."],
    substitutions: [],
    workoutDraft: {
      ...freshDraft,
      id: "ai-catalog-draft",
      completed: false,
      exercises: [
        {
          ...freshDraft.exercises[0],
          id: "ai-catalog-entry",
          exerciseId: "lat-pulldown",
          plannedSets: 3,
          targetRepRange: [8, 12],
          sets: [],
          recommendedWeightKg: undefined,
          targetRir: 2,
          targetRpe: 8,
          intensityZone: "moderate",
          musclePriority: "gap",
          whyIncluded: "Lats are under target this week.",
          alternativeExerciseIds: ["chest-supported-row"]
        }
      ]
    },
    proposal: {
      summary: "Changed the plan inside the catalog.",
      confidence: "high",
      recommendedAction: "start_plan",
      planEdits: [],
      alternativeOptions: [],
      explanation: ["Changed the plan inside the catalog."],
      cautions: [],
      motivation: "Log the session cleanly.",
      followUpQuestion: null,
      shouldApplyAutomatically: false
    }
  },
  freshDraft,
  aiCatalog
);
assert.equal(validAi?.source, "ai", "Valid AI schema is accepted");
assert.equal(validAi?.workoutDraft?.exercises[0]?.exerciseId, "lat-pulldown", "AI can return a changed workout draft using catalog exercise IDs");

const validRecoveryAi = validateCoachDraftResponse(
  {
    source: "ai",
    confidence: 0.78,
    explanation: ["Keep the second session easy and useful."],
    warnings: [],
    unchangedRuleAcknowledgements: ["Kept the recovery-day safety ceiling."],
    substitutions: [],
    workoutDraft: {
      ...recoveryDraft,
      id: "ai-recovery-draft",
      completed: false,
      durationMin: 30,
      exercises: [
        {
          ...recoveryDraft.exercises[0],
          id: "ai-recovery-cardio",
          exerciseId: "crosstrainer-easy",
          plannedSets: 1,
          targetRepRange: [20, 40],
          sets: [],
          targetRir: 4,
          targetRpe: 4,
          intensityZone: "recovery",
          musclePriority: "recovery",
          trainingFocus: "recovery",
          whyIncluded: "Easy cardio gives a sweat without loading the earlier session.",
          whyReduced: null,
          recommendedWeightKg: null,
          weightReason: null,
          alternativeExerciseIds: ["walking"],
          supersetGroupId: null,
          supersetRole: null,
          supersetReason: null,
          supersetRestSeconds: null
        }
      ]
    },
    proposal: {
      summary: "Easy recovery session.",
      confidence: "high",
      recommendedAction: "cardio_recovery",
      planEdits: [],
      alternativeOptions: [],
      explanation: ["Easy recovery session."],
      cautions: [],
      motivation: "Keep it conversational.",
      followUpQuestion: null,
      shouldApplyAutomatically: false
    }
  },
  recoveryDraft,
  aiCatalog
);
assert.equal(validRecoveryAi?.workoutDraft?.exercises[0]?.targetRpe, 4, "AI recovery/cardio drafts can validate with genuinely easy RPE");

const unsafeAi = validateCoachDraftResponse(
  {
    source: "ai",
    confidence: 0.9,
    explanation: ["Push harder."],
    warnings: [],
    unchangedRuleAcknowledgements: [],
    substitutions: [],
    proposal: {
      summary: "Push harder.",
      confidence: "high",
      recommendedAction: "start_plan",
      planEdits: [],
      alternativeOptions: [],
      explanation: ["Push harder."],
      cautions: [],
      motivation: "Go hard.",
      followUpQuestion: null,
      shouldApplyAutomatically: false
    },
    workoutDraft: {
      ...easierDraft,
      exercises: [
        {
          ...easierDraft.exercises[0],
          plannedSets: 6,
          targetRpe: 10
        }
      ]
    }
  },
  easierDraft,
  aiCatalog
);
assert.equal(unsafeAi, null, "AI schema validation rejects unsafe workout drafts");

const excessiveLowDayAiPayload = {
  source: "ai",
  confidence: 0.74,
  explanation: ["You feel a bit flat, so keep this conservative."],
  warnings: [],
  unchangedRuleAcknowledgements: ["Prebuilt recovery ceiling stays active."],
  substitutions: [],
  proposal: {
    summary: "Keep it easy even though the draft tried too much.",
    confidence: "medium",
    recommendedAction: "cardio_recovery",
    planEdits: [],
    alternativeOptions: [{ title: "Stop at easy cardio", reason: "Lower fatigue fits the check-in better." }],
    explanation: ["Use the low day as a recovery win."],
    cautions: ["No bonus hard sets today."],
    motivation: "Leave fresher than you started.",
    followUpQuestion: null,
    shouldApplyAutomatically: false
  },
  workoutDraft: {
    ...recoveryDraft,
    completed: false,
    exercises: recoveryDraft.exercises.map((entry, index) => ({
      ...entry,
      id: `ai-low-day-${index}`,
      plannedSets: 3,
      sets: [],
      targetRir: Math.max(4, entry.targetRir ?? 4),
      targetRpe: Math.min(6, entry.targetRpe ?? 6),
      intensityZone: "recovery"
    }))
  }
};
const recoveryVolumeReviewDraft = {
  ...recoveryDraft,
  exercises: recoveryDraft.exercises.map((entry) => ({ ...entry, whyReduced: undefined }))
};
assert.equal(
  getCoachDraftValidationIssue(excessiveLowDayAiPayload, recoveryVolumeReviewDraft, aiCatalog),
  "excessive_low_day_volume",
  "AI validation exposes low-day excessive volume internally"
);
assert.equal(validateCoachDraftResponse(excessiveLowDayAiPayload, recoveryVolumeReviewDraft, aiCatalog), null, "Unsafe low-day draft is not accepted as an editable workout");
const reviewableLowDayOverride = validateReviewableRejectedCoachDraftResponse(excessiveLowDayAiPayload, "excessive_low_day_volume", aiCatalog);
assert.equal(reviewableLowDayOverride?.requiresUserOverride, true, "Rejected but structurally safe AI drafts can be exposed as manual overrides");
assert.equal(reviewableLowDayOverride?.workoutDraft?.exercises[0]?.plannedSets, 3, "Manual override preserves the AI draft for explicit user selection");
assert.match(reviewableLowDayOverride?.message ?? "", /manual override|choose this AI draft manually/i, "Manual override copy makes the rejected status explicit");
assert.equal(validateCoachAdviceResponse(excessiveLowDayAiPayload, aiCatalog)?.proposal?.summary, "Keep it easy even though the draft tried too much.", "Safe proposal text can survive an unsafe draft as advice");
assert.doesNotMatch(friendlyCoachDraftValidationMessage("excessive_low_day_volume"), /excessive_low_day_volume/, "Friendly low-day validation copy hides internal rejection code");
assert.doesNotMatch(friendlyCoachDraftValidationMessage("duration_exceeds_time_cap"), /local safety checks/i, "Friendly duration validation copy avoids generic AI error language");

const reviewableMalformedMetadataOverride = validateReviewableRejectedCoachDraftResponse(
  {
    ...excessiveLowDayAiPayload,
    confidence: null,
    explanation: "bad shape",
    warnings: "bad shape",
    unchangedRuleAcknowledgements: "bad shape",
    substitutions: null,
    proposal: { bad: true }
  },
  "excessive_low_day_volume",
  aiCatalog
);
assert.equal(reviewableMalformedMetadataOverride?.requiresUserOverride, true, "Structurally editable AI drafts still surface when review metadata is malformed");
assert.equal(reviewableMalformedMetadataOverride?.proposal?.recommendedAction, "ask_user", "Malformed AI metadata gets a safe fallback proposal");

const { buildCoachPlanningLimits, presentRejectedCoachDraftResponse } = require(join(buildDir, "aiCoach.js"));
const newExercise = aiCatalog.find((exercise) => !freshDraft.exercises.some((entry) => entry.exerciseId === exercise.id) && !exercise.mainLift && exercise.riskLevel !== "high");
assert.ok(newExercise);
const nullableLoadDraft = {
  ...freshDraft,
  durationMin: 15,
  exercises: [{ ...freshDraft.exercises[0], exerciseId: newExercise.id, plannedSets: 1, sets: [], targetRepRange: [12, 15], recommendedWeightKg: null, recommendedPerHandKg: null, recommendedAssistanceKg: null, targetRir: 6, targetRpe: 4, intensityZone: "recovery" }]
};
const nullableLoadPayload = { ...excessiveLowDayAiPayload, workoutDraft: nullableLoadDraft };
assert.equal(getCoachDraftValidationIssue(nullableLoadPayload, freshDraft, aiCatalog), "valid", "Schema-required null loads and 6 RIR are valid for a new exercise");
assert.ok(validateCoachDraftResponse(nullableLoadPayload, freshDraft, aiCatalog));
const overstatedTime = validateCoachDraftResponse({ ...nullableLoadPayload, workoutDraft: { ...nullableLoadDraft, durationMin: 180 } }, freshDraft, aiCatalog);
assert.ok(overstatedTime, "A wrong AI time label does not reject a workout whose actual prescription fits");
assert.equal(overstatedTime.workoutDraft.durationMin, estimateWorkoutDuration(overstatedTime.workoutDraft), "Validated AI drafts replace self-reported duration with calculated time");
const customTimingExercise = { ...exerciseById.get(newExercise.id), id: "custom-timing-exercise" };
const customTimingPayload = { ...nullableLoadPayload, workoutDraft: { ...nullableLoadDraft, exercises: [{ ...nullableLoadDraft.exercises[0], exerciseId: customTimingExercise.id }] } };
const customTimedPlan = validateCoachDraftResponse(customTimingPayload, freshDraft, [...aiCatalog, customTimingExercise]);
assert.ok(customTimedPlan);
assert.equal(customTimedPlan.workoutDraft.durationMin, estimateWorkoutDuration(customTimedPlan.workoutDraft, [customTimingExercise]), "Server and UI count custom-library exercises in duration");
const lowLimits = buildCoachPlanningLimits(recoveryVolumeReviewDraft, aiCatalog);
assert.equal(lowLimits.lowDay, true);
assert.equal(lowLimits.maxTotalSets, Math.max(8, recoveryVolumeReviewDraft.exercises.reduce((sum, entry) => sum + entry.plannedSets, 0) + 2));
assert.ok(lowLimits.excludedExerciseIds.includes(aiCatalog.find((exercise) => exercise.mainLift).id));
assert.equal(TRAINING_COACH_RESPONSE_SCHEMA.properties.workoutDraft.anyOf[0].properties.exercises.minItems, 0, "Rest-only plans are representable in the strict schema");
const softPresentation = presentRejectedCoachDraftResponse(excessiveLowDayAiPayload, recoveryVolumeReviewDraft, aiCatalog);
assert.equal(softPresentation?.requiresUserOverride, true);
assert.equal(softPresentation?.previewOnly, false);
const unsafeLoadPayload = { ...nullableLoadPayload, proposal: null, workoutDraft: { ...nullableLoadDraft, exercises: [{ ...nullableLoadDraft.exercises[0], recommendedWeightKg: 9999 }] } };
const blockedPresentation = presentRejectedCoachDraftResponse(unsafeLoadPayload, freshDraft, aiCatalog);
assert.equal(blockedPresentation?.previewOnly, true, "Malformed metadata cannot hide an unsafe load");
assert.equal(blockedPresentation?.requiresUserOverride, false);
assert.equal(blockedPresentation?.workoutDraft?.exercises[0].recommendedWeightKg, 9999, "Rejected draft remains visible without silently changing it");
assert.match(blockedPresentation?.message ?? "", /cannot be started/);
const repairedMetadata = presentRejectedCoachDraftResponse({ ...nullableLoadPayload, proposal: null }, freshDraft, aiCatalog);
assert.equal(repairedMetadata?.previewOnly, false, "Missing review notes do not discard a safe editable workout");

const unknownExerciseAiPayload = {
  source: "ai",
  confidence: 0.8,
  explanation: ["Use a fake exercise."],
  warnings: [],
  unchangedRuleAcknowledgements: [],
  substitutions: [],
  proposal: {
    summary: "Fake exercise.",
    confidence: "high",
    recommendedAction: "start_plan",
    planEdits: [],
    alternativeOptions: [],
    explanation: ["Fake exercise."],
    cautions: [],
    motivation: "No.",
    followUpQuestion: null,
    shouldApplyAutomatically: false
  },
  workoutDraft: {
    ...freshDraft,
    completed: false,
    exercises: [{ ...freshDraft.exercises[0], exerciseId: "invented-super-lift", sets: [] }]
  }
};
const unknownExerciseAi = validateCoachDraftResponse(unknownExerciseAiPayload, freshDraft, aiCatalog);
assert.equal(unknownExerciseAi, null, "AI drafts with unknown exercise IDs are rejected");
assert.equal(validateReviewableRejectedCoachDraftResponse(unknownExerciseAiPayload, "unknown_exercise_id", aiCatalog), null, "Unknown exercise drafts are not exposed as manual overrides");
const unknownPreview = presentRejectedCoachDraftResponse(unknownExerciseAiPayload, freshDraft, aiCatalog);
assert.equal(unknownPreview?.previewOnly, true, "Unknown exercises still receive a read-only preview");
assert.equal(unknownPreview?.workoutDraft, undefined, "Unknown exercise previews are not executable workouts");
assert.match(unknownPreview?.rejectedWorkoutPreview?.exercises[0]?.name ?? "", /invented-super-lift.*not in library/);

const protectedDeadliftAiPayload = {
  source: "ai",
  confidence: 0.85,
  explanation: ["Try deadlifts again."],
  warnings: [],
  unchangedRuleAcknowledgements: [],
  substitutions: [],
  proposal: {
    summary: "Reload posterior chain.",
    confidence: "high",
    recommendedAction: "start_plan",
    planEdits: [],
    alternativeOptions: [],
    explanation: ["Try deadlifts again."],
    cautions: [],
    motivation: "No.",
    followUpQuestion: null,
    shouldApplyAutomatically: false
  },
  workoutDraft: {
    ...nextDayDraft,
    completed: false,
    exercises: [
      {
        ...nextDayDraft.exercises[0],
        id: "ai-repeat-deadlift",
        exerciseId: "conventional-deadlift",
        plannedSets: 3,
        targetRepRange: [3, 6],
        sets: [],
        intensityZone: "heavy",
        targetRir: 1,
        targetRpe: 8.5
      }
    ]
  }
};
assert.equal(
  getCoachDraftValidationIssue(protectedDeadliftAiPayload, nextDayDraft, aiCatalog, recentRecovery, nextDayContextBundle.trainingContext),
  "recent_exercise_repeated",
  "AI validation exposes a reject code when it repeats a recently trained main lift"
);
assert.equal(validateCoachDraftResponse(protectedDeadliftAiPayload, nextDayDraft, aiCatalog, recentRecovery, nextDayContextBundle.trainingContext), null, "AI validation rejects drafts that repeat a recently trained main lift");

const chatRequest = {
  question: "I don't feel that 2 sets are enough, but I'm tired. Should I keep going?",
  context: {
    profile,
    readiness: readiness({ energy: 2 }),
    recentWorkouts: [workout],
    recentCardio: [],
    recentRecovery: [],
    recentMetrics: [],
    availableExerciseCatalog: aiCatalog,
    localDecision: highDecision,
    deterministicDraft: freshDraft
  },
  activeWorkout: freshDraft,
  activeExerciseId: freshDraft.exercises[0]?.exerciseId
};
const sanitizedChat = sanitizeCoachChatRequest(chatRequest);
assert.equal(sanitizedChat.context.profile.name, undefined, "Coach chat sanitizer reuses compact profile context");
assert.ok(sanitizedChat.activeWorkout.loggedSetCount >= 0, "Coach chat sends a compact active workout summary");
const fallbackChat = buildRulesCoachChatResponse(chatRequest);
assert.equal(fallbackChat.shouldApplyAutomatically, false, "Rules chat never auto-applies changes");
assert.match(fallbackChat.whatToDoNow, /planned|Stop|Finish/i, "Rules chat gives immediate conservative guidance");
const validChatAi = validateCoachChatResponse({
  whatToDoNow: "Keep one easy backoff only if form is crisp.",
  why: ["You are tired, so extra volume needs a reason."],
  howHard: "RPE 6-7, around 3 RIR.",
  whatToAvoid: ["Failure reps", "Painful reps"],
  howToLog: "Log load, reps, RIR, and note that it was optional.",
  cautions: ["Stop if form changes."],
  followUpQuestion: null,
  shouldApplyAutomatically: false
});
assert.equal(validChatAi?.source, "ai", "Valid coach chat AI schema is accepted");

const customCatalog = [
  ...aiCatalog,
  {
    id: "pontus-favorite-supported-row",
    name: "Pontus favorite supported row",
    category: "horizontal pull",
    movementPattern: "horizontalPull",
    primaryMuscles: ["upperBackTraps", "lats"],
    secondaryMuscles: ["biceps"],
    equipment: ["machine"],
    riskLevel: "low",
    mainLift: false,
    goals: ["hypertrophy", "strength"],
    suggestedRepRange: [8, 15],
    suggestedRestSeconds: [90, 150],
    suitableForDropsets: true,
    suitableForSupersets: true
  }
];
const customExerciseAi = validateCoachDraftResponse(
  {
    source: "ai",
    confidence: 0.8,
    explanation: ["Use the custom favorite row."],
    warnings: [],
    unchangedRuleAcknowledgements: ["No safety rule bypassed."],
    substitutions: [],
    proposal: {
      summary: "Use the custom favorite row.",
      confidence: "medium",
      recommendedAction: "start_plan",
      planEdits: [],
      alternativeOptions: [],
      explanation: ["Use the custom favorite row."],
      cautions: [],
      motivation: "Keep it clean.",
      followUpQuestion: null,
      shouldApplyAutomatically: false
    },
    workoutDraft: {
      ...freshDraft,
      completed: false,
      exercises: [
        {
          ...freshDraft.exercises[0],
          id: "custom-catalog-entry",
          exerciseId: "pontus-favorite-supported-row",
          recommendedWeightKg: undefined,
          recommendedPerHandKg: undefined,
          weightReason: undefined,
          loadSource: undefined,
          plannedSets: 3,
          targetRepRange: [8, 15],
          sets: [],
          intensityZone: "moderate",
          targetRir: 2,
          targetRpe: 8,
          alternativeExerciseIds: ["chest-supported-row"]
        }
      ]
    }
  },
  freshDraft,
  customCatalog
);
assert.equal(customExerciseAi?.workoutDraft?.exercises[0]?.exerciseId, "pontus-favorite-supported-row", "Future custom catalog exercise IDs validate when metadata is complete");

const inventedSetAi = validateCoachDraftResponse(
  {
    source: "ai",
    confidence: 0.8,
    explanation: ["Pretend a set happened."],
    warnings: [],
    unchangedRuleAcknowledgements: [],
    substitutions: [],
    proposal: {
      summary: "Pretend a set happened.",
      confidence: "high",
      recommendedAction: "start_plan",
      planEdits: [],
      alternativeOptions: [],
      explanation: ["Pretend a set happened."],
      cautions: [],
      motivation: "No.",
      followUpQuestion: null,
      shouldApplyAutomatically: false
    },
    workoutDraft: {
      ...freshDraft,
      completed: false,
      exercises: [
        {
          ...freshDraft.exercises[0],
          sets: [{ id: "fake-set", type: "working", reps: 8, weightKg: 100, rir: 2, rpe: 8, restSeconds: 120, pain: false }]
        }
      ]
    }
  },
  freshDraft,
  aiCatalog
);
assert.equal(inventedSetAi, null, "AI drafts cannot invent completed set logs");

const nextSetRequest = sanitizeNextSetCoachRequest({
  exercise: {
    id: bench.id,
    name: bench.name,
    movementPattern: bench.movementPattern,
    mainLift: bench.mainLift,
    riskLevel: bench.riskLevel,
    goals: bench.goals
  },
  trainingFocus: "strength",
  targetRepRange: [3, 6],
  plannedSets: 4,
  currentSets: [
    { id: "set-a", type: "working", weightKg: 100, reps: 6, rir: 2, rpe: 8, pain: false },
    { id: "set-b", type: "working", weightKg: 102.5, reps: 5, rir: 1, rpe: 8.5, pain: false }
  ],
  previousSets: workout.exercises[0].sets,
  readiness: readiness({ timeAvailableMin: 50 }),
  deterministic: cleanNextSet
});
assert.equal(nextSetRequest.exercise.name, "Bench press", "Next-set sanitizer keeps the exercise identity");
assert.ok(nextSetRequest.currentSets.every((set) => !("id" in set)), "Next-set sanitizer strips set ids");

const validNextSetAi = validateNextSetCoachResponse(
  {
    recommendedWeightKg: 102.5,
    targetReps: 5,
    targetRir: 2,
    targetRpe: 8,
    setType: "working",
    restSeconds: 180,
    reason: "Hold the load after a good but not effortless set.",
    caution: null,
    confidence: "medium",
    shouldApplyAutomatically: false
  },
  cleanNextSet
);
assert.equal(validNextSetAi?.source, "ai", "Valid next-set AI schema is accepted");

const unsafeNextSetAi = validateNextSetCoachResponse(
  {
    recommendedWeightKg: 120,
    targetReps: 8,
    targetRir: 0,
    targetRpe: 10,
    setType: "working",
    restSeconds: 180,
    reason: "Go harder.",
    caution: null,
    confidence: "high",
    shouldApplyAutomatically: true
  },
  painNextSet
);
assert.equal(unsafeNextSetAi, null, "Next-set AI schema rejects unsafe or auto-apply output");

const libraryExerciseAi = validateLibraryExerciseAiResponse(
  {
    exercise: {
      id: "custom-cable-fly",
      name: "Cable fly",
      category: "horizontal press",
      primaryMuscles: ["chest"],
      secondaryMuscles: ["frontDelts"],
      movementPattern: "horizontalPush",
      equipment: ["cable"],
      difficulty: "medium",
      goals: ["hypertrophy"],
      suitableForDropsets: true,
      suitableForSupersets: true,
      mainLift: false,
      suggestedRepRange: [10, 15],
      suggestedRestSeconds: [60, 90],
      substitutions: ["pec-deck", "bench-press", "not-real"],
      techniqueCues: ["Keep shoulders down and back.", "Bring handles together without turning it into a press."],
      warnings: ["Avoid painful shoulder stretch."],
      riskLevel: "medium"
    },
    rationale: ["Useful controlled chest isolation."],
    cautions: ["Stop if shoulder pain appears."],
    shouldSaveAutomatically: false,
    source: "ai"
  },
  exercises.map((exercise) => exercise.id)
);
assert.ok(libraryExerciseAi, "Library AI validator accepts a complete exercise draft");
assert.equal(libraryExerciseAi?.exercise.id, "custom-cable-fly", "Library AI validator creates a custom exercise ID");
assert.deepEqual(libraryExerciseAi?.exercise.substitutions, ["pec-deck", "bench-press"], "Library AI validator filters substitutions to known exercise IDs");
assert.equal(libraryExerciseAi?.shouldSaveAutomatically, false, "Library AI drafts never auto-save");

const unsafeLibraryExerciseAi = validateLibraryExerciseAiResponse(
  {
    exercise: {
      id: "custom-magic-lift",
      name: "Magic lift",
      category: "horizontal press",
      primaryMuscles: [],
      secondaryMuscles: [],
      movementPattern: "horizontalPush",
      equipment: ["machine"],
      difficulty: "medium",
      goals: ["strength"],
      suitableForDropsets: true,
      suitableForSupersets: true,
      mainLift: true,
      suggestedRepRange: [1, 3],
      suggestedRestSeconds: [180, 240],
      substitutions: [],
      techniqueCues: ["Go hard."],
      warnings: [],
      riskLevel: "medium"
    },
    rationale: ["Sparse draft."],
    cautions: [],
    shouldSaveAutomatically: true,
    source: "ai"
  },
  exercises.map((exercise) => exercise.id)
);
assert.equal(unsafeLibraryExerciseAi, null, "Library AI validator rejects unsafe or auto-save drafts");
assert.match(buildCustomExerciseId("Cable fly", ["custom-cable-fly"]), /^custom-cable-fly-2$/, "Custom exercise IDs avoid collisions");
mergeCustomExercises([libraryExerciseAi.exercise]);
assert.equal(exerciseById.get("custom-cable-fly")?.name, "Cable fly", "Custom exercises merge into the active library lookup");
mergeCustomExercises([]);
assert.equal(exerciseById.has("custom-cable-fly"), false, "Custom exercise merge can reset to the seeded library");

const fallback = buildRulesFallbackResponse({ localDecision: highDecision, deterministicDraft: freshDraft }, "No key configured.");
assert.equal(fallback.source, "rules", "No-key AI path falls back to rules");
assert.equal(fallback.fallback, true, "Fallback response is explicit");

const storageSource = readFileSync(join(rootDir, "src", "features", "training", "storage.ts"), "utf8");
assert.ok(Number(storageSource.match(/const DB_VERSION = (\d+);/)?.[1]) >= 5, "Personal exercise definitions require a post-Momentum storage upgrade");
assert.match(storageSource, /"personalExerciseDefinitions"/, "Migration adds the personal exercise store alongside existing history stores");
const upgradeSource = storageSource.slice(storageSource.indexOf("request.onupgradeneeded"), storageSource.indexOf("request.onsuccess", storageSource.indexOf("request.onupgradeneeded")));
assert.match(upgradeSource, /if \(!db.objectStoreNames.contains\(store\)\)/, "Upgrade only creates missing stores");
assert.doesNotMatch(upgradeSource, /\.clear\(|deleteObjectStore|deleteDatabase/, "Upgrade must not clear existing history or preferences");
assert.match(storageSource, /"readiness"/, "Storage migration includes readiness store");
assert.match(storageSource, /"coachNotes"/, "Storage migration includes coach notes store");
assert.match(storageSource, /"coachProvider"/, "Storage migration includes provider settings store");
assert.match(storageSource, /"customExercises"/, "Storage migration includes custom exercise store");
assert.match(storageSource, /"gamification"/, "Storage migration includes Momentum state");
assert.match(storageSource, /normalizeTrainingBackup/, "Backup import/export path normalizes legacy data into V3");
assert.match(storageSource, /createFreshTrainingData/, "Storage exposes a fresh first-run data factory");
assert.match(storageSource, /resetTrainingData/, "Storage exposes a reset helper");
assert.match(storageSource, /loadDemoTrainingData/, "Storage keeps demo loading explicit");
assert.doesNotMatch(storageSource, /const data = createDemoData\(\);[\s\S]*await putMany\(db, "profile", \[data\.profile\]\);/, "First-run storage does not auto-seed demo data");
assert.doesNotMatch(storageSource, /apiKey|OPENAI_API_KEY/, "Storage never persists API keys or provider secrets");

const aiCoachSource = readFileSync(join(rootDir, "src", "features", "training", "aiCoach.ts"), "utf8");
assert.match(aiCoachSource, /validateCoachDraftResponse/, "AI validation helper exists");
assert.match(aiCoachSource, /sanitizeCoachDraftRequest/, "AI request sanitizer exists");
assert.equal(getCoachModelForMode("aiAssistCheap"), "gpt-6-luna", "Value AI assist uses GPT-6 Luna");
assert.equal(getCoachModelForMode("aiAssistQuality"), "gpt-6-astra", "Quality AI assist uses GPT-6 Astra");
assert.equal(getCoachModelForMode("aiAssistSol"), "gpt-6.1-sol", "Balanced AI assist uses GPT-6.1 Sol");
const solWorkoutEstimate = estimateAiCost("aiAssistSol", "workout");
// 2026-11-26: 18-34k input with half read from the prompt cache (Sol: $2 uncached, $0.10 cached per million), 1.5-4k output.
assert.ok(Math.abs(solWorkoutEstimate.low - 0.0339) < 0.000001, "Sol workout cost uses verified input, cached and output prices");
assert.ok(Math.abs(solWorkoutEstimate.high - 0.0757) < 0.000001, "Sol high estimate includes the workout output budget");
assert.ok(estimateAiCost("aiAssistCheap", "workout").high < solWorkoutEstimate.low, "Model comparison distinguishes Luna's lower cost");
assert.deepEqual(estimateAiCost("rulesOnly", "nextSet"), { low: 0, high: 0 }, "Local suggestions have no API cost");
assert.deepEqual(estimateAiSessionCost("aiAssistSol", { workout: 2, nextSet: 0, chat: 0, exercise: 0 }), { low: solWorkoutEstimate.low * 2, high: solWorkoutEstimate.high * 2 }, "Session costs scale with request counts");
assert.deepEqual(estimateAiSessionCost("aiAssistSol", { workout: -2, nextSet: NaN, chat: 0, exercise: 0 }), { low: 0, high: 0 }, "Invalid counts cannot produce negative or NaN costs");
assert.equal(formatAiCostRange(estimateAiCost("rulesOnly", "workout")), "$0");
assert.notEqual(formatAiCostRange(estimateAiCost("aiAssistCheap", "nextSet")), "$0", "Small paid requests remain visible instead of rounding to free");
assert.deepEqual([...TRAINING_COACH_RESPONSE_SCHEMA.required].sort(), Object.keys(TRAINING_COACH_RESPONSE_SCHEMA.properties).sort(), "Strict AI response schema requires every top-level field");
assert.deepEqual([...NEXT_SET_RESPONSE_SCHEMA.required].sort(), Object.keys(NEXT_SET_RESPONSE_SCHEMA.properties).sort(), "Strict next-set schema requires every top-level field");
assert.deepEqual([...COACH_CHAT_RESPONSE_SCHEMA.required].sort(), Object.keys(COACH_CHAT_RESPONSE_SCHEMA.properties).sort(), "Strict coach chat schema requires every top-level field");
assert.deepEqual([...LIBRARY_EXERCISE_RESPONSE_SCHEMA.required].sort(), Object.keys(LIBRARY_EXERCISE_RESPONSE_SCHEMA.properties).sort(), "Strict library exercise schema requires every top-level field");

const apiRouteSource = readFileSync(join(rootDir, "src", "app", "api", "training", "coach", "route.ts"), "utf8");
assert.match(apiRouteSource, /OPENAI_API_KEY/, "AI coach route reads the server-only OpenAI key");
assert.match(apiRouteSource, /store: false/, "AI coach route disables response storage");
assert.match(apiRouteSource, /json_schema/, "AI coach route requests structured JSON");
assert.match(apiRouteSource, /background/, "Terra coach drafts use Responses background jobs");
assert.match(apiRouteSource, /\/cancel/, "Terra coach jobs can be cancelled");
assert.match(apiRouteSource, /model_unavailable/, "AI coach route exposes model access failures separately");
assert.doesNotMatch(apiRouteSource, /NEXT_PUBLIC_OPENAI/, "AI coach route does not expose a frontend API-key path");

const nextSetRouteSource = readFileSync(join(rootDir, "src", "app", "api", "training", "next-set", "route.ts"), "utf8");
assert.match(nextSetRouteSource, /OPENAI_API_KEY/, "Next-set route reads the server-only OpenAI key");
assert.match(nextSetRouteSource, /NEXT_SET_RESPONSE_SCHEMA/, "Next-set route uses structured JSON schema");
assert.doesNotMatch(nextSetRouteSource, /NEXT_PUBLIC_OPENAI/, "Next-set route does not expose a frontend API-key path");

const coachChatRouteSource = readFileSync(join(rootDir, "src", "app", "api", "training", "coach-chat", "route.ts"), "utf8");
assert.match(coachChatRouteSource, /OPENAI_API_KEY/, "Coach chat route reads the server-only OpenAI key");
assert.match(coachChatRouteSource, /COACH_CHAT_RESPONSE_SCHEMA/, "Coach chat route uses structured JSON schema");
assert.match(coachChatRouteSource, /background/, "Terra coach chat uses Responses background jobs");
assert.doesNotMatch(coachChatRouteSource, /NEXT_PUBLIC_OPENAI/, "Coach chat route does not expose a frontend API-key path");

const libraryExerciseRouteSource = readFileSync(join(rootDir, "src", "app", "api", "training", "library-exercise", "route.ts"), "utf8");
assert.match(libraryExerciseRouteSource, /OPENAI_API_KEY/, "Library exercise route reads the server-only OpenAI key");
assert.match(libraryExerciseRouteSource, /LIBRARY_EXERCISE_RESPONSE_SCHEMA/, "Library exercise route uses structured JSON schema");
assert.match(libraryExerciseRouteSource, /shouldSaveAutomatically must be false/, "Library exercise route tells AI not to auto-save");
assert.doesNotMatch(libraryExerciseRouteSource, /NEXT_PUBLIC_OPENAI/, "Library exercise route does not expose a frontend API-key path");

const exercisePreviewRouteSource = readFileSync(join(rootDir, "src", "app", "api", "training", "exercise-preview", "route.ts"), "utf8");
assert.match(exercisePreviewRouteSource, /free-exercise-db/, "Exercise preview route can use the public-domain Free Exercise DB fallback");
assert.match(exercisePreviewRouteSource, /scoreFreeDbItem/, "Exercise preview route scores external matches before displaying them");
assert.match(exercisePreviewRouteSource, /language === 2/, "Exercise preview route prefers English wger translations");
assert.match(exercisePreviewRouteSource, /looksEnglishEnough/, "Exercise preview route filters non-English external instructions");
assert.match(exercisePreviewRouteSource, /localInstructionLines/, "Exercise preview route falls back to local English cues");

const trainingAppSource = readFileSync(join(rootDir, "src", "components", "training", "TrainingApp.tsx"), "utf8");
const guidedWorkoutSource = readFileSync(join(rootDir, "src", "components", "training", "GuidedWorkoutScreen.tsx"), "utf8");
const workoutAiPanelSource = readFileSync(join(rootDir, "src", "components", "training", "WorkoutAiReviewPanel.tsx"), "utf8");
const coachChatPanelSource = readFileSync(join(rootDir, "src", "components", "training", "CoachChatPanel.tsx"), "utf8");
const libraryScreenSource = readFileSync(join(rootDir, "src", "components", "training", "LibraryScreen.tsx"), "utf8");
assert.match(trainingAppSource, /endpoint: "\/api\/training\/coach"/, "Training app can poll the AI coach route");
assert.match(trainingAppSource, /endpoint: "\/api\/training\/coach-chat"/, "Training app can poll the coach chat route");
assert.match(trainingAppSource, /AI_TIMEOUT_TERRA_DEFAULT_MS/, "Terra uses its longer default timeout");
assert.match(trainingAppSource, /x-training-ai-poll/, "Background AI jobs are polled without consuming the request rate limit");
assert.match(trainingAppSource, /fetch\("\/api\/training\/library-exercise"/, "Training app can call the library exercise AI route");
assert.match(trainingAppSource, /fetch\("\/api\/training\/next-set"/, "Training app can call the live next-set route");
assert.match(trainingAppSource, /readDailyAiRequestCount/, "Training app enforces local daily AI request guardrails");
assert.match(guidedWorkoutSource, /data-testid="workout-ai-check"/, "Workout screen exposes an AI review action");
assert.match(workoutAiPanelSource, /Apply AI edits/, "Workout AI edits require explicit user approval");
assert.match(coachChatPanelSource, /data-testid="coach-chat-panel"/, "Training app exposes a compact coach chat panel");
const restAlertRouteSource = readFileSync(join(rootDir, "src", "app", "api", "training", "rest-alert", "route.ts"), "utf8");
const restAlertFunctionSource = readFileSync(join(rootDir, "netlify", "functions", "training-rest-alert-background.mts"), "utf8");
const serviceWorkerSource = readFileSync(join(rootDir, "public", "training-sw.js"), "utf8");
assert.match(restAlertRouteSource, /getTrainingUser\(request\)/, "Rest-alert subscriptions and timers require training authentication");
assert.match(restAlertRouteSource, /updateRestAlertVisibility/, "Rest-alert delivery tracks whether the workout is visible at delivery time");
assert.match(restAlertRouteSource, /getRestAlert/, "Rest-alert scheduling reuses an already queued delivery after reload");
assert.match(restAlertFunctionSource, /current-\$\{body\.timerKey\}/, "Background delivery rejects superseded rest schedules");
assert.match(restAlertFunctionSource, /alert\.dueAt !== body\.dueAt/, "Background delivery cannot use an obsolete due time after rest is extended");
assert.match(restAlertFunctionSource, /alert\.visibility !== "hidden"/, "Background delivery rechecks that the app is hidden");
assert.match(serviceWorkerSource, /addEventListener\("push"/, "Training service worker handles server push delivery");
assert.match(serviceWorkerSource, /client\.visibilityState === "visible" && client\.focused/, "Service worker suppresses notifications while the workout is focused");
assert.doesNotMatch(serviceWorkerSource, /setTimeout/, "Service worker does not depend on suspended background timers");
assert.match(libraryScreenSource, /data-testid="library-ai-panel"/, "Training app exposes AI exercise creation in the library");
assert.match(libraryScreenSource, /Add to library/, "Library AI drafts require explicit user approval before saving");
assert.doesNotMatch(trainingAppSource, /process\.env\.OPENAI_API_KEY|NEXT_PUBLIC_OPENAI/, "Training app client code never reads the server OpenAI key");
assert.match(trainingAppSource, /DEVICE_PREFERENCES_STORAGE_KEY/, "Workout alert and screen preferences persist per device");
assert.match(trainingAppSource, /alertVolume/, "Rest pings use the saved volume control");
assert.match(trainingAppSource, /restAlertStyle/, "Rest alerts persist a tones, voice, or combined style per device");
assert.match(trainingAppSource, /Voice may pause music on iOS/, "Alert settings explain the iOS speech and music tradeoff");
assert.match(trainingAppSource, /context\.state !== "running"/, "Rest audio resumes suspended browser audio contexts");
assert.match(trainingAppSource, /SpeechSynthesisUtterance/, "Visible rest alerts include spoken milestones");
assert.match(trainingAppSource, /getCrossedRestAlertCue/, "Every active rest uses the shared threshold-crossing scheduler");
assert.match(trainingAppSource, /createBufferSource/, "Rest lead-ins and completion sounds use exact Web Audio scheduling");
assert.match(trainingAppSource, /scheduleRestSoundSequence\(getRestTimerRemaining/, "Every active rest schedules the full sound sequence from its current finish time");

const dashboardSource = readFileSync(join(rootDir, "src", "components", "training", "TrainingCoachDashboard.tsx"), "utf8");
assert.match(dashboardSource, /data-testid="start-workout-journey"/, "Today centers the start-workout journey");
assert.match(dashboardSource, /<WorkoutCheckIn/, "Starting a workout collects today's body signals before planning");
const studioSource = readFileSync(join(rootDir, "src", "components", "training", "AiWorkoutStudio.tsx"), "utf8");
assert.match(studioSource, /data-testid="generate-ai-plan"/, "Workout studio exposes an AI plan generation action");
assert.doesNotMatch(dashboardSource, /Planner: .*Uses your check-in/, "Coach dashboard keeps planner implementation copy out of the user interface");

const envExampleSource = readFileSync(join(rootDir, ".env.example"), "utf8");
assert.match(envExampleSource, /OPENAI_API_KEY=/, "Environment example includes the server-only OpenAI key");
assert.doesNotMatch(envExampleSource, /NEXT_PUBLIC_OPENAI/, "Environment example does not suggest a public OpenAI key");

const readmeSource = readFileSync(join(rootDir, "README.md"), "utf8");
assert.match(readmeSource, /OPENAI_API_KEY/, "README documents the AI coach environment variable");
assert.match(readmeSource, /Netlify/, "README documents the production environment variable path");

const resetSource = readFileSync(join(rootDir, "src", "app", "training", "reset", "page.tsx"), "utf8");
assert.match(resetSource, /indexedDB\.deleteDatabase\("ssk-training-companion"\)/, "Reset route clears the training IndexedDB database");
assert.match(resetSource, /training-companion-/, "Reset route still clears training caches");

const { collectCardioSessions, cardioTargetMinutes, formatExerciseDose, validCardioTarget } = require(join(buildDir, "cardio.js"));
const { normalizeExercisePreferences, exercisePreferenceScore, isExplorationSlot } = require(join(buildDir, "exercisePreferences.js"));
const selectableLibrary = exercises.filter((exercise) => !exercise.legacyOnly && !exercise.id.startsWith("custom-"));
assert.ok(selectableLibrary.length >= 120 && selectableLibrary.length <= 160, `Curated library size: ${selectableLibrary.length}`);
assert.equal(new Set(exercises.map((exercise) => exercise.id)).size, exercises.length);
for (const exercise of selectableLibrary) {
  assert.ok(exercise.guidance?.setup && exercise.guidance.execution.length >= 2 && exercise.guidance.breathing && exercise.guidance.mistakes.length && exercise.guidance.tips.length, `${exercise.id} has practical guidance`);
  assert.ok(exercise.doseUnit, `${exercise.id} has an explicit unit`);
}
assert.equal(exerciseById.get("mobility").legacyOnly, true);
assert.equal(exerciseById.get("ankle-rocks").category, "mobility");
assert.equal(exerciseById.get("rowing").cardioType, "rowing");
assert.equal(exerciseById.get("skierg").cardioType, "skiErg");
const rowingEntry = { id: "rowing-entry", exerciseId: "rowing", plannedSets: 1, targetRepRange: [10, 15], sets: [], cardioTarget: { distanceMeters: 2000, watts: 130, intensity: "easy" } };
assert.equal(cardioTargetMinutes(rowingEntry.cardioTarget, "rowing"), 14);
assert.match(formatExerciseDose(rowingEntry, exerciseById.get("rowing")), /2000 m.*~14 min.*130 W/);
assert.equal(validCardioTarget({ distanceMeters: -1 }), false);
assert.equal(validCardioTarget({ distanceMeters: 2000, watts: NaN }), false);
assert.equal(validCardioTarget({ distanceMeters: 2000 }), true);
const cardioFallback = buildPersonalizedWorkoutDraft({ ...adaptiveInput, blockId: "cutRecomp", option: { ...plannedOption, sessionType: "cardio", title: "Easy cardio" } });
assert.equal(cardioFallback.sessionType, "cardio");
assert.ok(cardioFallback.exercises.length > 0 && cardioFallback.exercises.every((entry) => exerciseById.get(entry.exerciseId)?.category === "cardio"), "A cardio fallback cannot contain strength work under a cardio title");
assert.ok(cardioFallback.exercises.every((entry) => entry.cardioTarget?.durationMin > 0 && entry.sets.length === 0), "Cardio fallback targets time without inventing activity");
assert.equal(cardioFallback.durationMin, estimateWorkoutDuration(cardioFallback));
const scheduledRecovery = buildPersonalizedWorkoutDraft({ ...adaptiveInput, blockId: "deload", option: { ...plannedOption, sessionType: "recovery", title: "Recovery day" } });
assert.ok(scheduledRecovery.exercises.every((entry) => entry.intensityZone === "recovery" && !exerciseById.get(entry.exerciseId)?.mainLift), "A scheduled recovery day cannot become heavy strength under a recovery title");
const rowWorkout = { ...freshDraft, id: "row-workout", sessionType: "cardio", completed: true, exercises: [{ ...rowingEntry, sets: [{ id: "row-bout", type: "working", reps: 0, distanceMeters: 2000, watts: 130, effort: 4, pain: false, completedAt: now.toISOString() }] }] };
const rowRecords = collectCardioSessions([], [rowWorkout, rowWorkout], exercises);
assert.equal(rowRecords.length, 1, "Workout cardio is deduplicated by stable set identity");
assert.equal(rowRecords[0].durationMin, 0, "Distance estimates never become actual minutes");
assert.equal(rowRecords[0].watts, 130);
assert.equal(summarizeWeeklyCardio(rowRecords, now).totalMinutes, 0);
rowWorkout.exercises[0].sets[0].durationMin = 12;
const measuredRow = collectCardioSessions([], [rowWorkout], exercises);
assert.equal(summarizeWeeklyCardio(measuredRow, now).easyMinutes, 12);
assert.equal(collectCardioSessions([], [{ ...rowWorkout, completed: false, exercises: [{ ...rowWorkout.exercises[0], sets: [{ ...rowWorkout.exercises[0].sets[0], completedAt: undefined }] }] }], exercises).length, 0, "Unfinished cardio drafts do not count");
assert.equal(collectCardioSessions([], [{ ...rowWorkout, exercises: [{ ...rowWorkout.exercises[0], sets: [{ ...rowWorkout.exercises[0].sets[0], completedAt: undefined }] }] }], exercises).length, 1, "Completed legacy workout cardio remains readable without set timestamps");
assert.equal(collectCardioSessions([], [{ ...rowWorkout, exercises: [{ ...rowWorkout.exercises[0], skipped: true }] }], exercises).length, 0);
const profileDefaults = normalizeExercisePreferences(adaptiveInput.profile);
assert.equal(profileDefaults.exerciseVarietyPct, 20);
assert.deepEqual(profileDefaults.exercisePreferences, {});
assert.equal(normalizeExercisePreferences({ ...adaptiveInput.profile, exerciseVarietyPct: 99 }).exerciseVarietyPct, 40);
assert.equal(normalizeExercisePreferences({ ...adaptiveInput.profile, exercisePreferences: { x: "invalid", y: "love" } }).exercisePreferences.x, undefined);
assert.ok(exercisePreferenceScore({ ...profileDefaults, exercisePreferences: { "face-pull": "love" } }, "face-pull") > exercisePreferenceScore(profileDefaults, "face-pull"));
assert.equal(isExplorationSlot({ ...profileDefaults, exerciseVarietyPct: 0 }, "today", 2), false);
assert.equal(isExplorationSlot(profileDefaults, "today", 2), isExplorationSlot(profileDefaults, "today", 2));
const avoidedIds = Object.fromEntries(freshDraft.exercises.map((entry) => [entry.exerciseId, "avoid"]));
const preferredInput = { ...adaptiveInput, blockId: "cutRecomp", option: plannedOption, profile: { ...adaptiveInput.profile, exercisePreferences: avoidedIds, exerciseVarietyPct: 0 } };
const alternativePreferencesDraft = buildPersonalizedWorkoutDraft(preferredInput);
assert.ok(alternativePreferencesDraft.exercises.every((entry) => !avoidedIds[entry.exerciseId]), "Avoid applies to new deterministic selection");
const upgradedPreferences = normalizeTrainingBackup({ ...createFreshTrainingData(now), version: 1, profile: preferredInput.profile }, now);
assert.deepEqual(upgradedPreferences.profile.exercisePreferences, avoidedIds, "Preferences survive legacy backup normalization");
const rowAiPayload = { ...nullableLoadPayload, workoutDraft: { ...freshDraft, title: "Easy row", sessionType: "cardio", exercises: [{ ...nullableLoadDraft.exercises[0], ...rowingEntry, targetRir: 4, targetRpe: 4, intensityZone: "easy" }] } };
const acceptedRowAi = validateCoachDraftResponse(rowAiPayload, freshDraft, exercises);
assert.ok(acceptedRowAi, "AI can prescribe rowing distance and watts");
assert.equal(acceptedRowAi.workoutDraft.exercises[0].cardioTarget.distanceMeters, 2000);
assert.equal(acceptedRowAi.workoutDraft.exercises[0].cardioTarget.estimatedDurationMin, 14);
assert.equal(acceptedRowAi.workoutDraft.durationMin, estimateWorkoutDuration(acceptedRowAi.workoutDraft));
const gentleAiPayload = { ...rowAiPayload, workoutDraft: { ...rowAiPayload.workoutDraft, sessionType: "recovery", exercises: [{ ...rowAiPayload.workoutDraft.exercises[0], exerciseId: "ankle-rocks", cardioTarget: null, restSeconds: 0 }] } };
assert.ok(validateCoachDraftResponse(gentleAiPayload, freshDraft, exercises), "Named mobility may have zero rest without a false rejection");
assert.equal(validateCoachDraftResponse({ ...rowAiPayload, workoutDraft: { ...rowAiPayload.workoutDraft, exercises: [{ ...rowAiPayload.workoutDraft.exercises[0], cardioTarget: { distanceMeters: -100 } }] } }, freshDraft, exercises), null);
const integrity = require(join(buildDir, "workoutIntegrity.js"));
const { assertTrainingBackup } = require(join(buildDir, "backupValidation.js"));
const savedEffort = { id: "honest-set", type: "working", reps: 6, weightKg: 80, rir: 3, rpe: 7, pain: false, completedAt: now.toISOString(), prescription: { targetRepRange: [4, 6], intensityZone: "heavy", trainingFocus: "strength" } };
const integrityWorkout = { ...freshDraft, id: "integrity", postSession: { sessionRpe: 7 }, exercises: [{ id: "honest-entry", exerciseId: "bench-press", plannedSets: 3, targetRepRange: [4, 6], sets: [savedEffort, { ...savedEffort, id: "unsaved", completedAt: undefined, weightKg: 300 }] }] };
assert.equal(integrity.completedWorkoutEntries(integrityWorkout)[0].sets.length, 1, "Prefilled drafts never become training history");
assert.equal(integrity.hasCompleteWorkoutLog(integrityWorkout), false, "One set of three is not a complete log");
const completeIntegrityWorkout = { ...integrityWorkout, exercises: [{ ...integrityWorkout.exercises[0], plannedSets: 1, sets: [savedEffort] }] };
assert.equal(integrity.hasCompleteWorkoutLog(completeIntegrityWorkout), true);
assert.equal(integrity.hasCompleteWorkoutLog({ ...integrityWorkout, exercises: [] }), false, "Empty sessions do not earn complete logging awards");
const swappedIntegrity = integrity.replaceWorkoutExercise(integrityWorkout, "honest-entry", { id: "new", exerciseId: "dumbbell-bench-press", plannedSets: 2, targetRepRange: [8, 12], sets: [] }, "retained-bench");
assert.equal(swappedIntegrity.exercises[0].exerciseId, "bench-press");
assert.equal(swappedIntegrity.exercises[0].sets[0].weightKg, 80);
assert.equal(swappedIntegrity.exercises[1].sets.length, 0, "Swaps never attribute the previous lift's load to a new exercise");
const adaptation = integrity.adaptRemainingWorkout(integrityWorkout, { ...freshDraft, title: "Adapted to your feedback", sessionType: "recovery", exercises: [{ id: "gentle", exerciseId: "ankle-rocks", plannedSets: 1, targetRepRange: [5, 8], sets: [] }] });
assert.equal(adaptation.id, "integrity");
assert.equal(adaptation.exercises[0].sets[0], savedEffort);
assert.equal(adaptation.exercises[0].plannedSets, 1);
assert.equal(adaptation.title, "Adapted to your feedback");
assert.equal(adaptation.exercises[1].exerciseId, "ankle-rocks");
assert.notEqual(integrity.nextSetContextKey(integrityWorkout, integrityWorkout.exercises[0], { pain: false }), integrity.nextSetContextKey(integrityWorkout, integrityWorkout.exercises[0], { pain: true }));
assert.equal(integrity.validLoggedSet({ ...savedEffort, weightKg: -1 }), false);
assert.equal(integrity.validLoggedSet({ ...savedEffort, rir: NaN }), false);
assert.doesNotThrow(() => assertTrainingBackup(createFreshTrainingData(now)));
for (const invalid of [{}, { ...v1Backup, workouts: {} }, { ...v1Backup, workouts: [{ id: "bad", date: now.toISOString(), completed: true, exercises: null }] }]) assert.throws(() => assertTrainingBackup(invalid), /valid training backup/);
assert.doesNotThrow(() => assertTrainingBackup(v1Backup), "Legacy backups remain importable");
for (const field of ["targetReps", "restSeconds", "recommendedWeightKg", "targetRir"]) assert.equal(validateNextSetCoachResponse({ ...validNextSetAi, [field]: NaN }, validNextSetAi), null, `AI rejects nonfinite ${field}`);
const contextualDraft = { ...freshDraft, exercises: [{ ...freshDraft.exercises[0], exerciseId: "bench-press", targetRepRange: [15, 20], trainingFocus: "recovery", intensityZone: "recovery", recommendedWeightKg: 80, recommendedPerHandKg: null, recommendedAssistanceKg: null, targetRir: 4, targetRpe: 6 }] };
const contextualPayload = { ...nullableLoadPayload, workoutDraft: contextualDraft };
const historyContext = { readiness: readiness({}), recentWorkouts: [{ ...integrityWorkout, completed: true, exercises: [{ ...integrityWorkout.exercises[0], sets: [savedEffort] }] }] };
assert.equal(validateCoachDraftResponse(contextualPayload, freshDraft, exercises, undefined, undefined, historyContext), null, "Recovery/high-rep AI cannot reuse the historical strength load unchanged");
assert.ok(validateCoachDraftResponse({ ...contextualPayload, workoutDraft: { ...contextualDraft, exercises: [{ ...contextualDraft.exercises[0], recommendedWeightKg: 35 }] } }, { ...freshDraft, exercises: freshDraft.exercises.filter((entry) => entry.exerciseId !== "bench-press") }, exercises, undefined, undefined, historyContext), "Conservative historical loads are valid even for an exercise absent from the fallback");
console.log("Training domain tests passed: scoring, adaptations, history integrity, backup validation, contextual AI, cardio, library and preferences.");

// ---------- Workout builder and kettlebell AMRAP (user request 2026-11-17) ----------
{
  const custom = require(join(buildDir, "customWorkout.js"));
  const { isHardSet } = require(join(buildDir, "scoring.js"));
  let counter = 0;
  const newId = (prefix) => `${prefix}-${++counter}`;
  const template = custom.BUILT_IN_TEMPLATES.find((item) => item.id === "kb-amrap-20-beginner");
  assert.ok(template, "The 20-min kettlebell AMRAP template exists");
  for (const item of template.items) assert.ok(exerciseById.get(item.exerciseId), `Template exercise ${item.exerciseId} is in the catalog`);
  assert.ok(template.items.every((item) => custom.isKettlebellExercise(item.exerciseId)), "Every station in the kettlebell AMRAP uses a kettlebell");
  const t0 = Date.parse("2026-11-17T18:00:00Z");
  const amrap = custom.buildCustomWorkout(custom.draftFromTemplate(template), { blockId: "cutRecomp", now: new Date(t0), newId });
  assert.equal(amrap.format.kind, "amrap");
  assert.equal(amrap.format.durationMin, 20);
  assert.equal(amrap.builtBy, "user");
  assert.equal(amrap.exercises.length, 7);
  assert.ok(amrap.exercises.every((entry) => entry.sets.length === 0 && entry.recommendedWeightKg === 20 && entry.targetRepRange[0] === 10), "Built workouts start with nothing logged");
  assert.equal(amrap.exercises[5].notes, "5/side");
  assert.equal(custom.defaultCustomTitle({ kind: "amrap", durationMin: 12, items: template.items }), "12-min kettlebell AMRAP");

  let format = custom.startAmrap(amrap.format, t0);
  assert.equal(custom.amrapRemainingMs(format, t0 + 60000), 19 * 60000);
  format = custom.toggleAmrapPause(format, t0 + 60000);
  assert.equal(custom.amrapRemainingMs(format, t0 + 120000), 19 * 60000, "Paused time does not count");
  format = custom.toggleAmrapPause(format, t0 + 120000);
  assert.equal(custom.amrapRemainingMs(format, t0 + 180000), 18 * 60000);
  for (let station = 0; station < 7; station += 1) format = custom.advanceAmrap(format, 7, t0 + 180000);
  assert.equal(format.roundTimes.length, 1, "Finishing the last station completes a round");
  assert.equal(format.cursor, 0);
  format = custom.advanceAmrap(format, 7, t0 + 200000);
  format = custom.undoAmrap(format, 7);
  format = custom.undoAmrap(format, 7);
  assert.equal(format.roundTimes.length, 0, "Undo steps back into the previous round");
  assert.equal(format.cursor, 6);
  assert.equal(custom.amrapIsOver(format, t0 + 22 * 60000), true, "The clock ends at the time cap (plus paused time)");
  const early = custom.finishAmrapEarly(format, t0 + 300000);
  assert.equal(custom.amrapIsOver(early, t0 + 300001), true);
  assert.equal(custom.amrapElapsedMs(early, t0 + 900000), custom.amrapElapsedMs(early, t0 + 300000), "Finishing early freezes the clock");

  const logged = custom.buildAmrapLog({ ...amrap, format }, { rounds: 3, extraReps: 25, difficulty: 3, completedAt: new Date(t0 + 20 * 60000), newId });
  assert.deepEqual(logged.exercises.map((entry) => entry.sets.length), [4, 4, 4, 3, 3, 3, 3], "Extra reps fill the next round's stations in order");
  assert.deepEqual(logged.exercises[2].sets.map((set) => set.reps), [10, 10, 10, 5]);
  assert.ok(logged.exercises.every((entry) => entry.sets.every((set) => set.completedAt && set.weightKg === 20)));
  assert.equal(logged.exercises[0].sets.some(isHardSet), false, "A 'just right' AMRAP does not count every round as a hard set");
  const brutal = custom.buildAmrapLog({ ...amrap, format }, { rounds: 3, extraReps: 0, difficulty: 5, completedAt: new Date(t0 + 20 * 60000), newId });
  assert.equal(brutal.exercises[0].sets.every(isHardSet), true, "A brutal AMRAP counts its rounds as hard sets");
  assert.equal(custom.formatAmrapResult(logged.format), "3 rounds + 25 reps in 20 min");
  assert.equal(logged.postSession.sessionRpe, 7);

  const setsWorkout = custom.buildCustomWorkout({ title: "", kind: "sets", durationMin: 0, items: [{ exerciseId: "kettlebell-crush-press", sets: 3, reps: 12 }, { exerciseId: "kettlebell-bent-over-row", sets: 4, reps: 10, weightKg: 24 }] }, { blockId: "cutRecomp", now: new Date(t0), newId });
  assert.equal(setsWorkout.format, undefined);
  assert.equal(setsWorkout.title, "My workout");
  assert.equal(setsWorkout.sessionType, "upper strength");
  assert.deepEqual(setsWorkout.exercises.map((entry) => entry.plannedSets), [3, 4]);
  assert.equal(setsWorkout.exercises[1].recommendedWeightKg, 24);
  assert.ok(setsWorkout.estimatedDurationMin > 0);

  // The circuit moves stay out of the automatic gym plan (they reshaped the prebuilt plan when first added).
  const circuitIds = ["kettlebell-bent-over-row", "kettlebell-clean", "kettlebell-crush-press", "kettlebell-around-the-world", "kettlebell-reverse-lunge", "kettlebell-horn-push-up"];
  assert.ok(circuitIds.every((id) => exerciseById.get(id)?.circuitOnly === true), "Kettlebell circuit moves are marked circuitOnly");
  for (const blockId of trainingBlocks.map((block) => block.id)) {
    for (const sessionType of ["full body", "upper strength", "lower strength", "upper volume", "lower volume"]) {
      for (const option of [plannedOption, easierOption, addonOption]) {
        const draft = buildPersonalizedWorkoutDraft({ ...adaptiveInput, blockId, option: { ...option, sessionType }, readinessScore: highDecision.readiness });
        assert.equal(draft.exercises.some((entry) => circuitIds.includes(entry.exerciseId)), false, `The ${blockId}/${sessionType}/${option.id} plan never auto-picks a circuit-only move`);
      }
    }
  }
  console.log("Workout builder and AMRAP domain tests passed.");
}

{
  // Training setup wizard (user request 2026-11-18).
  const setup = require(join(buildDir, "profileSetup.js"));
  const { deriveActiveCycleBlock } = require(join(buildDir, "trainingContext.js"));
  const base = { ...profile, primaryGoals: ["strength", "health", "fatLoss"], cardioPreferences: ["running", "rowing"], recoveryPreferences: ["sauna", "rest days"], injuryNotes: "", exerciseVarietyPct: 20 };
  const answers = setup.answersFromProfile(base);
  assert.deepEqual(answers.focus, ["stronger", "moveBetter"], "Old goals prefill the focus cards (two at most)");
  assert.equal(answers.variety, "mix");
  const when = new Date("2026-11-18T08:00:00Z");
  const saved = setup.applySetupAnswers(base, { ...answers, focus: ["muscle", "stronger"], running: false, cold: true, location: "kettlebells", limitations: ["knee"], variety: "surprise", switchToBlock: "hypertrophy", sessionMin: 45 }, when);
  assert.deepEqual(saved.primaryGoals, ["hypertrophy", "strength", "health"]);
  assert.deepEqual(saved.cardioPreferences, ["rowing"], "Unchecking running keeps cardio the wizard does not ask about");
  assert.deepEqual(saved.recoveryPreferences, ["sauna", "cold shower", "rest days"]);
  assert.equal(saved.exerciseVarietyPct, 40);
  assert.equal(saved.runsPerWeek, undefined);
  assert.deepEqual(saved.requestedBlock, { blockId: "hypertrophy", requestedAt: when.toISOString() });
  assert.deepEqual(setup.answersFromProfile(saved).focus, ["muscle", "stronger"], "Saved focus round-trips");

  assert.equal(setup.suggestBlockForFocus(["loseFat", "stronger"], "cut"), "cutRecomp");
  assert.equal(setup.suggestBlockForFocus(["stronger"], "maintenance"), "strength");
  assert.equal(setup.suggestBlockForFocus(["muscle"], "bulk"), "hypertrophy");
  assert.equal(setup.suggestBlockForFocus(["fitness"], "maintenance"), "workCapacity");
  assert.equal(setup.blockWeeks("strength", 3), 4);

  const byId = (id) => exerciseById.get(id);
  assert.equal(setup.locationAllowsExercise("kettlebells", byId("kettlebell-swing")), true);
  assert.equal(setup.locationAllowsExercise("kettlebells", byId("bench-press")), false);
  assert.equal(setup.locationAllowsExercise("homeGym", byId("lat-pulldown")), false, "No cable machines in a home gym");
  assert.equal(setup.locationAllowsExercise("homeGym", byId("bench-press")), true);
  assert.equal(setup.locationAllowsExercise("fullGym", byId("lat-pulldown")), true);

  // The planner respects the place and the areas to go easy on.
  const kbDraft = buildPersonalizedWorkoutDraft({ ...adaptiveInput, profile: saved, blockId: "cutRecomp", option: plannedOption, readinessScore: highDecision.readiness });
  assert.ok(kbDraft.exercises.length >= 3, "A kettlebells-only setup still gets a full session");
  assert.ok(kbDraft.exercises.every((entry) => setup.locationAllowsExercise("kettlebells", byId(entry.exerciseId))), `Kettlebells-only plans use only kettlebell or bodyweight moves: ${kbDraft.exercises.map((entry) => entry.exerciseId).join(", ")}`);
  assert.equal(setup.limitationPenalty(["knee"], { movementPattern: "squat", riskLevel: "high", difficulty: "medium", mainLift: true }), 100, "Risky knee-loading moves drop out");
  assert.equal(setup.limitationPenalty(["knee"], { movementPattern: "horizontalPush", riskLevel: "high", difficulty: "medium", mainLift: true }), 0, "Other areas are untouched");
  const kneeDraft = buildPersonalizedWorkoutDraft({ ...adaptiveInput, profile: { ...base, limitationAreas: ["knee"] }, blockId: "cutRecomp", option: { ...plannedOption, sessionType: "lower strength" }, readinessScore: highDecision.readiness });
  assert.ok(kneeDraft.exercises.every((entry) => setup.limitationPenalty(["knee"], byId(entry.exerciseId)) < 100), "A knee to go easy on keeps high-risk squats and lunges out");

  // A chosen block applies until a workout is completed after the choice.
  const doneBefore = { id: "w-before", date: "2026-11-17T08:00:00Z", completed: true, blockId: "cutRecomp", sessionType: "full body", exercises: [] };
  assert.equal(deriveActiveCycleBlock(saved, [doneBefore]), "hypertrophy");
  const doneAfter = { ...doneBefore, id: "w-after", date: "2026-11-19T08:00:00Z", blockId: "hypertrophy" };
  assert.equal(deriveActiveCycleBlock(saved, [doneAfter, doneBefore]), "hypertrophy", "After the first workout the cycle continues from the chosen block");
  console.log("Training setup wizard domain tests passed.");
}

{
  // Pre-workout briefing (design feedback 2026-11-18).
  const { buildSessionBriefing } = require(join(buildDir, "sessionBriefing.js"));
  const entry = (id, exerciseId, extra = {}) => ({ id, exerciseId, plannedSets: 3, targetRepRange: [6, 8], sets: [], ...extra });
  const briefing = buildSessionBriefing({
    id: "brief", date: now.toISOString(), title: "Do planned Upper Strength", sessionType: "upper strength", blockId: "cutRecomp", completed: false,
    exercises: [
      entry("e1", "bench-press", { targetRir: 2, recommendedWeightKg: 97.5, musclePriority: "anchor", whyIncluded: "Main press for the block." }),
      entry("e2", "lat-pulldown", { targetRir: 3, supersetGroupId: "s1" }),
      entry("e3", "face-pull", { targetRir: 3, targetRepRange: [15, 15], supersetGroupId: "s1", musclePriority: "protected" }),
      entry("e4", "leg-extension", { skipped: true })
    ]
  });
  assert.equal(briefing.title, "Upper strength", "Planner wording 'Do planned …' becomes a plain title");
  assert.equal(briefing.blockName, "Cut / Recomp");
  assert.equal(briefing.why, "Main press for the block.");
  assert.equal(briefing.exerciseCount, 3, "Skipped exercises are left out");
  assert.equal(briefing.workingSets, 9);
  assert.deepEqual(briefing.effortRange, [2, 3]);
  assert.equal(briefing.items.length, 2, "A superset is one line");
  assert.equal(briefing.items[0].detail, "3 × 6–8 · 97.5 kg");
  assert.equal(briefing.items[0].role, "main");
  assert.equal(briefing.items[1].role, "superset");
  assert.match(briefing.items[1].name, / \+ /);
  assert.ok(briefing.focusMuscles.length > 0 && briefing.focusMuscles.length <= 4);
  assert.equal(buildSessionBriefing({ id: "b2", date: now.toISOString(), title: "Bell pull & push", sessionType: "full body", blockId: "strength", completed: false, exercises: [] }).title, "Bell pull & push", "Own titles stay as written");
  console.log("Session briefing domain tests passed.");
}

{
  // Progress screen numbers (design feedback 2026-11-18).
  const progress = require(join(buildDir, "progressSummary.js"));
  const wed = new Date(2026, 10, 18, 12, 0, 0);
  const at = (day, hour = 9) => new Date(2026, 10, day, hour, 0, 0).toISOString();
  const set = (id, reps, weightKg, rir = 2) => ({ id, type: "working", reps, weightKg, rir, completedAt: at(16) });
  const lift = (id, date, weight) => ({ id, date, completed: true, blockId: "cutRecomp", sessionType: "upper strength", exercises: [{ id: id + "-e", exerciseId: "bench-press", plannedSets: 3, targetRepRange: [5, 8], sets: [set(id + "-1", 5, weight), set(id + "-2", 5, weight)] }] });
  const workouts = [lift("w1", at(16), 100), lift("w0", at(9), 95), lift("old", at(2), 90)];
  const week = progress.summarizeWeek({ workouts, cardio: [{ id: "c1", date: at(17), type: "running", durationMin: 30, intensity: "easy" }], recovery: [{ id: "r1", date: at(17, 18), sauna: { temperatureC: 80, durationMin: 20 } }], catalog: exercises, target: 3, now: wed });
  assert.equal(week.days[0].label, "M");
  assert.equal(week.days[0].strength, true, "Monday's workout is on the strip");
  assert.equal(week.days[1].cardio && week.days[1].recovery, true);
  assert.equal(week.days[2].isToday, true);
  assert.equal(week.days[3].isFuture, true);
  assert.equal(week.workouts, 1);
  assert.equal(week.hardSets, 2);
  assert.equal(week.cardioMinutes, 30);
  assert.equal(week.sauna, 1);
  assert.equal(week.streakWeeks, 0, "One workout last week is short of a 3-session target");
  assert.equal(progress.summarizeWeek({ workouts, cardio: [], recovery: [], catalog: exercises, target: 1, now: wed }).streakWeeks, 2);
  const lifts = progress.summarizeLiftTrends(workouts, exercises, wed);
  assert.equal(lifts[0].exerciseId, "bench-press");
  assert.equal(lifts[0].points.length, 3);
  assert.ok(lifts[0].change > 0, "Heavier sets show an upward trend");
  const body = progress.summarizeBodyTrend([{ id: "m2", date: at(16), weightKg: 111 }, { id: "m1", date: at(2), weightKg: 113, waistCm: 104 }], "weightKg");
  assert.deepEqual(body.points.map((point) => point.value), [113, 111]);
  assert.equal(body.change, -2);
  assert.equal(progress.summarizeBodyTrend([], "waistCm").latest, undefined);
  console.log("Progress summary domain tests passed.");
}

{
  // Workout polish (design feedback 2026-11-18): drop sets, per-side movements, loads from similar lifts, exploring.
  const planner = require(join(buildDir, "planner.js"));
  assert.equal(planner.dropSetLoad(40), 20, "A drop is about half the top set");
  assert.equal(planner.dropSetLoad(undefined), undefined);
  assert.equal(planner.logsPerSide(exerciseById.get("pallof-press")), true, "Pallof press is logged per side");
  assert.equal(planner.logsPerSide({ ...exerciseById.get("pallof-press"), personalLoadSetup: { unilateral: false } }), false, "The user's own setup wins");
  assert.equal(planner.logsPerSide(exerciseById.get("bench-press")), false);

  const benchDone = { id: "w-bench", date: new Date(Date.now() - 2 * 86400000).toISOString(), completed: true, blockId: "cutRecomp", sessionType: "upper strength", exercises: [{ id: "e1", exerciseId: "bench-press", plannedSets: 3, targetRepRange: [5, 8], sets: [{ id: "s1", type: "working", reps: 6, weightKg: 100, rir: 2, completedAt: new Date(Date.now() - 2 * 86400000).toISOString() }] }] };
  const pecDeck = exerciseById.get("pec-deck") ?? exercises.find((item) => /pec deck|chest fly|fly machine/i.test(item.name) && item.equipment.some((gear) => /machine/i.test(gear)));
  assert.ok(pecDeck, "A machine chest fly exists in the library");
  const estimate = planner.estimateLoadFromSimilarExercises(pecDeck, [benchDone], [12, 15], 2);
  assert.ok(estimate, "A fly gets a starting load from bench press history");
  assert.equal(estimate.sourceExerciseId, "bench-press");
  assert.ok(estimate.weightKg > 20 && estimate.weightKg < 60, `Conservative fly estimate from a 100 kg bench: ${estimate.weightKg} kg`);
  assert.equal(planner.estimateLoadFromSimilarExercises(pecDeck, [], [12, 15], 2), undefined, "Nothing similar logged: no estimate");

  // Exploring (load not known yet) makes the first correction bigger than usual.
  const fly = { id: "fly", exerciseId: pecDeck.id, plannedSets: 3, targetRepRange: [12, 15], targetRir: 2, trainingFocus: "hypertrophy", recommendedWeightKg: 40, sets: [{ id: "f1", type: "working", reps: 15, weightKg: 40, rir: 4, rpe: 6, feedback: { difficulty: 1 }, completedAt: new Date().toISOString() }] };
  const normal = planner.buildDeterministicNextSetSuggestion(pecDeck, fly, undefined, { bias: 0 });
  const exploring = planner.buildDeterministicNextSetSuggestion(pecDeck, fly, undefined, { bias: 0, exploring: true });
  assert.ok(exploring.recommendedWeightKg > normal.recommendedWeightKg, `Exploring jumps further (${exploring.recommendedWeightKg} vs ${normal.recommendedWeightKg} kg)`);
  console.log("Workout polish domain tests passed.");
}

{
  // Sync between devices (2026-11-20): two copies merge by id instead of one replacing the other.
  const { mergeTrainingBackups } = require(join(buildDir, "syncMerge.js"));
  const { createFreshTrainingData } = require(join(buildDir, "storage.js"));
  const base = createFreshTrainingData(new Date("2026-11-19T08:00:00Z"));
  const set = (id, done = true) => ({ id, type: "working", reps: 6, weightKg: 60, pain: false, ...(done ? { completedAt: "2026-11-20T11:00:00Z" } : {}) });
  const workout = (id, extra = {}) => ({ id, date: "2026-11-20T10:00:00Z", blockId: "cutRecomp", sessionType: "full body", completed: true, completedAt: "2026-11-20T11:00:00Z", exercises: [{ id: `${id}-e`, exerciseId: "bench-press", plannedSets: 3, targetRepRange: [6, 6], sets: [set(`${id}-1`)] }], ...extra });
  const phone = { ...base, workouts: [workout("gym-today")], recovery: [{ id: "sauna-1", date: "2026-11-20T12:00:00Z", type: "sauna", durationMin: 15 }] };
  const computer = { ...base, workouts: [workout("older")], profile: { ...base.profile, weightKg: 111, updatedAt: "2026-11-20T09:00:00Z" } };
  const merged = mergeTrainingBackups(phone, computer);
  assert.deepEqual(merged.workouts.map((item) => item.id).sort(), ["gym-today", "older"], "Workouts from both devices are kept");
  assert.equal(merged.recovery.length, 1, "The sauna log from the phone is kept");
  assert.equal(merged.profile.weightKg, 111, "The newer profile wins");
  assert.equal(JSON.stringify(mergeTrainingBackups(merged, computer)), JSON.stringify(merged), "Merging again changes nothing");
  // Same workout on both: the finished one with more sets wins, whichever side it is on.
  const draft = workout("same", { completed: false, completedAt: undefined });
  const finished = workout("same", { exercises: [{ id: "same-e", exerciseId: "bench-press", plannedSets: 3, targetRepRange: [6, 6], sets: [set("s1"), set("s2"), set("s3")] }] });
  assert.equal(mergeTrainingBackups({ ...base, workouts: [draft] }, { ...base, workouts: [finished] }).workouts[0].exercises[0].sets.length, 3, "The finished workout beats a draft");
  // A reset on one device wins over an older copy, in both directions.
  const wiped = { ...base, resetEpoch: "2026-11-20T13:00:00.000Z" };
  assert.equal(mergeTrainingBackups(phone, wiped).workouts.length, 0, "A device from before the reset takes the reset copy");
  assert.equal(mergeTrainingBackups(wiped, phone).workouts.length, 0, "The reset copy wins over an older server copy");
  // Habit taps from two devices both count.
  const tapA = { ...base, gamification: { ...base.gamification, completions: [{ id: "c-a", questId: "momentum-check-in", localDate: "2026-11-20", completedAt: "2026-11-20T08:00:00Z", pointsAwarded: 5 }] } };
  const tapB = { ...base, gamification: { ...base.gamification, completions: [{ id: "c-b", questId: "momentum-workout", localDate: "2026-11-20", completedAt: "2026-11-20T11:00:00Z", pointsAwarded: 40 }] } };
  assert.equal(mergeTrainingBackups(tapA, tapB).gamification.completions.length, 2, "Momentum completions from both devices are kept");
  // Personal exercises keep their revision check: edits on the server's revision win, stale ones don't.
  const def = (name) => ({ id: "cable-lateral-raise", name, techniqueCues: [] });
  const serverDefs = { ...base, personalExerciseDefinitions: [def("Server name")], personalExerciseDefinitionsRevision: "r2" };
  assert.equal(mergeTrainingBackups({ ...base, personalExerciseDefinitions: [def("Edited here")], personalExerciseDefinitionsRevision: "r2" }, serverDefs).personalExerciseDefinitions[0].name, "Edited here", "An edit on the current revision wins");
  assert.equal(mergeTrainingBackups({ ...base, personalExerciseDefinitions: [def("Stale")], personalExerciseDefinitionsRevision: "r1" }, serverDefs).personalExerciseDefinitions[0].name, "Server name", "A stale copy takes the server's definitions");
  console.log("Sync merge tests passed: both devices' records kept, newer profile, finished workouts win, resets win, Momentum and personal exercises.");
}

{
  // Gym feedback 2026-11-20: strength rests were too short and "~8 min left" came 7 minutes early.
  const planner = require(join(buildDir, "planner.js"));
  const { estimateRemainingWorkout } = require(join(buildDir, "workoutPace.js"));
  const { exercises } = require(join(buildDir, "seed.js"));
  const byId = new Map(exercises.map((exercise) => [exercise.id, exercise]));
  const bench = byId.get("bench-press");
  const entry = (exerciseId, plannedSets, reps, focus, restSeconds, extra = {}) => ({ id: `${exerciseId}-entry`, exerciseId, plannedSets, targetRepRange: [reps, reps], targetRir: 2, trainingFocus: focus, restSeconds, sets: [], ...extra });
  assert.equal(planner.getEntryRestRecommendation(entry("bench-press", 3, 6, "strength", 150), bench).seconds, 180, "A 150 s rest on a strength set is raised to the strength minimum");
  assert.equal(planner.getEntryRestRecommendation(entry("bench-press", 3, 10, "hypertrophy", 240), bench).seconds, 150, "Hypertrophy rest is capped below strength rest");
  assert.equal(planner.getEntryRestRecommendation(entry("bench-press", 3, 20, "endurance", 120), bench).seconds, 75, "Light high-rep work rests the least");
  assert.ok(planner.suggestRestRecommendation(bench, "working", "strength").seconds >= 180, "Strength defaults rest at least 3 minutes");
  assert.ok(planner.suggestRestRecommendation(bench, "working", "strength").seconds > planner.suggestRestRecommendation(bench, "working", "hypertrophy").seconds, "Strength rests longer than hypertrophy");
  assert.ok(planner.suggestRestRecommendation(bench, "working", "hypertrophy").seconds > planner.suggestRestRecommendation(bench, "working", "endurance").seconds, "Hypertrophy rests longer than light volume work");
  assert.equal(planner.getEntryRestRecommendation(entry("bench-press", 3, 6, "strength", 150), bench, "working", { id: "s", type: "working", reps: 6, weightKg: 60, pain: false, restSeconds: 150 }).seconds, 150, "A rest the user set on a logged set is left alone");

  // The session from the gym: bench set 3 left (3:00 rest running), then cable row 3×10 and rear-delt fly 2×10-12.
  const done = (id, count) => Array.from({ length: count }, (_, index) => ({ id: `${id}-${index}`, type: "working", reps: 6, weightKg: 60, rir: 2, pain: false, completedAt: "2026-11-20T11:30:00Z" }));
  const session = { sessionType: "full body", exercises: [
    entry("conventional-deadlift", 2, 6, "strength", 180, { sets: done("dl", 2) }),
    entry("reverse-lunge", 2, 8, "hypertrophy", 120, { sets: done("lunge", 2) }),
    entry("bench-press", 3, 6, "strength", 150, { sets: done("bench", 2) }),
    entry("cable-row", 3, 10, "hypertrophy", 90),
    entry("rear-delt-fly", 2, 11, "hypertrophy", 60)
  ] };
  const left = estimateRemainingWorkout(session, { elapsedSec: 24 * 60, warmupDone: true, restRemainingSec: 180 });
  assert.ok(left.remainingSec >= 12 * 60, `With a 3:00 rest running and 6 sets to go, about 13+ minutes are left (${Math.round(left.remainingSec / 60)} min)`);
  assert.ok(left.paceFactor >= 1, "Being 'ahead' of the planned warm-up never shrinks the estimate");
  const withoutRest = estimateRemainingWorkout(session, { elapsedSec: 24 * 60, warmupDone: true });
  assert.equal(left.remainingSec - withoutRest.remainingSec, 180, "The running rest is added on top");
  console.log("Rest and pace tests passed: rest limits per focus, running rest counted, pace only stretches.");
}

{
  // The calibration reward is harder to fake (2026-11-20).
  const rules = require(join(buildDir, "calibrationRewardRules.js"));
  const { isRatedSet } = require(join(buildDir, "calibrationBasics.js"));
  const { exercises } = require(join(buildDir, "seed.js"));
  const bench = exercises.find((exercise) => exercise.id === "bench-press");
  assert.equal(isRatedSet({ id: "a", type: "working", reps: 8, weightKg: 80, rir: 2, pain: false }, bench), true, "A normal set counts");
  assert.equal(isRatedSet({ id: "b", type: "working", reps: 300, weightKg: 80, rir: 2, pain: false }, bench), false, "300 reps don't count");
  assert.equal(isRatedSet({ id: "c", type: "working", reps: 5, weightKg: 999, rir: 2, pain: false }, bench), false, "999 kg doesn't count");
  const set = (id, minute) => ({ id, type: "working", reps: 8, weightKg: 80, rir: 2, pain: false, completedAt: new Date(Date.UTC(2026, 10, 20, 10, minute)).toISOString() });
  const workout = (id, minutes) => ({ id, date: "2026-11-20T10:00:00Z", blockId: "cutRecomp", sessionType: "upper strength", completed: true, exercises: [{ id: `${id}-e`, exerciseId: "bench-press", plannedSets: 3, targetRepRange: [8, 8], sets: minutes.map((minute, index) => set(`${id}-${index}`, minute)) }] });
  const real = (id) => workout(id, [0, 4, 9]);
  const tapped = workout("tapped", [0, 0, 0]);
  const byId = new Map(exercises.map((exercise) => [exercise.id, exercise]));
  assert.equal(rules.isQualifyingWorkout(real("r"), byId), true, "Three sets over nine minutes qualify");
  assert.equal(rules.isQualifyingWorkout(tapped, byId), false, "Sets tapped in within seconds don't");
  const backup = { workouts: [real("w1"), real("w2"), real("w3")] };
  // Uploaded in one go: one server day, whatever dates the workouts carry.
  const oneGo = rules.updateWorkoutsSeen({}, backup, new Date("2026-11-20T12:00:00Z"));
  assert.equal(rules.calibrationRewardEligibility(backup, exercises, oneGo).ok, false, "Three workouts uploaded at once wait");
  assert.match(rules.calibrationRewardEligibility(backup, exercises, oneGo).message, /3 different days \(1 so far\)/);
  const spread = { w1: "2026-11-18T12:00:00.000Z", w2: "2026-11-19T12:00:00.000Z", w3: "2026-11-20T12:00:00.000Z" };
  assert.equal(rules.calibrationRewardEligibility(backup, exercises, spread).ok, true, "Real training on three days unlocks it");
  assert.equal(rules.updateWorkoutsSeen(spread, backup, new Date("2026-11-25T00:00:00Z")).w1, "2026-11-18T12:00:00.000Z", "First seen never moves");
  console.log("Calibration reward tests passed: implausible sets ignored, tapped-in workouts don't qualify, server-seen days required.");
}

{
  // Set notes go to the next-set AI (2026-11-24: "empty barbell, can't go lighter" should shape the suggestion).
  const ai = require(join(buildDir, "aiCoach.js"));
  const set = { id: "n1", type: "working", reps: 10, weightKg: 20, rir: 4, pain: false, notes: "Used barbell, no weight on it, don't have less" };
  const sanitized = ai.sanitizeNextSetCoachRequest({ exercise: { id: "bench-press" }, targetRepRange: [10, 10], plannedSets: 3, currentSets: [set, { ...set, id: "n2", notes: "x".repeat(900) }, { ...set, id: "n3", notes: "   " }], previousSets: [{ workoutTitle: "Upper", sessionType: "upper strength", completedAt: "2026-11-20T10:00:00Z", set: { ...set, notes: "Felt easy" } }], readiness: {}, deterministic: {} });
  assert.equal(sanitized.currentSets[0].note, "Used barbell, no weight on it, don't have less", "Today's set note reaches the AI");
  assert.equal(sanitized.currentSets[1].note.length, 240, "Long notes are cut short");
  assert.equal("note" in sanitized.currentSets[2], false, "Empty notes are left out");
  assert.equal(sanitized.previousSets[0].set.note, "Felt easy", "Notes on earlier sessions' sets go too");
  console.log("Set note tests passed: notes reach the next-set AI, trimmed.");
}

{
  // Grips (2026-11-24, reworked 2026-11-25): one exercise per movement; the grip is tool + attachment + width + hands.
  // Progress and load history follow tool + width + hands, not the attachment; muscles follow the grip.
  const grips = require(join(buildDir, "exerciseGrips.js"));
  const { getExerciseHistorySamples, getLoadAnchor } = require(join(buildDir, "loadPrescription.js"));
  const { exercises, getExercise } = require(join(buildDir, "seed.js"));
  const byId = new Map(exercises.map((exercise) => [exercise.id, exercise]));
  const row = byId.get("cable-row");
  const pulldown = byId.get("lat-pulldown");

  // Defaults are unchanged, so sets logged without a grip keep their meaning.
  const defaults = { "lat-pulldown": "Wide overhand", "cable-row": "Neutral", "bench-press": "Standard", "barbell-row": "Overhand", "pull-up": "Overhand", "triceps-pushdown": "Rope", "seated-machine-row": "Neutral" };
  for (const [id, value] of Object.entries(defaults)) assert.equal(grips.defaultGrip(byId.get(id)), value, `${id} keeps its default grip`);
  assert.equal(grips.gripsFor(byId.get("single-arm-cable-row")), undefined, "Single-arm rows have no grip choice");
  assert.equal(grips.gripsFor(byId.get("back-squat")), undefined, "Squats have no grips");

  // Old named grips still mean what they meant.
  assert.deepEqual(grips.gripSpecOf(pulldown, "Angled mid"), { equipment: "mag", width: "mid", hand: "neutral" }, "Stored Angled grips are the MAG attachments");
  assert.deepEqual(grips.gripSpecOf(byId.get("bench-press"), "Standard"), { width: "mid", hand: "overhand" });
  assert.deepEqual(grips.gripSpecOf(row, "Neutral"), { equipment: "v-handle", width: "close", hand: "neutral" }, "The old cable-row Neutral is the close neutral handle");

  // Progress: the attachment doesn't split it, width and hands do.
  assert.equal(grips.sameGripProgress(pulldown, "mag/wide/neutral", "angled-bar/wide/neutral"), true, "Wide MAG and a wide angled bar are the same progress");
  assert.equal(grips.sameGripProgress(row, "Close (V-handle)", "Neutral"), true, "V-handle and the old Neutral share progress");
  assert.equal(grips.sameGripProgress(row, "bar/close/overhand", "bar/wide/overhand"), false, "Width changes progress");
  assert.equal(grips.sameGripProgress(row, "bar/mid/overhand", "bar/mid/underhand"), false, "Hands change progress");
  const set = (id, weightKg, grip) => ({ id, type: "working", reps: 10, weightKg, rir: 2, pain: false, completedAt: "2026-11-20T10:00:00Z", ...(grip ? { grip } : {}) });
  const workouts = [{ id: "w", date: "2026-11-20T10:00:00Z", completedAt: "2026-11-20T11:00:00Z", completed: true, sessionType: "upper strength", exercises: [{ id: "e", exerciseId: "cable-row", plannedSets: 3, targetRepRange: [10, 10], sets: [set("old", 60), set("wide", 45, "Wide overhand"), set("vhandle", 65, "Close (V-handle)"), set("mag", 50, "mag/wide/neutral")] }] }];
  const closeNeutral = getExerciseHistorySamples(workouts, "cable-row", 12, grips.gripHistoryFilter(row, "Neutral"));
  assert.deepEqual(closeNeutral.map((sample) => sample.set.id).sort(), ["old", "vhandle"], "Sets without a grip count as the default; the V-handle is the same width + hands");
  const wide = getExerciseHistorySamples(workouts, "cable-row", 12, grips.gripHistoryFilter(row, "bar/wide/overhand"));
  assert.deepEqual(wide.map((sample) => sample.set.id), ["wide"], "Wide overhand sees only wide overhand sets");
  assert.equal(getExerciseHistorySamples(workouts, "cable-row", 12).length, 4, "Without a grip filter all sets count, as before");

  // Muscles follow the grip, so weekly progress counts what was trained.
  assert.deepEqual(grips.exerciseWithGrip(row, "bar/wide/overhand").primaryMuscles, ["upperBackTraps", "rearDelts"], "Wide overhand rows: upper back and rear delts");
  assert.deepEqual(grips.exerciseWithGrip(row, "bar/mid/underhand").primaryMuscles, ["lats", "biceps"], "Underhand rows: lats and biceps");
  assert.deepEqual(grips.exerciseWithGrip(byId.get("bench-press"), "Close").primaryMuscles, ["triceps", "chest"], "Close bench: triceps first");
  assert.deepEqual(grips.exerciseWithGrip(pulldown, "mag/wide/neutral").primaryMuscles, grips.exerciseWithGrip(pulldown, "angled-bar/wide/neutral").primaryMuscles, "Same width + hands, same muscles");
  const { scoreMuscleStimulus } = require(join(buildDir, "scoring.js"));
  const week = (grip) => [{ id: `w-${grip}`, date: "2026-11-24T10:00:00Z", completedAt: "2026-11-24T11:00:00Z", completed: true, sessionType: "upper strength", blockId: "cutRecomp", exercises: [{ id: "e", exerciseId: "cable-row", plannedSets: 3, targetRepRange: [10, 10], grip, sets: [1, 2, 3].map((n) => ({ ...set(`s${n}`, 50, grip), completedAt: "2026-11-24T10:30:00Z" })) }] }];
  const muscle = (scores, id) => scores.find((score) => score.muscle === id).hardSets;
  const wideWeek = scoreMuscleStimulus(week("bar/wide/overhand"), exercises, new Date("2026-11-25T10:00:00Z"));
  const underWeek = scoreMuscleStimulus(week("bar/mid/underhand"), exercises, new Date("2026-11-25T10:00:00Z"));
  assert.ok(muscle(wideWeek, "rearDelts") > muscle(underWeek, "rearDelts"), "Weekly rear-delt work follows the wide grip");
  assert.ok(muscle(underWeek, "biceps") > muscle(wideWeek, "biceps"), "Weekly biceps work follows the underhand grip");

  // Width shows for underhand too (2026-11-25: it disappeared when switching from overhand).
  const underhandPicker = grips.gripPicker(row, "bar/mid/underhand");
  assert.deepEqual(underhandPicker.map((group) => group.kind), ["category", "width", "hand"], "Underhand bar rows offer widths");
  assert.ok(!underhandPicker[0].options.some((option) => option.label === "Neutral"), "Neutral is a hand position, not an attachment card");
  const wideBar = grips.gripPicker(row, "bar/wide/overhand", "Neutral");
  assert.equal(wideBar[0].options.find((option) => option.label === "MAG").value, "mag/wide/neutral", "Switching attachment keeps the width");
  assert.equal(wideBar[0].options.find((option) => option.label === "V-handle").coach, true, "The coach's pick is marked");
  assert.deepEqual(grips.gripPicker(byId.get("bench-press"), "Standard").map((group) => group.kind), ["width"], "Bench: only width");
  assert.equal(grips.describeGrip(byId.get("bench-press"), "Standard"), "Mid grip");
  assert.equal(grips.describeGrip(pulldown, "Angled mid"), "MAG · Mid");
  assert.equal(grips.describeGrip(row, "bar/wide/overhand"), "Bar · Wide · Overhand");
  assert.equal(grips.describeGrip(row, "Neutral"), "V-handle", "A V-handle needs no width or hands");

  // Tools: rear delt fly is one exercise; the tool is part of progress and sets per-hand logging.
  const fly = byId.get("rear-delt-fly");
  assert.deepEqual(grips.gripPicker(fly, grips.defaultGrip(fly)).map((group) => group.kind), ["tool"], "Rear delt fly: pick dumbbells, cable or machine");
  assert.equal(grips.sameGripProgress(fly, "dumbbells/none/mid/neutral", "cable/single-handle/mid/neutral"), false, "Dumbbell and cable loads are separate progress");
  assert.equal(grips.gripLoadMode(fly, "dumbbells/none/mid/neutral"), "perHand", "Dumbbells are logged per hand");
  assert.equal(grips.gripLoadMode(fly, "machine/none/mid/neutral"), "load");

  // The coach's pick: last time's grip, unless another width + hands covers the week's gaps better.
  const lastWide = [{ ...workouts[0], exercises: [{ ...workouts[0].exercises[0], sets: [set("x", 45, "mag/wide/neutral")] }] }];
  assert.equal(grips.chooseGrip(row, lastWide), "mag/wide/neutral", "No gaps: keep last time's grip (it was free at the gym)");
  const forBiceps = grips.chooseGrip(row, lastWide, { gaps: new Set(["biceps", "lats"]) });
  assert.equal(grips.gripSpecOf(row, forBiceps).hand, "underhand", "A biceps/lats gap picks an underhand grip");

  // Merged exercises: chin-up is a pull-up grip now; old sessions move with their sets.
  assert.equal(byId.has("chin-up"), false, "Chin-up is no longer its own exercise");
  assert.equal(getExercise("chin-up")?.id, "pull-up", "Old chin-up ids still resolve");
  const migrated = grips.migrateMergedExercises([{ id: "m", date: "2026-11-01T10:00:00Z", completed: true, exercises: [{ id: "c", exerciseId: "chin-up", plannedSets: 2, targetRepRange: [5, 8], sets: [set("c1", 0), set("c2", 10)] }, { id: "r", exerciseId: "reverse-pec-deck", plannedSets: 2, targetRepRange: [12, 15], sets: [set("r1", 30)] }] }]);
  assert.equal(migrated[0].exercises[0].exerciseId, "pull-up");
  assert.deepEqual(migrated[0].exercises[0].sets.map((item) => item.grip), ["none/mid/underhand", "none/mid/underhand"], "Every chin-up set keeps saying underhand");
  assert.equal(migrated[0].exercises[1].exerciseId, "rear-delt-fly");
  assert.equal(migrated[0].exercises[1].sets[0].grip, "machine/none/mid/neutral", "Reverse pec deck is rear delt fly on the machine");
  assert.equal(migrated[0].exercises[0].sets.length, 2, "No sets are lost");

  // Return to form after a break: the comeback sessions are not the new baseline.
  const day = (n) => new Date(Date.UTC(2026, 9, 1) + n * 86400000).toISOString();
  const benchSession = (n, weightKg, reps = 5, pain = false) => ({ id: `b${n}`, date: day(n), completedAt: day(n), completed: true, sessionType: "upper strength", exercises: [{ id: `e${n}`, exerciseId: "bench-press", plannedSets: 3, targetRepRange: [4, 6], sets: [{ id: `s${n}`, type: "working", reps, weightKg, rir: 2, pain, completedAt: day(n) }] }] });
  const before = [benchSession(0, 100), benchSession(3, 100), benchSession(7, 102.5)];
  const afterOne = [...before, benchSession(28, 60)];
  const anchor = getLoadAnchor(afterOne, "bench-press", undefined, new Date(day(30)));
  assert.ok(anchor, "A 3-week break with one light session back leaves an anchor");
  assert.equal(anchor.weightKg, 102.5, "The anchor is the best working set before the break");
  assert.equal(anchor.sessionsSinceReturn, 1);
  assert.equal(anchor.multiplier, 0.93, "The second session back aims for ~93%");
  const afterTwo = [...afterOne, benchSession(30, 75)];
  assert.equal(getLoadAnchor(afterTwo, "bench-press", undefined, new Date(day(32))).multiplier, 1, "From the third session: back to the earlier level");
  assert.equal(getLoadAnchor([...before, benchSession(28, 60, 5, true)], "bench-press", undefined, new Date(day(30))), undefined, "Pain around the break: no snap back");
  assert.equal(getLoadAnchor([...before, benchSession(28, 101)], "bench-press", undefined, new Date(day(30))), undefined, "Already back: no anchor");
  assert.equal(getLoadAnchor(before, "bench-press", undefined, new Date(day(9))), undefined, "No break: normal progression");

  // "Strength" means heavy compound work at 6 reps or fewer.
  const { normalizeTrainingFocus } = require(join(buildDir, "aiCoach.js"));
  assert.equal(normalizeTrainingFocus("strength", [10, 10], byId.get("leg-extension")), "hypertrophy", "Leg extension at 10 reps is not strength");
  assert.equal(normalizeTrainingFocus("strength", [12, 25], fly), "hypertrophy", "Rear delt fly at 12-25 is not strength");
  assert.equal(normalizeTrainingFocus("strength", [15, 20], fly), "endurance", "High-rep isolation is endurance");
  assert.equal(normalizeTrainingFocus("strength", [3, 5], byId.get("bench-press")), "strength", "Heavy bench stays strength");
  assert.equal(normalizeTrainingFocus("strength", [8, 10], byId.get("bench-press")), "hypertrophy", "Bench at 8-10 is hypertrophy");
  console.log("Grip tests passed: progress by width + hands, muscles by grip, tools, merges, coach's pick, return to form, focus.");
}

{
  // Safety band (2026-11-25): the rule suggestion is a reference, not the ceiling for an AI next-set load.
  const { nextSetSafetyBand } = require(join(buildDir, "loadPrescription.js"));
  const { validateNextSetCoachResponse } = require(join(buildDir, "aiCoach.js"));
  const { exerciseById } = require(join(buildDir, "seed.js"));
  const bench = exerciseById.get("bench-press");
  const readiness = { sleepQuality: 4, soreness: 1, motivation: 4, stress: 2, pain: false, energy: 4, muscleSoreness: [] };
  const done = (weightKg, reps, rir, extra = {}) => ({ id: `s${weightKg}${reps}`, type: "working", weightKg, reps, rir, completedAt: "2026-11-25T10:00:00Z", ...extra });
  const deterministic = { recommendedWeightKg: 80, targetReps: 6, targetRepRange: [4, 6], targetRir: 2, targetRpe: 8, setType: "working", restSeconds: 180, reason: "Repeat", confidence: "medium", shouldApplyAutomatically: false, source: "rules" };
  const bandFor = (sets) => (targetReps, targetRir) => nextSetSafetyBand({ exercise: bench, currentSets: sets, previousSets: [], targetReps, targetRir, intensityZone: "heavy", trainingFocus: "strength", readiness, deterministic });
  const ai = (weightKg, extra = {}) => ({ recommendedWeightKg: weightKg, recommendedPerHandKg: null, recommendedAssistanceKg: null, targetReps: 5, targetRir: 2, targetRpe: 8, setType: "working", restSeconds: 180, restReason: "Rest.", reason: "Easy set, go up.", caution: null, confidence: "medium", shouldApplyAutomatically: false, ...extra });
  const easy = [done(80, 5, 5)];
  const band = bandFor(easy)(5, 2);
  // 80 kg x 5 with 5 in reserve: +10% would be 88, the e1RM at 5 reps with 2 in reserve is ~86.5, the lower wins.
  assert.ok(band.maxWeightKg > 86 && band.maxWeightKg < 87, `The lower of +10% and the e1RM ceiling (got ${band.maxWeightKg})`);
  assert.ok(validateNextSetCoachResponse(ai(85), deterministic, bandFor(easy)), "An AI jump above the rule suggestion but inside the band is used");
  const issues = [];
  assert.equal(validateNextSetCoachResponse(ai(95), deterministic, bandFor(easy), issues), null, "Above the band is refused");
  assert.deepEqual(issues, ["load_above_band"], "The refusal reason is recorded");
  assert.equal(validateNextSetCoachResponse(ai(85), deterministic), null, "Without a band the old ceiling (rules +0.5) still applies");
  const hard = [done(80, 5, 1)];
  assert.ok(bandFor(hard)(5, 2).maxWeightKg <= 80.01, "No increase after a set below the target reserve");
  assert.equal(validateNextSetCoachResponse(ai(82.5), deterministic, bandFor(hard)), null);
  assert.equal(bandFor([done(80, 5, 5, { pain: true })])(5, 2).blocked, true, "Pain on the last set stops");
  const sore = (targetReps, targetRir) => nextSetSafetyBand({ exercise: bench, currentSets: easy, previousSets: [], targetReps, targetRir, intensityZone: "heavy", trainingFocus: "strength", readiness: { ...readiness, soreness: 4, muscleSoreness: [{ muscle: "chest", severity: "sore" }] }, deterministic });
  assert.ok(sore(5, 2).maxWeightKg < band.maxWeightKg, "Soreness lowers the band");
  assert.equal(validateNextSetCoachResponse(ai(80, { targetRir: 0, targetRpe: 10 }), deterministic, bandFor(easy)), null, "Never planned to failure");
  console.log("Safety band tests passed: AI may go past the rules inside the band, never past it.");
}

{
  // Training ledger (2026-11-25): compact long history for the AI, within its token budget.
  const { buildTrainingLedger, ledgerTokens } = require(join(buildDir, "trainingLedger.js"));
  const now = new Date("2026-11-25T12:00:00Z");
  const workouts = [];
  for (let day = 365; day >= 1; day -= 2) {
    const at = new Date(now.getTime() - day * 86400000).toISOString();
    const progress = (365 - day) / 365;
    workouts.push({ id: `w${day}`, date: at, completedAt: at, completed: true, sessionType: "full body", title: "Session", exercises: ["bench-press", "back-squat", "lat-pulldown", "cable-row", "overhead-press", "romanian-deadlift", "rear-delt-fly", "biceps-curl"].map((exerciseId, index) => ({
      id: `${day}-${index}`, exerciseId, plannedSets: 3, targetRepRange: [5, 8],
      sets: [1, 2, 3].map((n) => ({ id: `${day}-${index}-${n}`, type: "working", reps: 6, weightKg: Math.round((40 + index * 5) * (1 + progress * 0.3)), rir: 2, completedAt: at, notes: n === 1 && day % 20 === 1 ? "Felt strong today, good bar path and no pain at all." : undefined }))
    })) });
  }
  const ledger = buildTrainingLedger(workouts, [], [{ exerciseId: "bench-press", verdict: "tooLight" }], now);
  assert.ok(ledgerTokens(ledger) <= 8000, `A year of training fits the budget (${ledgerTokens(ledger)} tokens)`);
  const bench = ledger.exercises.find((row) => row.exerciseId === "bench-press");
  assert.ok(bench.sessions.length <= 12 && bench.sessions.length > 0, "At most 12 sessions per exercise");
  assert.ok(bench.trendKgPerWeek > 0, "A rising lift shows a rising trend");
  assert.equal(ledger.lastSessions.length, 3, "The last three sessions in detail");
  assert.equal(ledger.votes["bench-press"].tooLight, 1, "Votes per exercise");
  assert.ok(Object.keys(ledger.weeklyMuscles).length > 0, "Weekly muscle volume");
  const plateau = buildTrainingLedger(workouts.map((workout) => ({ ...workout, exercises: workout.exercises.map((entry) => ({ ...entry, sets: entry.sets.map((set) => ({ ...set, weightKg: 60 })) })) })), [], [], now);
  assert.ok(plateau.exercises.find((row) => row.exerciseId === "bench-press").weeksSinceBest >= 8, "A flat lift shows weeks since its best");
  const { ledgerRowFor } = require(join(buildDir, "trainingLedger.js"));
  assert.deepEqual(ledgerRowFor(workouts, "bench-press", "Standard", now), bench, "The next-set coach gets the same row as the plan ledger");
  assert.equal(ledgerRowFor(workouts, "bench-press", "none/wide/overhand", now), undefined, "Another width has its own history (none here)");
  console.log(`Ledger tests passed: a year of training in ${ledgerTokens(ledger)} tokens.`);
}

{
  // AI quality stats (2026-11-25): aggregation and cost from OpenAI usage.
  const { summarizeAiStats, usageCostUsd, readUsage, profilingLevel } = require(join(buildDir, "aiStats.js"));
  const { COACH_MODELS } = require(join(buildDir, "coachModels.js"));
  const sol = COACH_MODELS.find((model) => model.mode === "aiAssistSol");
  const usage = readUsage({ usage: { input_tokens: 30000, output_tokens: 3000, input_tokens_details: { cached_tokens: 25000 } } });
  assert.deepEqual(usage, { inputTokens: 30000, cachedTokens: 25000, outputTokens: 3000 });
  const cost = usageCostUsd(sol.id, usage);
  assert.ok(Math.abs(cost - (5000 * sol.inputUsdPerMillion + 25000 * sol.cachedInputUsdPerMillion + 3000 * sol.outputUsdPerMillion) / 1e6) < 1e-9, "Cached input is priced as cached");
  const day = { day: "2026-11-25", userId: "u", calls: { [`plan|${sol.id}`]: { calls: 4, outcomes: { ok: 3, "rejected:load_above_band": 1 }, latencies: [10000, 20000, 30000, 40000], inputTokens: 120000, cachedTokens: 60000, outputTokens: 12000, costUsd: 0.4 } }, reactions: { "nextSet|ai|full|applied": 3, "nextSet|ai|full|tooLight": 1, "nextSet|rules|low|skipped": 2 } };
  const summary = summarizeAiStats([day, { ...day, userId: "v" }], 7);
  assert.equal(summary.calls[0].calls, 8);
  assert.equal(summary.calls[0].okRate, 0.75);
  assert.equal(summary.calls[0].outcomes[1].outcome, "rejected:load_above_band");
  assert.equal(summary.calls[0].medianMs, 30000);
  assert.equal(summary.calls[0].cachedShare, 0.5);
  assert.ok(Math.abs(summary.totalCostUsd - 0.8) < 1e-9);
  assert.equal(summary.reactions.find((row) => row.source === "ai").counts.applied, 6);
  assert.deepEqual([profilingLevel(20), profilingLevel(70), profilingLevel(100), profilingLevel(undefined)], ["low", "mid", "full", "low"]);
  // Compact plans (2026-12-03): a re-run plan counts once; repairs and re-runs still count as used.
  const compactDay = { day: "2026-12-03", userId: "u", calls: { [`plan|${sol.id}`]: { calls: 7, outcomes: { ok: 2, repaired: 1, "retry:unsafe_entry_progression": 2, retried_ok: 1, "retried_rejected:protected_muscle_loaded": 1 }, latencies: [], inputTokens: 0, cachedTokens: 0, outputTokens: 0, costUsd: 0 } }, reactions: {} };
  const compactSummary = summarizeAiStats([compactDay], 7).calls[0];
  assert.equal(compactSummary.answers, 5, "Seven calls, two of them first tries that were re-run: five plans");
  assert.equal(compactSummary.okRate, 0.8, "Used: two clean, one repaired, one after the re-run; one refused after it");
  assert.equal(compactSummary.firstTryRate, 0.6);
  assert.equal(compactSummary.retriedRate, 0.4);
  console.log("AI stats tests passed: outcomes, latency, cache share, cost and reactions by profiling level.");
}

{
  // AMRAP rounds (2026-12-02): a clear break after each round with a suggested rest; Done skips it.
  const amrap = require(join(buildDir, "customWorkout.js"));
  const base = { kind: "amrap", durationMin: 15, startedAt: new Date(0).toISOString(), pausedMs: 0, cursor: 0, roundTimes: [] };
  const at = (ms) => ms; // the clock: ms since start
  let format = base;
  for (let station = 0; station < 4; station += 1) format = amrap.advanceAmrap(format, 5, at(20000 + station * 20000));
  const firstRound = amrap.advanceAmrap(format, 5, at(100000));
  const firstRest = amrap.suggestAmrapRest(firstRound, [], amrap.amrapRemainingMs(firstRound, at(100000)));
  assert.equal(firstRest.ms, 20000, "After a 100 s first round with no history: a 20 s breather");
  format = amrap.advanceAmrap(format, 5, at(100000), firstRest.ms);
  assert.equal(amrap.amrapIsResting(format), true, "Finishing the last station starts the rest");
  assert.equal(format.cursor, 0);
  assert.equal(amrap.amrapRestLeftMs(format, at(110000)), 10000, "The rest counts down on the workout clock");
  format = amrap.advanceAmrap(format, 5, at(115000));
  assert.equal(amrap.amrapIsResting(format), false, "Done during the rest starts the next round");
  assert.equal(format.cursor, 0, "Skipping the rest doesn't tick off a station");
  assert.deepEqual(format.rests, [15000], "The rest taken is kept per round");
  for (let station = 0; station < 4; station += 1) format = amrap.advanceAmrap(format, 5, at(140000 + station * 25000));
  const second = amrap.advanceAmrap(format, 5, at(245000));
  assert.deepEqual(amrap.amrapRoundWorkTimes(second), [100000, 130000], "Round times leave out the rest");
  const slower = amrap.suggestAmrapRest(second, [], amrap.amrapRemainingMs(second, at(245000)));
  assert.ok(slower.ms > firstRest.ms, "A round 30% slower than the first earns more rest");
  assert.match(slower.reason, /30% longer than round 1/);
  const usualSlower = amrap.suggestAmrapRest(firstRound, [{ firstRoundMs: 150000 }], amrap.amrapRemainingMs(firstRound, at(100000)));
  assert.ok(usualSlower.ms > firstRest.ms, "A first round much faster than usual counts as harder");
  const easyHistory = amrap.suggestAmrapRest(firstRound, [{ firstRoundMs: 70000, difficulty: 2 }], amrap.amrapRemainingMs(firstRound, at(100000)));
  assert.ok(easyHistory.ms < firstRest.ms, "Slower than usual and rated easy before: a shorter rest");
  assert.equal(amrap.suggestAmrapRest(firstRound, [], 50000).ms, 0, "No rest in the last minute");
  let quick = base;
  for (let station = 0; station < 5; station += 1) quick = amrap.advanceAmrap(quick, 5, at(1000 + station * 500));
  assert.equal(amrap.suggestAmrapRest(quick, [], 800000).ms, 0, "No rest after rounds tapped through in seconds");
  const undone = amrap.undoAmrap(amrap.advanceAmrap(format, 5, at(245000), 20000), 5);
  assert.equal(amrap.amrapIsResting(undone), false, "Undo during the rest takes the round back");
  assert.equal(undone.cursor, 4);
  assert.equal(undone.roundTimes.length, 1);
  console.log("AMRAP round tests passed: round done, suggested rest from pace and history, skip, undo.");
}

// Dose rules (2026-12-03): the rules dose by role, cycle, goals and effort intent; the AI's compact choices are dosed
// by the same chain and can never pass today's limits.
{
  const dose = require(join(buildDir, "doseRules.js"));
  const planner = require(join(buildDir, "planner.js"));
  const ex = (id) => exerciseById.get(id);
  const bench = ex("bench-press");
  const curlId = [...exerciseById.values()].find((e) => !e.mainLift && e.movementPattern === "armIsolation")?.id;
  assert.equal(dose.exerciseRole(bench), "main");
  assert.equal(dose.exerciseRole(ex(curlId)), "isolation");

  const focus = (blockId, option, goals, exercise) => dose.cycleFocus(exercise, blockId, option, ({ strength: 65, hypertrophy: 25, explosive: 40, workCapacity: 30, cutRecomp: 60, deload: 25 })[blockId], goals);
  assert.equal(focus("workCapacity", plannedOption, [], bench), "strength", "Work capacity keeps a strength exposure on main lifts");
  assert.equal(focus("hypertrophy", plannedOption, ["strength"], bench), "strength", "A strength goal keeps main lifts at strength focus");
  assert.equal(focus("hypertrophy", plannedOption, [], bench), "hypertrophy");
  assert.equal(focus("deload", plannedOption, ["strength"], bench), "hypertrophy", "Never strength in a deload");
  assert.equal(focus("workCapacity", plannedOption, [], ex(curlId)), "endurance", "Work-capacity accessories lean to endurance");
  assert.equal(focus("cutRecomp", plannedOption, ["fatLoss"], ex(curlId)), "endurance");
  assert.deepEqual(dose.strengthRepRange("cutRecomp", [3, 6]), [4, 6], "A cut keeps strength at 4-6 reps");
  // 2026-12-03: only a deload softens strength; a cut keeps max strength close to the limit.
  const maxStrength = { rir: 1, rpe: 9, zone: "heavy" };
  assert.deepEqual(dose.cycleEffort(maxStrength, "cutRecomp", "strength"), maxStrength, "A cut keeps max strength at 1 in reserve");
  assert.deepEqual(dose.cycleEffort(maxStrength, "deload", "strength"), { rir: 3, rpe: 7, zone: "moderate" }, "A deload softens strength");

  assert.deepEqual(dose.intentEffort(maxStrength, { effortIntent: 5 }, plannedOption), maxStrength, "Hard intent leaves the per-set reserve; the last set goes to failure");
  assert.equal(dose.intentEffort({ rir: 2, rpe: 8, zone: "moderate" }, { effortIntent: 1 }, plannedOption).rir, 3, "A light intent adds reserve");
  assert.equal(dose.intentEffort({ rir: 3, rpe: 7, zone: "moderate" }, { effortIntent: 1 }, easierOption).rir, 4, "Very light + easier = 4 in reserve");

  const curl = ex(curlId);
  assert.equal(dose.isHeavyBarbellCompound(bench), true, "Barbell bench is a heavy compound");
  assert.equal(dose.isHeavyBarbellCompound(curl), false);
  assert.equal(dose.lastSetReserve(bench, "strength", { effortIntent: 5 }, plannedOption), 0, "Max intent: last strength set to failure");
  assert.equal(dose.lastSetReserve(bench, "strength", { effortIntent: 3 }, plannedOption), undefined, "Normal intent: max strength stays at 1 in reserve");
  assert.equal(dose.lastSetReserve(bench, "hypertrophy", { effortIntent: 3 }, plannedOption), 0, "Heavy compound hypertrophy: last set to failure");
  assert.equal(dose.lastSetReserve(bench, "strength", { effortIntent: 5 }, easierOption), undefined, "A lighter option never goes to failure");
  assert.equal(dose.lastSetReserve(bench, "strength", { effortIntent: 5, pain: true }, plannedOption), undefined, "Whole-body pain never goes to failure");
  assert.equal(dose.intentSetDelta({ effortIntent: 5 }, plannedOption, bench, 60, false), 1);
  assert.equal(dose.intentSetDelta({ effortIntent: 5 }, plannedOption, bench, 30, false), 0, "No extra set when time is short");
  assert.equal(dose.intentSetDelta({ effortIntent: 5 }, plannedOption, bench, 60, true), 0, "No extra set on protected muscles");
  assert.equal(dose.intentSetDelta({ effortIntent: 2 }, plannedOption, bench, 60, false), -1);

  const plannedInput = { ...adaptiveInput, blockId: "strength", option: plannedOption, readinessScore: highDecision.readiness };
  const easierInput = { ...adaptiveInput, blockId: "strength", option: easierOption, readinessScore: highDecision.readiness };
  assert.ok(planner.allowedFocusForToday(plannedInput, bench).includes("strength"));
  assert.ok(!planner.allowedFocusForToday(easierInput, bench).includes("strength"), "No strength focus on a lighter day");
  assert.ok(!planner.allowedFocusForToday(plannedInput, ex(curlId)).includes("strength"), "No strength focus on isolation work");

  // 2026-12-03 dosing: max strength at 1 in reserve, the last set to failure at Max intent; hypertrophy to failure.
  const maxInput = { ...plannedInput, readiness: { ...plannedInput.readiness, effortIntent: 5 } };
  const [benchMax, curlMax] = planner.doseChosenExercises(maxInput, [{ exerciseId: "bench-press", focus: "strength" }, { exerciseId: curlId, focus: "hypertrophy" }]);
  assert.equal(benchMax.targetRir, 1, "Max strength keeps 1 in reserve per set");
  assert.equal(benchMax.lastSetTargetRir, 0, "At Max intent the last strength set goes to failure");
  assert.equal(curlMax.targetRir, 0, "Isolation hypertrophy goes to failure");
  const lastSet = planner.buildSetTargetSnapshot({ ...benchMax, sets: Array.from({ length: benchMax.plannedSets - 1 }, (_, i) => ({ id: `s${i}`, type: "working" })) }, "working");
  const firstSet = planner.buildSetTargetSnapshot({ ...benchMax, sets: [] }, "working");
  assert.equal(lastSet.rir, 0, "The last planned work set targets 0 in reserve");
  assert.equal(firstSet.rir, 1, "Earlier work sets keep 1 in reserve");
  const [benchHyp] = planner.doseChosenExercises(plannedInput, [{ exerciseId: "bench-press", focus: "hypertrophy" }]);
  assert.equal(benchHyp.targetRir, 1, "Heavy barbell hypertrophy keeps 1 in reserve");
  assert.equal(benchHyp.lastSetTargetRir, 0, "…and takes only the last set to failure");
  const [benchEasy] = planner.doseChosenExercises(easierInput, [{ exerciseId: "bench-press" }]);
  assert.ok(benchEasy.targetRir >= 3 && benchEasy.lastSetTargetRir === undefined, "Easier never goes to failure");

  // Next-session jumps follow how the last session felt.
  const step = (lastDifficulty, lastReps, focus = "strength", extra = {}) => planner.progressionStep({ lastReps, lastDifficulty, hadPain: false, ...extra }, [4, 6], focus);
  assert.equal(step(1, 6), 0.1, "Breezy strength: +10%");
  assert.equal(step(2, 6), 0.075, "Comfy strength: +7.5%");
  assert.equal(step(3, 6), 0.05, "On target with all reps: +5%");
  assert.equal(step(5, 6), 0.025, "Brutal with every rep at the top: a small nudge, not a cut");
  assert.equal(step(4, 5), 0, "Not at the top of the range yet: hold");
  assert.equal(step(1, 3), 0, "Missed reps: hold");
  assert.equal(step(1, 6, "strength", { hadPain: true }), 0, "Pain: no jump");
  assert.equal(step(undefined, 6, "strength", { lastRir: 4 }), 0.1, "No rating: reserve stands in for it");

  // The compact plan's dosing equals the coach's own when the AI leaves the defaults.
  const own = planner.prescribeChosenExercises(plannedInput, ["bench-press", curlId]);
  const chosen = planner.doseChosenExercises(plannedInput, [{ exerciseId: "bench-press" }, { exerciseId: curlId }]);
  for (const [a, b] of own.map((entry, i) => [entry, chosen[i]])) {
    for (const key of ["plannedSets", "targetRepRange", "targetRir", "recommendedWeightKg", "trainingFocus", "intensityZone"]) {
      assert.deepEqual(b[key], a[key], `Compact dosing matches the coach's own: ${key}`);
    }
  }
  const nudged = planner.doseChosenExercises(plannedInput, [{ exerciseId: "bench-press", setsDelta: 1, focus: "hypertrophy" }])[0];
  assert.equal(nudged.trainingFocus, "hypertrophy", "An allowed AI focus is used");
  assert.ok(nudged.targetRepRange[1] > own[0].targetRepRange[1], "Hypertrophy focus gets more reps");
  assert.equal(nudged.plannedSets, own[0].plannedSets + 1, "An AI +1 set is applied on a normal entry");
  const blocked = planner.doseChosenExercises(easierInput, [{ exerciseId: "bench-press", focus: "strength", setsDelta: 5 }])[0];
  assert.notEqual(blocked.trainingFocus, "strength", "A focus today's limits forbid falls back to the rules' own");
  const easierOwn = planner.prescribeChosenExercises(easierInput, ["bench-press"])[0];
  assert.ok(blocked.plannedSets <= easierOwn.plannedSets + (easierOwn.whyReduced ? 0 : 1), "Set nudges stay within one and never above a reduced entry");
  console.log("Dose rule tests passed: role, cycle, goals, effort intent, allowed focus, compact dosing equals the coach's own.");
}

// Compact plan candidates (2026-12-03): today's allowed exercises, best first, with the coach's own picks, each dosed
// per allowed focus; avoided exercises never appear and reduced exercises can't get an extra set.
{
  const planner = require(join(buildDir, "planner.js"));
  const input = { ...adaptiveInput, blockId: "strength", option: plannedOption, readinessScore: highDecision.readiness };
  const own = buildPersonalizedWorkoutDraft(input);
  const candidates = planner.buildCompactCandidates(input, own, 30);
  assert.ok(candidates.length >= own.exercises.length && candidates.length <= 30 + own.exercises.length);
  assert.ok(own.exercises.every((entry) => candidates.some((candidate) => candidate.exerciseId === entry.exerciseId)), "The coach's own picks are always candidates");
  for (const candidate of candidates) {
    assert.ok(candidate.doses[candidate.rulesFocus], "The rules' focus is always dosed");
    for (const [focus, dose] of Object.entries(candidate.doses)) {
      assert.equal(dose.exerciseId, candidate.exerciseId);
      assert.equal(dose.trainingFocus, focus, "Each dose is for its focus");
      assert.equal(dose.sets.length, 0, "Doses never carry logged sets");
    }
    assert.equal(candidate.canAddSet, !candidate.doses[candidate.rulesFocus].whyReduced);
  }
  const avoidId = candidates.find((candidate) => !own.exercises.some((entry) => entry.exerciseId === candidate.exerciseId))?.exerciseId;
  if (avoidId) {
    const avoiding = { ...input, profile: { ...input.profile, exercisePreferences: { ...(input.profile.exercisePreferences ?? {}), [avoidId]: "avoid" } } };
    assert.ok(!planner.buildCompactCandidates(avoiding, own, 30).some((candidate) => candidate.exerciseId === avoidId), "Avoided exercises are never candidates");
  }
  console.log("Compact candidate tests passed: allowed exercises, coach's picks included, dosed per focus, avoid list respected.");
}

// Rule fixes from the benchmark (2026-12-03): pain in chosen areas is local, not whole-body; on a cardio day the
// easier choice is easier cardio, not strength; pain days offer walking and light prehab for the painful area.
{
  assert.equal(contextBundle({ readinessPatch: { pain: true, painAreas: ["frontDelts", "sideDelts"] } }).trainingContext.pain.globalPain, false, "Pain in chosen areas is local");
  assert.equal(contextBundle({ readinessPatch: { pain: true, painAreas: ["frontDelts"] } }).trainingContext.pain.localizedPain, true);
  assert.equal(contextBundle({ readinessPatch: { pain: true } }).trainingContext.pain.globalPain, true, "Pain with no area stays whole-body");

  const lowCardioDay = buildAdaptiveCoachDecision({ ...adaptiveInput, plan: cardioDayPlan, readiness: { ...adaptiveInput.readiness, sleepQuality: 2, soreness: 4, stress: 4, motivation: 2, energy: 2 } });
  const cardioEasier = lowCardioDay.options.find((option) => option.id === "easier");
  assert.equal(cardioEasier.sessionType, "cardio", "On a cardio day the easier choice is easier cardio");
  assert.match(cardioEasier.title, /cardio/i);
  assert.equal(highDecision.options.find((option) => option.id === "easier").sessionType === "cardio", false, "On a strength day the easier choice stays strength");

  const planner = require(join(buildDir, "planner.js"));
  const shoulder = contextBundle({ readinessPatch: { pain: true, painAreas: ["frontDelts", "sideDelts"] } });
  const painDecision = buildAdaptiveCoachDecision({ ...adaptiveInput, readiness: shoulder.readiness, trainingContext: shoulder.trainingContext });
  const painInput = { ...adaptiveInput, blockId: "strength", option: painDecision.options.find((option) => option.id === painDecision.recommendedOptionId), readiness: shoulder.readiness, trainingContext: shoulder.trainingContext, readinessScore: painDecision.readiness };
  const painCandidates = planner.buildCompactCandidates(painInput, buildPersonalizedWorkoutDraft(painInput)).map((candidate) => candidate.exerciseId);
  assert.ok(painCandidates.includes("walk"), "A walk is offered on a shoulder-pain day");
  assert.ok(painCandidates.some((id) => exerciseById.get(id)?.goals.includes("prehab") && exerciseById.get(id)?.primaryMuscles.includes("rotatorCuffScapula")), "Light shoulder prehab is offered");
  assert.ok(!painCandidates.some((id) => ["horizontalPush", "verticalPush"].includes(exerciseById.get(id)?.movementPattern) && !exerciseById.get(id)?.goals.includes("prehab")), "No pressing on a shoulder-pain day");
  console.log("Benchmark rule fix tests passed: local pain, easier cardio on cardio days, walking and light prehab on pain days.");
}

// The user decides (2026-12-03): no silent downgrades; one heads-up; hard requests are honored; safety still wins.
{
  const earlier = (hardSets) => ({ id: `earlier-${hardSets}`, date: new Date(now.getTime() - 3 * 3600_000).toISOString(), completed: true, sessionType: "upper strength", blockId: "cutRecomp",
    exercises: [{ id: "earlier-bench", exerciseId: "bench-press", plannedSets: hardSets, targetRepRange: [5, 8], sets: Array.from({ length: hardSets }, (_, i) => ({ id: `es-${hardSets}-${i}`, type: "working", weightKg: 80, reps: 6, rir: 1, rpe: 9, pain: false, completedAt: new Date(now.getTime() - 3 * 3600_000).toISOString() })) }] });
  const light = buildAdaptiveCoachDecision({ ...adaptiveInput, workouts: [earlier(4)] });
  assert.equal(light.recommendedOptionId, "planned", "A normal earlier session doesn't make the second one lighter");
  assert.equal(light.headsUp, undefined, "No heads-up after a normal earlier session");
  const mega = buildAdaptiveCoachDecision({ ...adaptiveInput, workouts: [earlier(16)] });
  assert.equal(mega.recommendedOptionId, "planned", "Even after a big session, nothing changes until the user answers");
  assert.equal(mega.headsUp?.kind, "bigEarlierSession");
  assert.equal(buildAdaptiveCoachDecision({ ...adaptiveInput, workouts: [earlier(16)], readiness: { ...adaptiveInput.readiness, headsUp: "easier" } }).recommendedOptionId, "easier", "'A bit easier' after a big session gives the easier option");
  const maxOnLowCheckIn = buildAdaptiveCoachDecision({ ...adaptiveInput, readiness: readiness({ sleepQuality: 1, soreness: 4, motivation: 2, stress: 4, energy: 1, effortIntent: 5 }) });
  assert.equal(maxOnLowCheckIn.recommendedOptionId, "planned", "A max request gets the session even on a low check-in");
  assert.match(maxOnLowCheckIn.explanation.join(" "), /listen to your body/i, "A low check-in adds a note, not a lighter plan");
  assert.equal(buildAdaptiveCoachDecision({ ...adaptiveInput, readiness: readiness({ pain: true, effortIntent: 5 }) }).recommendedOptionId, "recovery", "Whole-body pain still wins over a max request");
  assert.equal(buildAdaptiveCoachDecision({ ...adaptiveInput, readiness: readiness({ illnessLevel: 2, effortIntent: 5 }) }).recommendedOptionId, "recovery", "Illness still wins over a max request");
  console.log("User-decides tests passed: second sessions, heads-up answers, hard requests honored, pain and illness still win.");
}

{
  // Coach learning (2026-12-03): how suggestions landed, judged against the aim, scales future steps.
  const learn = require(join(buildDir, "progressionLearning.js"));
  const set = (changes = {}) => ({ id: Math.random().toString(36), type: "working", reps: 5, weightKg: 100, suggestedWeightKg: 100, suggestedReps: 5, suggestedRir: 1, completedAt: "2026-12-01T10:00:00Z", pain: false, ...changes });
  const ctx = { exerciseId: "bench-press", focus: "strength", targetRir: 1, targetRepRange: [4, 6] };
  assert.equal(learn.setLearningEvent(set({ weightKg: 90 }), ctx).signal, "over", "Lowering the suggested load 5%+ = the step was too big");
  assert.equal(learn.setLearningEvent(set({ weightKg: 107.5 }), ctx).signal, "under", "Raising it 5%+ = too small");
  assert.equal(learn.setLearningEvent(set({ feedback: { difficulty: 5 } }), ctx).signal, "onTarget", "Brutal on max strength with every rep made is on target");
  assert.equal(learn.setLearningEvent(set({ reps: 3, feedback: { difficulty: 5 } }), ctx).signal, "over", "Harder than aimed with reps missed = overshoot");
  assert.equal(learn.setLearningEvent(set({ feedback: { difficulty: 2 } }), ctx).signal, "under", "Two steps easier than aimed = undershoot");
  assert.equal(learn.setLearningEvent(set({ feedback: { difficulty: 3 } }), ctx).signal, "onTarget", "One step easier is within the aim");
  assert.equal(learn.setLearningEvent(set({ suggestionVote: { verdict: "tooLight", source: "thumbs", at: "x" } }), ctx).signal, "under", "A too-light vote counts");
  assert.equal(learn.setLearningEvent(set({ pain: true, weightKg: 80 }), ctx), undefined, "Pain sets teach nothing about step size");

  const workout = (sets, exerciseId = "bench-press", date = "2026-12-01T10:00:00Z") => ({ id: Math.random().toString(36), date, completed: true, exercises: [{ id: "e", exerciseId, plannedSets: sets.length, targetRepRange: [4, 6], trainingFocus: "strength", targetRir: 1, sets }] });
  // Weight by size: a 20% raise counts three times a 5% one.
  assert.equal(learn.setLearningEvent(set({ weightKg: 105 }), ctx).weight, 1);
  assert.equal(learn.setLearningEvent(set({ weightKg: 115 }), ctx).weight, 2);
  assert.equal(learn.setLearningEvent(set({ weightKg: 120 }), ctx).weight, 3);
  assert.equal(learn.buildProgressionLearning([]).globalRate, 1, "No events: rate 1");
  // Global × local (owner's call): someone who keeps raising bench a lot gets bolder suggestions everywhere, most on bench.
  const raiser = learn.buildProgressionLearning([workout(Array.from({ length: 4 }, () => set({ weightKg: 120 })))]);
  assert.equal(raiser.globalRate, 1.48, "Each event moves the global part a little (4 × weight 3 × 0.04)");
  assert.equal(raiser.byExercise["bench-press"].local, 2, "…and the lift's own part a lot (capped at ×2)");
  assert.equal(learn.learnedRateFor(raiser, "bench-press"), 2.5, "Bench: global × local, capped at 2.5");
  assert.equal(learn.learnedRateFor(raiser, "squat"), 1.48, "Other lifts get the global part only");
  const lowerer = learn.buildProgressionLearning([workout(Array.from({ length: 4 }, () => set({ weightKg: 90 })))]);
  assert.ok(learn.learnedRateFor(lowerer, "bench-press") < 0.6 && lowerer.globalRate < 1 && lowerer.globalRate >= 0.7, "Lowering shrinks steps, most on that lift");
  assert.equal(learn.learnedRateFor(learn.buildProgressionLearning([workout([set({ weightKg: 105 })], "squat")]), "squat"), 1.2, "One small raise: ×1.04 global × ×1.15 local");
  const legacy = learn.buildProgressionLearning([], [{ at: "2026-11-01T00:00:00Z", exerciseId: "bench-press", verdict: "tooHeavy" }]);
  assert.equal(legacy.globalRate, 0.96, "Older device-only votes still count");

  // Device-only votes move onto the set they were about, so they sync.
  const voted = workout([set({ id: "a", completedAt: "2026-12-01T10:00:00Z" }), set({ id: "b", completedAt: "2026-12-01T10:05:00Z" })]);
  const moved = learn.attachLegacyVotes([voted], [{ at: "2026-12-01T10:06:00Z", exerciseId: "bench-press", verdict: "tooLight" }, { at: "2026-12-01T10:07:00Z", exerciseId: "squat", verdict: "tooHeavy" }]);
  assert.equal(moved.length, 1);
  assert.deepEqual(moved[0].exercises[0].sets.map((item) => item.suggestionVote?.verdict), [undefined, "tooLight"], "The vote lands on the latest set before it");
  assert.equal(learn.attachLegacyVotes([voted], [{ at: "2027-03-01T00:00:00Z", exerciseId: "bench-press", verdict: "tooLight" }]).length, 0, "Votes too old to match are dropped");

  // The rate scales the next session's jump and the next set's step.
  const planner = require(join(buildDir, "planner.js"));
  const benchEx = exerciseById.get("bench-press");
  const entry = { id: "e", exerciseId: "bench-press", targetRepRange: [4, 6], plannedSets: 3, trainingFocus: "strength", intensityZone: "heavy", targetRir: 1, targetRpe: 9, recommendedWeightKg: 100, sets: [{ id: "s1", type: "working", reps: 6, weightKg: 100, rir: 3, rpe: 7, pain: false, completedAt: "x", feedback: { difficulty: 2 } }] };
  const ready = readiness({});
  const slow = planner.buildDeterministicNextSetSuggestion(benchEx, entry, ready, { bias: 0, rate: 0.5 });
  const fast = planner.buildDeterministicNextSetSuggestion(benchEx, entry, ready, { bias: 0, rate: 2 });
  assert.ok(fast.recommendedWeightKg > slow.recommendedWeightKg, `A higher learned rate takes a bigger step (${slow.recommendedWeightKg} vs ${fast.recommendedWeightKg})`);
  console.log("Coach learning tests passed: over/undershoot against the aim, rate clamps, per-lift vs overall, legacy votes, applied to steps.");
}

{
  // "Aim for …" and the rating pane's answer (2026-12-03).
  const aim = require(join(buildDir, "aimRating.js"));
  const outcome = require(join(buildDir, "ratingOutcome.js"));
  assert.equal(aim.aimRating(0, "hypertrophy"), 5, "To failure aims for Brutal");
  assert.equal(aim.aimRating(1, "strength"), 4, "Max strength at 1 in reserve aims for Tough");
  assert.equal(aim.aimRating(2, "strength"), 4, "Two in reserve reads as Tough on strength");
  assert.equal(aim.aimRating(2, "endurance"), 3, "…and Just right elsewhere");
  assert.equal(aim.aimRating(3, "hypertrophy"), 3);
  assert.equal(aim.aimRating(4, "prehab"), 2, "Prehab aims for Comfy");
  assert.equal(aim.aimRating(5, "recovery"), 1, "Recovery aims for Breezy");
  assert.equal(aim.reserveFromAim(5, 1, "strength"), 0, "Rating-only: Brutal on a 1-in-reserve set = 0 left");
  assert.equal(aim.reserveFromAim(1, 1, "strength"), 4, "Breezy = 4 left");
  assert.equal(aim.reserveFromAim(3, 3, "hypertrophy"), 3, "On target = the target");

  const strength = { targetRir: 1, trainingFocus: "strength", targetRepRange: [4, 6] };
  const made = { reps: 6, suggestedReps: 6, pain: false, type: "working" };
  assert.equal(outcome.ratingOutcome(strength, made, 4).direction, "hold");
  assert.match(outcome.ratingOutcome(strength, made, 4).message, /Spot on: Tough, as planned/);
  assert.equal(outcome.ratingOutcome(strength, made, 5).direction, "hold", "Brutal on max strength with reps made holds");
  assert.equal(outcome.ratingOutcome(strength, { ...made, reps: 4 }, 5).direction, "down", "Brutal with reps missed eases off");
  assert.match(outcome.ratingOutcome(strength, made, 1).message, /turn the heat up/);
  assert.equal(outcome.ratingOutcome({ ...strength, trainingFocus: "prehab", targetRir: 4 }, made, 1).direction, "hold", "Prehab stays light");
  assert.equal(outcome.ratingOutcome({ ...strength, trainingFocus: "endurance", targetRir: 3 }, made, 4).direction, "down", "Tough on easy work eases off");
  console.log("Aim and rating-dial tests passed: aim per focus and reserve, rating-only reserve, dial direction and copy.");
}

{
  // Admin "Coach learning" summary (2026-12-03).
  const learn = require(join(buildDir, "progressionLearning.js"));
  const at = "2026-12-01T10:00:00Z";
  const s = (changes) => ({ id: Math.random().toString(36), type: "working", reps: 5, weightKg: 100, suggestedWeightKg: 100, suggestedReps: 5, suggestedRir: 1, completedAt: at, pain: false, ...changes });
  const w = (exerciseId, sets) => ({ id: Math.random().toString(36), date: at, completed: true, exercises: [{ id: "e", exerciseId, plannedSets: sets.length, targetRepRange: [4, 6], trainingFocus: "strength", targetRir: 1, sets }] });
  const summary = learn.summarizeCoachLearning([
    w("bench-press", [s({ weightKg: 90 }), s({ weightKg: 90 }), s({ weightKg: 90, feedback: { difficulty: 4 } })]),
    w("seated-machine-row", [s({ weightKg: 110 }), s({ weightKg: 110 }), s({ feedback: { difficulty: 1 } }), s({ feedback: { difficulty: 5 } })])
  ], new Date("2026-12-03T00:00:00Z"));
  assert.deepEqual(summary.lifts.map((lift) => [lift.exerciseId, lift.flag, lift.count]), [["bench-press", "jumpsTooBig", 3], ["seated-machine-row", "tooCareful", 3]], "Repeated overshoot and undershoot are flagged per lift");
  assert.deepEqual(summary.events30d, { under: 3, over: 3, onTarget: 1 });
  assert.deepEqual(summary.ratingSpread30d.strength, [1, 0, 0, 1, 1], "Ratings are counted per focus");
  assert.equal(summary.flag, null, "Balanced overall: no account flag");
  const careful = learn.summarizeCoachLearning([w("squat", Array.from({ length: 8 }, () => s({ weightKg: 115 })))], new Date("2026-12-03T00:00:00Z"));
  assert.equal(careful.flag, "tooCareful", "An account whose suggestions keep feeling light is flagged");
  console.log("Coach learning admin tests passed: per-lift flags, 30-day counts, rating spread, account flag.");
}

{
  // AMRAP choice (2026-12-03): same stations as last time, load from its rating, region away from recent work.
  const amrap = require(join(buildDir, "amrapPlan.js"));
  const upperIds = ["kettlebell-pullover-triceps-extension", "kettlebell-curl-press-out", "kettlebell-crush-curl-to-press", "kettlebell-upright-row", "kettlebell-halo"];
  assert.equal(amrap.amrapRegion(upperIds), "upper");
  assert.equal(amrap.amrapRegion(["kettlebell-swing", "goblet-squat", "kettlebell-horn-push-up"]), "lower");
  assert.equal(amrap.amrapRegion(["kettlebell-bent-over-row", "kettlebell-clean", "kettlebell-crush-press", "kettlebell-swing", "kettlebell-around-the-world", "kettlebell-reverse-lunge", "kettlebell-horn-push-up"]), "full");

  const amrapWorkout = (ids, { difficulty = 3, rounds = 6, weight = 12, minutes = 15, title = "15-min upper complex", date = "2026-12-01T10:00:00Z" } = {}) => ({
    id: Math.random().toString(36), date, completedAt: date, completed: true, title, sessionType: "full body", blockId: "strength",
    format: { kind: "amrap", durationMin: minutes, result: { rounds, extraReps: 0, difficulty } },
    exercises: ids.map((exerciseId, index) => ({ id: `e${index}`, exerciseId, plannedSets: 1, targetRepRange: [6, 6], recommendedWeightKg: weight, sets: [{ id: `s${index}`, type: "working", reps: 6 * rounds, weightKg: weight, completedAt: date }] }))
  });
  const lastUpper = amrapWorkout(upperIds, { difficulty: 2 });
  const same = amrap.pickAmrap({ workouts: [lastUpper], region: "upper" });
  assert.equal(same.source, "last", "Same as last time reuses the stations");
  assert.deepEqual(same.items.map((item) => item.exerciseId), upperIds, "…in the same order");
  assert.equal(same.durationMin, 15, "…and minutes");
  assert.ok(same.items.filter((item) => item.weightKg !== undefined).every((item) => item.weightKg === 16), "Comfy last time: next bell size (12 → 16)");
  assert.match(same.reason, /16 kg instead of 12 kg/);
  const brutal = amrap.pickAmrap({ workouts: [amrapWorkout(upperIds, { difficulty: 5 })], region: "upper" });
  assert.ok(brutal.items.every((item) => item.weightKg === 12), "Brutal last time: same load");
  assert.match(brutal.reason, /match it/);
  assert.ok(amrap.pickAmrap({ workouts: [amrapWorkout(upperIds, { difficulty: 2 })], region: "upper", learnedRate: 0.6 }).items.every((item) => item.weightKg === 12 && item.reps === 7), "A careful learned rate adds a rep instead of a bell");

  // Region away from recently loaded muscles.
  const legsLoaded = amrap.pickAmrap({ workouts: [], protectedMuscles: ["quads", "glutes"] });
  assert.equal(legsLoaded.region, "upper", "Recent legs: an upper-body AMRAP");
  assert.match(legsLoaded.reason, /Legs were trained recently/);
  assert.equal(amrap.pickAmrap({ workouts: [], protectedMuscles: ["chest", "triceps"] }).region, "lower", "Recent upper body: lower-body AMRAP");

  // Switch it up: something other than last time; no history: a built-in AMRAP for the region.
  const switched = amrap.pickAmrap({ workouts: [lastUpper], region: "upper", mode: "switch" });
  assert.notDeepEqual(switched.items.map((item) => item.exerciseId).sort(), [...upperIds].sort(), "Switch it up gives a different structure");
  assert.equal(amrap.pickAmrap({ workouts: [], region: "upper" }).source, "template", "First AMRAP: a built-in one for the region");
  assert.equal(amrap.pickAmrap({ workouts: [], region: "upper", minutes: 10 }).durationMin, 10, "Minutes follow the user's choice");

  // Safety: pain areas drop stations, illness means no AMRAP.
  const painFree = amrap.pickAmrap({ workouts: [lastUpper], region: "upper", painAreas: ["triceps"] });
  assert.ok(painFree.items.every((item) => !["kettlebell-pullover-triceps-extension"].includes(item.exerciseId)), "A pain area drops the stations that load it");
  assert.equal(amrap.pickAmrap({ workouts: [lastUpper], illness: true }), undefined, "Illness: no AMRAP");
  const draft = amrap.finisherDraft(same);
  assert.equal(draft.kind, "amrap");
  assert.equal(draft.items.length, same.items.length);
  console.log("AMRAP choice tests passed: region tagging, same structure, load from rating, region away from recent work, switch, pain and illness.");
}

{
  // Session types picked on the check-in (2026-12-03).
  const amrapIds = ["kettlebell-pullover-triceps-extension", "kettlebell-curl-press-out", "kettlebell-crush-curl-to-press", "kettlebell-upright-row", "kettlebell-halo"];
  const lastAmrap = { id: "amrap-1", date: "2026-10-12T10:00:00Z", completedAt: "2026-10-12T10:00:00Z", completed: true, title: "15-min upper complex", sessionType: "full body", blockId: "strength", format: { kind: "amrap", durationMin: 15, result: { rounds: 6, extraReps: 0, difficulty: 2 } }, exercises: amrapIds.map((exerciseId, index) => ({ id: `a${index}`, exerciseId, plannedSets: 1, targetRepRange: [6, 6], recommendedWeightKg: 12, sets: [{ id: `as${index}`, type: "working", reps: 36, weightKg: 12, completedAt: "2026-10-12T10:00:00Z" }] })) };
  const decide = (patch, extra = {}) => buildAdaptiveCoachDecision({ ...adaptiveInput, ...extra, readiness: { ...adaptiveInput.readiness, ...patch } });
  const draftFor = (patch, extra = {}) => {
    const decision = decide(patch, extra);
    const option = decision.options.find((item) => item.id === decision.recommendedOptionId);
    return { decision, option, draft: buildPersonalizedWorkoutDraft({ ...adaptiveInput, ...extra, workouts: [lastAmrap, ...(extra.workouts ?? adaptiveInput.workouts ?? [])], readiness: { ...adaptiveInput.readiness, ...patch }, option, readinessScore: decision.readiness }) };
  };

  const liftOnCardioDay = draftFor({ sessionKinds: ["lift"] }, { plan: cardioDayPlan });
  assert.notEqual(liftOnCardioDay.option.sessionType, "cardio", "Lift picked on a cardio day: strength");
  assert.ok(liftOnCardioDay.draft.exercises.some((entry) => exerciseById.get(entry.exerciseId)?.category !== "cardio"), "…with lifts in the plan");
  assert.equal(liftOnCardioDay.draft.finisher, undefined, "No AMRAP unless picked");

  const cardioOnStrengthDay = draftFor({ sessionKinds: ["cardio"] });
  assert.equal(cardioOnStrengthDay.draft.sessionType, "cardio", "Cardio picked on a strength day: cardio");
  const intervals = draftFor({ sessionKinds: ["cardio"], sessionDetails: { cardioStyle: "intervals" } });
  assert.ok(intervals.draft.exercises.every((entry) => entry.cardioTarget), "Intervals picked: a cardio session");

  const freshHalf = decide({ sessionKinds: ["lift"] }, { recentMuscleRecovery: { protectedMuscles: ["quads", "glutes"], cautionMuscles: [], scores: [] } });
  assert.equal(freshHalf.options.find((item) => item.id === "planned").sessionType, "upper strength", "Lift with legs trained recently and no body part picked: upper strength");
  const upperLift = draftFor({ sessionKinds: ["lift"], sessionDetails: { liftRegion: "upper" } });
  assert.equal(upperLift.option.sessionType, "upper strength", "A region chip picks the session type");

  const liftAmrap = draftFor({ sessionKinds: ["lift", "amrap"], sessionDetails: { liftRegion: "lower" }, timeAvailableMin: 75 });
  assert.ok(liftAmrap.draft.finisher, "Lift + AMRAP: an AMRAP finisher on the workout");
  assert.equal(liftAmrap.draft.finisher.region, "upper", "After lower-body lifting the AMRAP works the upper body");
  assert.deepEqual(liftAmrap.draft.finisher.items.map((item) => item.exerciseId), amrapIds, "…with last time's stations");
  assert.match(liftAmrap.option.title, /AMRAP finisher/);
  const liftOnly = draftFor({ sessionKinds: ["lift"], sessionDetails: { liftRegion: "lower" }, timeAvailableMin: 75 });
  assert.ok((liftAmrap.draft.estimatedDurationMin ?? 0) <= (liftOnly.draft.estimatedDurationMin ?? 0), "The lifting part leaves room for the AMRAP");

  const amrapOnly = draftFor({ sessionKinds: ["amrap"] });
  assert.equal(amrapOnly.draft.format?.kind, "amrap", "AMRAP alone: an AMRAP workout");
  assert.equal(amrapOnly.draft.builtBy, undefined, "…planned by the coach, not the builder");
  assert.ok(amrapOnly.draft.exercises.some((entry) => entry.recommendedWeightKg === 16), "…with the bell moved up after a Comfy one");

  const liftCardio = draftFor({ sessionKinds: ["lift", "cardio"] });
  assert.equal(exerciseById.get(liftCardio.draft.exercises.at(-1).exerciseId)?.category, "cardio", "Lift + Cardio: cardio at the end");

  const coach = draftFor({});
  assert.equal(coach.draft.finisher, undefined, "Coach decides: today's plan, no AMRAP by default");
  const pained = draftFor({ sessionKinds: ["lift", "amrap"], pain: true });
  assert.equal(pained.decision.recommendedOptionId, "recovery", "Whole-body pain still wins over a pick");
  assert.equal(pained.draft.finisher, undefined, "…and no AMRAP on a recovery day");
  const ill = draftFor({ sessionKinds: ["amrap"], illnessLevel: 2 });
  assert.notEqual(ill.draft.format?.kind, "amrap", "Illness: no AMRAP");
  console.log("Session type tests passed: lift on a cardio day, cardio, region, lift + AMRAP finisher away from the lifted muscles, AMRAP alone, cardio at the end, safety wins.");
}

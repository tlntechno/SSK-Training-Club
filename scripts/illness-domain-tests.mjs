#!/usr/bin/env node
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const build = mkdtempSync(join(tmpdir(), "ssk-illness-tests-"));
try {
  const compiled = spawnSync(process.execPath, [
    join(root, "node_modules/typescript/bin/tsc"), "--ignoreConfig", "--target", "ES2022",
    "--module", "commonjs", "--moduleResolution", "node", "--ignoreDeprecations", "6.0",
    "--lib", "ES2022,DOM", "--strict", "--skipLibCheck", "--esModuleInterop", "--outDir", build,
    ...["adaptiveCoach", "aiCoach", "planner", "trainingContext"].map((name) => join(root, `src/features/training/${name}.ts`))
  ], { cwd: root, encoding: "utf8" });
  assert.equal(compiled.status, 0, compiled.stdout + compiled.stderr);
  const require = createRequire(import.meta.url);
  const { demoProfile: profile, createDemoData, exercises } = require(join(build, "seed.js"));
  const { buildIllnessPolicy, normalizeIllnessLevel, buildTrainingContext } = require(join(build, "trainingContext.js"));
  const { buildAdaptiveCoachDecision, createDefaultReadinessCheckIn, normalizeTrainingBackup, getTodaysReadiness } = require(join(build, "adaptiveCoach.js"));
  const { buildWeeklyPlan, buildPersonalizedWorkoutDraft, estimateWorkoutDuration } = require(join(build, "planner.js"));
  const { sanitizeCoachDraftRequest, getCoachDraftValidationIssue, validateCoachDraftResponse, validateReviewableRejectedCoachDraftResponse } = require(join(build, "aiCoach.js"));
  const now = new Date("2026-10-15T10:00:00Z");
  const baseReadiness = { ...createDefaultReadinessCheckIn(now), sleepQuality: 5, motivation: 5, soreness: 1, stress: 1, energy: 5 };
  const base = { profile, activeBlockId: "cutRecomp", blockId: "cutRecomp", workouts: [], cardio: [], recovery: [], metrics: [], muscleScores: [], now };
  const plan = buildWeeklyPlan(profile, "cutRecomp", now);
  const proposal = { summary: "Reviewed", confidence: "medium", recommendedAction: "ask_user", planEdits: [], alternativeOptions: [], explanation: [], cautions: [], motivation: "Keep it gentle", shouldApplyAutomatically: false };
  const response = (workoutDraft) => ({ workoutDraft, source: "ai", confidence: 0.8, explanation: [], warnings: [], unchangedRuleAcknowledgements: [], substitutions: [], proposal });

  assert.equal(createDefaultReadinessCheckIn(now).illnessLevel, 0);
  const legacy = { ...baseReadiness };
  delete legacy.illnessLevel;
  assert.equal(getTodaysReadiness([legacy], now).illnessLevel, 0);
  const backup = createDemoData(now);
  backup.readiness = [legacy, { ...legacy, illnessLevel: 4 }, { ...legacy, illnessLevel: 99 }];
  assert.deepEqual(normalizeTrainingBackup(backup, now).readiness.map((item) => item.illnessLevel), [0, 4, 3]);
  for (const invalid of [-1, 5, 1.5, "1", NaN]) assert.equal(normalizeIllnessLevel(invalid), 3);

  for (const illnessLevel of [0, 1, 2, 3, 4]) {
    const readiness = { ...baseReadiness, illnessLevel };
    const trainingContext = buildTrainingContext({ ...base, readiness });
    const decision = buildAdaptiveCoachDecision({ ...base, plan, readiness, trainingContext });
    const option = decision.options.find((item) => item.recommended);
    const draft = buildPersonalizedWorkoutDraft({ ...base, readiness, option, trainingContext });
    const request = { profile, readiness, recentWorkouts: [], recentCardio: [], recentRecovery: [], recentMetrics: [], availableExerciseCatalog: exercises, localDecision: decision, deterministicDraft: draft };
    const sanitized = sanitizeCoachDraftRequest(request);
    assert.equal(sanitized.readiness.illnessLevel, illnessLevel);
    assert.equal(sanitized.illness.stage, buildIllnessPolicy(readiness).stage);
    assert.equal(trainingContext.illness.level, illnessLevel);
    if (illnessLevel === 0) {
      assert.notEqual(decision.recommendedOptionId, "recovery");
      continue;
    }
    assert.equal(decision.recommendedOptionId, "recovery");
    assert.equal(decision.options.length, 1);
    assert.equal(draft.sessionType, "recovery");
    assert.equal(draft.illnessLevel, illnessLevel);
    assert.ok(decision.readiness.value < 40);
    const restOnly = illnessLevel === 2 || illnessLevel === 3;
    assert.equal(draft.exercises.length, restOnly ? 0 : 3);
    assert.equal(draft.durationMin, restOnly ? 0 : estimateWorkoutDuration(draft));
    assert.ok(draft.durationMin <= 20);
    if (!restOnly) {
      assert.equal(draft.exercises[0].exerciseId, "ankle-rocks");
      assert.equal(draft.exercises[0].targetRpe, 5);
    }
    // Even choosing a normal strength option must not bypass illness limits.
    const forced = buildPersonalizedWorkoutDraft({ ...base, readiness, option: { ...option, id: "planned", sessionType: "full body" } });
    assert.equal(forced.sessionType, "recovery");
    assert.deepEqual(forced.exercises.map((item) => item.exerciseId), draft.exercises.map((item) => item.exerciseId));
    assert.equal(getCoachDraftValidationIssue(response(draft), draft, undefined, undefined, trainingContext), "valid");
    assert.ok(validateCoachDraftResponse(response(draft), draft, undefined, undefined, trainingContext));
    const unsafe = { ...draft, exercises: [{ id: "bad", exerciseId: "crosstrainer-easy", plannedSets: 1, targetRepRange: [5, 10], sets: [], targetRpe: 2, targetRir: 6, intensityZone: "recovery" }] };
    const issue = getCoachDraftValidationIssue(response(unsafe), draft);
    assert.match(issue, /^illness_/);
    assert.equal(validateReviewableRejectedCoachDraftResponse(response(unsafe), issue), null);
    assert.equal(validateCoachDraftResponse(response(unsafe), draft), null);
    // Context guards still apply if an older local draft has no illness snapshot.
    assert.match(getCoachDraftValidationIssue(response(unsafe), undefined, undefined, undefined, trainingContext), /^illness_/);
  }

  for (const illnessLevel of [0, 1, 4]) {
    const readiness = { ...baseReadiness, illnessLevel, illnessSymptomsSevere: true };
    const trainingContext = buildTrainingContext({ ...base, readiness });
    const decision = buildAdaptiveCoachDecision({ ...base, plan, readiness, trainingContext });
    const draft = buildPersonalizedWorkoutDraft({ ...base, readiness, option: decision.options[0], trainingContext });
    assert.equal(draft.exercises.length, 0, "Severe symptoms always force rest");
    assert.equal(draft.durationMin, 0);
    assert.equal(getCoachDraftValidationIssue(response(draft), draft), "valid");
  }

  const validDraft = { id: "review", date: now.toISOString(), title: "Manual review", sessionType: "upper strength", blockId: "cutRecomp", completed: false, exercises: [{ id: "entry", exerciseId: "ankle-rocks", plannedSets: 1, targetRepRange: [5, 10], sets: [] }] };
  for (const sessionType of ["upper strength", "lower strength", "full body", "upper volume", "lower volume", "cardio", "recovery"]) {
    assert.ok(validateReviewableRejectedCoachDraftResponse(response({ ...validDraft, sessionType }), "excessive_volume"), sessionType);
  }
  assert.equal(validateReviewableRejectedCoachDraftResponse(response({ ...validDraft, sessionType: "upperStrength" }), "excessive_volume"), null);
  for (const patch of [
    { sets: [null] }, { sets: [{ reps: 0, durationMin: 10 }] }, { sets: [{ reps: 5 }] },
    { plannedSets: NaN }, { plannedSets: 1.5 }, { targetRepRange: [] }, { targetRepRange: ["5", 10] },
    { targetRpe: NaN }, { targetRpe: "7" }, { recommendedAssistanceKg: -10 }
  ]) {
    const malformed = { ...validDraft, exercises: [{ ...validDraft.exercises[0], ...patch }] };
    assert.equal(validateReviewableRejectedCoachDraftResponse(response(malformed), "excessive_volume"), null, JSON.stringify(patch));
  }
  for (const patch of [{ completed: true }, { completedAt: now.toISOString() }, { postSession: { sessionRpe: 8 } }]) {
    assert.equal(validateReviewableRejectedCoachDraftResponse(response({ ...validDraft, ...patch }), "excessive_volume"), null);
  }
  for (const issue of ["protected_muscle_loaded", "low_day_too_aggressive", "unsafe_entry_progression", "invented_completed_workout", "illness_requires_rest", "illness_training_limit", "return_ramp_volume_limit"]) {
    assert.equal(validateReviewableRejectedCoachDraftResponse(response(validDraft), issue), null, issue);
  }

  // Public planner integration: high-rep history must translate, not merely cap the old load.
  const history = [{
    id: "history", date: "2026-10-01T10:00:00Z", completed: true, sessionType: "full body", blockId: "hypertrophy",
    exercises: exercises.filter((exercise) => exercise.category !== "cardio" && exercise.category !== "recovery").map((exercise) => ({
      id: exercise.id, exerciseId: exercise.id, plannedSets: 1, targetRepRange: [15, 20], trainingFocus: "hypertrophy", intensityZone: "easy",
      sets: [{ id: exercise.id, type: "working", reps: 20, weightKg: 40, rir: 3, pain: false }]
    }))
  }];
  const strengthOption = { id: "planned", title: "Strength", sessionType: "full body", estimatedDurationMin: 60, intensity: "normal", actions: [], recommended: true };
  const strengthDraft = (readiness, trainingContext, option = strengthOption, workouts = history) => buildPersonalizedWorkoutDraft({ ...base, blockId: "strength", readiness, option, workouts, trainingContext });
  const translated = strengthDraft(baseReadiness);
  const anchors = translated.exercises.filter((entry) => entry.trainingFocus === "strength" && entry.recommendedWeightKg);
  assert.ok(anchors.length > 0);
  assert.ok(anchors.some((entry) => entry.recommendedWeightKg > 40), "Fewer strength reps translate above the high-rep historical load");
  for (const readiness of [{ ...baseReadiness, energy: 1 }, { ...baseReadiness, sleepQuality: 1 }]) {
    assert.ok(strengthDraft(readiness).exercises.every((entry) => !entry.recommendedWeightKg || entry.recommendedWeightKg <= 40), "Low readiness cannot extrapolate upward");
  }
  // 2026-12-03: time away is offered in the heads-up and applied once the user takes "a bit easier".
  assert.equal(buildTrainingContext({ ...base, workouts: history, readiness: baseReadiness }).returnRamp.suggested, true);
  const returnContext = buildTrainingContext({ ...base, workouts: history, readiness: { ...baseReadiness, headsUp: "easier" } });
  assert.equal(returnContext.returnRamp.active, true);
  assert.ok(strengthDraft(baseReadiness, returnContext).exercises.every((entry) => !entry.recommendedWeightKg || entry.recommendedWeightKg <= 40));
  const lighter = strengthDraft(baseReadiness, undefined, { ...strengthOption, id: "easier", intensity: "easy" });
  assert.ok(lighter.exercises.every((entry) => !entry.recommendedWeightKg || entry.recommendedWeightKg <= 40));
  const baseline = strengthDraft(baseReadiness, undefined, strengthOption, []);
  const repeatedHistory = [1, 2, 3].map((index) => ({
    id: `repeat-${index}`, date: `2026-10-0${index}T10:00:00Z`, completed: true, sessionType: "full body", blockId: "strength",
    exercises: baseline.exercises.map((entry) => ({ ...entry, sets: [{ id: `set-${index}-${entry.exerciseId}`, type: "working", reps: entry.targetRepRange[0], weightKg: 40, rir: 3, pain: false }] }))
  }));
  const varied = strengthDraft(baseReadiness, undefined, strengthOption, repeatedHistory);
  const catalog = new Map(exercises.map((exercise) => [exercise.id, exercise]));
  const baselineAccessories = new Set(baseline.exercises.filter((entry) => !catalog.get(entry.exerciseId).mainLift).map((entry) => entry.exerciseId));
  assert.ok(varied.exercises.some((entry) => !catalog.get(entry.exerciseId).mainLift && !baselineAccessories.has(entry.exerciseId)), "Repeated accessories make room for an appropriate alternative");
  const baselineAnchors = baseline.exercises.filter((entry) => catalog.get(entry.exerciseId).mainLift).map((entry) => entry.exerciseId);
  assert.ok(varied.exercises.some((entry) => baselineAnchors.includes(entry.exerciseId)), "Main lift continuity is retained");
  console.log("Illness domain and rejected-draft review tests passed.");
} finally {
  rmSync(build, { recursive: true, force: true });
}

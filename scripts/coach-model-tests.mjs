#!/usr/bin/env node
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
function load(path, overrides = {}, globals = {}) {
  const filename = resolve(root, path);
  if (cache.has(filename) && !Object.keys(overrides).length) return cache.get(filename);
  const testModule = { exports: {} };
  const code = ts.transpileModule(readFileSync(filename, "utf8"), {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS }
  }).outputText;
  runInNewContext(code, {
    module: testModule, exports: testModule.exports,
    require: (id) => {
      if (id in overrides) return overrides[id];
      if (id.startsWith(".")) return load(resolve(dirname(filename), `${id}.ts`));
      return require(id);
    }, console, Date, setTimeout, clearTimeout, ...globals
  }, { filename });
  if (!Object.keys(overrides).length) cache.set(filename, testModule.exports);
  return testModule.exports;
}

const models = load("src/features/training/coachModels.ts");
const adaptive = load("src/features/training/adaptiveCoach.ts");
assert.equal(models.COACH_MODELS.length, 3);
assert.equal(models.COACH_MODELS.map((option) => option.mode).join(","), "aiAssistCheap,aiAssistSol,aiAssistQuality");
assert.equal(models.COACH_MODEL_ASTRA, models.COACH_MODEL_TERRA);
assert.equal(models.getCoachProviderName("aiAssistCheap"), "AI assist: GPT-6 Luna");
assert.equal(models.COACH_MODEL_TERRA, "gpt-6-astra");
for (const option of models.COACH_MODELS) {
  assert.equal(models.getCoachModelForMode(option.mode), option.id);
  assert.equal(models.isBackgroundCoachMode(option.mode), option.background);
  assert.ok(option.sourceUrl.endsWith(option.id));
  assert.ok(option.cachedInputUsdPerMillion < option.inputUsdPerMillion);
  const backup = adaptive.normalizeTrainingBackup({ coachProviderConfig: {
    mode: option.mode, model: "gpt-5.6-terra", enabled: true
  } });
  assert.equal(backup.coachProviderConfig.model, option.id);
  assert.equal(backup.coachProviderConfig.mode, option.mode);
}
for (const mode of [undefined, "unknown", "gpt-6-astra", "toString", {}]) {
  assert.equal(models.getCoachModelForMode(mode), models.COACH_MODEL_LUNA);
  assert.equal(models.isBackgroundCoachMode(mode), false);
}
for (const mode of ["rulesOnly", "providerInterface"]) {
  const config = adaptive.normalizeTrainingBackup({ coachProviderConfig: { mode, enabled: true } }).coachProviderConfig;
  assert.equal(config.mode, "rulesOnly");
  assert.equal(config.model, "rules");
  assert.equal(config.enabled, false);
}

const draft = { exercises: [], durationMin: 30 };
const context = {
  profile: {}, readiness: {}, recentWorkouts: [], availableExerciseCatalog: [],
  question: "Help me train", context: { profile: {}, readiness: {}, localDecision: {} },
  localDecision: {}, deterministicDraft: draft, messages: [], message: "Help me train",
  exercise: { id: "bench-press" }, targetRepRange: [4, 6], currentSets: [], deterministic: {},
  prompt: "Bench press", userContext: {}, existingExerciseIds: [], existingExerciseNames: []
};
const valid = { workoutDraft: draft, exercise: { id: "bench-press" }, source: "ai" };
const helpers = new Proxy({
  ...models,
  buildRulesFallbackResponse: () => ({ source: "rules" }),
  buildRulesCoachChatResponse: () => ({ source: "rules" }),
  getCoachDraftValidationIssue: () => undefined
}, { get: (target, key) => key in target ? target[key] : String(key).startsWith("sanitize") ? (value) => value : String(key).startsWith("validate") ? () => valid : {} });

async function invoke(route, mode, responses = [{}], extra = {}, validationOverrides = {}) {
  const calls = [];
  const server = load(`src/app/api/training/${route}/route.ts`, {
    "next/server": { NextResponse: { json: (body, init) => ({ body, status: init?.status ?? 200 }) } },
    "@/features/training/coachModels": models,
    "@/features/training/aiCoach": new Proxy(helpers, { get: (target, key) => key in validationOverrides ? validationOverrides[key] : target[key] }),
    "@/features/training/exerciseLibraryAi": helpers,
    "@/features/training/coachChat": helpers,
    "@/features/training/types": { AI_TIMEOUT_DEFAULT_MS: 60000, AI_TIMEOUT_MIN_MS: 1000, AI_TIMEOUT_MAX_MS: 120000 },
    "@/features/training/serverAuth": { trainingAuthConfigured: () => true, isTrainingSessionValid: () => true, getTrainingUser: async () => ({ id: "owner", owner: true, via: "accessCode" }) },
    "@/features/training/aiQuota": { consumeAiQuota: async () => ({ ok: true }), aiQuotaExceededResponse: (limit) => ({ body: { ok: false, quotaExceeded: true, limit }, status: 429 }) }
  }, {
    process: { env: { OPENAI_API_KEY: "test-only-not-a-real-key" } },
    crypto: { randomUUID: () => "test-request" }, AbortController,
    console: { log() {}, warn() {}, error() {} },
    fetch: async (url, options) => {
      calls.push({ url, ...options, body: options.body ? JSON.parse(options.body) : undefined });
      const response = responses.shift();
      assert.ok(response, "Unexpected provider request");
      return { ok: !response.status, status: response.status ?? 200, text: async () => "stub error", json: async () => ({ output_text: "{}", ...response.payload }) };
    }
  });
  const result = await server.POST({ headers: { get: () => null }, json: async () => ({ mode, request: context, ...extra }) });
  return { calls, ...result };
}

for (const route of ["coach", "coach-chat", "next-set", "library-exercise"]) {
  for (const option of models.COACH_MODELS) {
    const result = await invoke(route, option.mode);
    assert.equal(result.calls.length, 1, `${route}: exactly one stubbed call`);
    assert.equal(result.calls[0].body.model, option.id);
    assert.equal(result.calls[0].body.reasoning.effort, "low");
    assert.equal(result.calls[0].body.max_output_tokens, { coach: 5000, "coach-chat": 900, "next-set": 450, "library-exercise": 1300 }[route]);
    assert.equal(result.body.modelUsed, option.id, `${route}: reports selected model`);
  }
  assert.equal((await invoke(route, "providerInterface")).calls.length, 0);
  assert.equal((await invoke(route, "rulesOnly")).calls.length, 0);
  assert.equal((await invoke(route, "unknown")).calls[0].body.model, models.COACH_MODEL_LUNA);
}
for (const route of ["coach", "coach-chat"]) {
  for (const mode of ["aiAssistQuality", "aiAssistSol"]) {
    for (const status of [403, 404]) {
      const result = await invoke(route, mode, [{ status }, {}]);
      assert.equal(result.calls[0].body.background, true);
      assert.equal(result.calls[1].body.model, models.COACH_MODEL_LUNA);
      assert.equal(result.calls[1].body.background, false);
      assert.equal(result.body.modelUsed, models.COACH_MODEL_LUNA);
    }
    const queued = await invoke(route, mode, [{ payload: { id: "job", status: "queued" } }]);
    assert.equal(queued.status, 202);
    const polled = await invoke(route, mode, [{ payload: { model: models.COACH_MODEL_LUNA } }], { jobId: "job" });
    assert.equal(polled.calls[0].method, "GET");
    assert.equal(polled.calls[0].body, undefined);
    assert.equal(polled.body.modelUsed, models.COACH_MODEL_LUNA);
    const cancelled = await invoke(route, mode, [{}], { cancelJobId: "job" });
    assert.ok(cancelled.calls[0].url.endsWith("/job/cancel"));
    assert.equal(cancelled.body.job.status, "cancelled");
    assert.equal((await invoke(route, mode, [{ status: 404 }], { jobId: "job" })).calls.length, 1);
    assert.equal((await invoke(route, mode, [{ status: 429 }])).calls.length, 1);
  }
}
for (const previewOnly of [false, true]) {
  const presentation = { source: "ai", workoutDraft: draft, previewOnly, requiresUserOverride: !previewOnly, rejectedDraftIssue: previewOnly ? "unsafe_entry_progression" : "duration_exceeds_time_cap" };
  const result = await invoke("coach", "aiAssistSol", [{}], {}, {
    getCoachDraftValidationIssue: () => presentation.rejectedDraftIssue,
    validateCoachDraftResponse: () => null,
    friendlyCoachDraftValidationMessage: () => "Review this draft before choosing a workout.",
    presentRejectedCoachDraftResponse: () => presentation
  });
  assert.equal(result.body.response, presentation, "Route preserves reviewable and blocked draft presentations instead of replacing them with fallback advice");
  assert.equal(result.body.modelUsed, models.COACH_MODEL_SOL);
  assert.equal(result.body.error.code, "validation_rejected");
}
console.log("Coach model tests passed: registry, routing, fallback, polling, cancellation, rejected-draft presentation (stubbed only).");

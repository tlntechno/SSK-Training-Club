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
// AI access per account (user decision 2026-11-18): new accounts get a trial limit until the owner approves them.
{
  const values = new Map();
  const memoryStore = {
    readAccountValue: async (key) => values.get(key) ?? null,
    writeAccountValue: async (key, value) => { values.set(key, value); },
    deleteAccountValue: async (key) => { values.delete(key); }
  };
  const nextServer = { NextResponse: { json: (body, init) => ({ body, status: init?.status ?? 200 }) } };
  const quota = load("src/features/training/aiQuota.ts", { "next/server": nextServer, "./accountStore": memoryStore }, { process: { env: {} } });
  const plain = (value) => JSON.parse(JSON.stringify(value));
  const friend = { id: "friend", owner: false, admin: false, via: "account" };
  const day = new Date("2026-11-18T10:00:00Z");
  for (let index = 0; index < 3; index += 1) assert.equal((await quota.consumeAiQuota(friend, day)).ok, true, "trial requests are allowed");
  assert.deepEqual(plain(await quota.consumeAiQuota(friend, day)), { ok: false, limit: 3, approved: false }, "the 4th request on a trial account is refused");
  assert.match(quota.aiQuotaExceededResponse(3, false).body.message, /until approved/);
  assert.equal((await quota.consumeAiQuota(friend, new Date("2026-11-19T10:00:00Z"))).ok, true, "the trial resets the next day");
  await quota.setAccountApproved("friend", true, day);
  assert.deepEqual(plain(await quota.consumeAiQuota(friend, day)), { ok: true, remaining: 16 }, "approval lifts the same day's limit to 20");
  await quota.setAccountApproved("friend", false);
  assert.equal((await quota.consumeAiQuota(friend, day)).ok, false, "moving back to trial restores the trial limit");
  assert.deepEqual(plain(await quota.consumeAiQuota({ id: "owner", owner: true, admin: true, via: "accessCode" }, day)), { ok: true }, "the owner is not limited");
  await quota.setAccountAdmin("helper", true, day);
  assert.equal(await quota.isAccountAdmin("helper"), true, "the admin flag is stored per account");
  for (let index = 0; index < 25; index += 1) assert.equal((await quota.consumeAiQuota({ id: "helper", owner: false, admin: true, via: "account" }, day)).ok, true, "admins set their own limit");

  const accounts = [{ id: "friend", email: "friend@example.com" }, { id: "helper", email: "helper@example.com" }, { id: "me", email: "owner@example.com" }];
  const routeFor = (user) => load("src/app/api/training/accounts/route.ts", {
    "next/server": nextServer,
    "@/features/training/aiQuota": quota,
    "@/features/training/authAdapter": { listSparkAccounts: async () => accounts, sparkAccountExists: async (id) => accounts.some((account) => account.id === id) },
    "@/features/training/serverAuth": { trainingAuthConfigured: () => true, getTrainingUser: async () => user, unauthorizedTrainingResponse: () => ({ status: 401 }), authNotConfiguredResponse: () => ({ status: 503 }) }
  }, { process: { env: { TRAINING_OWNER_EMAIL: "Owner@example.com" } } });
  const post = (route, body) => route.POST({ json: async () => body });
  assert.equal((await post(routeFor(friend), { userId: "friend", approved: true })).status, 403, "a non-admin can't approve");
  assert.equal((await post(routeFor(friend), { userId: "friend", admin: true })).status, 403, "a non-admin can't make itself admin");
  const helperRoute = routeFor({ id: "helper", email: "helper@example.com", owner: false, admin: true, via: "account" });
  assert.equal((await post(helperRoute, { userId: "helper", admin: false })).status, 403, "admins can't change their own access");
  assert.equal((await post(helperRoute, { userId: "friend", approved: false })).body.ai.limit, 3, "an admin can approve or move accounts back to trial");
  const ownerRoute = routeFor({ id: "me", email: "owner@example.com", owner: true, admin: true, via: "account" });
  assert.equal((await post(ownerRoute, { userId: "nobody", approved: true })).status, 404);
  assert.equal((await post(ownerRoute, { userId: "friend", approved: true })).body.ai.limit, 20);
  const list = (await ownerRoute.GET({})).body;
  assert.deepEqual(plain(list.accounts).map((account) => [account.email, account.approved, account.admin]), [["friend@example.com", true, false], ["helper@example.com", false, true]], "admins see other accounts, not their own");
  assert.equal((await post(ownerRoute, { userId: "helper", admin: false })).body.admin, false, "admin can be removed");
  assert.equal((await routeFor(friend).GET({})).body.ai.limit, 20, "an account sees its own allowance");
}
console.log("Coach model tests passed: registry, routing, fallback, polling, cancellation, rejected-draft presentation, AI access per account (stubbed only).");

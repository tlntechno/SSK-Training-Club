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
  // Cached before it runs, like Node, so circular imports get the partly loaded module instead of recursing.
  if (!Object.keys(overrides).length) cache.set(filename, testModule.exports);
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
    "@/features/training/errorLog": { reportServerError: async () => undefined, recordErrorSafely: async () => undefined },
    "@/features/training/aiStats": { readUsage: () => undefined, recordAiCallAfter: async () => undefined },
    "@/features/training/loadPrescription": load("src/features/training/loadPrescription.ts"),
    "@/features/training/seed": load("src/features/training/seed.ts"),
    "@/features/training/aiCoach": new Proxy(helpers, { get: (target, key) => key in validationOverrides ? validationOverrides[key] : target[key] }),
    "@/features/training/aiCompactPlan": load("src/features/training/aiCompactPlan.ts"),
    "@/features/training/exerciseLibraryAi": helpers,
    "@/features/training/coachChat": helpers,
    "@/features/training/types": { AI_TIMEOUT_DEFAULT_MS: 60000, AI_TIMEOUT_MIN_MS: 1000, AI_TIMEOUT_MAX_MS: 120000 },
    "@/features/training/serverAuth": { trainingAuthConfigured: () => true, isTrainingSessionValid: () => true, getTrainingUser: async () => ({ id: "owner", owner: true, via: "accessCode" }) },
    "@/features/training/aiQuota": { consumeAiQuota: async () => ({ ok: true }), aiQuotaExceededResponse: (limit) => ({ body: { ok: false, quotaExceeded: true, limit }, status: 429 }), aiJobBelongsTo: async () => true, recordAiJobOwner: async () => undefined, aiJobAttempt: async () => 1 }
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
    // Next-set suggestions always use Luna (fast and bounded); the other routes use the chosen model.
    const expected = route === "next-set" ? models.NEXT_SET_MODEL : option.id;
    assert.equal(result.calls[0].body.model, expected);
    assert.equal(result.calls[0].body.reasoning.effort, "low");
    assert.equal(result.calls[0].body.max_output_tokens, { coach: 5000, "coach-chat": 900, "next-set": 450, "library-exercise": 1300 }[route]);
    assert.equal(result.body.modelUsed, expected, `${route}: reports selected model`);
    if (route === "coach") {
      // Static rules sit in system messages before the request, for the prompt cache (2026-12-03).
      assert.deepEqual(result.calls[0].body.input.map((message) => message.role), ["system", "system", "system", "user"]);
      assert.match(result.calls[0].body.prompt_cache_key, /^plan-[0-9a-f]{16}$/);
    }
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
// AI access per account by plan (user decisions 2026-11-18/19, one model since 2026-12-03): Free 3, Premium 20, Pro 40, all Luna.
{
  const values = new Map();
  const memoryStore = {
    readAccountValue: async (key) => values.get(key) ?? null,
    writeAccountValue: async (key, value) => { values.set(key, value); },
    deleteAccountValue: async (key) => { values.delete(key); }
  };
  const nextServer = { NextResponse: { json: (body, init) => ({ body, status: init?.status ?? 200 }) } };
  const tiers = load("src/features/training/accountTiers.ts");
  const stats = load("src/features/training/adminStats.ts", { "./accountStore": memoryStore });
  // A day of requests fired at one instant: the per-minute misuse guard is tested on its own below.
  const quota = load("src/features/training/aiQuota.ts", { "next/server": nextServer, "./accountStore": memoryStore, "./accountTiers": tiers, "./adminStats": stats }, { process: { env: { AI_MAX_PER_MINUTE: "1000" } } });
  const plain = (value) => JSON.parse(JSON.stringify(value));
  const friend = { id: "friend", owner: false, admin: false, via: "account" };
  const day = new Date("2026-11-18T10:00:00Z");

  // Free: Sol and Astra requests step down to Luna; 3 a day.
  assert.deepEqual(plain(await quota.consumeAiQuota(friend, "aiAssistQuality", day)), { ok: true, mode: "aiAssistCheap", downgraded: true, remaining: 2 }, "Free runs an Astra request on Luna");
  for (let index = 0; index < 2; index += 1) assert.equal((await quota.consumeAiQuota(friend, "aiAssistCheap", day)).ok, true, "Free requests are allowed");
  assert.deepEqual(plain(await quota.consumeAiQuota(friend, "aiAssistCheap", day)), { ok: false, limit: 3, approved: false, tier: "free" }, "the 4th request on Free is refused");
  assert.match(quota.aiQuotaExceededResponse(3, false, "free").body.message, /Free plan includes 3/);
  assert.equal((await quota.consumeAiQuota(friend, "aiAssistCheap", new Date("2026-11-19T10:00:00Z"))).ok, true, "Free resets the next day");

  // The old approval still means Premium.
  await quota.setAccountApproved("friend", true, day);
  assert.equal((await quota.accountTier("friend", day)).tier, "premium", "an account approved before plans existed is Premium");
  // One model for now (2026-12-03): Premium is 20 Luna requests a day, an old Sol request runs on Luna.
  assert.deepEqual(plain(await quota.consumeAiQuota(friend, "aiAssistSol", day)), { ok: true, mode: "aiAssistCheap", downgraded: true, remaining: 16 }, "Premium runs everything on Luna");
  for (let index = 0; index < 16; index += 1) assert.equal((await quota.consumeAiQuota(friend, "aiAssistCheap", day)).ok, true);
  assert.equal((await quota.consumeAiQuota(friend, "aiAssistCheap", day)).ok, false, "the 21st request on Premium is refused");
  const premiumAllowance = await quota.aiAllowance("friend", day);
  assert.deepEqual(plain(premiumAllowance.used), { aiAssistCheap: 20, aiAssistSol: 0, aiAssistQuality: 0 }, "usage is counted per model (3 Free earlier today, then 17 on Premium)");
  assert.equal(premiumAllowance.limit, 20, "the total is the sum over models");

  // Misuse guard (2026-11-20): a few requests a minute and a daily ceiling for everyone, admins and the owner included.
  {
    const guarded = load("src/features/training/aiQuota.ts", { "next/server": nextServer, "./accountStore": memoryStore, "./accountTiers": tiers, "./adminStats": stats }, { process: { env: { AI_MAX_PER_MINUTE: "3", AI_DAILY_CEILING: "5" } } });
    const owner = { id: "guard-owner", owner: true, admin: true, via: "account" };
    const minute = new Date("2026-11-20T09:00:10Z");
    for (let index = 0; index < 3; index += 1) assert.equal((await guarded.consumeAiQuota(owner, "aiAssistSol", minute)).ok, true, "a few requests a minute are fine, even for the owner");
    const burst = await guarded.consumeAiQuota(owner, "aiAssistSol", minute);
    assert.equal(burst.ok, false, "a burst is refused"); assert.equal(burst.reason, "burst");
    assert.match((await guarded.aiQuotaExceededResponse(burst.limit, true, "pro", "burst").body).message, /Wait a minute/);
    assert.equal((await guarded.consumeAiQuota(owner, "aiAssistSol", new Date("2026-11-20T09:01:10Z"))).ok, true, "the next minute is open again");
    await guarded.consumeAiQuota(owner, "aiAssistSol", new Date("2026-11-20T09:02:10Z"));
    const ceiling = await guarded.consumeAiQuota(owner, "aiAssistSol", new Date("2026-11-20T09:03:10Z"));
    assert.equal(ceiling.reason, "ceiling", "the daily ceiling holds for the owner too");
    // Background jobs belong to whoever started them.
    await guarded.recordAiJobOwner("job-1", "friend");
    assert.equal(await guarded.aiJobBelongsTo("job-1", { id: "friend", owner: false }), true);
    assert.equal(await guarded.aiJobBelongsTo("job-1", { id: "stranger", owner: false }), false, "another account can't follow someone's job");
    assert.equal(await guarded.aiJobBelongsTo("unknown-job", { id: "stranger", owner: false }), false);
  }

  // Pro is more Luna requests (40); Free clears plan and approval.
  await quota.setAccountTier("friend", "pro", { grantedBy: "owner@example.com" }, day);
  assert.deepEqual(plain(await quota.consumeAiQuota(friend, "aiAssistQuality", day)), { ok: true, mode: "aiAssistCheap", downgraded: true, remaining: 19 }, "Pro runs on Luna with 40 a day");
  await quota.setAccountTier("friend", "free", {}, day);
  assert.equal((await quota.accountTier("friend", day)).tier, "free", "setting Free clears the old approval too");
  await quota.setAccountTier("friend", "premium", { until: "2026-11-20T00:00:00.000Z" }, day);
  assert.equal((await quota.accountTier("friend", new Date("2026-11-21T10:00:00Z"))).tier, "free", "a plan with an end date ends");

  // The calibration reward: Premium for 7 days, once.
  const rookie = { id: "rookie", owner: false, admin: false, via: "account" };
  const first = await quota.grantCalibrationReward("rookie", day);
  assert.equal(first.granted, true, "the calibration reward is granted");
  assert.equal((await quota.grantCalibrationReward("rookie", day)).granted, false, "the calibration reward is granted once");
  assert.equal((await quota.accountTier("rookie", new Date("2026-11-24T10:00:00Z"))).tier, "premium", "the reward week raises Free to Premium");
  assert.equal((await quota.accountTier("rookie", new Date("2026-11-26T10:00:00Z"))).tier, "free", "the reward week ends after 7 days");
  assert.deepEqual(plain(await quota.consumeAiQuota(rookie, "aiAssistSol", new Date("2026-11-20T10:00:00Z"))), { ok: true, mode: "aiAssistCheap", downgraded: true, remaining: 19 }, "the reward week gives Premium's 20 a day");

  assert.deepEqual(plain(await quota.consumeAiQuota({ id: "owner", owner: true, admin: true, via: "accessCode" }, "aiAssistQuality", day)), { ok: true, mode: "aiAssistQuality" }, "the owner is not limited and keeps the chosen model");
  await quota.setAccountAdmin("helper", true, day);
  assert.equal(await quota.isAccountAdmin("helper"), true, "the admin flag is stored per account");
  for (let index = 0; index < 25; index += 1) assert.equal((await quota.consumeAiQuota({ id: "helper", owner: false, admin: true, via: "account" }, "aiAssistCheap", day)).ok, true, "admins set their own limit");

  const accounts = [{ id: "friend", email: "friend@example.com" }, { id: "helper", email: "helper@example.com" }, { id: "me", email: "owner@example.com" }];
  const serverAuthFor = (user) => ({ trainingAuthConfigured: () => true, getTrainingUser: async () => user, unauthorizedTrainingResponse: () => ({ status: 401 }), authNotConfiguredResponse: () => ({ status: 503 }) });
  const routeFor = (user) => load("src/app/api/training/accounts/route.ts", {
    "next/server": nextServer,
    "@/features/training/aiQuota": quota,
    "@/features/training/accountTiers": tiers,
    "@/features/training/authAdapter": { listSparkAccounts: async () => accounts, sparkAccountExists: async (id) => accounts.some((account) => account.id === id) },
    "@/features/training/serverAuth": serverAuthFor(user)
  }, { process: { env: { TRAINING_OWNER_EMAIL: "Owner@example.com" } } });
  const post = (route, body) => route.POST({ json: async () => body });
  for (const change of [{ tier: "pro" }, { approved: true }, { admin: true }]) assert.equal((await post(routeFor(friend), { userId: "friend", ...change })).status, 403, "a non-admin can't change its own plan or admin");
  const helperRoute = routeFor({ id: "helper", email: "helper@example.com", owner: false, admin: true, via: "account" });
  assert.equal((await post(helperRoute, { userId: "helper", tier: "pro" })).status, 403, "admins can't change their own plan");
  assert.equal((await post(helperRoute, { userId: "friend", tier: "free" })).body.ai.tier, "free", "an admin sets another account's plan");
  const ownerRoute = routeFor({ id: "me", email: "owner@example.com", owner: true, admin: true, via: "account" });
  assert.equal((await post(ownerRoute, { userId: "nobody", tier: "pro" })).status, 404);
  assert.equal((await post(ownerRoute, { userId: "friend", tier: "pro", until: "2026-12-31" })).body.ai.tierUntil, "2026-12-31T00:00:00.000Z", "a plan can have an end date");
  await quota.setTierInterest("friend", "premium", day);
  const list = (await ownerRoute.GET({})).body;
  assert.deepEqual(plain(list.accounts).map((account) => [account.email, account.baseTier, account.admin, account.interest?.tier ?? null]), [["friend@example.com", "pro", false, "premium"], ["helper@example.com", "free", true, null]], "admins see other accounts with plan and interest, not their own");
  assert.equal((await post(ownerRoute, { userId: "helper", admin: false })).body.admin, false, "admin can be removed");
  assert.equal((await routeFor(friend).GET({})).body.ai.tier, "pro", "an account sees its own plan");

  // Interest in a paid plan.
  const interestRoute = (user) => load("src/app/api/training/plan/interest/route.ts", { "next/server": nextServer, "@/features/training/aiQuota": quota, "@/features/training/accountTiers": tiers, "@/features/training/serverAuth": serverAuthFor(user) });
  assert.equal((await interestRoute(friend).POST({ json: async () => ({ tier: "free" }) })).status, 400, "interest is only for paid plans");
  assert.equal((await interestRoute(friend).POST({ json: async () => ({ tier: "pro" }) })).body.interest.tier, "pro", "an account can ask for a paid plan");
  assert.equal((await interestRoute(friend).POST({ json: async () => ({ tier: null }) })).body.interest, null, "and take it back");
  assert.equal((await interestRoute({ id: "owner", owner: true, admin: true, via: "accessCode" }).POST({ json: async () => ({ tier: "pro" }) })).status, 401, "the access code has no account to ask for");

  // Admin console usage records (user request 2026-11-19): AI requests per model and route, visits once an hour.
  const log = await stats.readAiDayLog("2026-11-18");
  assert.ok(log.total > 0 && log.byModel.aiAssistCheap >= 10 && log.byUser.friend > 0, "AI requests are logged per day, model and account");
  assert.ok(log.byUser.helper >= 25 && log.byUser.owner >= 1, "admins and the owner are logged too (no limit, still counted)");
  await quota.consumeAiQuota({ id: "logger", owner: false, admin: true, via: "account" }, "aiAssistSol", new Date("2026-11-17T10:00:00Z"), "coach-chat");
  assert.deepEqual(plain((await stats.readAiDayLog("2026-11-17")).byRoute), { "coach-chat": 1 }, "the route is logged");
  await stats.recordAccountSeen("friend", new Date("2026-11-18T10:00:00Z"));
  await stats.recordAccountSeen("friend", new Date("2026-11-18T10:20:00Z"));
  assert.equal((await stats.readAccountSeen("friend")).lastSeenAt, "2026-11-18T10:00:00.000Z", "a visit within the hour isn't written again");
  await stats.recordAccountSeen("friend", new Date("2026-11-19T08:00:00Z"));
  assert.deepEqual(plain((await stats.readAccountSeen("friend")).days), ["2026-11-18", "2026-11-19"], "active days are kept");
  assert.deepEqual(plain(stats.lastDays(3, new Date("2026-11-19T12:00:00Z"))), ["2026-11-17", "2026-11-18", "2026-11-19"]);

  // The admin console API is the owner's only: everyone else gets a 404.
  const adminRoute = (user) => load("src/app/api/training/admin/route.ts", {
    "next/server": nextServer,
    "@/features/training/adminConsole": { buildAdminOverview: async () => ({ users: [] }) },
    "@/features/training/aiQuota": quota,
    "@/features/training/accountTiers": tiers,
    "@/features/training/authAdapter": { sparkAccountExists: async (id) => accounts.some((account) => account.id === id) },
    "@/features/training/serverAuth": { getTrainingUser: async () => user }
  });
  assert.equal((await adminRoute(null).GET({})).status, 404, "signed out: 404");
  assert.equal((await adminRoute(friend).GET({})).status, 404, "an account: 404");
  assert.equal((await adminRoute({ id: "helper", owner: false, admin: true, via: "account" }).GET({})).status, 404, "an admin: 404");
  assert.equal((await adminRoute({ id: "helper", owner: false, admin: true, via: "account" }).POST({ json: async () => ({ action: "setTier", userId: "friend", tier: "pro" }) })).status, 404, "an admin can't act either");
  const ownerAdmin = adminRoute({ id: "me", email: "owner@example.com", owner: true, admin: true, via: "account" });
  assert.equal((await ownerAdmin.GET({})).status, 200, "the owner gets in");
  assert.equal((await ownerAdmin.POST({ json: async () => ({ action: "setTier", userId: "me", tier: "free" }) })).status, 403, "not even the owner changes their own account");
  assert.equal((await ownerAdmin.POST({ json: async () => ({ action: "setTier", userId: "friend", tier: "gold" }) })).status, 400);
  assert.equal((await ownerAdmin.POST({ json: async () => ({ action: "giveRewardWeek", userId: "friend" }) })).status, 200);
  assert.ok((await quota.calibrationReward("friend")).until, "the owner can give a Premium week");
}
console.log("Coach model tests passed: registry, routing, fallback, polling, cancellation, rejected-draft presentation, AI plans per account and model, plan interest, admin console access and usage logs (stubbed only).");

{
  // The safety band through the real next-set route (2026-11-26): an AI answer above the rule suggestion but inside
  // the band is used; above the band the rules answer comes back, and the refusal reason is recorded for admin.
  const aiCoach = load("src/features/training/aiCoach.ts");
  const recorded = [];
  const nextSetRoute = (answer) => load("src/app/api/training/next-set/route.ts", {
    "next/server": { NextResponse: { json: (body, init) => ({ body, status: init?.status ?? 200 }) } },
    "@/features/training/coachModels": models,
    "@/features/training/errorLog": { reportServerError: async () => undefined, recordErrorSafely: async () => undefined },
    "@/features/training/aiStats": { readUsage: (payload) => payload.usage, recordAiCallAfter: async (input) => { recorded.push(input); } },
    "@/features/training/loadPrescription": load("src/features/training/loadPrescription.ts"),
    "@/features/training/seed": load("src/features/training/seed.ts"),
    "@/features/training/aiCoach": aiCoach,
    "@/features/training/types": { AI_TIMEOUT_DEFAULT_MS: 60000, AI_TIMEOUT_MIN_MS: 1000, AI_TIMEOUT_MAX_MS: 120000 },
    "@/features/training/serverAuth": { trainingAuthConfigured: () => true, isTrainingSessionValid: () => true, getTrainingUser: async () => ({ id: "owner", owner: true, via: "accessCode" }) },
    "@/features/training/aiQuota": { consumeAiQuota: async () => ({ ok: true }), aiQuotaExceededResponse: () => ({ status: 429 }) }
  }, {
    process: { env: { OPENAI_API_KEY: "test-only-not-a-real-key" } },
    crypto: { randomUUID: () => "test-request" }, AbortController,
    console: { log() {}, warn() {}, error() {} },
    fetch: async () => ({ ok: true, status: 200, text: async () => "", json: async () => ({ output_text: JSON.stringify(answer), usage: { inputTokens: 2000, cachedTokens: 0, outputTokens: 200 } }) })
  });
  const deterministic = { recommendedWeightKg: 80, targetReps: 5, targetRepRange: [4, 6], targetRir: 2, targetRpe: 8, setType: "working", restSeconds: 180, reason: "Repeat the load.", confidence: "medium", shouldApplyAutomatically: false, source: "rules" };
  const request = {
    exercise: { id: "bench-press", name: "Bench press", movementPattern: "horizontalPush", mainLift: true, riskLevel: "medium", goals: ["strength"] },
    trainingFocus: "strength", intensityZone: "heavy", targetRepRange: [4, 6], plannedSets: 3,
    currentSets: [{ id: "s1", type: "working", weightKg: 80, reps: 5, rir: 5, completedAt: "2026-11-26T10:00:00Z" }],
    previousSets: [],
    readiness: { sleepQuality: 4, soreness: 1, motivation: 4, stress: 2, pain: false, energy: 4, muscleSoreness: [] },
    deterministic
  };
  const answer = (weightKg) => ({ recommendedWeightKg: weightKg, recommendedPerHandKg: null, recommendedAssistanceKg: null, targetReps: 5, targetRir: 2, targetRpe: 8, setType: "working", restSeconds: 180, restReason: "Full rest for a heavy set.", reason: "That moved easily; go up.", caution: null, confidence: "medium", shouldApplyAutomatically: false });
  const call = async (weightKg) => (await nextSetRoute(answer(weightKg)).POST({ headers: { get: () => null }, json: async () => ({ mode: "aiAssistCheap", request }) })).body;

  const inside = await call(85);
  assert.equal(inside.response.source, "ai", "85 kg after 80x5 with 5 in reserve: above the rules (80) but inside the band, so the AI answer is used");
  assert.equal(inside.response.recommendedWeightKg, 85);
  assert.equal(recorded.at(-1).outcome, "ok");
  assert.equal(recorded.at(-1).kind, "nextSet");

  const above = await call(95);
  assert.equal(above.response.source, "rules", "95 kg is above the band: the rules answer comes back");
  assert.equal(above.response.recommendedWeightKg, 80);
  assert.equal(recorded.at(-1).outcome, "rejected:load_above_band", "The refusal reason is recorded for the admin AI-quality view");
  assert.deepEqual(recorded.at(-1).usage, { inputTokens: 2000, cachedTokens: 0, outputTokens: 200 }, "Token usage is recorded with the call");

  const lower = await call(75);
  assert.equal(lower.response.source, "ai", "A lower load is always allowed");
  console.log("Next-set route tests passed: the AI may go past the rules inside the safety band, refusals are recorded.");
}

{
  // A refused AI plan is recorded with its reason (2026-11-26).
  const recorded = [];
  const coachRoute = load("src/app/api/training/coach/route.ts", {
    "next/server": { NextResponse: { json: (body, init) => ({ body, status: init?.status ?? 200 }) } },
    "@/features/training/coachModels": models,
    "@/features/training/errorLog": { reportServerError: async () => undefined, recordErrorSafely: async () => undefined },
    "@/features/training/aiStats": { readUsage: () => undefined, recordAiCallAfter: async (input) => { recorded.push(input); } },
    "@/features/training/aiCompactPlan": load("src/features/training/aiCompactPlan.ts"),
    "@/features/training/aiCoach": new Proxy(helpers, { get: (target, key) => ({
      getCoachDraftValidationIssue: () => "load_above_ceiling",
      validateCoachDraftResponse: () => null,
      presentRejectedCoachDraftResponse: () => null,
      validateCoachAdviceResponse: () => null,
      friendlyCoachDraftValidationMessage: () => "Refused."
    })[key] ?? target[key] }),
    "@/features/training/types": { AI_TIMEOUT_DEFAULT_MS: 60000, AI_TIMEOUT_MIN_MS: 1000, AI_TIMEOUT_MAX_MS: 120000 },
    "@/features/training/serverAuth": { trainingAuthConfigured: () => true, isTrainingSessionValid: () => true, getTrainingUser: async () => ({ id: "owner", owner: true, via: "accessCode" }) },
    "@/features/training/aiQuota": { consumeAiQuota: async () => ({ ok: true }), aiQuotaExceededResponse: () => ({ status: 429 }), aiJobBelongsTo: async () => true, recordAiJobOwner: async () => undefined, aiJobAttempt: async () => 1 }
  }, {
    process: { env: { OPENAI_API_KEY: "test-only-not-a-real-key" } },
    crypto: { randomUUID: () => "test-request" }, AbortController,
    console: { log() {}, warn() {}, error() {} },
    fetch: async () => ({ ok: true, status: 200, text: async () => "", json: async () => ({ output_text: "{}", status: "completed" }) })
  });
  await coachRoute.POST({ headers: { get: () => null }, json: async () => ({ mode: "aiAssistCheap", request: context }) });
  assert.equal(recorded.at(-1)?.kind, "plan");
  assert.equal(recorded.at(-1)?.outcome, "rejected:load_above_ceiling", "A refused plan is recorded with its reason");
  console.log("Coach route stats tests passed: refused plans are recorded with their reason.");
}

{
  // Admin AI cost (2026-11-26): measured cost where it exists, estimates only for requests without a measurement,
  // and estimates calibrated by measured averages once there are 20+ calls.
  const admin = load("src/features/training/adminConsole.ts", {
    "./authAdapter": { listSparkAccounts: async () => [] },
    "./serverSyncStore": { OWNER_STORE_KEY: "primary-user", readTrainingSyncRecord: async () => null },
    "./aiQuota": {}, "./coachCalibration": {}, "./seed": { exercises: [] },
    "./adminStats": { dayKey: (date) => date.toISOString().slice(0, 10), lastDays: () => [], readAccountSeen: async () => null, readAiDayLog: async () => ({ total: 0, byModel: {}, byRoute: {}, byUser: {} }) }
  });
  const aiStats = load("src/features/training/aiStats.ts");
  const luna = models.COACH_MODELS.find((model) => model.mode === "aiAssistCheap");
  const log = (total) => ({ total, byModel: { aiAssistCheap: total }, byRoute: { coach: total }, byUser: {} });
  const record = (calls, costUsd) => ({ day: "2026-11-26", userId: "u", calls: { [`plan|${luna.id}`]: { calls, outcomes: { ok: calls }, latencies: [], inputTokens: 0, cachedTokens: 0, outputTokens: 0, costUsd } }, reactions: {} });

  const allMeasured = admin.costOf([{ day: "2026-11-26", log: log(4) }], new Map([["2026-11-26", [record(4, 0.02)]]]), new Map());
  assert.ok(Math.abs(allMeasured.measured - 0.02) < 1e-9 && allMeasured.low === allMeasured.high && allMeasured.estimatedRequests === 0, "Fully measured days show the measured cost, no range");

  const noStats = admin.costOf([{ day: "2026-11-20", log: log(10) }], new Map(), new Map());
  assert.equal(noStats.measured, 0);
  assert.equal(noStats.estimatedRequests, 10);
  assert.ok(noStats.low > 0 && noStats.high > noStats.low, "Days before tracking are estimated as a range");
  const uncached = (18000 * luna.inputUsdPerMillion + 1500 * luna.outputUsdPerMillion) / 1e6 * 10;
  assert.ok(noStats.low < uncached, "The estimate uses cached-input pricing for the cached share");

  const averages = aiStats.measuredAverages([record(25, 0.25)]);
  assert.ok(Math.abs(averages.get(`plan|${luna.id}`) - 0.01) < 1e-12, "Average cost per call once 20+ calls are measured");
  assert.equal(aiStats.measuredAverages([record(5, 0.05)]).size, 0, "Too few calls: no calibration yet");
  const calibrated = admin.costOf([{ day: "2026-11-20", log: log(10) }], new Map(), averages);
  assert.ok(Math.abs(calibrated.low - 0.1) < 1e-9 && Math.abs(calibrated.high - 0.1) < 1e-9, "Estimates follow the measured average");

  const partly = admin.costOf([{ day: "2026-11-26", log: log(6) }], new Map([["2026-11-26", [record(4, 0.04)]]]), averages);
  assert.equal(partly.estimatedRequests, 2, "Only requests beyond the measured calls are estimated");
  assert.ok(Math.abs(partly.high - (0.04 + 0.02)) < 1e-9);
  console.log("Admin cost tests passed: measured first, calibrated estimates for the rest.");
}

{
  // Compact plan format (2026-12-03): the AI decides, the rules dose; repairs are shown, a hard issue gets exactly one
  // re-run with feedback, a second failure keeps the review rules, background re-runs report "retrying", and HTTP
  // errors are recorded. Real aiCoach validators and compact assembly; OpenAI is stubbed.
  const realCoach = load("src/features/training/aiCoach.ts");
  const compactModule = load("src/features/training/aiCompactPlan.ts");
  const seed = load("src/features/training/seed.ts");
  const catalog = seed.exercises.filter((e) => !e.legacyOnly).map((e) => ({ id: e.id, name: e.name, category: e.category, movementPattern: e.movementPattern, primaryMuscles: e.primaryMuscles, secondaryMuscles: e.secondaryMuscles, equipment: e.equipment, riskLevel: e.riskLevel, mainLift: e.mainLift, goals: e.goals, suggestedRepRange: e.suggestedRepRange, suggestedRestSeconds: e.suggestedRestSeconds, suitableForDropsets: e.suitableForDropsets, suitableForSupersets: e.suitableForSupersets, doseUnit: e.doseUnit, gentleWhenIll: e.gentleWhenIll }));
  const bench = "bench-press";
  const row = seed.exercises.find((e) => !e.mainLift && !e.legacyOnly && e.movementPattern === "horizontalPull").id;
  const entry = (exerciseId, focus, rir, sets, reps) => ({ id: `e-${exerciseId}-${focus}`, exerciseId, plannedSets: sets, targetRepRange: reps, sets: [], targetRir: rir, targetRpe: Math.min(9, 10 - rir), intensityZone: rir <= 1 ? "heavy" : "moderate", trainingFocus: focus, whyIncluded: "Coverage.", restReason: "Rest." });
  const deterministicDraft = { id: "det", date: new Date().toISOString(), title: "Upper", sessionType: "upper strength", blockId: "strength", completed: false, timeBudgetMin: 60, durationMin: 40, exercises: [entry(bench, "strength", 2, 3, [4, 6]), entry(row, "hypertrophy", 2, 3, [8, 12])] };
  const candidates = (benchStrengthRir = 2) => [
    { exerciseId: bench, rulesFocus: "strength", doses: { strength: entry(bench, "strength", benchStrengthRir, 3, [4, 6]), hypertrophy: entry(bench, "hypertrophy", 2, 3, [8, 12]) }, anchorSets: { strength: 3 }, canAddSet: true },
    { exerciseId: row, rulesFocus: "hypertrophy", doses: { hypertrophy: entry(row, "hypertrophy", 2, 3, [8, 12]), endurance: entry(row, "endurance", 3, 2, [12, 20]) }, canAddSet: false }
  ];
  const request = (benchStrengthRir) => ({
    profile: { ...seed.demoProfile, injuryNotes: seed.demoProfile.injuryNotes ?? "", primaryGoals: ["strength"] }, readiness: { date: new Date().toISOString(), pain: false, effortIntent: 3, sleep: 4, energy: 4, stress: 2, soreness: 2, motivation: 4 }, recentWorkouts: [],
    recentCardio: [], recentRecovery: [], recentMetrics: [], availableExerciseCatalog: catalog, localDecision: {}, deterministicDraft, planFormat: "compact", compactCandidates: candidates(benchStrengthRir)
  });
  const selection = (picks) => JSON.stringify({ title: "Push and pull", sessionType: "upper strength", note: "Solid upper day.", explanation: ["Bench leads."], warnings: [], exercises: picks.map(([exerciseId, focus, setsDelta]) => ({ exerciseId, focus, setsDelta, why: "Fits today." })) });

  // vet: false skips the up-front vetting, to stand in for a problem it can't foresee (a combination of choices).
  async function compactRoute({ mode = "aiAssistCheap", replies, benchStrengthRir = 2, jobId, attempt = 1, vet = true, requestPatch = {} }) {
    const calls = [];
    const recorded = [];
    const owners = [];
    const route = load("src/app/api/training/coach/route.ts", {
      "next/server": { NextResponse: { json: (body, init) => ({ body, status: init?.status ?? 200 }) } },
      "@/features/training/coachModels": models,
      "@/features/training/errorLog": { reportServerError: async () => undefined },
      "@/features/training/aiStats": { readUsage: (payload) => payload?.usage, recordAiCallAfter: async (input) => { recorded.push(input); } },
      "@/features/training/aiCoach": realCoach,
      "@/features/training/aiCompactPlan": vet ? compactModule : { ...compactModule, vetCompactCandidates: (candidates) => ({ candidates, softened: 0, removed: 0 }) },
      "@/features/training/types": { AI_TIMEOUT_DEFAULT_MS: 60000, AI_TIMEOUT_MIN_MS: 1000, AI_TIMEOUT_MAX_MS: 120000 },
      "@/features/training/serverAuth": { trainingAuthConfigured: () => true, getTrainingUser: async () => ({ id: "owner-account", owner: true, via: "accessCode" }) },
      "@/features/training/aiQuota": { consumeAiQuota: async () => ({ ok: true }), aiQuotaExceededResponse: () => ({ status: 429 }), aiJobBelongsTo: async () => true, recordAiJobOwner: async (id, userId, meta) => { owners.push({ id, meta }); }, aiJobAttempt: async () => attempt }
    }, {
      process: { env: { OPENAI_API_KEY: "test-only-not-a-real-key" } },
      crypto: { randomUUID: () => "test-request" }, AbortController,
      console: { log() {}, warn() {}, error() {} },
      fetch: async (url, options) => {
        calls.push({ url, method: options.method, body: options.body ? JSON.parse(options.body) : undefined });
        const reply = replies.shift();
        assert.ok(reply, "Unexpected provider request");
        if (reply.httpStatus) return { ok: false, status: reply.httpStatus, text: async () => "stub error", json: async () => ({}) };
        return { ok: true, status: 200, text: async () => "", json: async () => reply };
      }
    });
    const result = await route.POST({ headers: { get: (name) => name === "x-training-ai-poll" && jobId ? "1" : null }, json: async () => ({ mode, request: { ...request(benchStrengthRir), ...requestPatch }, ...(jobId ? { jobId } : {}) }) });
    return { ...result, calls, recorded, owners };
  }
  const done = (text) => ({ status: "completed", output_text: text, usage: { inputTokens: 1000, cachedTokens: 600, outputTokens: 120 } });

  // A clean first answer: no re-run, rules' doses, compact request shape, hashed cache key.
  const ok = await compactRoute({ replies: [done(selection([[bench, "strength", 0], [row, "hypertrophy", 0]]))] });
  assert.equal(ok.calls.length, 1);
  assert.equal(ok.calls[0].body.max_output_tokens, 1500);
  assert.equal(ok.calls[0].body.input[0].content, compactModule.COMPACT_PLAN_SYSTEM_PROMPT, "The static rules sit in the system prompt");
  assert.deepEqual(ok.calls[0].body.text.format.schema.properties.exercises.items.properties.exerciseId.enum, [bench, row], "Exercise ids can only be today's candidates");
  assert.match(ok.calls[0].body.prompt_cache_key, /^plan-[0-9a-f]{16}$/);
  assert.ok(!ok.calls[0].body.prompt_cache_key.includes("owner"), "The cache key is a hash, never the account id");
  assert.ok(!JSON.stringify(ok.calls[0].body.input[1]).includes("plannedSets"), "The model never sees doses");
  assert.equal(ok.body.response.source, "ai", JSON.stringify({ debug: ok.body.debug, recorded: ok.recorded.map((item) => item.outcome) }));
  // JSON compare: the route runs in its own context, so its arrays have another prototype.
  assert.equal(JSON.stringify(ok.body.response.workoutDraft.exercises.map((item) => [item.exerciseId, item.plannedSets, item.targetRir])), JSON.stringify([[bench, 3, 2], [row, 3, 2]]), "The rules' doses are used");
  assert.equal(JSON.stringify(ok.body.response.repairs), "[]");
  assert.equal(ok.recorded.at(-1).outcome, "ok");

  // Fixable problems are repaired and shown, not rejected: a repeat, a focus not allowed today, an extra set on a kept-light exercise.
  const repaired = await compactRoute({ replies: [done(selection([[bench, "strength", 0], [bench, "hypertrophy", 0], [row, "strength", 1]]))] });
  assert.equal(repaired.calls.length, 1, "Repairs need no re-run");
  assert.equal(repaired.body.response.workoutDraft.exercises.length, 2);
  assert.equal(repaired.body.response.workoutDraft.exercises[1].trainingFocus, "hypertrophy", "A focus today forbids falls back to the coach's");
  assert.equal(repaired.body.response.workoutDraft.exercises[1].plannedSets, 3, "No extra set on an exercise kept light");
  assert.ok(repaired.body.response.repairs.length >= 3, "Every repair is listed for the user");
  assert.equal(repaired.recorded.at(-1).outcome, "repaired");

  // A hard issue (a dose below the reserve floor) gets exactly one re-run, told what failed; the corrected plan passes.
  // Vetting first: an unsafe dose (below the reserve floor) is softened before the model ever sees it, so it passes.
  const vettedRun = await compactRoute({ benchStrengthRir: 0, replies: [done(selection([[bench, "strength", 0], [row, "hypertrophy", 0]]))] });
  assert.equal(vettedRun.calls.length, 1, "No re-run needed when the vetting already made the choice safe");
  assert.ok(vettedRun.body.response.workoutDraft.exercises[0].targetRir >= 1, "The softened dose is used");
  assert.equal(vettedRun.recorded.at(-1).outcome, "ok");

  const retried = await compactRoute({ vet: false, benchStrengthRir: 0, replies: [done(selection([[bench, "strength", 0], [row, "hypertrophy", 0]])), done(selection([[bench, "hypertrophy", 0], [row, "hypertrophy", 0]]))] });
  assert.equal(retried.calls.length, 2, "Exactly one re-run");
  const feedback = retried.calls[1].body.input.at(-1);
  assert.equal(feedback.role, "user");
  assert.match(feedback.content, /failed the coach's safety checks/);
  assert.match(feedback.content, new RegExp(bench));
  assert.deepEqual(retried.calls[1].body.input.slice(0, 2), retried.calls[0].body.input.slice(0, 2), "The re-run keeps the cached prefix");
  assert.equal(retried.body.response.retried, true);
  assert.equal(retried.body.response.workoutDraft.exercises[0].trainingFocus, "hypertrophy");
  assert.deepEqual(retried.recorded.map((item) => item.outcome.split(":")[0]), ["retry", "retried_ok"]);

  // A second failure doesn't re-run again: the review rules decide (hard issues stay review-only or fall back).
  const twice = await compactRoute({ vet: false, benchStrengthRir: 0, replies: [done(selection([[bench, "strength", 0]])), done(selection([[bench, "strength", 0]]))] });
  assert.equal(twice.calls.length, 2, "Never a second re-run");
  assert.ok(!twice.body.response.workoutDraft || twice.body.response.previewOnly || twice.body.response.source === "rules", "A hard issue is never usable");
  assert.match(twice.recorded.at(-1).outcome, /^retried_(review|rejected):/);

  // Background models: the re-run is a new job reported as "retrying", recorded as attempt 2; attempt 2 never re-runs.
  const polled = await compactRoute({ vet: false, mode: "aiAssistSol", benchStrengthRir: 0, jobId: "job-1", replies: [done(selection([[bench, "strength", 0]])), { id: "job-2", status: "queued" }] });
  assert.equal(polled.status, 202);
  assert.equal(polled.body.job.status, "retrying");
  assert.equal(JSON.stringify(polled.owners), JSON.stringify([{ id: "job-2", meta: { attempt: 2 } }]));
  const lastTry = await compactRoute({ vet: false, mode: "aiAssistSol", benchStrengthRir: 0, jobId: "job-2", attempt: 2, replies: [done(selection([[bench, "strength", 0]]))] });
  assert.equal(lastTry.calls.length, 1, "Attempt 2 never re-runs");
  assert.match(lastTry.recorded.at(-1).outcome, /^retried_/);

  // An AMRAP finisher the coach offers (2026-12-03): the AI decides whether to add it; stations and load stay the rules'.
  const offer = { title: "Upper-body kettlebell complex", durationMin: 12, region: "upper", source: "last", reason: "Same as last time.", items: [{ exerciseId: "kettlebell-upright-row", reps: 6, weightKg: 16 }, { exerciseId: "kettlebell-halo", reps: 6, weightKg: 16 }, { exerciseId: "not-an-exercise", reps: 6 }] };
  const withAmrap = (flag) => JSON.stringify({ ...JSON.parse(selection([[bench, "strength", 0], [row, "hypertrophy", 0]])), amrapFinisher: flag });
  const added = await compactRoute({ requestPatch: { amrapOffer: offer }, replies: [done(withAmrap(true))] });
  assert.ok(added.calls[0].body.text.format.schema.required.includes("amrapFinisher"), "The schema asks for the AMRAP choice when one is offered");
  assert.match(added.calls[0].body.input[1].content, /amrapFinisherOption/);
  const finisher = added.body.response.workoutDraft.finisher;
  assert.equal(finisher?.title, "Upper-body kettlebell complex", "Chosen: the offered AMRAP follows the lifts");
  assert.deepEqual(finisher.items.map((item) => item.exerciseId), ["kettlebell-upright-row", "kettlebell-halo"], "Unknown stations are dropped");
  const skipped = await compactRoute({ requestPatch: { amrapOffer: offer }, replies: [done(withAmrap(false))] });
  assert.equal(skipped.body.response.workoutDraft.finisher, undefined, "Not chosen: a plain lifting session");
  const picked = await compactRoute({ requestPatch: { amrapOffer: offer, readiness: { ...request(2).readiness, sessionKinds: ["lift"] } }, replies: [done(selection([[bench, "strength", 0], [row, "hypertrophy", 0]]))] });
  assert.ok(!picked.calls[0].body.text.format.schema.required.includes("amrapFinisher"), "When the user picked the session types, no AMRAP offer");

  // Failures before an answer are recorded (2026-12-03: they never were).
  const failed = await compactRoute({ replies: [{ httpStatus: 500 }] });
  assert.equal(failed.recorded.at(-1).outcome, "http_error");
  console.log("Compact plan route tests passed: rules' doses, visible repairs, one re-run with feedback, background retry, failures recorded (stubbed only).");
}

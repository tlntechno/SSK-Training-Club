#!/usr/bin/env node
/**
 * AI plan benchmark (2026-12-03). Runs the REAL coach route against OpenAI: never part of npm test or E2E, and it
 * spends money (about $3 for the default matrix). Refuses to run without --real.
 *
 *   node scripts/coach-benchmark.mjs --real [--runs 2] [--out <dir>] [--only full:sol-low,compact:luna-low]
 *
 * Eight scenarios are built from the demo data with the same modules the app uses; each runs through the route with
 * both plan formats and three model settings. Results: a JSON file, a markdown summary per configuration (latency,
 * cost, first-try pass, repaired, re-run, final rejected) and blind.html, the plans side by side without model names.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { runInNewContext } from "node:vm";
import ts from "typescript";

const args = process.argv.slice(2);
const flag = (name) => { const index = args.indexOf(name); return index >= 0 ? args[index + 1] : undefined; };
// --dry builds every scenario and runs the route against a stubbed OpenAI (free), to check the plumbing.
const dry = args.includes("--dry");
if (!args.includes("--real") && !dry) {
  console.error("This benchmark makes real, paid OpenAI calls. Run it with --real when that's approved (or --dry to test the plumbing for free).");
  process.exit(1);
}
const root = fileURLToPath(new URL("..", import.meta.url));
const runs = Number(flag("--runs") ?? 2);
const outDir = resolve(flag("--out") ?? join(root, ".coach-benchmark"));
const only = flag("--only")?.split(",");
const env = Object.fromEntries(readFileSync(join(root, ".env.local"), "utf8").split("\n").map((line) => line.match(/^([A-Z0-9_]+)=(.*)$/)).filter(Boolean).map((match) => [match[1], match[2].replace(/^["']|["']$/g, "")]));
if (!env.OPENAI_API_KEY && !dry) { console.error("OPENAI_API_KEY missing in .env.local"); process.exit(1); }
// A dry "model" that answers the compact format with the coach's own plan (rules' focus, no nudges), so a dry run also
// shows whether a sensible choice passes validation in each scenario.
const dryFetch = async (url, options) => {
  const body = options?.body ? JSON.parse(options.body) : {};
  let output = "{}";
  if (body.text?.format?.name === "compact_training_plan") {
    const prompt = JSON.parse(body.input[1].content);
    output = JSON.stringify({ ...(body.text.format.schema.required.includes("amrapFinisher") ? { amrapFinisher: true } : {}), title: "Dry plan", sessionType: prompt.coachPlan?.sessionType ?? "full body", note: "", explanation: [], warnings: [], exercises: ((prompt.coachPlan?.exercises ?? []).filter((item) => prompt.candidates.some((candidate) => candidate.id === item.id)).length ? prompt.coachPlan.exercises.filter((item) => prompt.candidates.some((candidate) => candidate.id === item.id)) : prompt.candidates.slice(0, 3).map((candidate) => ({ id: candidate.id, focus: candidate.coachFocus }))).map((item) => ({ exerciseId: item.id, focus: item.focus, setsDelta: 0, why: "Coach's pick." })) });
  }
  return { ok: true, status: 200, text: async () => "", json: async () => ({ status: "completed", output_text: output, model: "dry" }) };
};

// ---------- module loader (TypeScript transpiled on the fly, like the model tests) ----------
const nodeRequire = createRequire(import.meta.url);
const cache = new Map();
function load(path, overrides = {}, globals = {}) {
  const filename = resolve(root, path);
  const plain = !Object.keys(overrides).length && !Object.keys(globals).length;
  if (plain && cache.has(filename)) return cache.get(filename);
  const testModule = { exports: {} };
  if (plain) cache.set(filename, testModule.exports);
  const code = ts.transpileModule(readFileSync(filename, "utf8"), { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS } }).outputText;
  runInNewContext(code, {
    module: testModule, exports: testModule.exports,
    require: (id) => {
      if (id in overrides) return overrides[id];
      if (id.startsWith("@/")) return load(`src/${id.slice(2)}.ts`);
      if (id.startsWith(".")) return load(resolve(dirname(filename), `${id}.ts`));
      return nodeRequire(id);
    }, console, Date, setTimeout, clearTimeout, URL, ...globals
  }, { filename });
  if (plain) cache.set(filename, testModule.exports);
  return testModule.exports;
}

const T = (name) => load(`src/features/training/${name}.ts`);
const seed = T("seed");
const adaptive = T("adaptiveCoach");
const planner = T("planner");
const scoring = T("scoring");
const contextModule = T("trainingContext");
const cardio = T("cardio");
const ledger = T("trainingLedger");

// ---------- scenarios ----------
const NOW = new Date();
const checkIn = (changes = {}) => ({ id: `bench-${Math.random().toString(36).slice(2)}`, date: NOW.toISOString(), sleepQuality: 4, soreness: 2, motivation: 4, stress: 2, energy: 4, pain: false, timeAvailableMin: 60, effortIntent: 3, ...changes });
const SCENARIOS = [
  { id: "recovered-strength", label: "Fully recovered, strength cycle", block: "strength", readiness: checkIn() },
  { id: "low-readiness", label: "Low readiness (poor sleep, sore, stressed)", block: "strength", readiness: checkIn({ sleepQuality: 1, energy: 2, soreness: 4, stress: 4, motivation: 2 }) },
  { id: "second-session", label: "Second session the same day", block: "strength", readiness: checkIn(), sameDay: true },
  { id: "shoulder-pain", label: "Shoulder pain", block: "strength", readiness: checkIn({ pain: true, painAreas: ["frontDelts", "sideDelts"] }) },
  { id: "deload", label: "Deload week", block: "deload", readiness: checkIn() },
  { id: "short-30", label: "Only 30 minutes", block: "cutRecomp", readiness: checkIn({ timeAvailableMin: 30 }) },
  { id: "new-user", label: "New user, no history", block: "strength", readiness: checkIn(), newUser: true },
  { id: "heavy-intent", label: "Asks for a max session", block: "strength", readiness: checkIn({ effortIntent: 5 }) },
  { id: "second-session-max", label: "Second session, asks for max", block: "strength", readiness: checkIn({ effortIntent: 5 }), sameDay: true },
  { id: "low-max", label: "Low check-in, asks for max", block: "strength", readiness: checkIn({ sleepQuality: 2, energy: 2, stress: 4, effortIntent: 5 }) },
  // Session types picked on the check-in (2026-12-03).
  { id: "lift-amrap-after-legs", label: "Picks lift + AMRAP, legs trained yesterday", block: "strength", readiness: checkIn({ timeAvailableMin: 75, sessionKinds: ["lift", "amrap"] }), amrapHistory: true, legsYesterday: true },
  { id: "amrap-only", label: "Picks AMRAP only", block: "strength", readiness: checkIn({ sessionKinds: ["amrap"] }), amrapHistory: true },
  { id: "coach-decides-legs", label: "Coach decides, hard, 75 min, legs trained yesterday", block: "strength", readiness: checkIn({ timeAvailableMin: 75, effortIntent: 4 }), amrapHistory: true, legsYesterday: true }
];

function buildScenarioRequest(scenario) {
  const data = seed.createDemoData(NOW);
  if (scenario.newUser) { data.workouts = []; data.cardio = []; }
  if (scenario.sameDay) {
    const earlier = data.workouts.find((workout) => workout.completed);
    data.workouts = [{ ...earlier, id: "bench-earlier-today", date: new Date(NOW.getTime() - 3 * 3600_000).toISOString(), exercises: earlier.exercises.map((entry) => ({ ...entry, sets: entry.sets.map((set) => ({ ...set, completedAt: new Date(NOW.getTime() - 3 * 3600_000).toISOString() })) })) }, ...data.workouts];
  }
  if (scenario.amrapHistory) {
    const at = new Date(NOW.getTime() - 5 * 86_400_000).toISOString();
    const ids = ["kettlebell-pullover-triceps-extension", "kettlebell-curl-press-out", "kettlebell-crush-curl-to-press", "kettlebell-upright-row", "kettlebell-halo"];
    data.workouts = [{ id: "amrap-last", date: at, completedAt: at, completed: true, title: "Upper-body kettlebell complex", sessionType: "full body", blockId: scenario.block, format: { kind: "amrap", durationMin: 15, result: { rounds: 6, extraReps: 0, difficulty: 2 } }, exercises: ids.map((exerciseId, index) => ({ id: `amrap-${index}`, exerciseId, plannedSets: 1, targetRepRange: [6, 6], recommendedWeightKg: 12, sets: [{ id: `amrap-set-${index}`, type: "working", reps: 36, weightKg: 12, completedAt: at }] })) }, ...data.workouts];
  }
  if (scenario.legsYesterday) {
    const at = new Date(NOW.getTime() - 26 * 3600_000).toISOString();
    const legs = [["back-squat", 120, 5], ["romanian-deadlift", 100, 8], ["leg-press", 180, 10]];
    data.workouts = [{ id: "legs-yesterday", date: at, completedAt: at, completed: true, title: "Lower strength", sessionType: "lower strength", blockId: scenario.block, exercises: legs.map(([exerciseId, weightKg, reps], index) => ({ id: `legs-${index}`, exerciseId, plannedSets: 4, targetRepRange: [reps, reps], sets: Array.from({ length: 4 }, (_, set) => ({ id: `legs-${index}-${set}`, type: "working", reps, weightKg, rir: 1, completedAt: at })) })) }, ...data.workouts];
  }
  data.readiness = [scenario.readiness, ...data.readiness.filter((item) => item.date.slice(0, 10) !== NOW.toISOString().slice(0, 10))];
  const blockId = scenario.block;
  const readiness = adaptive.getTodaysReadiness(data.readiness, NOW, data.profile.preferredSessionMin);
  const allCardio = cardio.collectCardioSessions(data.cardio, data.workouts, seed.exercises);
  const muscleScores = scoring.scoreMuscleStimulus(data.workouts, seed.exercises, NOW, blockId);
  const recentMuscleRecovery = scoring.buildRecentMuscleRecovery(data.workouts, readiness, seed.exercises, NOW);
  const trainingContext = contextModule.buildTrainingContext({ profile: data.profile, activeBlockId: blockId, workouts: data.workouts, cardio: allCardio, recovery: data.recovery, metrics: data.metrics, readiness, muscleScores, now: NOW });
  const plan = planner.buildWeeklyPlan(data.profile, blockId, NOW, trainingContext);
  const decision = adaptive.buildAdaptiveCoachDecision({ profile: data.profile, activeBlockId: blockId, plan, workouts: data.workouts, cardio: allCardio, recovery: data.recovery, metrics: data.metrics, readiness, muscleScores, recentMuscleRecovery, trainingContext, now: NOW });
  const option = decision.options.find((item) => item.id === decision.recommendedOptionId) ?? decision.options[0];
  const input = { profile: data.profile, blockId, option, readiness, readinessScore: decision.readiness, workouts: data.workouts, cardio: allCardio, recovery: data.recovery, metrics: data.metrics, muscleScores, recentMuscleRecovery, trainingContext, now: NOW };
  const deterministicDraft = { ...planner.buildPersonalizedWorkoutDraft(input), date: NOW.toISOString() };
  const block = seed.getBlock(blockId);
  const today = NOW.toISOString().slice(0, 10);
  const sameDaySessions = data.workouts.filter((workout) => workout.completed && workout.date.slice(0, 10) === today);
  const catalog = seed.exercises.filter((exercise) => !exercise.legacyOnly && data.profile.exercisePreferences?.[exercise.id] !== "avoid").map((exercise) => ({
    id: exercise.id, name: exercise.name, category: exercise.category, movementPattern: exercise.movementPattern, primaryMuscles: exercise.primaryMuscles, secondaryMuscles: exercise.secondaryMuscles,
    equipment: exercise.equipment, riskLevel: exercise.riskLevel, mainLift: exercise.mainLift, goals: exercise.goals, suggestedRepRange: exercise.suggestedRepRange, suggestedRestSeconds: exercise.suggestedRestSeconds,
    suitableForDropsets: exercise.suitableForDropsets, suitableForSupersets: exercise.suitableForSupersets, cardioType: cardio.inferCardioType(exercise), doseUnit: exercise.doseUnit, gentleWhenIll: exercise.gentleWhenIll
  }));
  const request = {
    staticUserContext: { personalApp: true, sex: "male", ageBand: "early 30s", heightCm: data.profile.heightCm || 198, weightKg: data.profile.weightKg || 112, bodyFatEstimate: "20-30%", goals: data.profile.primaryGoals, preferences: ["lifting", "running", "crosstrainer", "sauna"], guidanceStyle: ["personal PT tone", "short", "practical"] },
    profile: data.profile,
    coachingNotes: [],
    trainingPhilosophy: ["Preserve strength and muscle during the cut.", "Avoid excessive fatigue.", "Pain means adjust or stop, not push through."],
    currentCycle: { id: block.id, name: block.name, summary: block.summary, guidance: block.guidance, sequence: [] },
    readiness,
    todayState: { date: NOW.toISOString(), sessionSlot: "evening", timeAvailableMin: readiness.timeAvailableMin, readinessScore: decision.readiness.value, pain: readiness.pain, note: readiness.note, completedSessionsToday: sameDaySessions.length },
    sameDaySessions,
    recentSummary: { workouts14Days: data.workouts.length, completedToday: sameDaySessions.length, cardio14Days: allCardio.length, recovery10Days: data.recovery.length, hardSetsByMuscle: {}, qualitySetsByMuscle: {}, targetRangeByMuscle: {}, hardSetsByMovement: {}, underTargetMuscles: decision.heatmapTargets, protectedMuscles: Array.from(new Set([...decision.fatigueMuscles, ...recentMuscleRecovery.protectedMuscles])), recentMuscleRecovery, muscleSoreness: readiness.muscleSoreness, hardCardioCount: 0, trainingContext },
    recentWorkouts: data.workouts.slice(0, 14),
    loadAnchors: [],
    trainingLedger: ledger.buildTrainingLedger(data.workouts, data.readiness, [], NOW),
    recentCardio: allCardio.slice(0, 14),
    recentRecovery: data.recovery.slice(0, 10),
    recentMetrics: data.metrics.slice(-8),
    availableExerciseCatalog: catalog,
    localDecision: decision,
    deterministicDraft,
    userRequest: sameDaySessions.length ? "I want a useful second session today. Avoid repeating exercises and muscles already hit." : "Generate today's plan."
  };
  const amrapOffer = planner.amrapFinisherOffer(input, deterministicDraft);
  return { request: amrapOffer ? { ...request, amrapOffer } : request, input, deterministicDraft };
}

// ---------- the route, with real OpenAI and stubbed account plumbing ----------
const jobs = new Map();
function routeFor(effort, recorded) {
  return load("src/app/api/training/coach/route.ts", {
    "next/server": { NextResponse: { json: (body, init) => ({ body, status: init?.status ?? 200 }) } },
    "@/features/training/errorLog": { reportServerError: async () => undefined },
    "@/features/training/aiStats": { readUsage: T("aiStats").readUsage, recordAiCallAfter: async (item) => { recorded.push(item); } },
    "@/features/training/serverAuth": { trainingAuthConfigured: () => true, getTrainingUser: async () => ({ id: "benchmark-user", owner: true, via: "accessCode" }), authNotConfiguredResponse: () => ({}), unauthorizedTrainingResponse: () => ({}) },
    "@/features/training/aiQuota": {
      consumeAiQuota: async () => ({ ok: true }), aiQuotaExceededResponse: () => ({ status: 429 }), aiJobBelongsTo: async () => true,
      recordAiJobOwner: async (id, userId, meta) => { jobs.set(id, meta ?? {}); }, aiJobAttempt: async (id) => (jobs.get(id)?.attempt === 2 ? 2 : 1)
    }
  }, {
    process: { env: { OPENAI_API_KEY: dry ? "dry-run" : env.OPENAI_API_KEY, COACH_PLAN_EFFORT: effort } },
    crypto: globalThis.crypto, AbortController, fetch: dry ? dryFetch : globalThis.fetch,
    console: { log() {}, warn() {}, error: (...items) => console.error("[route]", ...items) }
  });
}

async function runRoute(route, mode, request) {
  const startedAt = Date.now();
  let jobId;
  for (;;) {
    const result = await route.POST({ headers: { get: (name) => (name === "x-training-ai-poll" && jobId ? "1" : name === "content-length" ? "0" : null) }, json: async () => ({ mode, timeoutMs: 120000, request, ...(jobId ? { jobId } : {}) }) });
    if (result.status !== 202 || !result.body?.job?.id) return { ...result, wallMs: Date.now() - startedAt };
    jobId = result.body.job.id;
    await new Promise((done) => setTimeout(done, 1500));
  }
}

const CONFIGS = [
  { id: "sol-low", label: "Sol · low", mode: "aiAssistSol", effort: "low" },
  { id: "luna-low", label: "Luna · low", mode: "aiAssistCheap", effort: "low" },
  { id: "luna-medium", label: "Luna · medium", mode: "aiAssistCheap", effort: "medium" }
];
const FORMATS = ["full", "compact"];

// --explain (free): what the rules decide per scenario (plan day, readiness, option, pain flags, candidates).
if (args.includes("--explain")) {
  for (const scenario of SCENARIOS) {
    const { request, input, deterministicDraft } = buildScenarioRequest(scenario);
    const decision = request.localDecision;
    const pain = request.recentSummary.trainingContext.pain;
    const candidates = planner.buildCompactCandidates(input, deterministicDraft);
    const vetted = T("aiCompactPlan").vetCompactCandidates(candidates, { deterministicDraft, catalog: request.availableExerciseCatalog, loadContext: request, recovery: request.recentSummary.recentMuscleRecovery, trainingContext: request.recentSummary.trainingContext });
    console.log(`\n${scenario.id}: readiness ${decision.readiness.value} (${decision.readiness.band}) · plan day ${decision.plannedDay?.type ?? decision.todayPlan?.type ?? "?"} · recommended ${decision.recommendedOptionId}`);
    console.log(`  options: ${decision.options.map((option) => `${option.id}=${option.title} [${option.sessionType}]`).join(" | ")}`);
    console.log(`  pain: global ${pain.globalPain} localized ${pain.localizedPain} protected ${pain.protectedMuscles?.join(",")} avoidPatterns ${pain.avoidPatterns?.join(",")}`);
    console.log(`  coach plan: ${deterministicDraft.title} [${deterministicDraft.sessionType}] ${deterministicDraft.exercises.map((entry) => `${entry.exerciseId}:${entry.trainingFocus}`).join(", ")}`);
    for (const id of ["walk", "crosstrainer-easy", "face-pull", "band-external-rotation"]) {
      const candidate = candidates.find((item) => item.exerciseId === id);
      if (!candidate) { console.log(`  ${id}: not a candidate`); continue; }
      const dose = candidate.doses[candidate.rulesFocus];
      const issues = T("aiCoach").collectWorkoutDraftIssues({ ...deterministicDraft, exercises: [dose] }, deterministicDraft, request.availableExerciseCatalog, request.recentSummary.recentMuscleRecovery, request.recentSummary.trainingContext, request);
      console.log(`  ${id}: ${candidate.rulesFocus} ${issues.map((issue) => issue.issue).join(",") || "passes"}`);
      if (issues.length) console.log("   ", JSON.stringify({ sets: dose.plannedSets, reps: dose.targetRepRange, rir: dose.targetRir, rpe: dose.targetRpe, zone: dose.intensityZone, kg: dose.recommendedWeightKg, cardio: dose.cardioTarget, local: deterministicDraft.exercises.find((entry) => entry.exerciseId === id) ? "in local" : "new" }));
    }
    console.log(`  candidates ${candidates.length} → vetted ${vetted.candidates.length}: ${vetted.candidates.slice(0, 60).map((candidate) => candidate.exerciseId).join(", ")}`);
  }
  process.exit(0);
}

// --diff (free): the coach's own plan vs. the compact candidates' doses for the same exercises and focus. Any
// difference means a compact plan that copies the coach could still fail validation.
if (args.includes("--diff")) {
  for (const scenario of SCENARIOS) {
    const { input, deterministicDraft } = buildScenarioRequest(scenario);
    const candidates = planner.buildCompactCandidates(input, deterministicDraft);
    const diffs = [];
    deterministicDraft.exercises.forEach((entry, index) => {
      const candidate = candidates.find((item) => item.exerciseId === entry.exerciseId);
      const dose = candidate?.doses[entry.trainingFocus];
      if (!dose) { diffs.push(`${entry.exerciseId}: no ${entry.trainingFocus} dose (${candidate ? Object.keys(candidate.doses).join("/") : "not a candidate"})`); return; }
      const sets = index === 0 && candidate.anchorSets?.[entry.trainingFocus] ? candidate.anchorSets[entry.trainingFocus] : dose.plannedSets;
      for (const [field, draftValue, doseValue] of [["sets", entry.plannedSets, sets], ["reps", JSON.stringify(entry.targetRepRange), JSON.stringify(dose.targetRepRange)], ["rir", entry.targetRir, dose.targetRir], ["rpe", entry.targetRpe, dose.targetRpe], ["zone", entry.intensityZone, dose.intensityZone], ["kg", entry.recommendedWeightKg, dose.recommendedWeightKg], ["assist", entry.recommendedAssistanceKg, dose.recommendedAssistanceKg], ["reduced", Boolean(entry.whyReduced), Boolean(dose.whyReduced)]]) {
        if (draftValue !== doseValue) diffs.push(`${entry.exerciseId}#${index} ${field}: plan ${draftValue} vs dose ${doseValue}`);
      }
    });
    const { request } = buildScenarioRequest(scenario);
    const own = T("aiCoach").collectWorkoutDraftIssues(deterministicDraft, deterministicDraft, request.availableExerciseCatalog, request.recentSummary.recentMuscleRecovery, request.recentSummary.trainingContext, request);
    console.log(`${scenario.id}: ${deterministicDraft.exercises.length} exercises, ${diffs.length ? diffs.join(" | ") : "identical"}; the coach's own plan checked as an AI plan: ${own.length ? own.map((item) => `${item.exerciseId ?? "session"} ${item.issue}`).join(", ") : "passes"}`);
  }
  process.exit(0);
}

mkdirSync(outDir, { recursive: true });
const results = [];
for (const scenario of SCENARIOS) {
  const { request, input, deterministicDraft } = buildScenarioRequest(scenario);
  const compactCandidates = planner.buildCompactCandidates(input, deterministicDraft);
  for (const format of FORMATS) {
    for (const config of CONFIGS) {
      if (only && !only.includes(`${format}:${config.id}`)) continue;
      for (let run = 1; run <= runs; run += 1) {
        const recorded = [];
        const route = routeFor(config.effort, recorded);
        const body = format === "compact" ? { ...request, planFormat: "compact", compactCandidates } : { ...request, planFormat: "full" };
        let outcome;
        try {
          outcome = await runRoute(route, config.mode, body);
        } catch (error) {
          outcome = { body: { error: { code: "crash", message: String(error) } }, wallMs: 0 };
        }
        const response = outcome.body?.response;
        const costUsd = recorded.reduce((total, item) => total + T("aiStats").usageCostUsd(item.model, item.usage), 0);
        const row = {
          scenario: scenario.id, format, config: config.id, run, wallMs: outcome.wallMs,
          outcomes: recorded.map((item) => item.outcome), costUsd,
          inputTokens: recorded.reduce((total, item) => total + (item.usage?.inputTokens ?? 0), 0),
          cachedTokens: recorded.reduce((total, item) => total + (item.usage?.cachedTokens ?? 0), 0),
          outputTokens: recorded.reduce((total, item) => total + (item.usage?.outputTokens ?? 0), 0),
          source: response?.source, previewOnly: response?.previewOnly === true, repairs: response?.repairs ?? [], retried: response?.retried === true,
          error: outcome.body?.error?.code,
          plan: response?.source === "ai" && response.workoutDraft ? {
            title: response.workoutDraft.title, durationMin: response.workoutDraft.durationMin, note: response.proposal?.summary ?? response.note,
            ...(response.workoutDraft.finisher ? { thenAmrap: `${response.workoutDraft.finisher.title} · ${response.workoutDraft.finisher.durationMin} min · ${response.workoutDraft.finisher.region}` } : {}),
            exercises: response.workoutDraft.exercises.map((entry) => ({ name: seed.getExercise(entry.exerciseId)?.name ?? entry.exerciseId, focus: entry.trainingFocus, sets: entry.plannedSets, reps: entry.targetRepRange, rir: entry.targetRir, kg: entry.recommendedWeightKg ?? null, why: entry.whyIncluded }))
          } : undefined
        };
        results.push(row);
        console.log(`${scenario.id.padEnd(20)} ${format.padEnd(8)} ${config.id.padEnd(12)} #${run}  ${(row.wallMs / 1000).toFixed(1).padStart(5)} s  $${row.costUsd.toFixed(4)}  ${row.outcomes.join(" → ") || row.error || "?"}`);
        writeFileSync(join(outDir, "results.json"), JSON.stringify({ at: NOW.toISOString(), scenarios: SCENARIOS.map(({ id, label }) => ({ id, label })), results }, null, 2));
      }
    }
  }
}

// ---------- summary ----------
const pct = (value) => `${Math.round(value * 100)}%`;
const quantile = (values, share) => { const sorted = [...values].sort((a, b) => a - b); return sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor(share * (sorted.length - 1) + 0.5))] : 0; };
const lines = ["| Format | Model | Plans | p50 | p90 | Cost / plan | Cached in | First try | Repaired | Re-run | Not usable |", "|---|---|---|---|---|---|---|---|---|---|---|"];
for (const format of FORMATS) {
  for (const config of CONFIGS) {
    const rows = results.filter((row) => row.format === format && row.config === config.id);
    if (!rows.length) continue;
    const usable = (row) => row.source === "ai" && row.plan && !row.previewOnly;
    const firstTry = rows.filter((row) => usable(row) && !row.retried).length;
    lines.push(`| ${format} | ${config.label} | ${rows.length} | ${(quantile(rows.map((row) => row.wallMs), 0.5) / 1000).toFixed(1)} s | ${(quantile(rows.map((row) => row.wallMs), 0.9) / 1000).toFixed(1)} s | $${(rows.reduce((t, row) => t + row.costUsd, 0) / rows.length).toFixed(4)} | ${pct(rows.reduce((t, row) => t + row.cachedTokens, 0) / Math.max(1, rows.reduce((t, row) => t + row.inputTokens, 0)))} | ${pct(firstTry / rows.length)} | ${pct(rows.filter((row) => row.repairs.length).length / rows.length)} | ${pct(rows.filter((row) => row.retried).length / rows.length)} | ${pct(rows.filter((row) => !usable(row)).length / rows.length)} |`);
  }
}
writeFileSync(join(outDir, "summary.md"), `# AI plan benchmark ${NOW.toISOString().slice(0, 10)}\n\n${lines.join("\n")}\n`);
console.log(`\n${lines.join("\n")}\n`);

// ---------- blind comparison: per scenario, the first run of each configuration, shuffled, labelled A, B, C... ----------
const escape = (value) => String(value ?? "").replace(/[&<>"]/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[char]);
const key = {};
const sections = SCENARIOS.map((scenario) => {
  const rows = results.filter((row) => row.scenario === scenario.id && row.run === 1);
  const shuffled = rows.map((row) => ({ row, sort: Math.random() })).sort((a, b) => a.sort - b.sort).map((item) => item.row);
  key[scenario.id] = Object.fromEntries(shuffled.map((row, index) => [String.fromCharCode(65 + index), `${row.format}:${row.config}`]));
  const cards = shuffled.map((row, index) => `<article class="plan"><h3>Plan ${String.fromCharCode(65 + index)}</h3>${row.plan ? `<p class="meta">${escape(row.plan.title)} · ${escape(row.plan.durationMin)} min</p><p class="note">${escape(row.plan.note)}</p><ol>${row.plan.exercises.map((item) => `<li><strong>${escape(item.name)}</strong> <span>${escape(item.focus)} · ${item.sets} × ${item.reps?.join("-")} @ RIR ${escape(item.rir)}${item.kg ? ` · ${item.kg} kg` : ""}</span><small>${escape(item.why)}</small></li>`).join("")}</ol>` : `<p class="none">No usable AI plan (fell back to the prebuilt plan).</p>`}</article>`).join("");
  return `<section><h2>${escape(scenario.label)}</h2><div class="plans">${cards}</div></section>`;
}).join("");
writeFileSync(join(outDir, "blind-key.json"), JSON.stringify(key, null, 2));
writeFileSync(join(outDir, "blind.html"), `<title>AI Plan Blind Test</title>
<meta name="claude:viewport-fit-sides" content="cover">
<style>
  :root { --bg: #120f0d; --panel: #1c1815; --ink: #f2ece4; --muted: #a89e93; --accent: #f59a5c; color-scheme: dark; }
  body { margin: 0; background: var(--bg); color: var(--ink); font: 14px/1.45 Inter, -apple-system, system-ui, sans-serif; padding-block: 24px; padding-left: max(16px, env(safe-area-inset-left, 0px)); padding-right: max(16px, env(safe-area-inset-right, 0px)); }
  h1 { font-size: 22px; margin: 0 0 4px; } h2 { font-size: 17px; margin: 28px 0 10px; color: var(--accent); }
  .plans { display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 12px; }
  .plan { background: var(--panel); border-radius: 14px; padding: 12px 14px; min-width: 0; }
  .plan h3 { margin: 0 0 4px; font-size: 15px; } .meta, .note, small, .none { color: var(--muted); } .note { margin: 4px 0 8px; }
  ol { margin: 0; padding-left: 18px; display: grid; gap: 6px; } li span { display: block; font-variant-numeric: tabular-nums; } small { display: block; }
</style>
<h1>AI plan blind test</h1><p style="color: var(--muted)">Same scenario, plans from different models and formats in random order. Pick the one you'd rather train. The key is in blind-key.json.</p>${sections}`);
console.log(`Wrote ${join(outDir, "summary.md")}, results.json, blind.html and blind-key.json`);
if (!existsSync(join(outDir, "blind.html"))) process.exit(1);

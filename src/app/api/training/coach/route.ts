import { reportServerError } from "@/features/training/errorLog";
import { readUsage, recordAiCallAfter } from "@/features/training/aiStats";
import { NextResponse, type NextRequest } from "next/server";
import { createHash } from "node:crypto";
import { COACH_MODEL_LUNA, isBackgroundCoachMode } from "@/features/training/coachModels";
import { buildRulesFallbackResponse, collectWorkoutDraftIssues, friendlyCoachDraftValidationMessage, getCoachDraftValidationIssue, getCoachModelForMode, presentRejectedCoachDraftResponse, sanitizeCoachDraftRequest, TRAINING_COACH_RESPONSE_SCHEMA, validateCoachAdviceResponse, validateCoachDraftResponse } from "@/features/training/aiCoach";
import { sanitizeAmrapFinisher, assembleCompactDraft, buildCompactPlanInput, buildCompactPlanSchema, COMPACT_PLAN_SYSTEM_PROMPT, compactPlanResponse, compactRetryFeedback, sanitizeCompactCandidates, vetCompactCandidates } from "@/features/training/aiCompactPlan";
import { authNotConfiguredResponse, getTrainingUser, trainingAuthConfigured, unauthorizedTrainingResponse } from "@/features/training/serverAuth";
import { aiJobAttempt, aiJobBelongsTo, aiQuotaExceededResponse, consumeAiQuota, recordAiJobOwner } from "@/features/training/aiQuota";
import { AI_TIMEOUT_DEFAULT_MS, AI_TIMEOUT_MAX_MS, AI_TIMEOUT_MIN_MS, type AmrapFinisher, type CoachDraftRequest, type CoachProviderMode, type CompactPlanCandidate } from "@/features/training/types";

export const runtime = "nodejs";

const rateLimit = new Map<string, { count: number; resetAt: number }>();
const WINDOW_MS = 10 * 60 * 1000;
const MAX_REQUESTS = 12;

type IncomingPayload = {
  mode?: CoachProviderMode;
  request?: CoachDraftRequest;
  timeoutMs?: number;
  jobId?: string;
  cancelJobId?: string;
};

function debugResponse(response: ReturnType<typeof buildRulesFallbackResponse>, code: string, detail: string) {
  return {
    ok: true,
    configured: true,
    response: {
      ...response,
      message: detail
    },
    debug: {
      code,
      detail
    }
  };
}

function clientIp(request: NextRequest): string {
  return request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || request.headers.get("x-real-ip") || "local";
}

function checkRateLimit(key: string): boolean {
  const now = Date.now();
  const current = rateLimit.get(key);

  if (!current || current.resetAt < now) {
    rateLimit.set(key, { count: 1, resetAt: now + WINDOW_MS });
    return true;
  }

  if (current.count >= MAX_REQUESTS) {
    return false;
  }

  current.count += 1;
  return true;
}

function isCoachRequest(value: unknown): value is CoachDraftRequest {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return false;
  }

  const request = value as Partial<CoachDraftRequest>;
  return Boolean(request.profile && request.readiness && Array.isArray(request.recentWorkouts) && Array.isArray(request.availableExerciseCatalog) && request.localDecision && request.deterministicDraft);
}

function extractOutputText(payload: unknown) {
  if (typeof payload !== "object" || payload === null) {
    return "";
  }

  const record = payload as { output_text?: unknown; output?: unknown };
  if (typeof record.output_text === "string") {
    return record.output_text;
  }

  if (!Array.isArray(record.output)) {
    return "";
  }

  for (const item of record.output) {
    if (typeof item !== "object" || item === null || !("content" in item) || !Array.isArray(item.content)) {
      continue;
    }

    for (const content of item.content) {
      if (typeof content === "object" && content !== null && "text" in content && typeof content.text === "string") {
        return content.text;
      }
    }
  }

  return "";
}

function logCoachEvent(level: "info" | "warn" | "error", event: string, details: Record<string, unknown>) {
  const logger = level === "info" ? console.log : level === "warn" ? console.warn : console.error;
  logger(`[training-coach] ${event}`, details);
  // Errors also go to the owner's admin console.
  if (level === "error") void reportServerError("coach", event, details);
}

function errorDetails(error: unknown) {
  return {
    name: error instanceof Error ? error.name : "unknown",
    message: error instanceof Error ? error.message : String(error)
  };
}

function resolveTimeoutMs(value: unknown) {
  const requested = typeof value === "number" && Number.isFinite(value) ? value : AI_TIMEOUT_DEFAULT_MS;
  return Math.max(AI_TIMEOUT_MIN_MS, Math.min(AI_TIMEOUT_MAX_MS, Math.round(requested)));
}

function summarizeParsedDraft(value: unknown) {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return { kind: typeof value };
  }

  const record = value as {
    source?: unknown;
    proposal?: unknown;
    workoutDraft?: {
      durationMin?: unknown;
      exercises?: unknown;
    } | null;
  };
  const exercises = Array.isArray(record.workoutDraft?.exercises) ? record.workoutDraft.exercises : [];

  return {
    source: record.source,
    hasProposal: Boolean(record.proposal),
    hasWorkoutDraft: Boolean(record.workoutDraft),
    durationMin: record.workoutDraft?.durationMin,
    exerciseCount: exercises.length,
    exerciseIds: exercises
      .map((entry) => (typeof entry === "object" && entry !== null && "exerciseId" in entry ? String(entry.exerciseId) : "unknown"))
      .slice(0, 8),
    completedSetCount: exercises.reduce((total, entry) => {
      if (typeof entry !== "object" || entry === null || !("sets" in entry) || !Array.isArray(entry.sets)) {
        return total;
      }

      return total + entry.sets.length;
    }, 0)
  };
}

/** Plan reasoning effort: low, unless the model benchmark sets COACH_PLAN_EFFORT (none, low or medium). */
function planReasoningEffort() {
  const effort = process.env.COACH_PLAN_EFFORT;
  return effort === "none" || effort === "medium" ? effort : "low";
}

type CompactOptions = { candidates: CompactPlanCandidate[]; feedback?: string; offer?: AmrapFinisher };

/** The same for every request (instructions, rest limits, load policy, feedback guidance) vs. today's request. */
function splitStaticCoachRules(sanitized: ReturnType<typeof sanitizeCoachDraftRequest>) {
  const { loadPolicy, feedbackGuidance, planningLimits, ...today } = sanitized;
  const { instructions, restSecondsByFocus, ...limits } = planningLimits ?? ({} as Partial<typeof planningLimits>);
  return [
    { role: "system", content: JSON.stringify({ planningInstructions: instructions, restSecondsByFocus, loadPolicy, feedbackGuidance }) },
    { role: "user", content: JSON.stringify({ ...today, planningLimits: limits }) }
  ];
}

function buildOpenAiRequestBody(coachRequest: CoachDraftRequest, mode: CoachProviderMode | undefined, background: boolean, compact?: CompactOptions, cacheKey?: string) {
  if (compact) {
    // Compact format (2026-12-03): the static prompt first, then candidates, the ledger and today (stable to dynamic,
    // for the prompt cache); a re-run appends its feedback last so the cached prefix still matches.
    return {
      model: getCoachModelForMode(mode),
      reasoning: { effort: planReasoningEffort() },
      store: false,
      background,
      ...(cacheKey ? { prompt_cache_key: cacheKey } : {}),
      input: [
        { role: "system", content: COMPACT_PLAN_SYSTEM_PROMPT },
        { role: "user", content: JSON.stringify(buildCompactPlanInput(coachRequest, compact.candidates, compact.offer)) },
        ...(compact.feedback ? [{ role: "user", content: compact.feedback }] : [])
      ],
      text: { format: { type: "json_schema", name: "compact_training_plan", strict: true, schema: buildCompactPlanSchema(compact.candidates, Boolean(compact.offer)) } },
      max_output_tokens: 1500
    };
  }
  return {
    ...(cacheKey ? { prompt_cache_key: cacheKey } : {}),
    model: getCoachModelForMode(mode),
    reasoning: { effort: planReasoningEffort() },
    store: false,
    background,
    input: [
      {
        role: "system",
        content:
          "You are an AI-first personal training planner for one known user. Build a complete review-only workoutDraft for today using only exercise IDs from availableExerciseCatalog. You may change exercises, order, muscles emphasized, sets, reps, intensity, rest targets, and moderate supersets when that improves the plan. Rotate suitable accessories and use different sessions to support profile goals, preserving main-lift practice instead of shuffling randomly. Use actual logged set feedback (difficulty, rep quality, remaining capacity, preferred focus) and contextual reps/RIR to personalize; never reuse a high-rep or prehab load unchanged for a different prescription. New exercises without reliable history omit load and use target RIR. Local deterministic rules are safety guardrails: respect pain, fatigue, same-day training, recentMuscleRecovery, muscle-specific soreness, structured illness stage and severe symptoms, check-in notes, protected muscles, recent exercise exposures, time cap, recovery days, and exercise risk. An active illness policy excludes cardio and heavy work; rest-only means no exercises. Never repeat a recently excluded exercise or yesterday's main lift. Never invent completed sets or saved logs; every exercise sets array should be empty. Do not diagnose injuries or recommend one-rep max attempts when readiness is low. A later session the same day is not lighter by default: it works muscle groups not trained earlier that day at normal effort; it is lighter only when readiness.headsUp is easier or the user asked for less. shouldApplyAutomatically must always be false. If you cannot safely improve the draft, return the safest valid workoutDraft close to the deterministic draft and explain why."
      },
      { role: "system", content: "Use planningLimits for pain, illness, recovery and effort constraints, and loadPolicy with actual exact-exercise history for candidate-specific loads at your proposed reps and intensity. The fallback workout is not an exercise whitelist. No reliable history means null loads and guidance by reserve. Coaching notes describe preferences, not permission to bypass structured safety signals. Return a complete workout, not invented logs. The user's request steers: honor a hard or max request on a low check-in (mention the check-in in cautions) unless pain, illness or a load limit blocks it. Rest-only means zero exercises. For an in-progress session propose remaining work; saved sets are preserved locally and never replaced. readiness.effortIntent is the user's requested session effort and userRequest may hold the user's own adjustments: honor both as strongly as planningLimits allow, and when a safety limit blocks part of the request, say so in cautions." },
      // Static rules as a third system message and the request ordered stable to dynamic, so OpenAI can cache the
      // prefix (2026-12-03: 0 of 43k input tokens were cached while these sat inside the dynamic request).
      ...splitStaticCoachRules(sanitizeCoachDraftRequest(coachRequest))
    ],
    text: {
      format: {
        type: "json_schema",
        name: "training_coach_response",
        strict: true,
        schema: TRAINING_COACH_RESPONSE_SCHEMA
      }
    },
    max_output_tokens: 5000
  };
}

export async function POST(request: NextRequest) {
  const requestId = request.headers.get("x-nf-request-id") ?? crypto.randomUUID();
  const startedAt = Date.now();

  if (!bodyIsPollCandidate(request) && !checkRateLimit(clientIp(request))) {
    logCoachEvent("warn", "rate_limited", { requestId });
    const message = "Too many coach requests right now. Try again shortly.";
    return NextResponse.json({ ok: false, message, requestId, error: { code: "rate_limited", message, requestId } }, { status: 429 });
  }

  let body: IncomingPayload;

  // Oversized requests are refused before parsing (2026-11-20: limits against misusing the AI).
  if (Number(request.headers.get("content-length") ?? 0) > 600000) return NextResponse.json({ ok: false, message: "That request is too large." }, { status: 413 });
  try {
    body = (await request.json()) as IncomingPayload;
  } catch {
    logCoachEvent("warn", "invalid_json", { requestId });
    return NextResponse.json({ ok: false, message: "Invalid coach request JSON." }, { status: 400 });
  }

  if (body.jobId || body.cancelJobId) {
    const jobUser = await getTrainingUser(request);
    if (!jobUser) return unauthorizedTrainingResponse("Sign in to continue the AI training job.");
    // Only the account that started a background job can follow or cancel it.
    if (!(await aiJobBelongsTo(String(body.jobId ?? body.cancelJobId), jobUser))) return NextResponse.json({ ok: false, message: "That AI job belongs to another account." }, { status: 403 });
  }

  if (!isCoachRequest(body.request)) {
    logCoachEvent("warn", "missing_context", { requestId });
    return NextResponse.json({ ok: false, message: "Missing local coach request context." }, { status: 400 });
  }

  const coachRequest = body.request;
  const deterministicDraft = coachRequest.deterministicDraft;
  const timeoutMs = resolveTimeoutMs(body.timeoutMs);
  if (!deterministicDraft) {
    logCoachEvent("warn", "missing_deterministic_draft", { requestId });
    return NextResponse.json({ ok: false, message: "Missing deterministic workout draft." }, { status: 400 });
  }

  // An AMRAP on its own is the coach's plan (last time's stations, load from how it felt): nothing for the AI to choose.
  if (deterministicDraft.format?.kind === "amrap") {
    return NextResponse.json({ ok: true, configured: Boolean(process.env.OPENAI_API_KEY), response: buildRulesFallbackResponse(coachRequest, "Your AMRAP is ready: last time's stations, with the load set from how it felt.") });
  }

  // Validation uses the same catalog as the prompt (avoid list applied); it used the unfiltered one (2026-12-03).
  const validationCatalog = sanitizeCoachDraftRequest(coachRequest).availableExerciseCatalog;
  const compactCandidates = (coachRequest.planFormat ?? process.env.COACH_PLAN_FORMAT) === "compact"
    ? sanitizeCompactCandidates(coachRequest.compactCandidates, new Set(validationCatalog.map((item) => item.id)))
    : [];
  // Every choice the model can make is vetted against the safety checks first (softened or removed); with nothing left
  // the full format is used.
  const vetted = compactCandidates.length ? vetCompactCandidates(compactCandidates, {
    deterministicDraft, catalog: validationCatalog, loadContext: coachRequest,
    recovery: coachRequest.recentSummary?.recentMuscleRecovery ?? coachRequest.localDecision?.recentMuscleRecovery,
    trainingContext: coachRequest.recentSummary?.trainingContext ?? coachRequest.localDecision?.trainingContext
  }) : undefined;
  // An AMRAP finisher the AI may add when the coach decides (2026-12-03); bounded like everything else from the client.
  const catalogIds = new Set(validationCatalog.map((item) => item.id));
  const amrapOffer = coachRequest.readiness.sessionKinds?.length ? undefined : sanitizeAmrapFinisher(coachRequest.amrapOffer, catalogIds);
  const plannedFinisher = sanitizeAmrapFinisher(deterministicDraft.finisher, catalogIds);
  const compact: CompactOptions | undefined = vetted && vetted.candidates.length >= 2 ? { candidates: vetted.candidates, ...(amrapOffer ? { offer: amrapOffer } : {}) } : undefined;

  const apiKey = process.env.OPENAI_API_KEY;
  const localFallback = buildRulesFallbackResponse(coachRequest, "Prebuilt plan is active. No AI plan was generated.");

  if (!apiKey || body.mode === "rulesOnly" || body.mode === "providerInterface") {
    logCoachEvent("info", "rules_fallback", { requestId, hasApiKey: Boolean(apiKey), mode: body.mode });
    return NextResponse.json({ ok: true, response: localFallback, configured: Boolean(apiKey) });
  }

  if (!trainingAuthConfigured()) {
    logCoachEvent("warn", "auth_not_configured", { requestId });
    return authNotConfiguredResponse();
  }

  const trainingUser = await getTrainingUser(request);
  if (!trainingUser) {
    logCoachEvent("warn", "unauthorized", { requestId });
    return unauthorizedTrainingResponse("Sign in to generate AI training plans.");
  }
  if (!body.jobId && !body.cancelJobId) {
    const quota = await consumeAiQuota(trainingUser, body.mode, undefined, "coach");
    if (!quota.ok) return aiQuotaExceededResponse(quota.limit, quota.approved, quota.tier, quota.reason);
    // The plan decides the model: a model it lacks, or has used up today, steps down to the next one.
    if (quota.mode) body.mode = quota.mode;
  }

  const attempt = body.jobId ? await aiJobAttempt(String(body.jobId)) : 1;
  // Groups this user's plan requests for OpenAI's prompt cache; a hash, never the account id itself.
  const cacheKey = `plan-${createHash("sha256").update(trainingUser.id).digest("hex").slice(0, 16)}`;
  // Failures before a usable answer are counted too (2026-12-03: HTTP errors and timeouts were never recorded).
  const recordFailure = (outcome: string) => { void recordAiCallAfter({ userId: trainingUser.id, kind: "plan", model: getCoachModelForMode(body.mode), outcome, latencyMs: Date.now() - startedAt }); };

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);

  try {
    logCoachEvent("info", "openai_request_start", {
      requestId,
      model: getCoachModelForMode(body.mode),
      mode: body.mode,
      catalogCount: coachRequest.availableExerciseCatalog.length,
      deterministicExerciseCount: deterministicDraft.exercises.length,
      deterministicDurationMin: deterministicDraft.durationMin,
      timeoutMs
    });

    if (body.cancelJobId) {
      await fetch(`https://api.openai.com/v1/responses/${encodeURIComponent(body.cancelJobId)}/cancel`, {
        method: "POST",
        headers: { Authorization: `Bearer ${apiKey}` },
        signal: controller.signal
      });
      return NextResponse.json({ ok: true, configured: true, requestId, job: { id: body.cancelJobId, status: "cancelled" } });
    }

    const useBackground = isBackgroundCoachMode(body.mode);
    let usedLunaFallback = false;
    let response = await fetch(body.jobId ? `https://api.openai.com/v1/responses/${encodeURIComponent(body.jobId)}` : "https://api.openai.com/v1/responses", {
      method: body.jobId ? "GET" : "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json"
      },
      body: body.jobId ? undefined : JSON.stringify(buildOpenAiRequestBody(coachRequest, body.mode, useBackground, compact, cacheKey)),
      signal: controller.signal
    });

    if (!response.ok) {
      const errorText = await response.text().catch(() => "");
      logCoachEvent("error", "openai_non_ok", {
        requestId,
        status: response.status,
        durationMs: Date.now() - startedAt,
        bodyPreview: errorText.slice(0, 500)
      });
      if (!body.jobId && isBackgroundCoachMode(body.mode) && (response.status === 403 || response.status === 404)) {
        usedLunaFallback = true;
        response = await fetch("https://api.openai.com/v1/responses", {
          method: "POST",
          headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
          body: JSON.stringify(buildOpenAiRequestBody(coachRequest, "aiAssistCheap", false, compact, cacheKey)),
          signal: controller.signal
        });
        if (!response.ok) {
          recordFailure("http_error");
          const detail = `The selected model and Luna were unavailable (HTTP ${response.status}); the prebuilt plan stayed active.`;
          return NextResponse.json({ ...debugResponse(buildRulesFallbackResponse(coachRequest, detail), "model_unavailable", detail), requestId });
        }
      } else {
        const code = response.status === 429 ? "rate_limited" : response.status === 403 || response.status === 404 ? "model_unavailable" : "provider_error";
        recordFailure("http_error");
        const detail = `AI provider returned HTTP ${response.status}; the prebuilt plan stayed active.`;
        return NextResponse.json({ ...debugResponse(buildRulesFallbackResponse(coachRequest, detail), code, detail), requestId });
      }
    }

    const payload = await response.json();
    const providerRecord = typeof payload === "object" && payload !== null ? payload as { id?: unknown; status?: unknown; model?: unknown } : {};
    const modelUsed = typeof providerRecord.model === "string" ? providerRecord.model : usedLunaFallback ? COACH_MODEL_LUNA : getCoachModelForMode(body.mode);
    if (useBackground && typeof providerRecord.id === "string" && (providerRecord.status === "queued" || providerRecord.status === "in_progress")) {
      if (trainingUser) await recordAiJobOwner(providerRecord.id, trainingUser.id);
      return NextResponse.json({ ok: true, configured: true, requestId, modelUsed, job: { id: providerRecord.id, status: providerRecord.status } }, { status: 202 });
    }
    // AI quality stats for the admin console (2026-11-25): outcome, time, tokens and cost; never content.
    const timing = providerRecord as { created_at?: unknown; completed_at?: unknown };
    const latencyMs = typeof timing.created_at === "number" && typeof timing.completed_at === "number" ? (timing.completed_at - timing.created_at) * 1000 : Date.now() - startedAt;
    const record = (outcome: string) => { if (trainingUser) void recordAiCallAfter({ userId: trainingUser.id, kind: "plan", model: modelUsed, outcome, latencyMs, usage: readUsage(payload) }); };
    if (providerRecord.status === "failed" || providerRecord.status === "cancelled" || providerRecord.status === "incomplete") {
      record("failed");
      const detail = `AI job ended with status ${String(providerRecord.status)}; the prebuilt plan stayed active.`;
      return NextResponse.json({ ...debugResponse(buildRulesFallbackResponse(coachRequest, detail), "provider_error", detail), requestId });
    }
    const outputText = extractOutputText(payload);
    logCoachEvent("info", "openai_response_ok", {
      requestId,
      durationMs: Date.now() - startedAt,
      outputTextLength: outputText.length,
      status: typeof payload === "object" && payload !== null && "status" in payload ? payload.status : undefined
    });

    let parsed: unknown;
    try {
      parsed = JSON.parse(outputText) as unknown;
    } catch (error) {
      logCoachEvent("error", "parse_failed", {
        requestId,
        durationMs: Date.now() - startedAt,
        outputTextLength: outputText.length,
        outputPreview: outputText.slice(0, 500),
        error: errorDetails(error)
      });
      record("invalid_output");
      const detail = "AI returned unreadable JSON; using the prebuilt plan.";
      return NextResponse.json({ ...debugResponse(buildRulesFallbackResponse(coachRequest, detail), "invalid_output", detail), requestId });
    }

    const recentMuscleRecovery = coachRequest.recentSummary?.recentMuscleRecovery ?? coachRequest.localDecision.recentMuscleRecovery;
    const trainingContext = coachRequest.recentSummary?.trainingContext ?? coachRequest.localDecision.trainingContext;

    if (compact) {
      // Compact plan (2026-12-03): assemble from the rules' doses, fix what can be fixed visibly, validate as before,
      // and when a hard issue remains, one re-run that tells the model exactly what failed.
      const recordCall = (callPayload: unknown, outcome: string, callLatencyMs: number) => { void recordAiCallAfter({ userId: trainingUser.id, kind: "plan", model: modelUsed, outcome, latencyMs: callLatencyMs, usage: readUsage(callPayload) }); };
      const finishCompact = async (selection: unknown, callPayload: unknown, callAttempt: number, callLatencyMs: number): Promise<NextResponse> => {
        const assembled = assembleCompactDraft(selection, compact.candidates, plannedFinisher ? { ...deterministicDraft, finisher: plannedFinisher } : { ...deterministicDraft, finisher: undefined }, compact.offer);
        const raw = assembled ? compactPlanResponse(assembled) : undefined;
        const validated = raw ? validateCoachDraftResponse(raw, deterministicDraft, validationCatalog, recentMuscleRecovery, trainingContext, coachRequest) : null;
        const extras = { repairs: assembled?.repairs ?? [], retried: callAttempt > 1 };
        if (validated && assembled) {
          recordCall(callPayload, callAttempt > 1 ? "retried_ok" : assembled.repairs.length ? "repaired" : "ok", callLatencyMs);
          logCoachEvent("info", "success", { requestId, durationMs: Date.now() - startedAt, format: "compact", attempt: callAttempt, repairs: assembled.repairs.length, exerciseCount: validated.workoutDraft?.exercises.length });
          // The AMRAP part is the rules' (bounded above): kept on the validated plan whatever the validators normalised.
          const finisher = assembled.workoutDraft.finisher;
          const response = finisher && validated.workoutDraft ? { ...validated, workoutDraft: { ...validated.workoutDraft, finisher } } : validated;
          return NextResponse.json({ ok: true, configured: true, response: { ...response, ...extras }, requestId, modelUsed });
        }
        const issues = assembled ? collectWorkoutDraftIssues(assembled.workoutDraft, deterministicDraft, validationCatalog, recentMuscleRecovery, trainingContext, coachRequest) : [{ issue: "invalid_output" }];
        const issue = issues[0]?.issue ?? (raw ? getCoachDraftValidationIssue(raw, deterministicDraft, validationCatalog, recentMuscleRecovery, trainingContext, coachRequest) : "invalid_output");
        const timeLeftMs = timeoutMs - (Date.now() - startedAt);
        if (callAttempt === 1 && timeLeftMs > 8000) {
          recordCall(callPayload, `retry:${issue}`, callLatencyMs);
          logCoachEvent("warn", "compact_retry", { requestId, issues });
          const retryStartedAt = Date.now();
          const retryResponse = await fetch("https://api.openai.com/v1/responses", {
            method: "POST",
            headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
            body: JSON.stringify(buildOpenAiRequestBody(coachRequest, body.mode, useBackground, { ...compact, feedback: compactRetryFeedback(issues, compact.candidates, friendlyCoachDraftValidationMessage, selection) }, cacheKey)),
            signal: controller.signal
          });
          if (retryResponse.ok) {
            const retryPayload = await retryResponse.json();
            const retryRecord = typeof retryPayload === "object" && retryPayload !== null ? retryPayload as { id?: unknown; status?: unknown } : {};
            if (useBackground && typeof retryRecord.id === "string" && (retryRecord.status === "queued" || retryRecord.status === "in_progress")) {
              await recordAiJobOwner(retryRecord.id, trainingUser.id, { attempt: 2 });
              return NextResponse.json({ ok: true, configured: true, requestId, modelUsed, job: { id: retryRecord.id, status: "retrying" } }, { status: 202 });
            }
            let retrySelection: unknown;
            try { retrySelection = JSON.parse(extractOutputText(retryPayload)); } catch { retrySelection = undefined; }
            if (retrySelection !== undefined) return finishCompact(retrySelection, retryPayload, 2, Date.now() - retryStartedAt);
          } else {
            recordFailure("http_error");
          }
        }
        const outcomePrefix = callAttempt > 1 ? "retried_" : "";
        if (raw) {
          const reviewable = presentRejectedCoachDraftResponse(raw, deterministicDraft, validationCatalog, recentMuscleRecovery, trainingContext, coachRequest);
          if (reviewable) {
            recordCall(callPayload, `${outcomePrefix}review:${issue}`, callLatencyMs);
            return NextResponse.json({ ok: true, configured: true, response: { ...reviewable, ...extras }, modelUsed, requestId, error: { code: "validation_rejected", message: friendlyCoachDraftValidationMessage(issue), requestId } });
          }
        }
        recordCall(callPayload, `${outcomePrefix}rejected:${issue}`, callLatencyMs);
        const detail = friendlyCoachDraftValidationMessage(issue);
        return NextResponse.json({ ...debugResponse(buildRulesFallbackResponse(coachRequest, detail), "validation_rejected", detail), requestId, error: { code: "validation_rejected", message: detail, requestId } });
      };
      return finishCompact(parsed, payload, attempt, latencyMs);
    }
    const validationIssue = getCoachDraftValidationIssue(parsed, deterministicDraft, validationCatalog, recentMuscleRecovery, trainingContext, coachRequest);
    const validated = validateCoachDraftResponse(parsed, deterministicDraft, validationCatalog, recentMuscleRecovery, trainingContext, coachRequest);

    if (!validated) {
      const reviewableRejectedDraft = presentRejectedCoachDraftResponse(parsed, deterministicDraft, validationCatalog, recentMuscleRecovery, trainingContext, coachRequest);
      if (reviewableRejectedDraft) {
        record(`review:${validationIssue}`);
        logCoachEvent("warn", "validation_reviewable_rejected_draft", {
          requestId,
          durationMs: Date.now() - startedAt,
          validationIssue,
          protectedMuscles: recentMuscleRecovery?.protectedMuscles,
          parsed: summarizeParsedDraft(parsed)
        });
        return NextResponse.json({
          ok: true,
          configured: true,
          response: reviewableRejectedDraft,
          modelUsed,
          requestId,
          error: { code: "validation_rejected", message: friendlyCoachDraftValidationMessage(validationIssue), requestId }
        });
      }

      const adviceOnly = validateCoachAdviceResponse(parsed, validationCatalog);
      if (adviceOnly) {
        record(`advice:${validationIssue}`);
        const detail = friendlyCoachDraftValidationMessage(validationIssue);
        logCoachEvent("warn", "validation_advice_only", {
          requestId,
          durationMs: Date.now() - startedAt,
          validationIssue,
          protectedMuscles: recentMuscleRecovery?.protectedMuscles,
          parsed: summarizeParsedDraft(parsed)
        });
        return NextResponse.json({
          ok: true,
          configured: true,
          requestId,
          response: {
            ...adviceOnly,
            note: adviceOnly.note ?? detail,
            message: detail,
            warnings: Array.from(new Set([...(adviceOnly.warnings ?? []), detail])).slice(0, 6)
          }
        });
      }

      record(`rejected:${validationIssue}`);
      logCoachEvent("warn", "validation_failed", {
        requestId,
        durationMs: Date.now() - startedAt,
        validationIssue,
        protectedMuscles: recentMuscleRecovery?.protectedMuscles,
        parsed: summarizeParsedDraft(parsed)
      });
      const detail = friendlyCoachDraftValidationMessage(validationIssue);
      return NextResponse.json({ ...debugResponse(buildRulesFallbackResponse(coachRequest, detail), "validation_rejected", detail), requestId, error: { code: "validation_rejected", message: detail, requestId } });
    }

    const workoutDraft = validated.workoutDraft;
    if (!workoutDraft) {
      const detail = friendlyCoachDraftValidationMessage("missing_workout_draft");
      return NextResponse.json({ ...debugResponse(buildRulesFallbackResponse(coachRequest, detail), "invalid_output", detail), requestId });
    }

    record("ok");
    logCoachEvent("info", "success", {
      requestId,
      durationMs: Date.now() - startedAt,
      exerciseCount: workoutDraft.exercises.length,
      durationMin: workoutDraft.durationMin
    });
    return NextResponse.json({ ok: true, configured: true, response: validated, requestId, modelUsed });
  } catch (error) {
    const code = error instanceof Error && error.name === "AbortError" ? "timeout" : "request_failed";
    recordFailure(code);
    const detail = code === "timeout" ? `AI request timed out after ${timeoutMs} ms.` : "AI request failed before a valid plan was returned.";
    logCoachEvent("error", code, {
      requestId,
      durationMs: Date.now() - startedAt,
      timeoutMs,
      error: errorDetails(error)
    });
    return NextResponse.json({ ...debugResponse(buildRulesFallbackResponse(coachRequest, `${detail} Using the prebuilt plan.`), code, detail), requestId, error: { code, message: detail, requestId } });
  } finally {
    clearTimeout(timeout);
  }
}

function bodyIsPollCandidate(request: NextRequest) {
  return request.headers.get("x-training-ai-poll") === "1";
}

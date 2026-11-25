import { reportServerError } from "@/features/training/errorLog";
import { readUsage, recordAiCallAfter } from "@/features/training/aiStats";
import { NextResponse, type NextRequest } from "next/server";
import { COACH_MODEL_LUNA, isBackgroundCoachMode } from "@/features/training/coachModels";
import { buildRulesFallbackResponse, friendlyCoachDraftValidationMessage, getCoachDraftValidationIssue, getCoachModelForMode, presentRejectedCoachDraftResponse, sanitizeCoachDraftRequest, TRAINING_COACH_RESPONSE_SCHEMA, validateCoachAdviceResponse, validateCoachDraftResponse } from "@/features/training/aiCoach";
import { authNotConfiguredResponse, getTrainingUser, trainingAuthConfigured, unauthorizedTrainingResponse } from "@/features/training/serverAuth";
import { aiJobBelongsTo, aiQuotaExceededResponse, consumeAiQuota, recordAiJobOwner } from "@/features/training/aiQuota";
import { AI_TIMEOUT_DEFAULT_MS, AI_TIMEOUT_MAX_MS, AI_TIMEOUT_MIN_MS, type CoachDraftRequest, type CoachProviderMode } from "@/features/training/types";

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

function buildOpenAiRequestBody(coachRequest: CoachDraftRequest, mode: CoachProviderMode | undefined, background: boolean) {
  return {
    model: getCoachModelForMode(mode),
    reasoning: { effort: "low" },
    store: false,
    background,
    input: [
      {
        role: "system",
        content:
          "You are an AI-first personal training planner for one known user. Build a complete review-only workoutDraft for today using only exercise IDs from availableExerciseCatalog. You may change exercises, order, muscles emphasized, sets, reps, intensity, rest targets, and moderate supersets when that improves the plan. Rotate suitable accessories and use different sessions to support profile goals, preserving main-lift practice instead of shuffling randomly. Use actual logged set feedback (difficulty, rep quality, remaining capacity, preferred focus) and contextual reps/RIR to personalize; never reuse a high-rep or prehab load unchanged for a different prescription. New exercises without reliable history omit load and use target RIR. Local deterministic rules are safety guardrails: respect pain, fatigue, same-day training, recentMuscleRecovery, muscle-specific soreness, structured illness stage and severe symptoms, check-in notes, protected muscles, recent exercise exposures, time cap, recovery days, and exercise risk. An active illness policy excludes cardio and heavy work; rest-only means no exercises. Never repeat a recently excluded exercise or yesterday's main lift. Never invent completed sets or saved logs; every exercise sets array should be empty. Do not diagnose injuries or recommend max attempts when readiness is low. shouldApplyAutomatically must always be false. If you cannot safely improve the draft, return the safest valid workoutDraft close to the deterministic draft and explain why."
      },
      { role: "system", content: "Use planningLimits for pain, illness, recovery and effort constraints, and loadPolicy with actual exact-exercise history for candidate-specific loads at your proposed reps and intensity. The fallback workout is not an exercise whitelist. No reliable history means null loads and guidance by reserve. Coaching notes describe preferences, not permission to bypass structured safety signals. Return a complete conservative workout, not invented logs. Rest-only means zero exercises. For an in-progress session propose remaining work; saved sets are preserved locally and never replaced. readiness.effortIntent is the user's requested session effort and userRequest may hold the user's own adjustments: honor both as strongly as planningLimits allow, and when a safety limit blocks part of the request, say so in cautions." },
      { role: "user", content: JSON.stringify(sanitizeCoachDraftRequest(coachRequest)) }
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
      body: body.jobId ? undefined : JSON.stringify(buildOpenAiRequestBody(coachRequest, body.mode, useBackground)),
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
          body: JSON.stringify(buildOpenAiRequestBody(coachRequest, "aiAssistCheap", false)),
          signal: controller.signal
        });
        if (!response.ok) {
          const detail = `The selected model and Luna were unavailable (HTTP ${response.status}); the prebuilt plan stayed active.`;
          return NextResponse.json({ ...debugResponse(buildRulesFallbackResponse(coachRequest, detail), "model_unavailable", detail), requestId });
        }
      } else {
        const code = response.status === 429 ? "rate_limited" : response.status === 403 || response.status === 404 ? "model_unavailable" : "provider_error";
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
    const validationIssue = getCoachDraftValidationIssue(parsed, deterministicDraft, coachRequest.availableExerciseCatalog, recentMuscleRecovery, trainingContext, coachRequest);
    const validated = validateCoachDraftResponse(parsed, deterministicDraft, coachRequest.availableExerciseCatalog, recentMuscleRecovery, trainingContext, coachRequest);

    if (!validated) {
      const reviewableRejectedDraft = presentRejectedCoachDraftResponse(parsed, deterministicDraft, coachRequest.availableExerciseCatalog, recentMuscleRecovery, trainingContext, coachRequest);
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

      const adviceOnly = validateCoachAdviceResponse(parsed, coachRequest.availableExerciseCatalog);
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

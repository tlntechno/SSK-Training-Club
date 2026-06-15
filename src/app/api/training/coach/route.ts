import { NextResponse, type NextRequest } from "next/server";
import { buildRulesFallbackResponse, getCoachModelForMode, sanitizeCoachDraftRequest, TRAINING_COACH_RESPONSE_SCHEMA, validateCoachDraftResponse } from "@/features/training/aiCoach";
import type { CoachDraftRequest, CoachProviderMode } from "@/features/training/types";

export const runtime = "nodejs";

const rateLimit = new Map<string, { count: number; resetAt: number }>();
const WINDOW_MS = 10 * 60 * 1000;
const MAX_REQUESTS = 12;
const OPENAI_TIMEOUT_MS = 30000;

type IncomingPayload = {
  mode?: CoachProviderMode;
  request?: CoachDraftRequest;
};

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
  return Boolean(request.profile && request.readiness && Array.isArray(request.recentWorkouts) && request.localDecision);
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

export async function POST(request: NextRequest) {
  if (!checkRateLimit(clientIp(request))) {
    return NextResponse.json({ ok: false, message: "Too many coach requests right now. Try again shortly." }, { status: 429 });
  }

  let body: IncomingPayload;

  try {
    body = (await request.json()) as IncomingPayload;
  } catch {
    return NextResponse.json({ ok: false, message: "Invalid coach request JSON." }, { status: 400 });
  }

  if (!isCoachRequest(body.request)) {
    return NextResponse.json({ ok: false, message: "Missing local coach request context." }, { status: 400 });
  }

  const apiKey = process.env.OPENAI_API_KEY;
  const localFallback = buildRulesFallbackResponse(body.request, "Rules-based plan active. No live AI call was made.");

  if (!apiKey || body.mode === "rulesOnly") {
    return NextResponse.json({ ok: true, response: localFallback, configured: Boolean(apiKey) });
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), OPENAI_TIMEOUT_MS);

  try {
    const response = await fetch("https://api.openai.com/v1/responses", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        model: getCoachModelForMode(body.mode),
        store: false,
        input: [
          {
            role: "system",
            content:
              "You are a cautious personal strength coach for one known user. Return a review-only CoachProposal plus optional conservative wording/substitution refinements. The local safety plan is the source of truth; do not increase risk, invent completed sets, diagnose injuries, recommend max attempts when readiness is low, or override pain/fatigue reductions. shouldApplyAutomatically must always be false. Return workoutDraft as null unless you can make a safe, validation-friendly improvement."
          },
          {
            role: "user",
            content: JSON.stringify(sanitizeCoachDraftRequest(body.request))
          }
        ],
        text: {
          format: {
            type: "json_schema",
            name: "training_coach_response",
            strict: true,
            schema: TRAINING_COACH_RESPONSE_SCHEMA
          }
        },
        max_output_tokens: 1200
      }),
      signal: controller.signal
    });

    if (!response.ok) {
      return NextResponse.json({
        ok: true,
        configured: true,
        response: buildRulesFallbackResponse(body.request, "AI coach unavailable; using rules-based plan.")
      });
    }

    const payload = await response.json();
    const outputText = extractOutputText(payload);
    const parsed = JSON.parse(outputText) as unknown;
    const validated = validateCoachDraftResponse(parsed, body.request.deterministicDraft);

    if (!validated) {
      return NextResponse.json({
        ok: true,
        configured: true,
        response: buildRulesFallbackResponse(body.request, "AI coach unavailable; using rules-based plan.")
      });
    }

    return NextResponse.json({ ok: true, configured: true, response: validated });
  } catch {
    return NextResponse.json({
      ok: true,
      configured: true,
      response: buildRulesFallbackResponse(body.request, "AI coach unavailable; using rules-based plan.")
    });
  } finally {
    clearTimeout(timeout);
  }
}

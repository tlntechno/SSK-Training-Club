import { NextResponse, type NextRequest } from "next/server";
import { getCoachModelForMode, NEXT_SET_RESPONSE_SCHEMA, sanitizeNextSetCoachRequest, validateNextSetCoachResponse } from "@/features/training/aiCoach";
import { authNotConfiguredResponse, isTrainingSessionValid, trainingAuthConfigured, unauthorizedTrainingResponse } from "@/features/training/serverAuth";
import type { CoachProviderMode, NextSetCoachRequest } from "@/features/training/types";

export const runtime = "nodejs";

const rateLimit = new Map<string, { count: number; resetAt: number }>();
const WINDOW_MS = 10 * 60 * 1000;
const MAX_REQUESTS = 30;
const OPENAI_TIMEOUT_MS = 12000;

type IncomingPayload = {
  mode?: CoachProviderMode;
  request?: NextSetCoachRequest;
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

function isNextSetRequest(value: unknown): value is NextSetCoachRequest {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return false;
  }

  const request = value as Partial<NextSetCoachRequest>;
  return Boolean(request.exercise?.id && Array.isArray(request.targetRepRange) && Array.isArray(request.currentSets) && request.readiness && request.deterministic);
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
    return NextResponse.json({ ok: false, message: "Too many next-set requests right now. Try again shortly." }, { status: 429 });
  }

  let body: IncomingPayload;

  try {
    body = (await request.json()) as IncomingPayload;
  } catch {
    return NextResponse.json({ ok: false, message: "Invalid next-set request JSON." }, { status: 400 });
  }

  if (!isNextSetRequest(body.request)) {
    return NextResponse.json({ ok: false, message: "Missing next-set request context." }, { status: 400 });
  }

  const apiKey = process.env.OPENAI_API_KEY;
  const fallback = { ...body.request.deterministic, source: "rules" as const };

  if (!apiKey || body.mode === "rulesOnly") {
    return NextResponse.json({ ok: true, configured: Boolean(apiKey), response: fallback });
  }

  if (!trainingAuthConfigured()) {
    return authNotConfiguredResponse();
  }

  if (!isTrainingSessionValid(request)) {
    return unauthorizedTrainingResponse("Sign in to use AI next-set suggestions.");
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
              "You are a calibrated live set coach. Return one next-set suggestion only. The deterministic suggestion is the safety floor. If a top-range set had high reps in reserve, suggest a meaningful percentage-aware load jump instead of a token increase. Do not increase risk after pain, missed reps, or high effort. Never auto-apply. No diagnosis, no max attempts."
          },
          {
            role: "user",
            content: JSON.stringify(sanitizeNextSetCoachRequest(body.request))
          }
        ],
        text: {
          format: {
            type: "json_schema",
            name: "training_next_set_response",
            strict: true,
            schema: NEXT_SET_RESPONSE_SCHEMA
          }
        },
        max_output_tokens: 450
      }),
      signal: controller.signal
    });

    if (!response.ok) {
      return NextResponse.json({ ok: true, configured: true, response: fallback });
    }

    const payload = await response.json();
    const parsed = JSON.parse(extractOutputText(payload)) as unknown;
    const validated = validateNextSetCoachResponse(parsed, body.request.deterministic);

    return NextResponse.json({ ok: true, configured: true, response: validated ?? fallback });
  } catch {
    return NextResponse.json({ ok: true, configured: true, response: fallback });
  } finally {
    clearTimeout(timeout);
  }
}

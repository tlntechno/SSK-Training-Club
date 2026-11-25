import { NextResponse, type NextRequest } from "next/server";
import { profilingLevel, recordAiReaction, type AiCallKind, type AiReaction } from "@/features/training/aiStats";
import { getTrainingUser } from "@/features/training/serverAuth";

export const runtime = "nodejs";

/**
 * How a user reacted to an AI or rules suggestion (2026-11-25), for the admin AI-quality view: applied, skipped,
 * adjusted a lot, thumbs, or which plan they chose. Signed in, tiny payload, counts only; at most 60 a minute each.
 */
const KINDS = new Set<AiCallKind>(["plan", "nextSet", "chat"]);
const REACTIONS = new Set<AiReaction>(["applied", "skipped", "adjusted", "good", "tooLight", "tooHeavy", "choseAi", "choseLocal", "regenerated"]);
const recent = new Map<string, number[]>();

export async function POST(request: NextRequest) {
  if (Number(request.headers.get("content-length") ?? 0) > 2000) return NextResponse.json({ ok: false }, { status: 413 });
  const user = await getTrainingUser(request).catch(() => null);
  if (!user) return NextResponse.json({ ok: false }, { status: 401 });
  const now = Date.now();
  const times = (recent.get(user.id) ?? []).filter((at) => now - at < 60_000);
  if (times.length >= 60) return NextResponse.json({ ok: false }, { status: 429 });
  recent.set(user.id, [...times, now]);
  const body = (await request.json().catch(() => null)) as { kind?: unknown; source?: unknown; reaction?: unknown; calibrationPercent?: unknown } | null;
  if (!body || !KINDS.has(body.kind as AiCallKind) || !REACTIONS.has(body.reaction as AiReaction) || (body.source !== "ai" && body.source !== "rules")) {
    return NextResponse.json({ ok: false }, { status: 400 });
  }
  try {
    await recordAiReaction({
      userId: user.id,
      kind: body.kind as AiCallKind,
      source: body.source,
      level: profilingLevel(typeof body.calibrationPercent === "number" ? body.calibrationPercent : undefined),
      reaction: body.reaction as AiReaction
    });
  } catch { /* stats are best-effort */ }
  return NextResponse.json({ ok: true });
}

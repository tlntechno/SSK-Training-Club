import { NextResponse } from "next/server";
import { readAccountValue, writeAccountValue } from "./accountStore";
import type { TrainingUser } from "./serverAuth";

/**
 * Server-side daily AI budget per account (open sign-up, user decision 2026-11-18). The owner is not limited here
 * (their in-app daily limit applies); every other account gets TRAINING_AI_DAILY_LIMIT requests per UTC day.
 */
export function aiDailyLimit() {
  const raw = Number(process.env.TRAINING_AI_DAILY_LIMIT);
  return Number.isFinite(raw) && raw >= 0 ? Math.floor(raw) : 20;
}

export async function consumeAiQuota(user: TrainingUser, now = new Date()): Promise<{ ok: true; remaining?: number } | { ok: false; limit: number }> {
  if (user.owner) return { ok: true };
  const limit = aiDailyLimit();
  const key = `ai-quota:${user.id}:${now.toISOString().slice(0, 10)}`;
  const used = (await readAccountValue<number>(key)) ?? 0;
  if (used >= limit) return { ok: false, limit };
  await writeAccountValue(key, used + 1);
  return { ok: true, remaining: limit - used - 1 };
}

export function aiQuotaExceededResponse(limit: number) {
  return NextResponse.json({ ok: false, quotaExceeded: true, message: `You have used today's ${limit} AI requests. The coach keeps planning with its built-in rules until tomorrow.` }, { status: 429 });
}

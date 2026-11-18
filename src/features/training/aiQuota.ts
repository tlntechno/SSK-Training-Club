import { NextResponse } from "next/server";
import { deleteAccountValue, readAccountValue, writeAccountValue } from "./accountStore";
import type { TrainingUser } from "./serverAuth";

/**
 * Server-side daily AI budget per account (open sign-up, user decisions 2026-11-18). Admins (the owner, plus accounts
 * with the admin flag in the accounts store) are not limited here: their in-app daily limit applies, and only they can
 * change it. New accounts get TRAINING_AI_TRIAL_LIMIT requests per UTC day until an admin approves them; approved
 * accounts get TRAINING_AI_DAILY_LIMIT.
 */
function limitFromEnv(name: string, fallback: number) {
  const raw = process.env[name];
  const value = raw === undefined || raw.trim() === "" ? Number.NaN : Number(raw);
  return Number.isFinite(value) && value >= 0 ? Math.floor(value) : fallback;
}

export function aiDailyLimit() {
  return limitFromEnv("TRAINING_AI_DAILY_LIMIT", 20);
}

export function aiTrialLimit() {
  return limitFromEnv("TRAINING_AI_TRIAL_LIMIT", 3);
}

const approvalKey = (userId: string) => `ai-approved:${userId}`;
const adminKey = (userId: string) => `account-admin:${userId}`;
const usageKey = (userId: string, now: Date) => `ai-quota:${userId}:${now.toISOString().slice(0, 10)}`;

export async function isAccountApproved(userId: string) {
  return Boolean(await readAccountValue<{ approvedAt: string }>(approvalKey(userId)));
}

export async function setAccountApproved(userId: string, approved: boolean, now = new Date()) {
  if (approved) await writeAccountValue(approvalKey(userId), { approvedAt: now.toISOString() });
  else await deleteAccountValue(approvalKey(userId));
}

/** The admin flag stored per account. The owner is always an admin and is not stored here. */
export async function isAccountAdmin(userId: string) {
  return Boolean(await readAccountValue<{ grantedAt: string }>(adminKey(userId)));
}

export async function setAccountAdmin(userId: string, admin: boolean, now = new Date()) {
  if (admin) await writeAccountValue(adminKey(userId), { grantedAt: now.toISOString() });
  else await deleteAccountValue(adminKey(userId));
}

export async function aiUsageToday(userId: string, now = new Date()) {
  return (await readAccountValue<number>(usageKey(userId, now))) ?? 0;
}

export async function aiAllowance(userId: string, now = new Date()) {
  const approved = await isAccountApproved(userId);
  return { approved, limit: approved ? aiDailyLimit() : aiTrialLimit(), usedToday: await aiUsageToday(userId, now) };
}

export async function consumeAiQuota(user: TrainingUser, now = new Date()): Promise<{ ok: true; remaining?: number } | { ok: false; limit: number; approved: boolean }> {
  if (user.owner || user.admin) return { ok: true };
  const { approved, limit, usedToday } = await aiAllowance(user.id, now);
  if (usedToday >= limit) return { ok: false, limit, approved };
  await writeAccountValue(usageKey(user.id, now), usedToday + 1);
  return { ok: true, remaining: limit - usedToday - 1 };
}

export function aiQuotaExceededResponse(limit: number, approved = true) {
  const message = approved
    ? `You have used today's ${limit} AI requests. The coach keeps planning with its built-in rules until tomorrow.`
    : `New accounts get ${limit} AI requests a day until approved, and you've used today's. The coach keeps planning with its built-in rules until tomorrow.`;
  return NextResponse.json({ ok: false, quotaExceeded: true, message }, { status: 429 });
}

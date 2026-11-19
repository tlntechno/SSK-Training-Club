import { readAccountValue, writeAccountValue } from "./accountStore";
import type { TierModelMode } from "./accountTiers";

/**
 * Lightweight usage records for the owner's admin console (user request 2026-11-19). Kept in the accounts store:
 * - `account-seen:<id>`: when an account last opened the app, and which days (last 60) it did. Written at most once
 *   an hour per account, from the auth status check the app makes on open.
 * - `ai-log:<YYYY-MM-DD>`: AI requests that day per model, route and account, for everyone (admins included).
 * Counts are best-effort (two requests in the same instant can count as one); they are for trends, not billing.
 */
export type AiRoute = "coach" | "coach-chat" | "next-set" | "library-exercise";

export interface AccountSeen { lastSeenAt: string; days: string[] }
export interface AiDayLog { total: number; byModel: Partial<Record<TierModelMode, number>>; byRoute: Partial<Record<AiRoute, number>>; byUser: Record<string, number> }

const seenKey = (userId: string) => `account-seen:${userId}`;
const aiLogKey = (day: string) => `ai-log:${day}`;
export const dayKey = (date: Date) => date.toISOString().slice(0, 10);

export async function readAccountSeen(userId: string) {
  return readAccountValue<AccountSeen>(seenKey(userId));
}

export async function recordAccountSeen(userId: string, now = new Date()) {
  const seen = await readAccountSeen(userId);
  const today = dayKey(now);
  const fresh = seen && seen.days.at(-1) === today && now.getTime() - Date.parse(seen.lastSeenAt) < 60 * 60 * 1000;
  if (fresh) return;
  const days = [...(seen?.days ?? []).filter((day) => day !== today), today].slice(-60);
  await writeAccountValue(seenKey(userId), { lastSeenAt: now.toISOString(), days } satisfies AccountSeen);
}

export async function readAiDayLog(day: string) {
  return (await readAccountValue<AiDayLog>(aiLogKey(day))) ?? { total: 0, byModel: {}, byRoute: {}, byUser: {} };
}

export async function logAiRequest(entry: { userId: string; mode: TierModelMode; route?: AiRoute }, now = new Date()) {
  const day = dayKey(now);
  const log = await readAiDayLog(day);
  log.total += 1;
  log.byModel[entry.mode] = (log.byModel[entry.mode] ?? 0) + 1;
  if (entry.route) log.byRoute[entry.route] = (log.byRoute[entry.route] ?? 0) + 1;
  log.byUser[entry.userId] = (log.byUser[entry.userId] ?? 0) + 1;
  await writeAccountValue(aiLogKey(day), log);
}

/** The last `days` days, oldest first, as YYYY-MM-DD (UTC, matching the AI quota days). */
export function lastDays(days: number, now = new Date()) {
  return Array.from({ length: days }, (_, index) => dayKey(new Date(now.getTime() - (days - 1 - index) * 86_400_000)));
}

import { NextResponse } from "next/server";
import { deleteAccountValue, readAccountValue, writeAccountValue } from "./accountStore";
import { ACCOUNT_TIERS, CALIBRATION_REWARD_DAYS, asTierModelMode, higherTier, isAccountTier, pickTierModel, tierModelLimits, type AccountAllowance, type AccountTier, type TierModelLimits, type TierModelMode } from "./accountTiers";
import type { TrainingUser } from "./serverAuth";
import { logAiRequest, type AiRoute } from "./adminStats";

/**
 * Server-side daily AI budget per account, by plan (user decisions 2026-11-18/19). Admins (the owner, plus accounts
 * with the admin flag in the accounts store) are not limited here: their in-app daily limit applies, and only they can
 * change it. Everyone else gets their plan's requests per model per UTC day (see accountTiers.ts). An account with no
 * stored plan is Free, or Premium if it was approved before plans existed. Earning the coach calibration reward gives
 * Premium for 7 days on top of the stored plan.
 */
const approvalKey = (userId: string) => `ai-approved:${userId}`;
const adminKey = (userId: string) => `account-admin:${userId}`;
const tierKey = (userId: string) => `account-tier:${userId}`;
const rewardKey = (userId: string) => `ai-premium-reward:${userId}`;
const interestKey = (userId: string) => `tier-interest:${userId}`;
const usageKey = (userId: string, now: Date, mode: TierModelMode) => `ai-quota:${userId}:${now.toISOString().slice(0, 10)}:${mode}`;

export interface StoredTier { tier: AccountTier; grantedBy?: string; grantedAt: string; until?: string; /** Shown to the user in the upgrade welcome. */ message?: string }
export interface CalibrationReward { grantedAt: string; until: string; /** "owner": a week given from the admin console. */ by?: "owner"; message?: string }
export interface TierInterest { tier: AccountTier; at: string }

const env = () => process.env as Record<string, string | undefined>;

/** Luna requests a day on Premium (kept for older callers and the accounts panel). */
export function aiDailyLimit() {
  return tierModelLimits("premium", env()).aiAssistCheap;
}

/** Luna requests a day on Free. */
export function aiTrialLimit() {
  return tierModelLimits("free", env()).aiAssistCheap;
}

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

/** Set an account's plan. Free clears both the plan and the old approval, so the account really is Free. */
export async function setAccountTier(userId: string, tier: AccountTier, options: { grantedBy?: string; until?: string; message?: string } = {}, now = new Date()) {
  if (tier === "free") {
    await deleteAccountValue(tierKey(userId));
    await deleteAccountValue(approvalKey(userId));
    return;
  }
  const value: StoredTier = { tier, grantedAt: now.toISOString(), ...(options.grantedBy ? { grantedBy: options.grantedBy } : {}), ...(options.until ? { until: options.until } : {}), ...(options.message ? { message: options.message } : {}) };
  await writeAccountValue(tierKey(userId), value);
}

export async function calibrationReward(userId: string) {
  return readAccountValue<CalibrationReward>(rewardKey(userId));
}

/** Gives the 7-day Premium reward once per account. Returns the reward and whether this call granted it. */
export async function grantCalibrationReward(userId: string, now = new Date()) {
  const existing = await calibrationReward(userId);
  if (existing) return { reward: existing, granted: false };
  const reward: CalibrationReward = { grantedAt: now.toISOString(), until: new Date(now.getTime() + CALIBRATION_REWARD_DAYS * 24 * 60 * 60 * 1000).toISOString() };
  await writeAccountValue(rewardKey(userId), reward);
  return { reward, granted: true };
}

export async function tierInterest(userId: string) {
  return readAccountValue<TierInterest>(interestKey(userId));
}

export async function setTierInterest(userId: string, tier: AccountTier | null, now = new Date()) {
  if (tier) await writeAccountValue(interestKey(userId), { tier, at: now.toISOString() } satisfies TierInterest);
  else await deleteAccountValue(interestKey(userId));
}

/** The plan in effect now: the stored plan (or the old approval), raised to Premium during an active reward week. */
export async function accountTier(userId: string, now = new Date()) {
  const [stored, approved, reward] = await Promise.all([readAccountValue<StoredTier>(tierKey(userId)), isAccountApproved(userId), calibrationReward(userId)]);
  const storedActive = stored && isAccountTier(stored.tier) && (!stored.until || stored.until > now.toISOString()) ? stored : null;
  const baseTier: AccountTier = storedActive?.tier ?? (approved ? "premium" : "free");
  const rewardActive = reward && reward.until > now.toISOString() ? reward : null;
  const tier = rewardActive ? higherTier(baseTier, "premium") : baseTier;
  // Why the account has a paid plan right now, so the app can say thanks once (2026-11-20).
  const grant: AccountAllowance["grant"] = storedActive && storedActive.tier !== "free"
    ? { id: `plan:${storedActive.tier}:${storedActive.grantedAt}`, kind: "plan", tier: storedActive.tier, until: storedActive.until ?? null, message: storedActive.message ?? null }
    : rewardActive
      ? { id: `week:${rewardActive.grantedAt}`, kind: rewardActive.by === "owner" ? "week" : "calibration", tier: "premium", until: rewardActive.until, message: rewardActive.message ?? null }
      : null;
  return { tier, baseTier, approved: baseTier !== "free", tierUntil: storedActive?.until ?? null, rewardUntil: rewardActive?.until ?? null, rewardEarned: Boolean(reward), grant };
}

async function usageByModel(userId: string, now: Date): Promise<TierModelLimits> {
  const [cheap, sol, astra] = await Promise.all((["aiAssistCheap", "aiAssistSol", "aiAssistQuality"] as const).map(async (mode) => (await readAccountValue<number>(usageKey(userId, now, mode))) ?? 0));
  return { aiAssistCheap: cheap, aiAssistSol: sol, aiAssistQuality: astra };
}

/** An account's plan and today's AI use. `limit` and `usedToday` are totals over all models. */
export async function aiAllowance(userId: string, now = new Date()) {
  const plan = await accountTier(userId, now);
  const limits = tierModelLimits(plan.tier, env());
  const used = await usageByModel(userId, now);
  const total = (values: TierModelLimits) => values.aiAssistCheap + values.aiAssistSol + values.aiAssistQuality;
  return { ...plan, limits, used, limit: total(limits), usedToday: total(used) };
}

export async function aiUsageToday(userId: string, now = new Date()) {
  return (await aiAllowance(userId, now)).usedToday;
}

export type AiQuotaResult =
  | { ok: true; mode: TierModelMode | undefined; downgraded?: boolean; remaining?: number }
  | { ok: false; limit: number; approved: boolean; tier: AccountTier; reason?: "burst" | "ceiling" };

/**
 * Limits against misuse that hold for every account, admins and the owner included (2026-11-20): at most a few AI
 * requests a minute, and a hard daily ceiling. Counted in the shared store, so they hold across server instances
 * (the per-route limits in memory only hold within one). Plans' daily quotas come on top of this for everyone else.
 */
export const AI_ABUSE_LIMITS = {
  perMinute: Number(process.env.AI_MAX_PER_MINUTE) || 6,
  perDayCeiling: Number(process.env.AI_DAILY_CEILING) || 200
};

async function aiAbuseGuard(userId: string, now: Date): Promise<"burst" | "ceiling" | null> {
  const minuteKey = `ai-burst:${userId}:${now.toISOString().slice(0, 16)}`;
  const dayKey = `ai-day-all:${userId}:${now.toISOString().slice(0, 10)}`;
  const [minute, day] = await Promise.all([readAccountValue<number>(minuteKey), readAccountValue<number>(dayKey)]);
  if ((day ?? 0) >= AI_ABUSE_LIMITS.perDayCeiling) return "ceiling";
  if ((minute ?? 0) >= AI_ABUSE_LIMITS.perMinute) return "burst";
  await Promise.all([writeAccountValue(minuteKey, (minute ?? 0) + 1), writeAccountValue(dayKey, (day ?? 0) + 1)]);
  return null;
}

/** Background AI jobs belong to the account that started them; nobody else can poll or cancel them. */
export async function recordAiJobOwner(jobId: string, userId: string, meta: { attempt?: number } = {}) {
  await writeAccountValue(`ai-job:${jobId}`, { userId, at: new Date().toISOString(), ...meta });
}

/** Which try a background plan job is (2026-12-03): 2 for the one re-run with feedback, so it never retries again. */
export async function aiJobAttempt(jobId: string) {
  const job = await readAccountValue<{ attempt?: number }>(`ai-job:${jobId}`);
  return job?.attempt === 2 ? 2 : 1;
}

export async function aiJobBelongsTo(jobId: string, user: TrainingUser) {
  if (user.owner) return true;
  const job = await readAccountValue<{ userId: string }>(`ai-job:${jobId}`);
  return job?.userId === user.id;
}

/**
 * Counts one AI request and picks its model. Admins keep the model they asked for. Everyone else gets the requested
 * model if their plan has requests left on it, otherwise the next model down; with nothing left the request is refused.
 */
export async function consumeAiQuota(user: TrainingUser, requestedMode?: unknown, now = new Date(), route?: AiRoute): Promise<AiQuotaResult> {
  // Usage for the owner's admin console; never blocks or fails the request.
  const log = (mode: TierModelMode) => logAiRequest({ userId: user.id, mode, route }, now).catch(() => undefined);
  const abuse = await aiAbuseGuard(user.id, now);
  if (abuse) {
    const allowance = await aiAllowance(user.id, now);
    return { ok: false, limit: abuse === "burst" ? AI_ABUSE_LIMITS.perMinute : AI_ABUSE_LIMITS.perDayCeiling, approved: allowance.approved, tier: allowance.tier, reason: abuse };
  }
  if (user.owner || user.admin) {
    await log(asTierModelMode(requestedMode));
    return { ok: true, mode: requestedMode === undefined ? undefined : asTierModelMode(requestedMode) };
  }
  const allowance = await aiAllowance(user.id, now);
  const requested = asTierModelMode(requestedMode);
  const mode = pickTierModel(requested, allowance.limits, allowance.used);
  if (!mode) return { ok: false, limit: allowance.limit, approved: allowance.approved, tier: allowance.tier };
  await writeAccountValue(usageKey(user.id, now, mode), allowance.used[mode] + 1);
  await log(mode);
  return { ok: true, mode, downgraded: mode !== requested, remaining: allowance.limits[mode] - allowance.used[mode] - 1 };
}

export function aiQuotaExceededResponse(limit: number, approved = true, tier: AccountTier = approved ? "premium" : "free", reason?: "burst" | "ceiling") {
  if (reason === "burst") return NextResponse.json({ ok: false, quotaExceeded: true, rateLimited: true, message: "That's a lot of AI requests in a short time. Wait a minute and try again; the coach keeps working meanwhile." }, { status: 429 });
  if (reason === "ceiling") return NextResponse.json({ ok: false, quotaExceeded: true, message: "This account has reached today's safety limit for AI requests. The coach keeps planning with its built-in rules until tomorrow." }, { status: 429 });
  const message = tier === "free"
    ? `The Free plan includes ${limit} AI requests a day, and you've used today's. The coach keeps planning with its built-in rules until tomorrow. Premium and Pro include more.`
    : `You have used today's ${limit} AI requests on ${ACCOUNT_TIERS[tier].label}. The coach keeps planning with its built-in rules until tomorrow.`;
  return NextResponse.json({ ok: false, quotaExceeded: true, message }, { status: 429 });
}

/** The owner gives an account a Premium week by hand (admin console). Replaces any reward week in progress. */
export async function giveRewardWeek(userId: string, now = new Date(), message?: string) {
  const reward: CalibrationReward = { grantedAt: now.toISOString(), until: new Date(now.getTime() + CALIBRATION_REWARD_DAYS * 24 * 60 * 60 * 1000).toISOString(), by: "owner", ...(message ? { message } : {}) };
  await writeAccountValue(rewardKey(userId), reward);
  return reward;
}

import { aiAllowance, isAccountAdmin, tierInterest } from "./aiQuota";
import { estimateAiCost, type AiCostWorkload } from "./aiCosts";
import { loadAiStatRecords, measuredAverages, measuredCost, type AiCallKind, type DayRecord } from "./aiStats";
import { COACH_MODELS } from "./coachModels";
import { TIER_MODEL_STEP_DOWN, type AccountAllowance, type TierModelMode } from "./accountTiers";
import { dayKey, lastDays, readAccountSeen, readAiDayLog, type AiDayLog, type AiRoute } from "./adminStats";
import { listSparkAccounts } from "./authAdapter";
import { getCoachCalibration } from "./coachCalibration";
import { exercises } from "./seed";
import { summarizeCoachLearning, type CoachLearningSummary } from "./progressionLearning";
import { OWNER_STORE_KEY, readTrainingSyncRecord } from "./serverSyncStore";

/**
 * The owner's admin console data (user request 2026-11-19): every account with its plan, activity and training,
 * plus usage trends and system status. Server only. Reads one training record per account, which is fine for the
 * handful of accounts Spark has; it would need paging and caching for hundreds.
 */
export interface AdminUserRow extends AccountAllowance {
  id: string;
  email: string;
  name?: string;
  createdAt?: string;
  owner: boolean;
  admin: boolean;
  interest: { tier: string; at: string } | null;
  lastSeenAt: string | null;
  activeDays30: number;
  workoutsCompleted: number;
  workouts7d: number;
  lastWorkoutAt: string | null;
  checkIns7d: number;
  calibrationPercent: number | null;
  setupDone: boolean;
  ai7d: number;
  /** Measured AI cost in USD over 7 days (from OpenAI's usage, since 2026-11-25). */
  aiCostMeasured7d: number;
  /** What the coach has learned about this user's step sizes, and where the rules miss (2026-12-03). */
  coachLearning: CoachLearningSummary | null;
}

/**
 * AI cost: `measured` is what OpenAI's usage says the recorded calls cost; `low`/`high` add an estimate for requests
 * without a measurement (before 2026-11-25, or calls that never returned), so they include `measured`.
 */
export interface AiCostFigure { measured: number; low: number; high: number; estimatedRequests: number }

export interface AdminOverview {
  generatedAt: string;
  users: AdminUserRow[];
  totals: {
    accounts: number;
    newAccounts7d: number;
    activeToday: number;
    active7d: number;
    workouts7d: number;
    aiToday: number;
    ai7d: number;
    aiCost7d: AiCostFigure;
    aiCost30d: AiCostFigure;
    paidPlans: number;
    waitlist: number;
  };
  /** Oldest first, one entry per UTC day. */
  daily: Array<{ day: string; signups: number; active: number; workouts: number; ai: Record<TierModelMode, number> }>;
  aiByRoute30d: Record<AiRoute, number>;
  system: Array<{ id: string; label: string; ok: boolean; detail: string }>;
}

const ROUTE_WORKLOAD: Record<AiRoute, AiCostWorkload> = { coach: "workout", "coach-chat": "chat", "next-set": "nextSet", "library-exercise": "exercise" };

const ROUTE_KIND: Record<AiRoute, AiCallKind> = { coach: "plan", "coach-chat": "chat", "next-set": "nextSet", "library-exercise": "exercise" };

/**
 * Cost per day (2026-11-26: "the admin estimate should be roughly right"). Measured cost from aiStats where it exists;
 * requests counted on a day beyond its measured calls are estimated. Each estimate uses the measured average cost
 * per call for that kind + model once 20+ calls are measured, else typical token use with cached-input pricing.
 */
export function costOf(logs: Array<{ day: string; log: AiDayLog }>, statsByDay: Map<string, DayRecord[]>, averages: Map<string, number>): AiCostFigure {
  const routes = Object.entries(logs.reduce<Partial<Record<AiRoute, number>>>((all, { log }) => {
    for (const [route, count] of Object.entries(log.byRoute)) all[route as AiRoute] = (all[route as AiRoute] ?? 0) + (count ?? 0);
    return all;
  }, {})) as Array<[AiRoute, number]>;
  const routeTotal = routes.reduce((sum, [, count]) => sum + count, 0);
  // Requests are counted per model and per route, not both together: spread each model's requests over the route mix.
  const mix: Array<[AiRoute, number]> = routeTotal ? routes.map(([route, count]) => [route, count / routeTotal]) : [["coach", 1]];
  const figure: AiCostFigure = { measured: 0, low: 0, high: 0, estimatedRequests: 0 };
  for (const { day, log } of logs) {
    const measured = measuredCost(statsByDay.get(day) ?? []);
    figure.measured += measured.costUsd;
    const unmeasured = Math.max(0, log.total - measured.calls);
    if (!unmeasured || !log.total) continue;
    figure.estimatedRequests += unmeasured;
    const share = unmeasured / log.total;
    for (const [mode, count] of Object.entries(log.byModel) as Array<[TierModelMode, number]>) {
      const modelId = COACH_MODELS.find((model) => model.mode === mode)?.id;
      for (const [route, routeShare] of mix) {
        const requests = count * routeShare * share;
        const average = modelId ? averages.get(`${ROUTE_KIND[route]}|${modelId}`) : undefined;
        const estimate = average !== undefined ? { low: average, high: average } : estimateAiCost(mode, ROUTE_WORKLOAD[route]);
        figure.low += (estimate?.low ?? 0) * requests;
        figure.high += (estimate?.high ?? 0) * requests;
      }
    }
  }
  figure.low += figure.measured;
  figure.high += figure.measured;
  return figure;
}

export async function buildAdminOverview(now = new Date()): Promise<AdminOverview> {
  const days30 = lastDays(30, now);
  const days7 = new Set(days30.slice(-7));
  const today = dayKey(now);
  const ownerEmail = process.env.TRAINING_OWNER_EMAIL?.trim().toLowerCase();
  const [accounts, logs, statRecords] = await Promise.all([listSparkAccounts(), Promise.all(days30.map((day) => readAiDayLog(day))), loadAiStatRecords(30, undefined, now).catch(() => [] as DayRecord[])]);
  const statsByDay = new Map<string, DayRecord[]>();
  for (const record of statRecords) statsByDay.set(record.day, [...(statsByDay.get(record.day) ?? []), record]);
  const averages = measuredAverages(statRecords);
  const logByDay = new Map(days30.map((day, index) => [day, logs[index]]));
  const sevenDayLogs = days30.slice(-7).map((day) => logByDay.get(day)!);

  const daily = days30.map((day) => ({ day, signups: 0, active: 0, workouts: 0, ai: { aiAssistCheap: 0, aiAssistSol: 0, aiAssistQuality: 0 } as Record<TierModelMode, number> }));
  const dailyByDay = new Map(daily.map((entry) => [entry.day, entry]));
  for (const [day, log] of logByDay) {
    const entry = dailyByDay.get(day)!;
    for (const mode of TIER_MODEL_STEP_DOWN) entry.ai[mode] = log.byModel[mode] ?? 0;
  }

  const users = await Promise.all(accounts.map(async (account): Promise<AdminUserRow> => {
    const owner = Boolean(ownerEmail && account.email.toLowerCase() === ownerEmail);
    const [allowance, admin, interest, seen, record] = await Promise.all([
      aiAllowance(account.id, now),
      isAccountAdmin(account.id),
      tierInterest(account.id),
      readAccountSeen(account.id),
      readTrainingSyncRecord(owner ? OWNER_STORE_KEY : `user-${account.id}`).catch(() => null)
    ]);
    const backup = record?.backup;
    const completed = (backup?.workouts ?? []).filter((workout) => workout.completed);
    const workoutDay = (iso: string) => iso.slice(0, 10);
    for (const workout of completed) {
      const entry = dailyByDay.get(workoutDay(workout.completedAt ?? workout.date));
      if (entry) entry.workouts += 1;
    }
    for (const day of seen?.days ?? []) {
      const entry = dailyByDay.get(day);
      if (entry) entry.active += 1;
    }
    if (account.createdAt) {
      const entry = dailyByDay.get(workoutDay(account.createdAt));
      if (entry) entry.signups += 1;
    }
    const lastWorkout = completed.map((workout) => workout.completedAt ?? workout.date).sort().at(-1) ?? null;
    let calibrationPercent: number | null = null;
    if (backup) {
      try { calibrationPercent = getCoachCalibration(backup, [...exercises, ...(backup.customExercises ?? [])], now).percent; } catch { calibrationPercent = null; }
    }
    return {
      ...allowance,
      id: account.id,
      email: account.email,
      name: account.name,
      createdAt: account.createdAt,
      owner,
      admin: owner || admin,
      interest,
      lastSeenAt: seen?.lastSeenAt ?? null,
      activeDays30: (seen?.days ?? []).filter((day) => days30.includes(day)).length,
      workoutsCompleted: completed.length,
      workouts7d: completed.filter((workout) => days7.has(workoutDay(workout.completedAt ?? workout.date))).length,
      lastWorkoutAt: lastWorkout,
      checkIns7d: (backup?.readiness ?? []).filter((checkIn) => days7.has(workoutDay(checkIn.date))).length,
      calibrationPercent,
      setupDone: Boolean(backup?.profile.setupCompletedAt) || completed.length > 0,
      ai7d: sevenDayLogs.reduce((sum, log) => sum + (log.byUser[account.id] ?? 0), 0),
      aiCostMeasured7d: measuredCost(statRecords.filter((item) => item.userId === account.id && days7.has(item.day))).costUsd,
      coachLearning: (() => { try { return backup ? summarizeCoachLearning(backup.workouts ?? [], now) : null; } catch { return null; } })()
    };
  }));

  const aiByRoute30d = { coach: 0, "coach-chat": 0, "next-set": 0, "library-exercise": 0 } as Record<AiRoute, number>;
  for (const log of logs) for (const [route, count] of Object.entries(log.byRoute)) aiByRoute30d[route as AiRoute] += count ?? 0;

  const env = process.env;
  const system = [
    { id: "accounts", label: "Accounts", ok: Boolean(env.AUTH_SECRET), detail: env.AUTH_SECRET ? "Sign-in sessions are signed" : "AUTH_SECRET is missing" },
    { id: "google", label: "Google sign-in", ok: Boolean(env.AUTH_GOOGLE_ID && env.AUTH_GOOGLE_SECRET), detail: env.AUTH_GOOGLE_ID ? "Configured" : "AUTH_GOOGLE_ID / AUTH_GOOGLE_SECRET missing" },
    { id: "email", label: "Email sign-in links", ok: Boolean(env.AUTH_RESEND_KEY), detail: env.AUTH_RESEND_KEY ? `Sent from ${env.AUTH_EMAIL_FROM ?? "the default sender"}` : "AUTH_RESEND_KEY missing" },
    { id: "owner", label: "Owner account", ok: Boolean(ownerEmail), detail: ownerEmail ? "TRAINING_OWNER_EMAIL is set" : "TRAINING_OWNER_EMAIL missing" },
    { id: "ai", label: "AI coach", ok: Boolean(env.OPENAI_API_KEY), detail: env.OPENAI_API_KEY ? "OpenAI key present" : "OPENAI_API_KEY missing: the coach uses its built-in rules" },
    { id: "access-code", label: "Access code", ok: Boolean(env.TRAINING_ACCESS_CODE && env.TRAINING_AUTH_SECRET), detail: env.TRAINING_ACCESS_CODE ? "Owner fallback sign-in works" : "Not set" }
  ];

  return {
    generatedAt: now.toISOString(),
    users,
    totals: {
      accounts: users.length,
      newAccounts7d: users.filter((user) => user.createdAt && days7.has(user.createdAt.slice(0, 10))).length,
      activeToday: users.filter((user) => user.lastSeenAt?.slice(0, 10) === today).length,
      active7d: users.filter((user) => user.lastSeenAt && days7.has(user.lastSeenAt.slice(0, 10))).length,
      workouts7d: users.reduce((sum, user) => sum + user.workouts7d, 0),
      aiToday: logByDay.get(today)?.total ?? 0,
      ai7d: sevenDayLogs.reduce((sum, log) => sum + log.total, 0),
      aiCost7d: costOf(days30.slice(-7).map((day) => ({ day, log: logByDay.get(day)! })), statsByDay, averages),
      aiCost30d: costOf(days30.map((day) => ({ day, log: logByDay.get(day)! })), statsByDay, averages),
      paidPlans: users.filter((user) => !user.owner && !user.admin && user.baseTier !== "free").length,
      waitlist: users.filter((user) => user.interest && user.baseTier === "free").length
    },
    daily,
    aiByRoute30d,
    system
  };
}

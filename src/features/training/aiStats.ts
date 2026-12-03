import { listAccountKeys, readAccountValue, writeAccountValue, deleteAccountValue } from "./accountStore";
import { COACH_MODELS } from "./coachModels";

/**
 * AI quality and cost for the admin console (2026-11-25): how often AI answers are used or refused, how fast and how
 * expensive they are, and how users react to suggestions, split by how well the coach knows them (calibration).
 * Only counts and timings, never content. One record per day and account (`ai-stats:<day>:<userId>`), kept 90 days.
 */
export type AiCallKind = "plan" | "nextSet" | "chat" | "exercise";
export type AiReaction = "applied" | "skipped" | "adjusted" | "good" | "tooLight" | "tooHeavy" | "choseAi" | "choseLocal" | "regenerated";
export type ProfilingLevel = "low" | "mid" | "full";

export interface AiUsage { inputTokens: number; cachedTokens: number; outputTokens: number }

interface CallBucket {
  calls: number;
  outcomes: Record<string, number>;
  /** Latencies in ms, at most 200 per day and bucket. */
  latencies: number[];
  inputTokens: number;
  cachedTokens: number;
  outputTokens: number;
  costUsd: number;
}

export interface DayRecord {
  day: string;
  userId: string;
  calls: Record<string, CallBucket>;
  reactions: Record<string, number>;
}

const KEEP_DAYS = 90;
const key = (day: string, userId: string) => `ai-stats:${day}:${userId}`;
const today = (now: Date) => now.toISOString().slice(0, 10);

export const profilingLevel = (percent: number | undefined): ProfilingLevel => (typeof percent !== "number" ? "low" : percent >= 100 ? "full" : percent >= 50 ? "mid" : "low");

/** OpenAI Responses `usage` in a stable shape (missing fields count as 0). */
export function readUsage(payload: unknown): AiUsage | undefined {
  const usage = (payload as { usage?: { input_tokens?: number; output_tokens?: number; input_tokens_details?: { cached_tokens?: number } } } | null)?.usage;
  if (!usage) return undefined;
  return { inputTokens: Number(usage.input_tokens) || 0, cachedTokens: Number(usage.input_tokens_details?.cached_tokens) || 0, outputTokens: Number(usage.output_tokens) || 0 };
}

export function usageCostUsd(model: string, usage: AiUsage | undefined) {
  const price = COACH_MODELS.find((item) => item.id === model);
  if (!price || !usage) return 0;
  const uncached = Math.max(0, usage.inputTokens - usage.cachedTokens);
  return (uncached * price.inputUsdPerMillion + usage.cachedTokens * price.cachedInputUsdPerMillion + usage.outputTokens * price.outputUsdPerMillion) / 1_000_000;
}

async function update(userId: string, now: Date, change: (record: DayRecord) => void) {
  const day = today(now);
  const record = (await readAccountValue<DayRecord>(key(day, userId))) ?? { day, userId, calls: {}, reactions: {} };
  change(record);
  await writeAccountValue(key(day, userId), record);
}

export async function recordAiCall(input: { userId: string; kind: AiCallKind; model: string; outcome: string; latencyMs: number; usage?: AiUsage }, now = new Date()) {
  await update(input.userId, now, (record) => {
    const bucketKey = `${input.kind}|${input.model}`;
    const bucket = (record.calls[bucketKey] ??= { calls: 0, outcomes: {}, latencies: [], inputTokens: 0, cachedTokens: 0, outputTokens: 0, costUsd: 0 });
    bucket.calls += 1;
    const outcome = input.outcome.slice(0, 60);
    bucket.outcomes[outcome] = (bucket.outcomes[outcome] ?? 0) + 1;
    if (bucket.latencies.length < 200 && Number.isFinite(input.latencyMs)) bucket.latencies.push(Math.round(input.latencyMs));
    bucket.inputTokens += input.usage?.inputTokens ?? 0;
    bucket.cachedTokens += input.usage?.cachedTokens ?? 0;
    bucket.outputTokens += input.usage?.outputTokens ?? 0;
    bucket.costUsd += usageCostUsd(input.model, input.usage);
  });
}

export async function recordAiReaction(input: { userId: string; kind: AiCallKind; source: "ai" | "rules"; level: ProfilingLevel; reaction: AiReaction }, now = new Date()) {
  await update(input.userId, now, (record) => {
    const reactionKey = `${input.kind}|${input.source}|${input.level}|${input.reaction}`;
    record.reactions[reactionKey] = (record.reactions[reactionKey] ?? 0) + 1;
  });
}

/** Never lets stats break or slow the request: written after the response (Next's `after`). */
export async function recordAiCallAfter(input: Parameters<typeof recordAiCall>[0]) {
  try {
    const { after } = await import("next/server");
    after(async () => { try { await recordAiCall(input); } catch { /* best effort */ } });
  } catch {
    try { await recordAiCall(input); } catch { /* best effort */ }
  }
}

export interface AiCallSummary {
  kind: AiCallKind;
  model: string;
  calls: number;
  /** Answers the user got: calls minus first tries that were re-run (a re-run plan counts once). */
  answers: number;
  /** Share of answers used: passed first time, after visible repairs, or after the one re-run. */
  okRate: number;
  /** Share of answers that passed on the first try (with or without repairs). */
  firstTryRate: number;
  /** Share of answers that needed the re-run with feedback. */
  retriedRate: number;
  outcomes: Array<{ outcome: string; count: number }>;
  medianMs?: number;
  p90Ms?: number;
  avgInputTokens: number;
  cachedShare: number;
  avgOutputTokens: number;
  avgCostUsd: number;
  totalCostUsd: number;
}
export interface AiReactionSummary { kind: AiCallKind; source: "ai" | "rules"; level: ProfilingLevel; counts: Partial<Record<AiReaction, number>> }
export interface AiStatsSummary { days: number; calls: AiCallSummary[]; reactions: AiReactionSummary[]; totalCostUsd: number }

const percentile = (values: number[], share: number) => {
  if (!values.length) return undefined;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.floor(share * (sorted.length - 1) + 0.5))];
};

export function summarizeAiStats(records: DayRecord[], days: number): AiStatsSummary {
  const calls = new Map<string, CallBucket>();
  const reactions = new Map<string, Partial<Record<AiReaction, number>>>();
  for (const record of records) {
    for (const [bucketKey, bucket] of Object.entries(record.calls ?? {})) {
      const total = calls.get(bucketKey) ?? { calls: 0, outcomes: {}, latencies: [], inputTokens: 0, cachedTokens: 0, outputTokens: 0, costUsd: 0 };
      total.calls += bucket.calls;
      for (const [outcome, count] of Object.entries(bucket.outcomes)) total.outcomes[outcome] = (total.outcomes[outcome] ?? 0) + count;
      total.latencies.push(...bucket.latencies);
      total.inputTokens += bucket.inputTokens;
      total.cachedTokens += bucket.cachedTokens;
      total.outputTokens += bucket.outputTokens;
      total.costUsd += bucket.costUsd;
      calls.set(bucketKey, total);
    }
    for (const [reactionKey, count] of Object.entries(record.reactions ?? {})) {
      const [kind, source, level, reaction] = reactionKey.split("|");
      const groupKey = `${kind}|${source}|${level}`;
      const group = reactions.get(groupKey) ?? {};
      group[reaction as AiReaction] = (group[reaction as AiReaction] ?? 0) + count;
      reactions.set(groupKey, group);
    }
  }
  const callSummaries = [...calls.entries()].map(([bucketKey, bucket]) => {
    const [kind, model] = bucketKey.split("|");
    const count = (prefix: string) => Object.entries(bucket.outcomes).reduce((total, [outcome, value]) => total + (outcome === prefix || outcome.startsWith(`${prefix}:`) ? value : 0), 0);
    const retries = count("retry");
    const answers = Math.max(0, bucket.calls - retries);
    const firstTry = count("ok") + count("repaired");
    return {
      kind: kind as AiCallKind,
      model,
      calls: bucket.calls,
      answers,
      okRate: answers ? (firstTry + count("retried_ok")) / answers : 0,
      firstTryRate: answers ? firstTry / answers : 0,
      retriedRate: answers ? retries / answers : 0,
      outcomes: Object.entries(bucket.outcomes).map(([outcome, count]) => ({ outcome, count })).sort((a, b) => b.count - a.count),
      medianMs: percentile(bucket.latencies, 0.5),
      p90Ms: percentile(bucket.latencies, 0.9),
      avgInputTokens: bucket.calls ? Math.round(bucket.inputTokens / bucket.calls) : 0,
      cachedShare: bucket.inputTokens ? bucket.cachedTokens / bucket.inputTokens : 0,
      avgOutputTokens: bucket.calls ? Math.round(bucket.outputTokens / bucket.calls) : 0,
      avgCostUsd: bucket.calls ? bucket.costUsd / bucket.calls : 0,
      totalCostUsd: bucket.costUsd
    };
  }).sort((a, b) => b.calls - a.calls);
  const reactionSummaries = [...reactions.entries()].map(([groupKey, counts]) => {
    const [kind, source, level] = groupKey.split("|");
    return { kind: kind as AiCallKind, source: source as "ai" | "rules", level: level as ProfilingLevel, counts };
  });
  return { days, calls: callSummaries, reactions: reactionSummaries, totalCostUsd: callSummaries.reduce((total, item) => total + item.totalCostUsd, 0) };
}

/** The raw day records for the last `days` days (everyone, or one account). Records older than 90 days are removed. */
export async function loadAiStatRecords(days: number, userId?: string, now = new Date()): Promise<DayRecord[]> {
  const keys = await listAccountKeys("ai-stats:");
  const cutoff = new Date(now.getTime() - (days - 1) * 86400000).toISOString().slice(0, 10);
  const expired = new Date(now.getTime() - KEEP_DAYS * 86400000).toISOString().slice(0, 10);
  const wanted: string[] = [];
  for (const item of keys) {
    const [, day, id] = item.split(":");
    if (!day) continue;
    if (day < expired) { void deleteAccountValue(item).catch(() => undefined); continue; }
    if (day >= cutoff && (!userId || id === userId)) wanted.push(item);
  }
  return (await Promise.all(wanted.map((item) => readAccountValue<DayRecord>(item)))).filter((record): record is DayRecord => Boolean(record));
}

/** Stats for the last `days` days, for everyone or one account. */
export async function loadAiStats(days: number, userId?: string, now = new Date()): Promise<AiStatsSummary> {
  return summarizeAiStats(await loadAiStatRecords(days, userId, now), days);
}

/** Measured cost and calls in a set of day records. */
export function measuredCost(records: DayRecord[]) {
  let costUsd = 0;
  let calls = 0;
  for (const record of records) for (const bucket of Object.values(record.calls ?? {})) { costUsd += bucket.costUsd; calls += bucket.calls; }
  return { costUsd, calls };
}

/**
 * Average measured cost per call for each kind + model with enough calls (default 20) to trust, so estimates of
 * requests made without measurements move toward reality as data comes in (2026-11-26).
 */
export function measuredAverages(records: DayRecord[], minCalls = 20) {
  const totals = new Map<string, { calls: number; costUsd: number }>();
  for (const record of records) {
    for (const [bucketKey, bucket] of Object.entries(record.calls ?? {})) {
      const total = totals.get(bucketKey) ?? { calls: 0, costUsd: 0 };
      total.calls += bucket.calls;
      total.costUsd += bucket.costUsd;
      totals.set(bucketKey, total);
    }
  }
  const averages = new Map<string, number>();
  for (const [bucketKey, total] of totals) if (total.calls >= minCalls) averages.set(bucketKey, total.costUsd / total.calls);
  return averages;
}

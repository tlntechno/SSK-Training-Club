"use client";

import { useEffect, useState } from "react";
import { Activity, BarChart3, CheckCircle2, Timer } from "lucide-react";
import { COACH_MODELS } from "@/features/training/coachModels";
import { USD_TO_SEK } from "@/features/training/aiCosts";
import type { AiStatsSummary, ProfilingLevel } from "@/features/training/aiStats";

/**
 * AI quality (2026-11-25): how often AI answers are used or refused and why, how fast and expensive they are, and how
 * users react to suggestions, split by how well the coach knows them. Counts only; data from /api/training/admin/ai-stats.
 */
const KIND_LABELS = { plan: "Workout plans", nextSet: "Next-set suggestions", chat: "Coach chat", exercise: "Library exercises" } as const;
const LEVEL_LABELS: Record<ProfilingLevel, string> = { low: "Coach learning (<50%)", mid: "Partly calibrated (50–99%)", full: "Calibrated (100%)" };
const modelLabel = (id: string) => COACH_MODELS.find((model) => model.id === id)?.label ?? id;
const pct = (value: number) => `${Math.round(value * 100)}%`;
const seconds = (ms?: number) => (typeof ms === "number" ? `${(ms / 1000).toFixed(ms < 10_000 ? 1 : 0)} s` : "–");
const kr = (usd: number) => `${(usd * USD_TO_SEK).toLocaleString("sv-SE", { maximumFractionDigits: usd * USD_TO_SEK < 1 ? 2 : 1 })} kr`;
const OUTCOME_WORDS: Record<string, string> = { ok: "Used", repaired: "Used after repairs", retried_ok: "Used after re-run", http_error: "Provider error", timeout: "Timed out", request_failed: "Request failed", failed: "Provider failed", invalid_output: "Unreadable answer" };
const outcomeLabel = (outcome: string) => OUTCOME_WORDS[outcome] ?? outcome
  .replace(/^retry:/, "Re-run because: ").replace(/^retried_rejected:/, "Refused after re-run: ").replace(/^retried_review:/, "Review only after re-run: ")
  .replace(/^rejected:/, "Refused: ").replace(/^review:/, "Review only: ").replace(/^advice:/, "Advice only: ").replace(/_/g, " ");

export function AiQualityStats({ userId, compact = false }: { userId?: string; compact?: boolean }) {
  const [days, setDays] = useState<7 | 30>(7);
  const [stats, setStats] = useState<AiStatsSummary | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let cancelled = false;
    fetch(`/api/training/admin/ai-stats?days=${days}${userId ? `&userId=${encodeURIComponent(userId)}` : ""}`, { cache: "no-store" })
      .then((response) => response.json())
      .then((body: { ok?: boolean; stats?: AiStatsSummary }) => { if (!cancelled) { setStats(body.stats ?? null); setFailed(!body.ok); } })
      .catch(() => { if (!cancelled) setFailed(true); });
    return () => { cancelled = true; };
  }, [days, userId]);

  const calls = stats?.calls ?? [];
  const totalCalls = calls.reduce((total, item) => total + item.answers, 0);
  const used = calls.reduce((total, item) => total + Math.round(item.okRate * item.answers), 0);
  const plans = calls.filter((item) => item.kind === "plan");
  const planCalls = plans.reduce((total, item) => total + item.calls, 0);
  const planCost = plans.reduce((total, item) => total + item.totalCostUsd, 0);
  const latencies = calls.filter((item) => item.kind === "plan" && typeof item.medianMs === "number");

  return (
    <div className="admin-stack" data-testid={compact ? "admin-user-ai-quality" : "admin-ai-quality"}>
      <div className="admin-segments" role="radiogroup" aria-label="Period">
        {([7, 30] as const).map((value) => <button key={value} type="button" role="radio" aria-checked={days === value} className="admin-button" onClick={() => setDays(value)}>{`Last ${value} days`}</button>)}
      </div>
      {failed ? <p className="admin-muted">Couldn&apos;t load AI quality right now.</p> : null}
      <div className={`admin-kpis ${compact ? "admin-kpis--3" : ""}`}>
        <Kpi icon={Activity} label="AI answers used" value={totalCalls ? pct(used / totalCalls) : "–"} detail={`${used} of ${totalCalls} answers passed the safety checks`} />
        <Kpi icon={Timer} label="Plan time (median)" value={latencies.length ? seconds(latencies[0].medianMs) : "–"} detail={latencies.length ? `p90 ${seconds(latencies[0].p90Ms)} · ${modelLabel(latencies[0].model)}` : "No plans yet"} />
        <Kpi icon={BarChart3} label="Cost per plan" value={planCalls ? kr(planCost / planCalls) : "–"} detail={`Total ${kr(stats?.totalCostUsd ?? 0)} (≈ $${(stats?.totalCostUsd ?? 0).toFixed(3)})`} />
        {compact ? null : <Kpi icon={CheckCircle2} label="Cached input" value={calls.some((item) => item.avgInputTokens) ? pct(calls.reduce((total, item) => total + item.cachedShare * item.avgInputTokens * item.calls, 0) / Math.max(1, calls.reduce((total, item) => total + item.avgInputTokens * item.calls, 0))) : "–"} detail="Share of input read from OpenAI's cache (cheaper, faster)" />}
      </div>

      <section className="admin-card">
        <h3>Calls</h3>
        {calls.length ? (
          <table className="admin-table admin-table--compact">
            <thead><tr><th>What</th><th>Model</th><th className="is-num">Calls</th><th className="is-num">Used</th><th className="is-num">First try</th><th className="is-num">Median</th><th className="is-num">Tokens in / out</th><th className="is-num">Per call</th></tr></thead>
            <tbody>{calls.map((item) => (
              <tr key={`${item.kind}-${item.model}`} data-testid="admin-ai-call-row">
                <td>{KIND_LABELS[item.kind]}</td><td>{modelLabel(item.model)}</td><td className="is-num">{item.calls}</td><td className="is-num">{pct(item.okRate)}</td><td className="is-num" title={`${pct(item.retriedRate)} needed a re-run`}>{pct(item.firstTryRate)}</td>
                <td className="is-num">{seconds(item.medianMs)}</td><td className="is-num">{item.avgInputTokens.toLocaleString("en")} / {item.avgOutputTokens.toLocaleString("en")}</td><td className="is-num">{kr(item.avgCostUsd)}</td>
              </tr>
            ))}</tbody>
          </table>
        ) : <p className="admin-muted">No AI calls in this period.</p>}
        {calls.some((item) => item.outcomes.some((outcome) => outcome.outcome !== "ok")) ? (
          <>
            <h4>Why answers weren&apos;t used</h4>
            <ul className="admin-plain-list">
              {calls.flatMap((item) => item.outcomes.filter((outcome) => outcome.outcome !== "ok").map((outcome) => ({ ...outcome, kind: item.kind }))).sort((a, b) => b.count - a.count).slice(0, 8).map((outcome) => (
                <li key={`${outcome.kind}-${outcome.outcome}`} data-testid="admin-ai-outcome">{KIND_LABELS[outcome.kind]}: {outcomeLabel(outcome.outcome)} <strong>{outcome.count}</strong></li>
              ))}
            </ul>
          </>
        ) : null}
      </section>

      <section className="admin-card">
        <h3>How users react</h3>
        <p className="admin-muted">Split by how well the coach knows the user: early suggestions are expected to miss more.</p>
        {stats?.reactions.length ? (
          <table className="admin-table admin-table--compact">
            <thead><tr><th>What</th><th>From</th><th>Coach knows the user</th><th className="is-num">Applied</th><th className="is-num">Skipped</th><th className="is-num">Adjusted</th><th className="is-num">Good</th><th className="is-num">Too light</th><th className="is-num">Too heavy</th><th className="is-num">Chose</th></tr></thead>
            <tbody>{stats.reactions.sort((a, b) => a.kind.localeCompare(b.kind) || a.level.localeCompare(b.level)).map((row) => (
              <tr key={`${row.kind}-${row.source}-${row.level}`} data-testid="admin-ai-reaction-row">
                <td>{KIND_LABELS[row.kind]}</td><td>{row.source === "ai" ? "AI" : "Rules"}</td><td>{LEVEL_LABELS[row.level]}</td>
                <td className="is-num">{row.counts.applied ?? 0}</td><td className="is-num">{row.counts.skipped ?? 0}</td><td className="is-num">{row.counts.adjusted ?? 0}</td><td className="is-num">{row.counts.good ?? 0}</td>
                <td className="is-num">{row.counts.tooLight ?? 0}</td><td className="is-num">{row.counts.tooHeavy ?? 0}</td><td className="is-num">{(row.counts.choseAi ?? 0) + (row.counts.choseLocal ?? 0)}</td>
              </tr>
            ))}</tbody>
          </table>
        ) : <p className="admin-muted">No reactions in this period.</p>}
      </section>
    </div>
  );
}

function Kpi({ label, value, detail, icon: Icon }: { label: string; value: string; detail: string; icon: typeof Activity }) {
  return (
    <section className="admin-kpi">
      <span><Icon size={16} aria-hidden="true" />{label}</span>
      <strong>{value}</strong>
      <small>{detail}</small>
    </section>
  );
}

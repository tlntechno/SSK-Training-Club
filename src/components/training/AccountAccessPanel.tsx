"use client";

import { useCallback, useEffect, useState } from "react";
import { Check, Sparkles } from "lucide-react";
import "./plan.css";
import { ACCOUNT_TIERS, TIER_MODEL_LABELS, TIER_MODEL_STEP_DOWN, TIER_ORDER, type AccountAllowance, type AccountTier } from "@/features/training/accountTiers";

type Interest = { tier: AccountTier; at: string } | null;
type AccountRow = AccountAllowance & { id: string; email: string; name?: string; createdAt?: string; admin: boolean; interest: Interest };
type AccountsResponse =
  | { ok: true; admin: false; ai: AccountAllowance }
  | { ok: true; admin: true; accounts: AccountRow[] };

const shortDate = (iso?: string | null) => (iso ? new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short" }) : null);
const daysLeft = (iso: string | null) => (iso ? Math.max(1, Math.ceil((Date.parse(iso) - Date.now()) / 86_400_000)) : 0);

/**
 * Plans in Profile (user decision 2026-11-19). Everyone sees their plan, today's AI use per model, and what Premium and
 * Pro add; paid plans are "coming soon", so Upgrade records interest. Accounts and plans are managed in the owner's
 * admin console (/training/admin), not here.
 */
export function AccountAccessPanel({ interest: initialInterest = null }: { interest?: Interest }) {
  const [data, setData] = useState<AccountsResponse | null>(null);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [interest, setInterest] = useState<Interest>(initialInterest);

  const load = useCallback(async () => {
    try {
      const response = await fetch("/api/training/accounts", { cache: "no-store" });
      const body = await response.json().catch(() => null);
      if (!response.ok || !body?.ok) throw new Error(body?.message ?? "Could not load your plan.");
      setData(body as AccountsResponse);
      setError("");
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Could not load your plan.");
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- loads once from the server when Profile opens
    void load();
  }, [load]);

  const markInterest = async (tier: AccountTier | null) => {
    setBusyId("interest");
    try {
      const response = await fetch("/api/training/plan/interest", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ tier }) });
      const body = await response.json().catch(() => null);
      if (!response.ok || !body?.ok) throw new Error(body?.message ?? "Could not save.");
      setInterest(body.interest ?? null);
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Could not save.");
    } finally {
      setBusyId(null);
    }
  };

  if (!data && !error) return null;

  const summary = !data
    ? error
    : data.admin
      ? "Admin · full AI access"
      : `${ACCOUNT_TIERS[data.ai.tier].label} · ${Math.max(0, data.ai.limit - data.ai.usedToday)} of ${data.ai.limit} AI requests left today`;

  const tier = data && !data.admin ? data.ai.tier : null;
  const plan = tier ? ACCOUNT_TIERS[tier] : null;
  return (
    <details className="training-panel training-disclosure-panel training-setting-row training-ai-access training-plan-card" data-testid="your-plan" open={open} onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary>
        <i className="training-setting-icon" aria-hidden="true"><Sparkles size={18} /></i>
        <div>
          <span className="training-label">Your plan</span>
          <h2>{data?.admin ? "Full AI access" : plan ? <><span className={`training-plan-chip training-plan-chip--${tier}`}>{plan.label}</span>{tier === "free" ? "Everything you need" : "Thanks for your support"}</> : "Your plan"}</h2>
          <p>{summary}</p>
        </div>
      </summary>
      <div className="training-disclosure-panel__body">
        {data && !data.admin && plan && tier ? (
          <>
            {/* What you have comes first; on Free it's the whole app (2026-11-20: as much "you don't need to upgrade" as possible). */}
            <section className="training-plan__have" aria-label="What your plan includes">
              <p>{tier === "free"
                ? "Daily plans, logging, progress and Momentum are all included. The coach plans every session, with or without AI. Nothing you need to train is locked."
                : `You're on ${plan.label}. Everything in Free, with more AI on top.`}</p>
              <ul>{plan.features.map((feature) => <li key={feature}><Check size={15} aria-hidden="true" />{feature}</li>)}</ul>
            </section>
            {data.ai.rewardUntil ? (
              <p className="training-plan__reward" data-testid="plan-reward">
                Premium coach: {daysLeft(data.ai.rewardUntil)} day{daysLeft(data.ai.rewardUntil) === 1 ? "" : "s"} left.{data.ai.grant?.kind === "calibration" ? " Your reward for calibrating the coach." : ""}
              </p>
            ) : null}
            {data.ai.tierUntil ? <p className="training-ai-access__note">{ACCOUNT_TIERS[data.ai.baseTier].label} until {shortDate(data.ai.tierUntil)}.</p> : null}
            <ul className="training-plan__usage" aria-label="AI requests today">
              {TIER_MODEL_STEP_DOWN.slice().reverse().filter((mode) => data.ai.limits[mode] > 0).map((mode) => (
                <li key={mode}>
                  <span>{TIER_MODEL_LABELS[mode]}</span>
                  <strong>{data.ai.used[mode]} of {data.ai.limits[mode]} used today</strong>
                  <i aria-hidden="true"><b style={{ width: `${Math.min(100, (data.ai.used[mode] / data.ai.limits[mode]) * 100)}%` }} /></i>
                </li>
              ))}
            </ul>
            <p className="training-ai-access__note">
              When today&apos;s AI requests run out, the built-in coach takes it from here until tomorrow. Your training doesn&apos;t change.
            </p>
            {tier !== "pro" ? (
              <details className="training-plan__more" data-testid="plan-more">
                <summary>Want more AI? See Premium and Pro</summary>
                <p className="training-plan__support">
                  You don&apos;t need to upgrade: training, logging and the coach work the same on every plan. Paid plans add more AI
                  requests and help the small team behind Spark keep building it. They&apos;re coming soon.
                </p>
                <PlanComparison current={tier} interest={interest} busy={busyId === "interest"} onInterest={markInterest} />
              </details>
            ) : null}
          </>
        ) : null}

        {data?.admin ? (
          <p className="training-ai-access__note">You have full AI access and set your own daily limit under AI coach.</p>
        ) : null}
        {error && data ? <p role="alert" className="training-ai-access__note">{error}</p> : null}
      </div>
    </details>
  );
}

/** What each plan includes. Paid plans are coming soon: Upgrade records interest instead of taking payment. */
function PlanComparison({ current, interest, busy, onInterest }: { current: AccountTier | null; interest: Interest; busy: boolean; onInterest?: (tier: AccountTier | null) => void }) {
  const [asking, setAsking] = useState<AccountTier | null>(null);
  return (
    <div className="training-plan__grid" data-testid="plan-comparison">
      {TIER_ORDER.filter((tier) => current === null || TIER_ORDER.indexOf(tier) > TIER_ORDER.indexOf(current)).map((tier) => {
        const plan = ACCOUNT_TIERS[tier];
        const isCurrent = tier === current;
        const higher = current !== null && TIER_ORDER.indexOf(tier) > TIER_ORDER.indexOf(current);
        return (
          <section key={tier} className={`training-plan__card${isCurrent ? " is-current" : ""}`} aria-label={`${plan.label} plan`}>
            <header>
              <strong>{plan.label}</strong>
              <span>{tier === "free" ? "Free" : `${plan.price} · coming soon`}</span>
            </header>
            <p>{plan.summary}</p>
            <ul>{plan.features.map((feature) => <li key={feature}>{feature}</li>)}</ul>
            {isCurrent ? <span className="training-plan__current">Your plan</span> : null}
            {higher && onInterest ? (
              interest?.tier === tier ? (
                <div className="training-plan__asked">
                  <span>Thanks! You&apos;ll hear when {plan.label} is ready.</span>
                  <button type="button" className="training-ghost-button" disabled={busy} onClick={() => onInterest(null)}>Not interested anymore</button>
                </div>
              ) : asking === tier ? (
                <div className="training-plan__asked">
                  <span>Coming soon. Want {plan.label} when it&apos;s ready?</span>
                  <button type="button" className="training-primary-button" disabled={busy} onClick={() => { onInterest(tier); setAsking(null); }}>I&apos;m interested</button>
                </div>
              ) : (
                <button type="button" className="training-ghost-button" onClick={() => setAsking(tier)}>Upgrade to {plan.label}</button>
              )
            ) : null}
          </section>
        );
      })}
    </div>
  );
}

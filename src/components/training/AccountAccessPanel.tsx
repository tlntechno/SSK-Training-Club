"use client";

import { useCallback, useEffect, useState } from "react";
import { Sparkles } from "lucide-react";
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
 * Pro add; paid plans are "coming soon", so Upgrade records interest. Admins see every other account and set its plan
 * (optionally until a date) or make it an admin. Nobody changes their own plan.
 */
export function AccountAccessPanel({ interest: initialInterest = null }: { interest?: Interest }) {
  const [data, setData] = useState<AccountsResponse | null>(null);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [interest, setInterest] = useState<Interest>(initialInterest);
  const [untilDraft, setUntilDraft] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    try {
      const response = await fetch("/api/training/accounts", { cache: "no-store" });
      const body = await response.json().catch(() => null);
      if (!response.ok || !body?.ok) throw new Error(body?.message ?? "Could not load your plan.");
      setData((previous) => {
        // Opens by itself once when someone asked for a paid plan; after that it is the user's choice.
        if (!previous && body.admin && (body as Extract<AccountsResponse, { admin: true }>).accounts.some((account) => account.interest && account.baseTier === "free")) setOpen(true);
        return body as AccountsResponse;
      });
      setError("");
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Could not load your plan.");
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- loads once from the server when Profile opens
    void load();
  }, [load]);

  const update = async (account: AccountRow, change: { tier: AccountTier; until?: string } | { admin: boolean }) => {
    setBusyId(account.id);
    try {
      const response = await fetch("/api/training/accounts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: account.id, ...change })
      });
      const body = await response.json().catch(() => null);
      if (!response.ok || !body?.ok) throw new Error(body?.message ?? "Could not save.");
      await load();
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Could not save.");
    } finally {
      setBusyId(null);
    }
  };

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
      ? (() => {
          const asking = data.accounts.filter((account) => account.interest && account.baseTier === "free").length;
          if (!data.accounts.length) return "Admin · full AI access · no other accounts yet";
          return asking ? `Admin · ${asking} asked for a paid plan` : `Admin · ${data.accounts.length} other account${data.accounts.length === 1 ? "" : "s"}`;
        })()
      : `${ACCOUNT_TIERS[data.ai.tier].label} · ${Math.max(0, data.ai.limit - data.ai.usedToday)} of ${data.ai.limit} AI requests left today`;

  return (
    <details className="training-panel training-disclosure-panel training-setting-row training-ai-access" data-testid="your-plan" open={open} onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary>
        <i className="training-setting-icon" aria-hidden="true"><Sparkles size={18} /></i>
        <div>
          <span className="training-label">Your plan</span>
          <h2>{data?.admin ? "Plans and accounts" : data ? `${ACCOUNT_TIERS[data.ai.tier].label} plan` : "Your plan"}</h2>
          <p>{summary}</p>
        </div>
      </summary>
      <div className="training-disclosure-panel__body">
        {data && !data.admin ? (
          <>
            {data.ai.rewardUntil ? (
              <p className="training-plan__reward" data-testid="plan-reward">
                Premium coach: {daysLeft(data.ai.rewardUntil)} day{daysLeft(data.ai.rewardUntil) === 1 ? "" : "s"} left. Your reward for calibrating the coach.
              </p>
            ) : null}
            {data.ai.tierUntil ? <p className="training-ai-access__note">{ACCOUNT_TIERS[data.ai.baseTier].label} until {shortDate(data.ai.tierUntil)}.</p> : null}
            <ul className="training-plan__usage" aria-label="AI requests today">
              {TIER_MODEL_STEP_DOWN.slice().reverse().filter((mode) => data.ai.limits[mode] > 0).map((mode) => (
                <li key={mode}>
                  <span>{TIER_MODEL_LABELS[mode]}</span>
                  <strong>{data.ai.used[mode]} of {data.ai.limits[mode]} used today</strong>
                </li>
              ))}
            </ul>
            <p className="training-ai-access__note">
              When a model&apos;s requests run out, the coach uses the next one down, then its built-in rules until tomorrow.
            </p>
            <PlanComparison current={data.ai.tier} interest={interest} busy={busyId === "interest"} onInterest={markInterest} />
          </>
        ) : null}

        {data?.admin ? (
          <>
            <p className="training-ai-access__note">
              You have full AI access and set your own daily limit under AI coach. Give other accounts a plan here; paid plans
              aren&apos;t on sale yet, so this is how anyone gets Premium or Pro.
            </p>
            {data.accounts.length ? (
              <ul className="training-ai-access__list">
                {data.accounts.map((account) => (
                  <li key={account.id} data-testid="plan-account">
                    <div>
                      <strong>{account.name || account.email}</strong>
                      <small>
                        {account.name ? `${account.email} · ` : ""}
                        {shortDate(account.createdAt) ? `Joined ${shortDate(account.createdAt)} · ` : ""}
                        {account.admin ? `AI today ${account.usedToday}, own limit` : `AI today ${account.usedToday} / ${account.limit}`}
                        {account.rewardUntil ? ` · Reward week until ${shortDate(account.rewardUntil)}` : ""}
                        {account.tierUntil ? ` · ${ACCOUNT_TIERS[account.baseTier].label} until ${shortDate(account.tierUntil)}` : ""}
                      </small>
                    </div>
                    <span className={`training-ai-access__status${account.admin || account.baseTier !== "free" ? " is-approved" : ""}`}>
                      {account.admin ? "Admin" : ACCOUNT_TIERS[account.baseTier].label}
                    </span>
                    {account.interest && !account.admin ? (
                      <p className="training-plan__interest" data-testid="plan-interest">Wants {ACCOUNT_TIERS[account.interest.tier].label} (asked {shortDate(account.interest.at)})</p>
                    ) : null}
                    {account.admin ? null : (
                      <div className="training-plan__admin-row">
                        <label>
                          Plan
                          <select
                            aria-label={`Plan for ${account.email}`}
                            value={account.baseTier}
                            disabled={busyId === account.id}
                            onChange={(event) => void update(account, { tier: event.target.value as AccountTier, until: untilDraft[account.id] || undefined })}
                          >
                            {TIER_ORDER.map((tier) => <option key={tier} value={tier}>{ACCOUNT_TIERS[tier].label}</option>)}
                          </select>
                        </label>
                        <label>
                          Ends (optional)
                          <input
                            type="date"
                            aria-label={`Plan end date for ${account.email}`}
                            value={untilDraft[account.id] ?? account.tierUntil?.slice(0, 10) ?? ""}
                            onChange={(event) => setUntilDraft((drafts) => ({ ...drafts, [account.id]: event.target.value }))}
                          />
                        </label>
                      </div>
                    )}
                    <div className="training-ai-access__actions">
                      {!account.admin && untilDraft[account.id] !== undefined ? (
                        <button type="button" className="training-ghost-button" disabled={busyId === account.id} onClick={() => void update(account, { tier: account.baseTier, until: untilDraft[account.id] || undefined })}>
                          Save end date
                        </button>
                      ) : null}
                      <button type="button" className="training-ai-access__admin" disabled={busyId === account.id} onClick={() => void update(account, { admin: !account.admin })}>
                        {account.admin ? "Remove admin" : "Make admin"}
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            ) : null}
            <PlanComparison current={null} interest={null} busy={false} />
          </>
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
      {TIER_ORDER.map((tier) => {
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
                <button type="button" className="training-primary-button" onClick={() => setAsking(tier)}>Upgrade to {plan.label}</button>
              )
            ) : null}
          </section>
        );
      })}
    </div>
  );
}

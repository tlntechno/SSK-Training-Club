"use client";

import { useCallback, useEffect, useState } from "react";
import { Sparkles } from "lucide-react";

type Allowance = { approved: boolean; limit: number; usedToday: number };
type AccountRow = Allowance & { id: string; email: string; name?: string; createdAt?: string };
type AccountsResponse =
  | { ok: true; owner: false; limits: { trial: number; approved: number }; ai: Allowance }
  | { ok: true; owner: true; limits: { trial: number; approved: number }; accounts: AccountRow[] };

const joined = (iso?: string) => (iso ? new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short" }) : null);

/**
 * AI access in Profile. New accounts get a small daily trial of AI requests until the owner approves them; the owner
 * sees every account here and approves it with one tap.
 */
export function AccountAccessPanel() {
  const [data, setData] = useState<AccountsResponse | null>(null);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [open, setOpen] = useState(false);

  const load = useCallback(async () => {
    try {
      const response = await fetch("/api/training/accounts", { cache: "no-store" });
      const body = await response.json().catch(() => null);
      if (!response.ok || !body?.ok) throw new Error(body?.message ?? "Could not load AI access.");
      setData((previous) => {
        // Opens by itself once when someone is waiting for approval; after that it is the user's choice.
        if (!previous && body.owner && (body as Extract<AccountsResponse, { owner: true }>).accounts.some((account) => !account.approved)) setOpen(true);
        return body as AccountsResponse;
      });
      setError("");
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Could not load AI access.");
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- loads once from the server when Profile opens
    void load();
  }, [load]);

  const setApproved = async (account: AccountRow, approved: boolean) => {
    setBusyId(account.id);
    try {
      const response = await fetch("/api/training/accounts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: account.id, approved })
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

  if (!data && !error) return null;

  const summary = !data
    ? error
    : data.owner
      ? (() => {
          const waiting = data.accounts.filter((account) => !account.approved).length;
          if (!data.accounts.length) return "No other accounts yet";
          return waiting ? `${waiting} waiting for approval` : `${data.accounts.length} approved`;
        })()
      : `${Math.max(0, data.ai.limit - data.ai.usedToday)} of ${data.ai.limit} AI requests left today`;

  return (
    <details className="training-panel training-disclosure-panel training-setting-row training-ai-access" open={open} onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary>
        <i className="training-setting-icon" aria-hidden="true"><Sparkles size={18} /></i>
        <div>
          <span className="training-label">AI access</span>
          <h2>{data?.owner ? "Accounts" : "Your AI coach"}</h2>
          <p>{summary}</p>
        </div>
      </summary>
      <div className="training-disclosure-panel__body">
        {data && !data.owner ? (
          <p className="training-ai-access__note">
            {data.ai.approved
              ? `Your account is approved: ${data.limits.approved} AI requests a day.`
              : `New accounts get ${data.limits.trial} AI requests a day. Once your account is approved you get ${data.limits.approved}.`}{" "}
            When they run out, the coach keeps planning with its built-in rules.
          </p>
        ) : null}

        {data?.owner ? (
          <>
            <p className="training-ai-access__note">
              New accounts get {data.limits.trial} AI requests a day. Approve someone to give them {data.limits.approved}.
            </p>
            {data.accounts.length ? (
              <ul className="training-ai-access__list">
                {data.accounts.map((account) => (
                  <li key={account.id}>
                    <div>
                      <strong>{account.name || account.email}</strong>
                      <small>
                        {account.name ? `${account.email} · ` : ""}
                        {joined(account.createdAt) ? `Joined ${joined(account.createdAt)} · ` : ""}
                        AI today {account.usedToday} / {account.limit}
                      </small>
                    </div>
                    <span className={`training-ai-access__status${account.approved ? " is-approved" : ""}`}>{account.approved ? "Approved" : "Trial"}</span>
                    {account.approved ? (
                      <button type="button" className="training-ghost-button" disabled={busyId === account.id} onClick={() => void setApproved(account, false)}>
                        Back to trial
                      </button>
                    ) : (
                      <button type="button" disabled={busyId === account.id} onClick={() => void setApproved(account, true)}>
                        {busyId === account.id ? "Approving..." : "Approve"}
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            ) : null}
          </>
        ) : null}
        {error && data ? <p role="alert" className="training-ai-access__note">{error}</p> : null}
      </div>
    </details>
  );
}

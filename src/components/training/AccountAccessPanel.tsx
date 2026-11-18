"use client";

import { useCallback, useEffect, useState } from "react";
import { Sparkles } from "lucide-react";

type Allowance = { approved: boolean; limit: number; usedToday: number };
type AccountRow = Allowance & { id: string; email: string; name?: string; createdAt?: string; admin: boolean };
type AccountsResponse =
  | { ok: true; admin: false; limits: { trial: number; approved: number }; ai: Allowance }
  | { ok: true; admin: true; limits: { trial: number; approved: number }; accounts: AccountRow[] };

const joined = (iso?: string) => (iso ? new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short" }) : null);

/**
 * AI access in Profile. New accounts get a small daily trial of AI requests until an admin approves them; admins see
 * every other account here, approve it with one tap, and can make it an admin (admins set their own AI limit).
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
        if (!previous && body.admin && (body as Extract<AccountsResponse, { admin: true }>).accounts.some((account) => !account.approved && !account.admin)) setOpen(true);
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

  const update = async (account: AccountRow, change: { approved: boolean } | { admin: boolean }) => {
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

  if (!data && !error) return null;

  const summary = !data
    ? error
    : data.admin
      ? (() => {
          const waiting = data.accounts.filter((account) => !account.approved && !account.admin).length;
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
          <h2>{data?.admin ? "Accounts" : "Your AI coach"}</h2>
          <p>{summary}</p>
        </div>
      </summary>
      <div className="training-disclosure-panel__body">
        {data && !data.admin ? (
          <p className="training-ai-access__note">
            {data.ai.approved
              ? `Your account is approved: ${data.limits.approved} AI requests a day.`
              : `New accounts get ${data.limits.trial} AI requests a day. Once your account is approved you get ${data.limits.approved}.`}{" "}
            When they run out, the coach keeps planning with its built-in rules. Only an admin can change your limit.
          </p>
        ) : null}

        {data?.admin ? (
          <>
            <p className="training-ai-access__note">
              New accounts get {data.limits.trial} AI requests a day. Approve someone to give them {data.limits.approved}. Admins
              can approve accounts and set their own AI limit.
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
                        {account.admin ? `AI today ${account.usedToday}, own limit` : `AI today ${account.usedToday} / ${account.limit}`}
                      </small>
                    </div>
                    <span className={`training-ai-access__status${account.approved || account.admin ? " is-approved" : ""}`}>
                      {account.admin ? "Admin" : account.approved ? "Approved" : "Trial"}
                    </span>
                    <div className="training-ai-access__actions">
                      {account.admin ? null : account.approved ? (
                        <button type="button" className="training-ghost-button" disabled={busyId === account.id} onClick={() => void update(account, { approved: false })}>
                          Back to trial
                        </button>
                      ) : (
                        <button type="button" className="training-primary-button" disabled={busyId === account.id} onClick={() => void update(account, { approved: true })}>
                          {busyId === account.id ? "Saving..." : "Approve"}
                        </button>
                      )}
                      <button type="button" className="training-ai-access__admin" disabled={busyId === account.id} onClick={() => void update(account, { admin: !account.admin })}>
                        {account.admin ? "Remove admin" : "Make admin"}
                      </button>
                    </div>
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

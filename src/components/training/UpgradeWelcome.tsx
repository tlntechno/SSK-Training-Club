"use client";

import { useEffect, useRef } from "react";
import { Check, Sparkles } from "lucide-react";
import { ACCOUNT_TIERS, type AccountAllowance } from "@/features/training/accountTiers";
import "./plan.css";

const SEEN_KEY = "spark-seen-upgrade";

/** Shown once per upgrade on this device: a plan or a Premium week given from the admin console (2026-11-20). */
export function upgradeToWelcome(grant: AccountAllowance["grant"]) {
  if (!grant || grant.kind === "calibration") return null;
  try { if (localStorage.getItem(SEEN_KEY) === grant.id) return null; } catch { return null; }
  return grant;
}

export function UpgradeWelcome({ grant, onClose }: { grant: NonNullable<AccountAllowance["grant"]>; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = dialog.current;
    if (element && !element.open) element.showModal();
  }, []);
  const close = () => {
    try { localStorage.setItem(SEEN_KEY, grant.id); } catch { /* shown again next time; harmless */ }
    onClose();
  };
  const plan = ACCOUNT_TIERS[grant.tier];
  const until = grant.until ? new Date(grant.until).toLocaleDateString("en-GB", { day: "numeric", month: "long" }) : null;
  const extras = plan.features.filter((feature) => !feature.startsWith("Everything in"));
  return (
    <dialog ref={dialog} className="training-upgrade-welcome" data-testid="upgrade-welcome" aria-labelledby="upgrade-welcome-title" onCancel={(event) => { event.preventDefault(); close(); }}>
      <div className="training-upgrade-welcome__panel">
        <span className={`training-plan-chip training-plan-chip--${grant.tier}`}><Sparkles size={14} aria-hidden="true" />{plan.label}</span>
        <span className="training-label">An admin has upgraded your account</span>
        <h2 id="upgrade-welcome-title">{grant.kind === "week" ? `A week of ${plan.label}, on us.` : `You're on ${plan.label}.`}</h2>
        {grant.message ? <blockquote className="training-upgrade-welcome__note" data-testid="upgrade-welcome-message">{grant.message}</blockquote> : null}
        <ul>
          {extras.map((feature) => <li key={feature}><Check size={16} aria-hidden="true" />{feature}</li>)}
        </ul>
        <p className="training-upgrade-welcome__fine">{until ? `Until ${until}. ` : ""}Nothing to pay and nothing to set up: it&apos;s already on.</p>
        <button type="button" className="training-primary-button training-primary-button--wide" data-testid="upgrade-welcome-close" onClick={close}>Nice, let&apos;s train</button>
      </div>
    </dialog>
  );
}

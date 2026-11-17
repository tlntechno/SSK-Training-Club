"use client";

import { useEffect, useRef, useState } from "react";
import { Sparkles, X } from "lucide-react";
import { getEffortIntentOption, normalizeEffortIntent, type EffortIntent } from "@/features/training/effortIntent";

/** Five-step "how hard do you want it" preference. Safety limits from the check-in still win. */
export function EffortIntentSlider({ value, onChange }: { value: EffortIntent | undefined; onChange: (value: EffortIntent) => void }) {
  const current = getEffortIntentOption(value);
  return <label className="training-readiness-slider training-effort-intent" data-level={current.level}>
    <span>Session intensity<strong>{current.label}</strong></span>
    <input type="range" min="1" max="5" step="1" data-testid="effort-intent" aria-label="Session intensity" aria-valuetext={`${current.label}: ${current.caption}`} value={current.level} onChange={(event) => onChange(normalizeEffortIntent(Number(event.target.value)))} />
    <small><em>Very light</em><em>Heavy</em></small>
    <p className="training-effort-intent__caption" aria-live="polite">“{current.caption}”</p>
  </label>;
}

export function AdjustPlanSheet({ initialIntent, busy, onClose, onSubmit }: {
  initialIntent: EffortIntent | undefined;
  busy: boolean;
  onClose: () => void;
  onSubmit: (intent: EffortIntent, instructions: string) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [intent, setIntent] = useState<EffortIntent>(() => normalizeEffortIntent(initialIntent));
  const [instructions, setInstructions] = useState("");
  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);
  return <dialog ref={dialog} className="training-checkin-dialog training-adjust-plan" aria-labelledby="adjust-plan-title" data-testid="adjust-plan-sheet" onCancel={(event) => { event.preventDefault(); onClose(); }}>
    <div className="training-checkin-dialog__top">
      <button type="button" className="training-round-action" aria-label="Close adjust plan" title="Close" onClick={onClose}><X size={21} /></button>
      <span>Adjust plan</span>
    </div>
    <h2 id="adjust-plan-title">Shape today’s session.</h2>
    <p className="training-checkin-dialog__intro">Your coach rebuilds the plan with these changes. Pain, illness and recovery limits still apply.</p>
    <form noValidate onSubmit={(event) => { event.preventDefault(); onSubmit(intent, instructions.trim()); }}>
      <div className="training-checkin-fields">
        <EffortIntentSlider value={intent} onChange={setIntent} />
        <label className="training-checkin-note">What should change?<textarea data-testid="adjust-plan-instructions" aria-label="Custom plan instructions" maxLength={600} value={instructions} onChange={(event) => setInstructions(event.target.value)} placeholder="For example: swap squats for leg press, add arms, no running today." /></label>
        <div className="training-adjust-plan__ideas" aria-label="Quick ideas">
          {["More upper body", "Skip cardio", "Add core", "Fewer exercises"].map((idea) => <button key={idea} type="button" onClick={() => setInstructions((text) => text.includes(idea) ? text : [text.trim(), idea].filter(Boolean).join(". "))}>{idea}</button>)}
        </div>
      </div>
      <footer className="training-checkin-dialog__footer">
        <button type="submit" data-testid="adjust-plan-submit" className="training-primary-button training-primary-button--wide" disabled={busy}><Sparkles size={19} />Rebuild my plan</button>
        <button type="button" className="training-text-action" onClick={onClose}>Cancel</button>
      </footer>
    </form>
  </dialog>;
}

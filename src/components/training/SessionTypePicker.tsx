"use client";

import { useState } from "react";
import { Bike, Check, ChevronDown, Dumbbell, Sparkles, Timer } from "lucide-react";
import type { BodyRegion, SessionDetails, SessionKind } from "@/features/training/types";
import "./session-type.css";

/** What the cards can tell before anything is generated (built from today's rules on the dashboard). */
export interface SessionTypePreview {
  /** Today's plan if the coach decides, e.g. "Upper strength · ~60 min". */
  coachLean: string;
  /** What lifting would look like, e.g. "Bench press, barbell row, overhead press". */
  liftSummary?: string;
  amrap: {
    /** Last AMRAP, e.g. "Upper-body kettlebell complex · 15 min · 6 rounds, rated Tough". */
    last?: string;
    lastMinutes?: number;
    /** What the coach would run today, e.g. "15-min upper complex" and why. */
    suggestion?: string;
    reason?: string;
  };
  cardioTypes: NonNullable<SessionDetails["cardioType"]>[];
  /** Set when intervals are not allowed today, with the reason. */
  intervalsBlocked?: string;
}

type CardId = "coach" | SessionKind;

const CARDIO_LABELS: Record<NonNullable<SessionDetails["cardioType"]>, string> = { running: "Run", crosstrainer: "Crosstrainer", walking: "Walk", cycling: "Bike" };
const REGIONS: { id: BodyRegion | undefined; label: string }[] = [{ id: undefined, label: "Coach picks" }, { id: "upper", label: "Upper" }, { id: "lower", label: "Lower" }, { id: "full", label: "Full body" }];

function Chips<T>({ label, options, value, onChange, disabled }: { label: string; options: { id: T; label: string; disabled?: boolean }[]; value: T; onChange: (value: T) => void; disabled?: boolean }) {
  return (
    <div className="training-session-chips" role="radiogroup" aria-label={label}>
      <small>{label}</small>
      <div>
        {options.map((option) => (
          <button key={String(option.id ?? "auto")} type="button" role="radio" aria-checked={value === option.id} disabled={disabled || option.disabled} onClick={() => onChange(option.id)}>{option.label}</button>
        ))}
      </div>
    </div>
  );
}

/**
 * The check-in's last step (2026-12-03): what the user feels like doing today. Big cards, several at once ("lift and
 * kettlebells today"); tapping a card picks it and opens its details, the check circle picks or drops it on its own.
 * "Let coach decide" is the default and stands alone.
 */
export function SessionTypePicker({ kinds, details, preview, onChange }: {
  kinds: SessionKind[];
  details: SessionDetails;
  preview: SessionTypePreview;
  onChange: (kinds: SessionKind[], details: SessionDetails) => void;
}) {
  const [open, setOpen] = useState<CardId | null>(kinds[0] ?? "coach");
  const selected = (id: CardId) => id === "coach" ? kinds.length === 0 : kinds.includes(id);
  const toggle = (id: CardId) => {
    if (id === "coach") { onChange([], details); return; }
    onChange(kinds.includes(id) ? kinds.filter((kind) => kind !== id) : [...kinds, id], details);
  };
  const tapCard = (id: CardId) => {
    if (!selected(id)) { toggle(id); setOpen(id); return; }
    setOpen((current) => (current === id ? null : id));
  };
  const set = (patch: Partial<SessionDetails>) => onChange(kinds, { ...details, ...patch });
  const minuteOptions = Array.from(new Set([10, 15, 20, ...(preview.amrap.lastMinutes ? [preview.amrap.lastMinutes] : [])])).sort((a, b) => a - b);

  const cards: { id: CardId; title: string; subtitle: string; icon: typeof Dumbbell; body: React.ReactNode }[] = [
    {
      id: "coach",
      title: "Let coach decide",
      subtitle: preview.coachLean,
      icon: Sparkles,
      body: <p>The coach plans from how you feel, your recent training and the current cycle. It may add an AMRAP finisher when it fits.</p>
    },
    {
      id: "lift",
      title: "Lift weights",
      subtitle: details.liftRegion ? `${REGIONS.find((region) => region.id === details.liftRegion)?.label} strength` : "Strength, sets and reps",
      icon: Dumbbell,
      body: <>
        {preview.liftSummary ? <p>{preview.liftSummary}</p> : null}
        <Chips label="Body part" options={REGIONS} value={details.liftRegion} onChange={(liftRegion) => set({ liftRegion })} />
      </>
    },
    {
      id: "amrap",
      title: "AMRAP / kettlebell complex",
      subtitle: details.amrapMode === "switch" ? "Something new" : preview.amrap.last ? "Same as last time" : "As many rounds as possible",
      icon: Timer,
      body: <>
        {preview.amrap.last ? <p><strong>Last time:</strong> {preview.amrap.last}</p> : <p>Your first AMRAP: {preview.amrap.suggestion ? `${details.amrapMinutes ?? preview.amrap.lastMinutes ?? 15}-min ${preview.amrap.suggestion.replace(/^\d+-min /, "")}` : "a short circuit with one bell"}.</p>}
        {preview.amrap.reason ? <p className="training-session-card__why">{preview.amrap.reason}</p> : null}
        {preview.amrap.last ? <Chips label="Structure" options={[{ id: "same" as const, label: "Same as last time" }, { id: "switch" as const, label: "Switch it up" }]} value={details.amrapMode ?? "same"} onChange={(amrapMode) => set({ amrapMode })} /> : null}
        <Chips label="Minutes" options={minuteOptions.map((minutes) => ({ id: minutes, label: `${minutes} min` }))} value={details.amrapMinutes ?? preview.amrap.lastMinutes ?? 15} onChange={(amrapMinutes) => set({ amrapMinutes })} />
      </>
    },
    {
      id: "cardio",
      title: "Cardio",
      subtitle: details.cardioType ? `${CARDIO_LABELS[details.cardioType]}${details.cardioStyle === "intervals" ? " · intervals" : ""}` : "Run, crosstrainer, walk or bike",
      icon: Bike,
      body: <>
        <Chips label="Type" options={[{ id: undefined, label: "Coach picks" }, ...preview.cardioTypes.map((type) => ({ id: type, label: CARDIO_LABELS[type] }))]} value={details.cardioType} onChange={(cardioType) => set({ cardioType })} />
        <Chips label="Pace" options={[{ id: "easy" as const, label: "Easy" }, { id: "intervals" as const, label: "Intervals", disabled: Boolean(preview.intervalsBlocked) }]} value={preview.intervalsBlocked ? "easy" : details.cardioStyle ?? "easy"} onChange={(cardioStyle) => set({ cardioStyle })} />
        {preview.intervalsBlocked ? <p className="training-session-card__why">{preview.intervalsBlocked}</p> : null}
      </>
    }
  ];

  return (
    <div className="training-session-picker" data-testid="session-type-picker">
      <p className="training-session-picker__hint">Pick one or more. Tap a card for details.</p>
      {cards.map(({ id, title, subtitle, icon: Icon, body }) => {
        const isSelected = selected(id);
        const isOpen = open === id;
        return (
          <section key={id} className="training-session-card" data-selected={isSelected} data-open={isOpen} data-testid={`session-card-${id}`}>
            <div className="training-session-card__head">
              <button type="button" className="training-session-card__main" data-testid={`session-open-${id}`} aria-expanded={isOpen} aria-controls={`session-card-body-${id}`} onClick={() => tapCard(id)}>
                <Icon size={22} aria-hidden="true" />
                <span><strong>{title}</strong><small>{subtitle}</small></span>
                <ChevronDown size={18} aria-hidden="true" className="training-session-card__chevron" />
              </button>
              <button type="button" className="training-session-card__check" aria-pressed={isSelected} aria-label={`${isSelected ? "Remove" : "Pick"} ${title}`} data-testid={`session-pick-${id}`} onClick={() => toggle(id)}>
                {isSelected ? <Check size={16} aria-hidden="true" /> : null}
              </button>
            </div>
            {isOpen ? <div className="training-session-card__body" id={`session-card-body-${id}`}>{body}</div> : null}
          </section>
        );
      })}
    </div>
  );
}

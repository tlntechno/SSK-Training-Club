"use client";

import { useId, useState } from "react";
import "./focus-badge.css";

/**
 * Target effort as a flame of 10 steps instead of an RPE number (2026-12-03): warm (1-6), hot (7-8), max (9-10).
 * Half steps light half a segment; 10 pulses gently and says "Give it everything". The text is always there, so it
 * never relies on color, and a tap explains the scale.
 */
export function effortSteps(rpe: number) {
  const clamped = Math.max(0, Math.min(10, Math.round(rpe * 2) / 2));
  return Array.from({ length: 10 }, (_, index) => {
    const step = index + 1;
    const fill = clamped >= step ? 1 : clamped >= step - 0.5 ? 0.5 : 0;
    const zone = step <= 6 ? "warm" : step <= 8 ? "hot" : "max";
    return { step, fill, zone } as const;
  });
}

export function effortCaption(rpe: number) {
  if (rpe >= 10) return "Give it everything";
  if (rpe >= 9) return "Close to your limit";
  if (rpe >= 7) return "Hard work";
  return "Comfortable";
}

export function EffortFlame({ rpe }: { rpe: number }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const value = Math.max(0, Math.min(10, Math.round(rpe * 2) / 2));
  return (
    <span className="training-effort-flame-wrap">
      <button type="button" className="training-effort-flame" data-testid="effort-flame" data-effort={value} data-max={value >= 10 ? "true" : undefined} aria-expanded={open} aria-controls={id} aria-label={`Effort ${value} of 10: ${effortCaption(value)}. What does this mean?`} onClick={() => setOpen((current) => !current)}>
        <span className="training-effort-flame__steps" aria-hidden="true">
          {effortSteps(value).map(({ step, fill, zone }) => (
            <i key={step} data-zone={zone} data-fill={fill} />
          ))}
        </span>
        <span className="training-effort-flame__text"><span className="training-effort-flame__word">Effort </span>{value}/10{value >= 10 ? <b className="training-effort-flame__word"> · Give it everything</b> : null}</span>
      </button>
      {open ? (
        <span className="training-focus-explainer" id={id} role="note" data-testid="effort-explainer">
          <strong>How hard to push</strong>
          <span>The flame shows how close to your limit to go, out of 10. Up to 6 is comfortable, 7-8 is hard work with a few reps left, 9 means one rep left, and 10 is everything you&apos;ve got: brace for it.</span>
        </span>
      ) : null}
    </span>
  );
}

"use client";

import { useEffect, useState } from "react";
import "./rating-dial.css";

/**
 * The rating pane answering back (2026-12-03): a small dial turns up (heat up), down (easing off) or settles in the
 * middle (spot on), with one line saying what happens next. The text carries the meaning; color and motion only
 * reinforce it, and reduced motion just snaps. "Not quite?" opens the too light / fine / too heavy choice.
 */
export function RatingDial({ direction, message, onNotQuite }: { direction: "up" | "down" | "hold"; message: string; onNotQuite: () => void }) {
  // Start centered, then turn on the next frame so the needle visibly moves.
  const [settled, setSettled] = useState(false);
  useEffect(() => {
    const frame = window.requestAnimationFrame(() => setSettled(true));
    return () => window.cancelAnimationFrame(frame);
  }, []);
  const angle = !settled || direction === "hold" ? 0 : direction === "up" ? 55 : -55;
  return (
    <div className="training-rating-dial" data-testid="rating-dial" data-direction={direction} role="status">
      <svg viewBox="0 0 64 38" width="56" height="34" aria-hidden="true">
        <path className="training-rating-dial__track" d="M6 34 A26 26 0 0 1 58 34" />
        <path className="training-rating-dial__low" d="M6 34 A26 26 0 0 1 16.4 13.2" />
        <path className="training-rating-dial__high" d="M47.6 13.2 A26 26 0 0 1 58 34" />
        <g className="training-rating-dial__needle" style={{ transform: `rotate(${angle}deg)` }}>
          <line x1="32" y1="34" x2="32" y2="12" />
        </g>
        <circle cx="32" cy="34" r="3.5" className="training-rating-dial__hub" />
      </svg>
      <span className="training-rating-dial__message">{message}</span>
      <button type="button" className="training-rating-dial__not-quite" data-testid="rating-dial-not-quite" onClick={onNotQuite}>Not quite?</button>
    </div>
  );
}

"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Bell, BellOff, Pause, Play, Plus, SkipForward, Check, ChevronUp } from "lucide-react";
import type { ActiveRestTimer } from "./trainingUiTypes";
import { formatRestTime } from "./workoutUiUtils";
import "./rest-island.css";

const GAP = 8;

/**
 * Where the island floats: just below the safe area, but never over the top menu row or the workout's back-arrow
 * row while they are on screen, and hanging just under the exercise strip when the strip would otherwise overlap.
 * Recomputed on every scroll/resize frame so it rides along smoothly.
 */
function useIslandTop(island: React.RefObject<HTMLElement | null>) {
  const [top, setTop] = useState<number | null>(null);
  useLayoutEffect(() => {
    let frame = 0;
    const measure = () => {
      frame = 0;
      const el = island.current;
      if (!el) return;
      // scroll-margin-top carries the status-bar safe zone from CSS as a resolved px value.
      const safeTop = Number.parseFloat(getComputedStyle(el).scrollMarginTop) || 0;
      let next = safeTop + GAP;
      const nav = document.querySelector(".training-navigation__top")?.getBoundingClientRect();
      if (nav && nav.height > 0 && nav.bottom > 0) next = Math.max(next, nav.bottom + GAP);
      // The workout's back-arrow row has room in the middle: the island sits there, beside the arrow and "Saved",
      // instead of below the row where it covered the workout title (Grok round 2). Below the row only if it won't fit.
      const bar = document.querySelector(".training-workout-topbar");
      const barRect = bar?.getBoundingClientRect();
      if (bar && barRect && barRect.height > 0 && barRect.bottom > 0) {
        const left = window.innerWidth / 2 - el.offsetWidth / 2;
        const right = window.innerWidth / 2 + el.offsetWidth / 2;
        const fits = Array.from(bar.children).every((child) => {
          const rect = child.getBoundingClientRect();
          return rect.width === 0 || rect.right + GAP <= left || rect.left - GAP >= right;
        });
        next = Math.max(next, fits ? barRect.top + barRect.height / 2 - el.offsetHeight / 2 : barRect.bottom + GAP);
      }
      const strip = document.querySelector(".training-flow-timeline")?.getBoundingClientRect();
      const height = el.offsetHeight;
      if (strip && strip.height > 0 && strip.bottom > 0 && strip.top < next + height + GAP) next = Math.max(next, strip.bottom + GAP);
      setTop((current) => (current !== null && Math.abs(current - next) < 0.5 ? current : next));
    };
    const schedule = () => { if (!frame) frame = window.requestAnimationFrame(measure); };
    measure();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(schedule);
    if (island.current) observer?.observe(island.current);
    return () => {
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      observer?.disconnect();
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, [island]);
  return top;
}

/**
 * Floating rest timer: a liquid-glass capsule at the top (time, progress ring, set). Tap to open it into a card with
 * Pause/Resume, +30 sec, Skip rest and Done; tap outside or Escape closes it. Skip is never permanently visible.
 */
export function RestIsland({ timer, remainingSec, alertStatus, alertsEnabled, onToggleAlerts, onPause, onSkip, onAddThirty, onDone, savedNote }: {
  timer: ActiveRestTimer;
  remainingSec: number;
  alertStatus: string;
  /** Rest alerts on or off; the bell in the expanded card toggles them. */
  alertsEnabled?: boolean;
  onToggleAlerts?: () => void;
  onPause: () => void;
  onSkip: () => void;
  onAddThirty: () => void;
  onDone: () => void;
  /** Briefly replaces the label right after a save ("Set 2 saved"), instead of a separate toast. */
  savedNote?: string;
}) {
  const [expanded, setExpanded] = useState(false);
  const islandRef = useRef<HTMLElement | null>(null);
  const top = useIslandTop(islandRef);
  const elapsed = Math.max(0, timer.durationSec - remainingSec);
  const progress = timer.durationSec > 0 ? Math.max(0, Math.min(1, elapsed / timer.durationSec)) : 1;
  const done = remainingSec <= 0;
  const urgent = !done && remainingSec <= 10;
  const paused = timer.status === "paused";
  const label = `${timer.exerciseName} set ${timer.setNumber}`;

  useEffect(() => {
    if (!expanded) return;
    const close = (event: PointerEvent) => { if (!islandRef.current?.contains(event.target as Node)) setExpanded(false); };
    const escape = (event: KeyboardEvent) => { if (event.key === "Escape") setExpanded(false); };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", escape);
    return () => { document.removeEventListener("pointerdown", close); document.removeEventListener("keydown", escape); };
  }, [expanded]);

  // One fixed drawing (52-unit box) that is only scaled: the arc keeps its geometry when the island opens or
  // closes, so it never re-animates from a different circumference.
  const ring = (size: number) => {
    const box = 52;
    const stroke = 4.5;
    const radius = (box - stroke) / 2;
    const circumference = 2 * Math.PI * radius;
    return (
      <svg className="training-rest-island__ring" width={size} height={size} viewBox={`0 0 ${box} ${box}`} aria-hidden="true">
        <circle cx={box / 2} cy={box / 2} r={radius} strokeWidth={stroke} className="training-rest-island__ring-track" />
        <circle cx={box / 2} cy={box / 2} r={radius} strokeWidth={stroke} className="training-rest-island__ring-fill" strokeDasharray={circumference} strokeDashoffset={circumference * (1 - progress)} transform={`rotate(-90 ${box / 2} ${box / 2})`} />
        {done ? <path d={`M${box * 0.32} ${box * 0.52} l${box * 0.12} ${box * 0.12} l${box * 0.24} -${box * 0.26}`} className="training-rest-island__ring-check" /> : null}
      </svg>
    );
  };

  return (
    <section
      ref={islandRef}
      className={`training-rest-island ${expanded ? "is-expanded" : ""} ${urgent ? "is-urgent" : ""} ${done ? "is-done" : ""} ${paused ? "is-paused" : ""}`}
      style={top === null ? { visibility: "hidden" } : { top }}
      data-testid="sticky-rest-timer"
      data-rest-entry-id={timer.exerciseEntryId}
      aria-label="Rest timer"
    >
      <button type="button" className="training-rest-island__head" onClick={() => setExpanded((current) => !current)} aria-expanded={expanded} aria-label={`${expanded ? "Hide" : "Show"} rest controls, ${formatRestTime(remainingSec)} left for ${label}`}>
        {ring(expanded ? 52 : 30)}
        <span className="training-rest-island__time" aria-live="off">{done ? "Go" : formatRestTime(remainingSec)}</span>
        {savedNote && !expanded ? <span key="saved" className="training-rest-island__label training-rest-island__saved" role="status"><Check size={13} aria-hidden="true" />{savedNote}</span> : <span className="training-rest-island__label">{paused ? "Paused · " : ""}{label}</span>}
        <ChevronUp className="training-rest-island__chevron" size={16} aria-hidden="true" />
      </button>
      <div className="training-rest-island__body" aria-hidden={!expanded} inert={!expanded}>
        <div className="training-rest-island__body-inner">
          {timer.reason || onToggleAlerts ? (
            <div className="training-rest-island__top-row">
              {timer.reason ? <p className="training-rest-island__reason">{timer.reason}</p> : <span />}
              {onToggleAlerts ? (
                <button type="button" className="training-rest-island__bell" data-testid="rest-alert-bell" aria-pressed={Boolean(alertsEnabled)} aria-label={alertsEnabled ? "Turn rest alerts off" : "Turn rest alerts on"} onClick={onToggleAlerts}>
                  {alertsEnabled ? <Bell size={18} aria-hidden="true" /> : <BellOff size={18} aria-hidden="true" />}
                </button>
              ) : null}
            </div>
          ) : null}
          <div className="training-rest-island__actions">
            <button type="button" onClick={onPause}>{paused ? <Play size={16} /> : <Pause size={16} />}{paused ? "Resume" : "Pause"}</button>
            <button type="button" onClick={onAddThirty}><Plus size={16} />Add 30 sec</button>
            <button type="button" onClick={onSkip}><SkipForward size={16} />Skip rest</button>
            <button type="button" className="is-primary" onClick={onDone}><Check size={16} />Done</button>
          </div>
          {alertStatus ? <small className="training-rest-island__status">{alertStatus}{onToggleAlerts ? " Tap the bell to change it, or pick the sound in Settings." : ""}</small> : null}
        </div>
      </div>
    </section>
  );
}

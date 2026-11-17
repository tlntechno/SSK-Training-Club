"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowRight, Check, Clock3, Dumbbell, LoaderCircle, SlidersHorizontal, Sparkles, X } from "lucide-react";
import { estimateWorkoutDuration } from "@/features/training/planner";
import type { EffortIntent } from "@/features/training/effortIntent";
import type { WorkoutSession } from "@/features/training/types";
import { PlanPreviewRow } from "./AiWorkoutStudio";
import { AdjustPlanSheet } from "./EffortIntentSlider";
import type { AiProgressState } from "./trainingUiTypes";
import "./ai-preparation.css";

/** A short, soft two-tone "ding" (and a tiny buzz where supported). Best effort: browsers may block audio. */
function playDoneChime() {
  try {
    navigator.vibrate?.([18, 40, 28]);
    const AudioCtor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtor) return;
    const context = new AudioCtor();
    const start = context.currentTime + 0.02;
    [[1318.5, 0], [1975.5, 0.11]].forEach(([frequency, offset]) => {
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.type = "sine";
      oscillator.frequency.value = frequency;
      gain.gain.setValueAtTime(0.0001, start + offset);
      gain.gain.exponentialRampToValueAtTime(0.14, start + offset + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + offset + 0.9);
      oscillator.connect(gain).connect(context.destination);
      oscillator.start(start + offset);
      oscillator.stop(start + offset + 0.95);
    });
    window.setTimeout(() => void context.close(), 1400);
  } catch {
    // Sound is decoration only.
  }
}

/**
 * Full-screen AI preparation. "working": heartbeat orb, live status, "taking into account" log. "done": the orb
 * turns mint with a check, a shockwave and spark burst, "Done." and a soft chime; the parent then closes it and
 * reveals the plan.
 */
export interface AiReviewActions {
  workout: WorkoutSession;
  summary?: string;
  effortIntent: EffortIntent | undefined;
  onStart: () => void;
  onPickPrebuilt: () => void;
  onRegenerate: () => void;
  onAdjust: (intent: EffortIntent, instructions: string) => void;
  onClose: () => void;
}

export function AiWorkoutPreparation({ phase, progress, thinking, review, onCancel }: { phase: "working" | "done" | "review"; progress: AiProgressState | null; thinking: string[]; review?: AiReviewActions; onCancel: () => void }) {
  const [adjustOpen, setAdjustOpen] = useState(false);
  // Own clock: progress only carries elapsed time when the server reports it (background jobs), so count locally too.
  const [seconds, setSeconds] = useState(0);
  const [thought, setThought] = useState(0);
  const done = phase !== "working";
  const reviewing = phase === "review" && review;
  useEffect(() => {
    if (done) return;
    const timer = window.setInterval(() => setSeconds((value) => value + 1), 1000);
    return () => window.clearInterval(timer);
  }, [done]);
  useEffect(() => {
    if (done || thinking.length < 2) return;
    const timer = window.setInterval(() => setThought((value) => value + 1), 1500);
    return () => window.clearInterval(timer);
  }, [done, thinking.length]);
  useEffect(() => { if (phase === "done") playDoneChime(); }, [phase]);
  const elapsed = Math.max(progress?.elapsedSec ?? 0, seconds);
  // The last three lines, newest at the bottom; keys follow an ever-increasing tick so only the new line animates in.
  const shown = thinking.length ? [2, 1, 0].map((back) => thought - back).filter((tick) => tick >= 0).map((tick) => ({ tick, line: thinking[tick % thinking.length] })) : [];
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);
  // The app only hears "queued"/"in progress" from background jobs. After the first seconds the request is with the
  // coach either way, so the line says it is working on the session (true in both cases).
  const reported = progress?.stage ?? "queued";
  const stage = reported === "queued" && elapsed >= 2 ? "generating" : reported;
  const status = stage === "queued"
    ? { word: "Queued", text: "Sending your check-in and training history" }
    : stage === "generating"
      ? { word: "Working", text: "Your coach is working on the session" }
      : { word: "Checking", text: "Checking it against your limits" };
  return <dialog ref={dialog} className="training-ai-preparation" data-stage={stage} data-phase={phase} aria-label="Building your AI workout" onCancel={(event) => { event.preventDefault(); if (!done) onCancel(); else if (reviewing) review.onClose(); }}>
    <div className="training-ai-prep__aurora" aria-hidden="true"><i /><i /><i /></div>
    {!done ? <button type="button" className="training-ai-preparation__close" aria-label="Cancel AI generation" title="Cancel AI generation" onClick={onCancel}><X size={18} /></button> : null}
    {reviewing ? <button type="button" className="training-ai-preparation__close" aria-label="Close and see plan details" title="See plan details" onClick={review.onClose}><X size={18} /></button> : null}
    <div className="training-ai-orb" aria-hidden="true">
      <span className="training-ai-orb__pulse" />
      <span className="training-ai-orb__pulse training-ai-orb__pulse--late" />
      {done ? <>
        <span className="training-ai-orb__shock" />
        {Array.from({ length: 10 }, (_, index) => <i key={index} className="training-ai-orb__burst" style={{ "--i": index } as React.CSSProperties} />)}
      </> : null}
      <span className="training-ai-preparation__mark">{done ? <Check size={40} strokeWidth={2.6} /> : <Sparkles size={34} />}</span>
    </div>
    <span className="training-label">Your AI coach</span>
    {reviewing ? <h2 key="review" className="training-ai-review__title">{review.workout.title}</h2> : done ? <h2 key="done" className="training-ai-prep__done">Done.</h2> : <h2>Building around <span className="training-ai-prep__shine">you</span>.</h2>}
    <p>{reviewing ? review.summary ?? "Built around today's check-in and your recent training." : done ? "Your session is ready." : "A session for how you feel today."}</p>
    {reviewing ? <div className="training-ai-review" data-testid="ai-review">
      <div className="training-ai-review__meta"><span><Clock3 size={14} />{estimateWorkoutDuration(review.workout)} min</span><span><Dumbbell size={14} />{review.workout.exercises.length} exercises</span><span>{review.workout.sessionType}</span></div>
      <ol className="training-ai-review__rows">{review.workout.exercises.map((entry, index) => <PlanPreviewRow key={`${entry.id}-${index}`} entry={entry} index={index} />)}</ol>
      <button type="button" className="training-primary-button training-primary-button--wide training-ai-review__start" data-testid="ai-review-start" onClick={review.onStart}>Start this workout<ArrowRight size={19} /></button>
      <div className="training-ai-review__unhappy">
        <span>Not happy?</span>
        <div>
          <button type="button" data-testid="ai-review-adjust" onClick={() => setAdjustOpen(true)}><SlidersHorizontal size={17} />Adjust plan</button>
          <button type="button" data-testid="ai-review-prebuilt" onClick={review.onPickPrebuilt}><Dumbbell size={17} />Pick a prebuilt</button>
          <button type="button" data-testid="ai-review-regenerate" onClick={review.onRegenerate}><Sparkles size={17} />Regenerate</button>
        </div>
      </div>
      <button type="button" className="training-text-action training-ai-review__details" data-testid="ai-review-close" onClick={review.onClose}>See plan details</button>
      {adjustOpen ? <AdjustPlanSheet initialIntent={review.effortIntent} busy={false} onClose={() => setAdjustOpen(false)} onSubmit={(intent, instructions) => { setAdjustOpen(false); review.onAdjust(intent, instructions); }} /> : null}
    </div> : null}
    {!done ? <>
      <div className="training-ai-progress" role="status" aria-live="polite">
        <LoaderCircle size={18} className="training-ai-spin" aria-hidden="true" />
        <span key={status.word} className="training-ai-status"><strong>{status.text}</strong><em>{status.word}</em></span>
        <small>{elapsed}s</small>
        <progress className="training-sr-only" aria-label="AI plan generation in progress" />
        <i className="training-ai-prep__bar" aria-hidden="true" />
      </div>
      {shown.length ? <div className="training-ai-thinking" aria-label="What the coach is looking at">
        <span className="training-ai-thinking__label">Taking into account</span>
        <ol>{shown.map(({ tick, line }, index) => <li key={tick} data-current={index === shown.length - 1}>{line}</li>)}</ol>
      </div> : null}
      <button type="button" className="training-ghost-button training-ghost-button--wide training-ai-prep__cancel" onClick={onCancel}>Cancel</button>
    </> : !reviewing ? <p className="training-sr-only" role="status">Your AI workout is ready.</p> : null}
  </dialog>;
}

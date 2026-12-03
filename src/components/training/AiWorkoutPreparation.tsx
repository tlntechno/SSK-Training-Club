"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowRight, Check, ChevronDown, Clock3, Dumbbell, Hammer, LoaderCircle, SlidersHorizontal, Sparkles, X } from "lucide-react";
import { estimateWorkoutDuration } from "@/features/training/planner";
import type { EffortIntent } from "@/features/training/effortIntent";
import type { WorkoutSession } from "@/features/training/types";
import { FinisherPreview, PlanPreviewRow } from "./AiWorkoutStudio";
import { AdjustPlanSheet } from "./EffortIntentSlider";
import type { AiProgressState } from "./trainingUiTypes";
import "./ai-preparation.css";
import { playDoneChime } from "./chime";
import { FloatingAction } from "./FloatingAction";

/**
 * Full-screen AI preparation. "working": heartbeat orb, live status, "taking into account" log. "done": the orb
 * turns mint with a check, a shockwave and spark burst, "Done." and a soft chime; the parent then closes it and
 * reveals the plan.
 */
export interface AiReviewActions {
  workout: WorkoutSession;
  summary?: string;
  /** What the safety rules adjusted before showing the plan (shown, never silent). */
  repairs?: string[];
  effortIntent: EffortIntent | undefined;
  onStart: () => void;
  onPickPrebuilt: () => void;
  onRegenerate: () => void;
  onAdjust: (intent: EffortIntent, instructions: string) => void;
  onClose: () => void;
  /** Open the workout builder instead. */
  onBuild?: () => void;
}

export function AiWorkoutPreparation({ phase, progress, thinking, review, onCancel }: { phase: "working" | "done" | "review"; progress: AiProgressState | null; thinking: string[]; review?: AiReviewActions; onCancel: () => void }) {
  const [adjustOpen, setAdjustOpen] = useState(false);
  const [unhappyOpen, setUnhappyOpen] = useState(false);
  const reviewEnd = useRef<HTMLElement>(null);
  const reviewOpen = phase === "review" && Boolean(review);
  // Reading the plan to the end unfolds "Not happy?" once.
  useEffect(() => {
    const end = reviewEnd.current;
    if (!reviewOpen || !end || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) { setUnhappyOpen(true); observer.disconnect(); }
    }, { root: dialog.current, threshold: 0.1 });
    observer.observe(end);
    return () => observer.disconnect();
  }, [reviewOpen]);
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
      : stage === "retrying"
        ? { word: "Fixing", text: "Fixing one detail so it fits your limits" }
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
      <div className="training-ai-review__meta"><span><Clock3 size={14} />{estimateWorkoutDuration(review.workout)} min</span><span><Dumbbell size={14} />{review.workout.exercises.length} {review.workout.exercises.length === 1 ? "exercise" : "exercises"}</span><span>{review.workout.sessionType}</span></div>
      {review.repairs?.length ? <p className="training-ai-review__repairs" data-testid="ai-review-repairs">Adjusted to fit your limits: {review.repairs.join(" ")}</p> : null}
      <ol className="training-ai-review__rows">{review.workout.exercises.map((entry, index) => <PlanPreviewRow key={`${entry.id}-${index}`} entry={entry} index={index} />)}</ol>
      {review.workout.finisher ? <FinisherPreview finisher={review.workout.finisher} /> : null}
      {/* "Not happy?" stays folded; it opens when the plan has been read to the end, or with a tap. */}
      <div className="training-ai-review__unhappy" data-open={unhappyOpen}>
        <button type="button" className="training-ai-review__unhappy-toggle" aria-expanded={unhappyOpen} onClick={() => setUnhappyOpen((open) => !open)}>Not happy?<ChevronDown size={16} aria-hidden="true" /></button>
        <div hidden={!unhappyOpen}>
          <button type="button" data-testid="ai-review-adjust" onClick={() => setAdjustOpen(true)}><SlidersHorizontal size={17} />Adjust plan</button>
          <button type="button" data-testid="ai-review-prebuilt" onClick={review.onPickPrebuilt}><Dumbbell size={17} />Pick a prebuilt</button>
          <button type="button" data-testid="ai-review-regenerate" onClick={review.onRegenerate}><Sparkles size={17} />Regenerate</button>
          {review.onBuild ? <button type="button" data-testid="ai-review-build" onClick={review.onBuild}><Hammer size={17} />Build my own</button> : null}
        </div>
      </div>
      <button type="button" className="training-text-action training-ai-review__details" data-testid="ai-review-close" onClick={review.onClose}>See plan details</button>
      <i ref={reviewEnd} className="training-ai-review__end" aria-hidden="true" />
      <FloatingAction className="training-ai-review__dock" moreBelow={dialog} sticky>
        <button type="button" className="training-primary-button training-ai-review__start" data-testid="ai-review-start" onClick={review.onStart}>Start this workout<ArrowRight size={19} /></button>
      </FloatingAction>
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

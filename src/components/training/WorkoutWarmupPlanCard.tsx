"use client";

import { useState } from "react";
import { ArrowLeft, ArrowRight, Check, Flame } from "lucide-react";
import type { WorkoutWarmupPlan, WorkoutWarmupTool } from "@/features/training/planner";
import "./warmup-guide.css";

const toolLabels: Record<WorkoutWarmupTool, string> = { bodyweight: "Bodyweight", band: "Band", stick: "Stick", kettlebell: "Kettlebell", ramp: "Ramp-up sets" };

/**
 * Guided warm-up (design feedback 2026-11-18): one step at a time with a progress bar, a big Next, and the whole
 * sequence as a checklist you can tap. "I'm done" and "Skip" stay one tap away.
 */
export function WorkoutWarmupPlanCard({ plan, firstExercise, onDone, onSkip, testId }: {
  plan: WorkoutWarmupPlan;
  /** Name of the first exercise, for the last button ("Start Bench press"). */
  firstExercise?: string;
  onDone: () => void;
  onSkip: () => void;
  testId?: string;
}) {
  const [index, setIndex] = useState(0);
  const steps = plan.steps;
  const step = steps[index];
  const last = index >= steps.length - 1;

  return (
    <section className="training-warmup-guide" data-testid={testId} aria-label="Guided warm-up">
      <header className="training-warmup-guide__head">
        <span className="training-label"><Flame size={14} aria-hidden="true" />Warmup · {plan.durationMin} min</span>
        <h3>{plan.title}</h3>
        <p>{plan.summary}</p>
      </header>

      {step ? <>
        <div className="training-warmup-guide__progress" aria-label={`Step ${index + 1} of ${steps.length}`}>
          {steps.map((item, itemIndex) => <i key={item.id} data-state={itemIndex < index ? "done" : itemIndex === index ? "now" : "next"} />)}
        </div>
        <article key={step.id} className="training-warmup-guide__now" data-tool={step.tool} aria-live="polite">
          <small>Step {index + 1} of {steps.length} · {toolLabels[step.tool]}</small>
          <strong>{step.label}</strong>
          <span className="training-warmup-guide__dose">{step.dose}</span>
          <p>{step.cue}</p>
        </article>
        <div className="training-warmup-guide__nav">
          {index > 0 ? <button type="button" className="training-warmup-guide__back" aria-label="Previous warm-up step" onClick={() => setIndex(index - 1)}><ArrowLeft size={18} /></button> : null}
          {last
            ? <button type="button" className="training-primary-button" onClick={onDone}>I&apos;m done with warmup<ArrowRight size={18} /></button>
            : <button type="button" className="training-primary-button" onClick={() => setIndex(index + 1)}>Next: {steps[index + 1].label}<ArrowRight size={18} /></button>}
        </div>
      </> : null}

      <ol className="training-warmup-guide__list" aria-label="Suggested warmup steps">
        {steps.map((item, itemIndex) => <li key={item.id} className="training-warmup-step" data-state={itemIndex < index ? "done" : itemIndex === index ? "now" : "next"}>
          <button type="button" onClick={() => setIndex(itemIndex)} aria-current={itemIndex === index ? "step" : undefined}>
            <i aria-hidden="true">{itemIndex < index ? <Check size={13} strokeWidth={3} /> : itemIndex + 1}</i>
            <span><strong>{item.label}</strong><small>{item.dose}</small></span>
          </button>
        </li>)}
      </ol>

      <div className="training-warmup-guide__exits">
        {!last ? <button type="button" onClick={onDone}>I&apos;m done with warmup</button> : null}
        <button type="button" className="training-warmup-secondary-action" onClick={onSkip}>Skip warmup{firstExercise ? `, start ${firstExercise}` : ""}</button>
      </div>
    </section>
  );
}

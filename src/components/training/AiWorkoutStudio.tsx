"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { ArrowLeft, ArrowRight, Check, ChevronRight, Clock3, Dumbbell, Layers3, LoaderCircle, ShieldAlert, ShieldCheck, Sparkles, X } from "lucide-react";
import { exerciseById } from "@/features/training/seed";
import { estimateWorkoutDuration } from "@/features/training/planner";
import { formatExerciseDose } from "@/features/training/cardio";
import type { AdaptivePlanOption, CoachDraftResponse, WorkoutSession } from "@/features/training/types";
import type { AiProgressState } from "./trainingUiTypes";

interface WorkoutChoice {
  id: string;
  title: string;
  summary: string;
  option: AdaptivePlanOption;
  source: "ai" | "rules";
  workout?: WorkoutSession | null;
  preview?: CoachDraftResponse["rejectedWorkoutPreview"];
}

export function AiWorkoutStudio({ response, busy, progress, notice, enabled, recommended, prebuilt, alternatives, alternativeDrafts, onGenerate, onCancel, onChoose }: {
  response: CoachDraftResponse | null;
  busy: boolean;
  progress: AiProgressState | null;
  notice: string | null;
  enabled: boolean;
  recommended: AdaptivePlanOption;
  prebuilt: WorkoutSession | null;
  alternatives: AdaptivePlanOption[];
  alternativeDrafts: Partial<Record<AdaptivePlanOption["id"], WorkoutSession>>;
  onGenerate: () => void;
  onCancel: () => void;
  onChoose: (option: AdaptivePlanOption, source: "ai" | "rules") => void;
}) {
  const aiDraft = response?.source === "ai" ? response.workoutDraft : undefined;
  const rejectedPreview = response?.source === "ai" ? response.rejectedWorkoutPreview : undefined;
  const hasAiPlan = Boolean(aiDraft || rejectedPreview);
  const choices: WorkoutChoice[] = [
    ...(enabled || hasAiPlan ? [{ id: "ai", title: aiDraft?.title || rejectedPreview?.title || "Use AI to plan your workout", summary: hasAiPlan ? response?.proposal?.summary || aiDraft?.notes || "Built around today's check-in and training history." : "A fresh session shaped by your readiness, recovery, recent training, and goals.", option: recommended, source: "ai" as const, workout: aiDraft, preview: rejectedPreview }] : []),
    { id: "prebuilt", title: prebuilt?.title || recommended.title, summary: recommended.summary, option: recommended, source: "rules", workout: prebuilt },
    ...alternatives.map((option) => ({ id: option.id, title: option.title, summary: option.summary, option, source: "rules" as const, workout: alternativeDrafts[option.id] }))
  ];
  const [selected, setSelected] = useState(0);
  const deck = useRef<HTMLDivElement>(null);
  const pendingScroll = useRef<number | null>(null);
  const active = choices[Math.min(selected, choices.length - 1)];
  const requiresOverride = active.source === "ai" && response?.requiresUserOverride;
  const previewOnly = active.source === "ai" && response?.previewOnly;
  const aiPlaceholder = active.source === "ai" && !active.workout && !active.preview;

  const selectChoice = (index: number) => {
    const next = Math.max(0, Math.min(choices.length - 1, index));
    setSelected(next);
    const rail = deck.current;
    const card = rail?.children[next] as HTMLElement | undefined;
    if (rail && card) {
      const left = card.offsetLeft - (rail.children[0] as HTMLElement).offsetLeft;
      pendingScroll.current = left;
      rail.scrollTo({ left, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
    }
  };

  return (
    <div className="training-ai-studio" data-testid="ai-workout-studio" data-has-draft={hasAiPlan}>
      <div className="training-studio-heading"><span><Sparkles size={17} />Session studio</span><small>Today, your way</small></div>
      {enabled && hasAiPlan ? <button type="button" data-testid="generate-ai-plan" className="training-ai-launch training-ai-launch--regenerate" onClick={onGenerate} disabled={busy}>
        <span className="training-ai-launch__icon"><Sparkles size={25} /></span>
        <span><strong>{busy ? "Building your workout" : "Regenerate AI plan"}</strong><small>A fresh take on today&apos;s training</small></span>
        {busy ? <LoaderCircle size={21} className="training-ai-spin" /> : <ChevronRight size={23} />}
      </button> : null}

      <div className="training-workout-choice-heading"><span className="training-label">Your workout choices</span><small>{Math.min(selected + 1, choices.length)} / {choices.length}</small></div>
      <div className="training-workout-deck" ref={deck} aria-label="Workout choices" onPointerDown={() => { pendingScroll.current = null; }} onScroll={(event) => {
        const rail = event.currentTarget;
        // Keep the chosen card authoritative while a navigation animation crosses other cards.
        if (pendingScroll.current !== null && Math.abs(rail.scrollLeft - pendingScroll.current) > 2) return;
        pendingScroll.current = null;
        const first = rail.children[0] as HTMLElement | undefined;
        const second = rail.children[1] as HTMLElement | undefined;
        const step = first && second ? second.offsetLeft - first.offsetLeft : rail.clientWidth;
        if (step > 0) setSelected(Math.max(0, Math.min(choices.length - 1, Math.round(rail.scrollLeft / step))));
      }}>
        {choices.map((choice, index) => <article key={choice.id} className={`training-workout-choice ${choice.source === "ai" ? "training-workout-choice--ai" : ""}`} aria-hidden={selected !== index} inert={selected !== index} data-choice-id={choice.id} data-source={choice.source} data-placeholder={choice.source === "ai" && !choice.workout && !choice.preview}>
          {choice.source === "ai" ? <div className="training-workout-choice__visual"><Image src="/images/hero-gym.png" alt="Strength equipment and blue training track at the gym" width={1672} height={941} priority /><span><Sparkles size={15} />{choice.workout || choice.preview ? "MADE FOR YOU" : "YOUR AI COACH"}</span></div> : null}
          <div className="training-workout-choice__source">{choice.source === "ai" ? <Sparkles size={18} /> : <Dumbbell size={18} />}<span>{choice.source === "ai" ? "AI tailored" : "Prebuilt"}</span><small>{choice.source === "ai" ? response?.previewOnly ? "Review only" : choice.workout ? response?.requiresUserOverride ? "Needs review" : "Ready for you" : "Personalized" : "Ready to start"}</small></div>
          <h3>{choice.title}</h3>
          <p>{choice.summary}</p>
          {choice.source === "ai" && !choice.workout && !choice.preview ? <>
            <div className="training-ai-personalization"><span><Check size={15} />Readiness & recovery</span><span><Layers3 size={15} />Recent sessions & goals</span><span><ShieldCheck size={15} />Safety checked</span></div>
            {enabled ? <button type="button" data-testid="generate-ai-plan" className="training-ai-launch" onClick={onGenerate} disabled={busy}><Sparkles size={21} /><span><strong>{busy ? "Building your workout" : "Generate AI plan"}</strong></span><ChevronRight size={21} /></button> : null}
          </> : <>
            <div className="training-workout-choice__meta"><span>{choice.preview?.sessionType ?? choice.workout?.sessionType ?? choice.option.sessionType}</span>{!choice.preview ? <span><Clock3 size={14} />{choice.workout ? estimateWorkoutDuration(choice.workout) : choice.option.estimatedDurationMin} min</span> : null}<span><Dumbbell size={14} />{choice.preview ? `${choice.preview.exercises.length} exercises` : choice.workout ? `${choice.workout.exercises.length} exercises` : choice.option.intensity}</span></div>
            {choice.source === "ai" && response?.rejectedDraftIssue ? <div className="training-card-review" role="note"><ShieldAlert size={17} /><span><strong>{response.previewOnly ? "Review only" : "Your choice, with a tradeoff"}</strong>{response.message}</span></div> : null}
            {choice.preview ? <div className="training-session-preview"><strong>Rejected AI draft preview</strong><ol>{choice.preview.exercises.map((entry, entryIndex) => <li key={entryIndex}><span>{entry.name}</span><small>{entry.prescription}</small></li>)}</ol></div> : null}
            {choice.workout ? <div className="training-session-preview"><strong>{choice.source === "ai" ? response?.rejectedDraftIssue ? "Rejected AI draft preview" : "AI plan preview" : "Prebuilt plan preview"}</strong><ol>{choice.workout.exercises.map((entry, entryIndex) => <li key={`${entry.id}-${entryIndex}`}><span><em>{String(entryIndex + 1).padStart(2, "0")}</em>{exerciseById.get(entry.exerciseId)?.name ?? "Exercise"}</span><small>{entry.plannedSets} x {formatExerciseDose(entry, exerciseById.get(entry.exerciseId))}</small></li>)}</ol></div> : choice.preview ? null : <ul className="training-workout-choice__actions">{choice.option.actions.slice(0, 3).map((action) => <li key={action}><Check size={15} />{action}</li>)}</ul>}
          </>}
        </article>)}
      </div>
      <div className="training-workout-deck-nav">
        <button type="button" aria-label="Previous workout" title="Previous workout" disabled={selected === 0} onClick={() => selectChoice(selected - 1)}><ArrowLeft size={19} /></button>
        <div role="tablist" aria-label="Choose a workout preview">{choices.map((choice, index) => <button key={choice.id} type="button" role="tab" aria-label={choice.source === "ai" ? "AI workout" : choice.id === "prebuilt" ? "Prebuilt workout" : choice.title} aria-selected={index === selected} onClick={() => selectChoice(index)} />)}</div>
        <button type="button" aria-label="Next workout" title="Next workout" disabled={selected === choices.length - 1} onClick={() => selectChoice(selected + 1)}><ArrowRight size={19} /></button>
      </div>
      {notice ? <p className="training-studio-notice" role="status">{notice}</p> : null}
      {requiresOverride ? <p className="training-studio-override"><ShieldCheck size={18} />This draft needs your review. Choosing it accepts the tradeoff described above.</p> : null}
      <div className="training-recommendation-actions" data-testid={active.option.id === recommended.id ? `adaptive-option-${recommended.id}` : undefined}>
      <button type="button" className={`${aiPlaceholder ? "training-ghost-button training-ghost-button--wide" : "training-primary-button training-primary-button--wide"} training-choose-workout ${active.source === "ai" && !aiPlaceholder ? "training-choose-workout--ai" : ""}`} data-testid="choose-workout" disabled={busy || previewOnly} onClick={() => onChoose(active.option, aiPlaceholder ? "rules" : active.source)}>
        {aiPlaceholder ? "Start prebuilt plan" : previewOnly ? "Review only - regenerate to revise" : requiresOverride ? "Use AI plan anyway" : "Choose workout"}<ChevronRight size={18} />
      </button>
      </div>
      {busy ? <AiWorkoutPreparation progress={progress} onCancel={onCancel} /> : null}
    </div>
  );
}

function AiWorkoutPreparation({ progress, onCancel }: { progress: AiProgressState | null; onCancel: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const stage = progress?.stage ?? "queued";
  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);
  const stages = [
    { id: "queued", title: "Your starting point", detail: "Readiness, sore areas, and recent sessions" },
    { id: "generating", title: "Building your session", detail: "Exercises, working sets, and load targets" },
    { id: "validating", title: "Checking the fit", detail: "Recovery limits, effort, and available time" }
  ];
  const current = stage === "queued" ? 0 : stage === "generating" ? 1 : 2;
  return <dialog ref={dialog} className="training-ai-preparation" aria-label="Building your AI workout" onCancel={(event) => { event.preventDefault(); onCancel(); }}>
    <button type="button" className="training-ai-preparation__close" aria-label="Cancel AI generation" title="Cancel AI generation" onClick={onCancel}><X size={21} /></button>
    <div className="training-ai-preparation__mark"><Sparkles size={40} /></div>
    <span className="training-label">Your AI coach</span>
    <h2>Building around you.</h2>
    <p>A session for how you feel today.</p>
    <div className="training-ai-progress" role="status" aria-live="polite"><span>{stage === "queued" ? "Queued" : stage === "generating" ? "Generating" : "Validating"}</span><small>{progress?.elapsedSec ?? 0}s</small><progress aria-label="AI plan generation in progress" /></div>
    <ol className="training-ai-preparation__stages">{stages.map((item, index) => <li key={item.id} data-state={index < current ? "done" : index === current ? "active" : "waiting"}><span>{index < current ? <Check size={17} /> : index === current ? <LoaderCircle size={18} className="training-ai-spin" /> : index + 1}</span><div><strong>{item.title}</strong><small>{item.detail}</small></div></li>)}</ol>
    <div className="training-ai-preparation__skeleton" aria-hidden="true">{[0, 1, 2].map((item) => <i key={item}><span /><span /></i>)}</div>
    <button type="button" className="training-ghost-button training-ghost-button--wide" onClick={onCancel}>Cancel</button>
  </dialog>;
}

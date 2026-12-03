"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { ArrowLeft, ArrowRight, Check, ChevronRight, Clock3, Dumbbell, Feather, Gauge, LoaderCircle, Repeat, ShieldAlert, ShieldCheck, SlidersHorizontal, Sparkles, Timer } from "lucide-react";
import { exerciseById } from "@/features/training/seed";
import { estimateWorkoutDuration, getEntryRestRecommendation } from "@/features/training/planner";
import { lighterOnPurpose } from "./workoutUiUtils";
import { formatExerciseDose } from "@/features/training/cardio";
import type { AdaptivePlanOption, CoachDraftResponse, WorkoutSession } from "@/features/training/types";
import type { EffortIntent } from "@/features/training/effortIntent";
import { AdjustPlanSheet } from "./EffortIntentSlider";
import { formatEffortTarget, useEffortLanguage } from "./effortLanguage";
import { FocusBadge } from "./FocusBadge";
import { EffortFlame } from "./EffortFlame";
import "./ai-preparation.css";

interface WorkoutChoice {
  id: string;
  title: string;
  summary: string;
  option: AdaptivePlanOption;
  source: "ai" | "rules";
  workout?: WorkoutSession | null;
  preview?: CoachDraftResponse["rejectedWorkoutPreview"];
}

function restSeconds(entry: WorkoutSession["exercises"][number]) {
  const exercise = exerciseById.get(entry.exerciseId);
  if (!exercise || exercise.category === "cardio") return undefined;
  return getEntryRestRecommendation(entry, exercise, entry.plannedSetTypes?.[0] ?? "working").seconds;
}

/** One planned exercise as a row card, like a logged set: name on top, prescription as badges underneath. */
const exerciseCountLabel = (count: number) => `${count} ${count === 1 ? "exercise" : "exercises"}`;

/** The AMRAP that follows the lifts (2026-12-03): one block after the plan rows, started as part 2 when they're done. */
export function FinisherPreview({ finisher }: { finisher: NonNullable<WorkoutSession["finisher"]> }) {
  return <div className="training-finisher-preview" data-testid="finisher-preview">
    <span className="training-label"><Timer size={13} aria-hidden="true" />Then · {/\b\d+-min\b/.test(finisher.title) ? finisher.title : `${finisher.title} · ${finisher.durationMin} min`}</span>
    <p>{finisher.items.map((item) => `${item.reps} ${exerciseById.get(item.exerciseId)?.name ?? "move"}${typeof item.weightKg === "number" ? ` (${item.weightKg} kg)` : ""}`).join(" · ")}</p>
    {finisher.reason ? <small>{finisher.reason}</small> : null}
  </div>;
}

export function PlanPreviewRow({ entry, index }: { entry: WorkoutSession["exercises"][number]; index: number }) {
  const effortLanguage = useEffortLanguage();
  const exercise = exerciseById.get(entry.exerciseId);
  const rest = restSeconds(entry);
  return <li className="training-plan-row">
    <em>{String(index + 1).padStart(2, "0")}</em>
    <div className="training-set-line">
      <span className="training-plan-row__name">{exercise?.name ?? "Exercise"}</span>
      <div className="training-set-line__meta">
        {exercise?.category !== "cardio" && entry.trainingFocus ? <FocusBadge entry={entry} compact /> : null}
        <span className="training-set-badge"><Repeat size={12} aria-hidden="true" />{entry.plannedSets} x {formatExerciseDose(entry, exercise)}</span>
        {entry.targetRir != null && exercise?.category !== "cardio" ? <span className="training-set-badge"><Gauge size={12} aria-hidden="true" />{formatEffortTarget(entry.targetRir, undefined, effortLanguage, entry.trainingFocus).replace(/^stop with /, "")}</span> : entry.targetRpe != null ? <EffortFlame rpe={entry.targetRpe} /> : null}
        {rest ? <span className="training-set-badge"><Timer size={12} aria-hidden="true" />{rest}s rest</span> : null}
        {(() => { const light = lighterOnPurpose(entry); return light ? <span className="training-set-badge training-light-badge" title={light.reason}><Feather size={12} aria-hidden="true" />{light.label}</span> : null; })()}
      </div>
    </div>
  </li>;
}

export function AiWorkoutStudio({ response, busy, notice, enabled, recommended, prebuilt, alternatives, alternativeDrafts, effortIntent, reveal = 0, initialChoice = 0, onGenerate, onAdjust, onConfigureAi, onChoose }: {
  response: CoachDraftResponse | null;
  busy: boolean;
  notice: string | null;
  enabled: boolean;
  recommended: AdaptivePlanOption;
  prebuilt: WorkoutSession | null;
  alternatives: AdaptivePlanOption[];
  alternativeDrafts: Partial<Record<AdaptivePlanOption["id"], WorkoutSession>>;
  effortIntent: EffortIntent | undefined;
  /** Increments when a freshly built AI plan should be revealed (after the "done" moment). */
  reveal?: number;
  /** Card to show first (1 = prebuilt), used by "Pick a prebuilt" in the AI review screen. */
  initialChoice?: number;
  onGenerate: () => void;
  onAdjust: (intent: EffortIntent, instructions: string) => void;
  onConfigureAi: () => void;
  onChoose: (option: AdaptivePlanOption, source: "ai" | "rules") => void;
}) {
  const aiDraft = response?.source === "ai" ? response.workoutDraft : undefined;
  const rejectedPreview = response?.source === "ai" ? response.rejectedWorkoutPreview : undefined;
  const hasAiPlan = Boolean(aiDraft || rejectedPreview);
  const choices: WorkoutChoice[] = [
    { id: "ai", title: aiDraft?.title || rejectedPreview?.title || "Use AI to plan your workout", summary: hasAiPlan ? response?.proposal?.summary || aiDraft?.notes || "Built around today's check-in and training history." : "A fresh session shaped by your readiness, recovery, recent training, and goals.", option: recommended, source: "ai", workout: aiDraft, preview: rejectedPreview },
    { id: "prebuilt", title: prebuilt?.title || recommended.title, summary: prebuilt?.sessionType === "cardio" ? `${prebuilt.exercises.map((entry) => exerciseById.get(entry.exerciseId)?.name).filter(Boolean).join(" + ") || "Rest"}. ${prebuilt.notes ?? ""}` : recommended.summary, option: recommended, source: "rules", workout: prebuilt },
    ...alternatives.map((option) => ({ id: option.id, title: option.title, summary: option.summary, option, source: "rules" as const, workout: alternativeDrafts[option.id] }))
  ];
  const [selectedIndex, setSelected] = useState(initialChoice);
  const selected = Math.min(selectedIndex, choices.length - 1);
  const [adjustOpen, setAdjustOpen] = useState(false);
  const [deckHeight, setDeckHeight] = useState<number>();
  const deck = useRef<HTMLDivElement>(null);
  const pendingScroll = useRef<number | null>(null);
  useEffect(() => {
    // Opened on another card (Pick a prebuilt): put the rail there without animation.
    const rail = deck.current;
    const card = rail?.children[initialChoice] as HTMLElement | undefined;
    if (rail && card && initialChoice > 0) rail.scrollLeft = card.offsetLeft - (rail.children[0] as HTMLElement).offsetLeft;
    // Mount-only: later selections scroll through selectChoice.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const active = choices[Math.min(selected, choices.length - 1)];
  const requiresOverride = active.source === "ai" && response?.requiresUserOverride;
  const previewOnly = active.source === "ai" && response?.previewOnly;
  const aiPlaceholder = active.source === "ai" && !active.workout && !active.preview;

  useEffect(() => {
    const card = deck.current?.children[selected] as HTMLElement | undefined;
    if (!card) return;
    const measure = () => setDeckHeight(card.offsetHeight);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(card);
    return () => observer.disconnect();
  }, [selected, reveal]);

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
      <div className="training-workout-choice-heading"><span className="training-label">Today’s session</span><small>{Math.min(selected + 1, choices.length)} / {choices.length}</small></div>
      <div className="training-workout-deck" ref={deck} style={{ height: deckHeight }} aria-label="Workout choices" onPointerDown={() => { pendingScroll.current = null; }} onScroll={(event) => {
        const rail = event.currentTarget;
        // Keep the chosen card authoritative while a navigation animation crosses other cards.
        if (pendingScroll.current !== null && Math.abs(rail.scrollLeft - pendingScroll.current) > 2) return;
        pendingScroll.current = null;
        const first = rail.children[0] as HTMLElement | undefined;
        const second = rail.children[1] as HTMLElement | undefined;
        const step = first && second ? second.offsetLeft - first.offsetLeft : rail.clientWidth;
        if (step > 0) setSelected(Math.max(0, Math.min(choices.length - 1, Math.round(rail.scrollLeft / step))));
      }}>
        {choices.map((choice, index) => <article key={choice.source === "ai" ? `${choice.id}-${reveal}` : choice.id} id={`workout-choice-${choice.id}`} role="tabpanel" aria-labelledby={`workout-tab-${choice.id}`} className={`training-workout-choice ${choice.source === "ai" ? "training-workout-choice--ai" : ""} ${choice.source === "ai" && reveal > 0 ? "is-revealed" : ""}`} aria-hidden={selected !== index} inert={selected !== index} data-choice-id={choice.id} data-source={choice.source} data-placeholder={choice.source === "ai" && !choice.workout && !choice.preview}>
          {choice.source === "ai" && !choice.workout && !choice.preview ? <div className="training-workout-choice__visual"><Image src="/images/hero-gym.png" alt="Strength equipment and blue training track at the gym" width={1672} height={941} priority /><span><Sparkles size={15} />YOUR AI COACH</span></div> : null}
          <div className="training-workout-choice__source">{choice.source === "ai" ? <Sparkles size={18} /> : <Dumbbell size={18} />}<span>{choice.source === "ai" ? "AI tailored" : "Prebuilt"}</span><small>{choice.source === "ai" ? response?.previewOnly ? "Review only" : choice.workout ? response?.requiresUserOverride ? "Needs review" : "Ready for you" : "Personalized" : "Ready to start"}</small></div>
          <h3>{choice.title}</h3>
          <p>{choice.summary}</p>
          {choice.source === "ai" && !choice.workout && !choice.preview ? <>
            <div className="training-ai-personalization"><span><Clock3 size={15} />{recommended.estimatedDurationMin} min</span><span><Dumbbell size={15} />{recommended.sessionType}</span><span><ShieldCheck size={15} />{recommended.intensity}</span></div>
            {enabled ? <button type="button" data-testid="generate-ai-plan" className="training-ai-launch" onClick={onGenerate} disabled={busy}><Sparkles size={21} /><span><strong>{busy ? "Building your workout" : "Generate AI plan"}</strong></span><ChevronRight size={21} /></button> : <button type="button" className="training-ai-launch" onClick={onConfigureAi}><Sparkles size={21} /><strong>Set up AI coach</strong><ChevronRight size={21} /></button>}
          </> : <>
            <div className="training-workout-choice__meta"><span>{choice.preview?.sessionType ?? choice.workout?.sessionType ?? choice.option.sessionType}</span>{!choice.preview ? <span><Clock3 size={14} />{choice.workout ? estimateWorkoutDuration(choice.workout) : choice.option.estimatedDurationMin} min</span> : null}<span><Dumbbell size={14} />{choice.preview ? exerciseCountLabel(choice.preview.exercises.length) : choice.workout ? exerciseCountLabel(choice.workout.exercises.length) : choice.option.intensity}</span></div>
            {choice.source === "ai" && response?.rejectedDraftIssue ? <div className="training-card-review" role="note"><ShieldAlert size={17} /><span><strong>{response.previewOnly ? "Review only" : "Your choice, with a tradeoff"}</strong>{response.message}</span></div> : null}
            <div className="training-recommendation-actions" data-testid={choice.option.id === recommended.id && selected === index ? `adaptive-option-${recommended.id}` : undefined}>
              <button type="button" className="training-primary-button training-primary-button--wide training-choose-workout" data-testid={selected === index ? "choose-workout" : undefined} disabled={busy || (choice.source === "ai" && previewOnly)} onClick={() => onChoose(choice.option, choice.source)}>
                {choice.source === "ai" && previewOnly ? "Review only - regenerate to revise" : choice.source === "ai" && requiresOverride ? "Use AI plan anyway" : "Choose workout"}<ChevronRight size={18} />
              </button>
            </div>
            {choice.preview ? <div className="training-session-preview"><strong>Rejected AI draft preview</strong><ol>{choice.preview.exercises.map((entry, entryIndex) => <li key={entryIndex}><span>{entry.name}</span><small>{entry.prescription}</small></li>)}</ol></div> : null}
            {choice.workout ? <div className="training-session-preview"><strong>{choice.source === "ai" ? response?.rejectedDraftIssue ? "Rejected AI draft preview" : "AI plan preview" : "Prebuilt plan preview"}</strong><ol>{choice.workout.exercises.map((entry, entryIndex) => <PlanPreviewRow key={`${entry.id}-${entryIndex}`} entry={entry} index={entryIndex} />)}</ol>{choice.workout.finisher ? <FinisherPreview finisher={choice.workout.finisher} /> : null}</div> : choice.preview ? null : <ul className="training-workout-choice__actions">{choice.option.actions.slice(0, 3).map((action) => <li key={action}><Check size={15} />{action}</li>)}</ul>}
          </>}
        </article>)}
      </div>
      <div className="training-workout-deck-nav">
        <button type="button" aria-label="Previous workout" title="Previous workout" disabled={selected === 0} onClick={() => selectChoice(selected - 1)}><ArrowLeft size={19} /></button>
        <div role="tablist" aria-label="Choose a workout preview" onKeyDown={(event) => {
          const next = event.key === "ArrowRight" ? (selected + 1) % choices.length : event.key === "ArrowLeft" ? (selected - 1 + choices.length) % choices.length : event.key === "Home" ? 0 : event.key === "End" ? choices.length - 1 : undefined;
          if (next === undefined) return;
          event.preventDefault();
          selectChoice(next);
          event.currentTarget.querySelectorAll("button")[next]?.focus();
        }}>{choices.map((choice, index) => <button key={choice.id} id={`workout-tab-${choice.id}`} type="button" role="tab" tabIndex={index === selected ? 0 : -1} aria-controls={`workout-choice-${choice.id}`} aria-label={choice.source === "ai" ? "AI workout" : choice.id === "prebuilt" ? "Prebuilt workout" : choice.title} aria-selected={index === selected} onClick={() => selectChoice(index)} />)}</div>
        <button type="button" aria-label="Next workout" title="Next workout" disabled={selected === choices.length - 1} onClick={() => selectChoice(selected + 1)}><ArrowRight size={19} /></button>
      </div>
      {notice ? <p className="training-studio-notice" role="status">{notice}</p> : null}
      {requiresOverride ? <p className="training-studio-override"><ShieldCheck size={18} />This draft needs your review. Choosing it accepts the tradeoff described above.</p> : null}
      {aiPlaceholder ? <div className="training-recommendation-actions" data-testid={active.option.id === recommended.id ? `adaptive-option-${recommended.id}` : undefined}>
      <button type="button" className={`${aiPlaceholder ? "training-ghost-button training-ghost-button--wide" : "training-primary-button training-primary-button--wide"} training-choose-workout ${active.source === "ai" && !aiPlaceholder ? "training-choose-workout--ai" : ""}`} data-testid="choose-workout" disabled={busy || previewOnly} onClick={() => onChoose(active.option, aiPlaceholder ? "rules" : active.source)}>
        {aiPlaceholder ? "Start prebuilt plan" : previewOnly ? "Review only - regenerate to revise" : requiresOverride ? "Use AI plan anyway" : "Choose workout"}<ChevronRight size={18} />
      </button>
      </div> : null}
      {enabled && hasAiPlan ? <div className="training-ai-plan-tools">
        <button type="button" data-testid="adjust-ai-plan" className="training-ghost-button training-ai-launch--regenerate" onClick={() => setAdjustOpen(true)} disabled={busy}><SlidersHorizontal size={18} />Adjust plan</button>
        <button type="button" data-testid="generate-ai-plan" className="training-ghost-button training-ai-launch--regenerate" onClick={onGenerate} disabled={busy}>
          {busy ? <LoaderCircle size={18} className="training-ai-spin" /> : <Sparkles size={18} />}{busy ? "Building your workout" : "Regenerate AI plan"}
        </button>
      </div> : null}
      {adjustOpen ? <AdjustPlanSheet initialIntent={effortIntent} busy={busy} onClose={() => setAdjustOpen(false)} onSubmit={(intent, instructions) => { setAdjustOpen(false); onAdjust(intent, instructions); }} /> : null}
    </div>
  );
}

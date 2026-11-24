"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowDown, ArrowLeft, ArrowUp, Check, ChevronRight, Dumbbell, HeartPulse, Minus, PenLine, Play, Plus, Search, Sparkles, Timer, Trash2, X } from "lucide-react";
import { BUILT_IN_TEMPLATES, KETTLEBELL_WEIGHTS, coachCanPrescribe, defaultCustomTitle, draftFromTemplate, isKettlebellExercise, templateGoal, type CustomWorkoutDraft, type CustomWorkoutGoal, type CustomWorkoutItem, type CustomWorkoutTemplate } from "@/features/training/customWorkout";
import { exercises, exerciseById } from "@/features/training/seed";
import { muscleLabels, type Exercise, type MovementPattern, type ReadinessCheckIn } from "@/features/training/types";
import { DecimalInput } from "./DecimalInput";
import { deleteSavedWorkout, readSavedWorkouts, saveWorkoutTemplate } from "./savedWorkouts";
import "./workout-builder.css";
import { FloatingAction } from "./FloatingAction";

const AMRAP_MINUTES = [8, 10, 12, 15, 20, 30];
type PickerFilter = "all" | "kettlebell" | "upper" | "lower" | "core" | "cardio";
const filters: { id: PickerFilter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "kettlebell", label: "Kettlebell" },
  { id: "upper", label: "Upper" },
  { id: "lower", label: "Lower" },
  { id: "core", label: "Core" },
  { id: "cardio", label: "Cardio" }
];
const upper = new Set<MovementPattern>(["horizontalPush", "verticalPush", "horizontalPull", "verticalPull", "armIsolation", "shoulderIsolation", "prehab"]);
const lower = new Set<MovementPattern>(["squat", "hinge", "singleLeg", "calf"]);

function matchesFilter(exercise: Exercise, filter: PickerFilter) {
  if (filter === "kettlebell") return isKettlebellExercise(exercise.id);
  if (filter === "upper") return upper.has(exercise.movementPattern);
  if (filter === "lower") return lower.has(exercise.movementPattern);
  if (filter === "core") return exercise.movementPattern === "core" || exercise.movementPattern === "carry";
  if (filter === "cardio") return exercise.category === "cardio";
  return true;
}

function defaultItem(exercise: Exercise, kind: CustomWorkoutDraft["kind"]): CustomWorkoutItem {
  if (exercise.category === "cardio" && kind === "sets") return { exerciseId: exercise.id, sets: 1, reps: 30 };
  const [low, high] = exercise.suggestedRepRange;
  return { exerciseId: exercise.id, sets: 3, reps: kind === "amrap" ? Math.max(5, Math.min(15, high)) : Math.max(1, Math.min(high, Math.round((low + high) / 2))) };
}

function Stepper({ label, value, min, max, name, onChange }: { label: string; value: number; min: number; max: number; name: string; onChange: (value: number) => void }) {
  return <div className="training-stepper" role="group" aria-label={`${label} for ${name}`}>
    <span>{label}</span>
    <div>
      <button type="button" aria-label={`Less ${label.toLowerCase()} for ${name}`} disabled={value <= min} onClick={() => onChange(Math.max(min, value - 1))}><Minus size={16} /></button>
      <output aria-live="polite">{value}</output>
      <button type="button" aria-label={`More ${label.toLowerCase()} for ${name}`} disabled={value >= max} onClick={() => onChange(Math.min(max, value + 1))}><Plus size={16} /></button>
    </div>
  </div>;
}

/**
 * Full-screen workout builder. Start from a template or saved workout, or from scratch; choose Sets & reps (runs in
 * the guided workout with the next-set coach) or an AMRAP (time cap, reps per round, bell weight). Nothing is logged
 * until the workout is actually done.
 */
export function WorkoutBuilder({ initial, readiness, replacingLoggedSets, onClose, onStart }: {
  initial?: CustomWorkoutDraft;
  readiness?: ReadinessCheckIn;
  /** Sets already logged in the workout in progress; starting a built workout replaces it. */
  replacingLoggedSets: number;
  onClose: () => void;
  onStart: (draft: CustomWorkoutDraft) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [draft, setDraft] = useState<CustomWorkoutDraft>(() => initial ?? { title: "", kind: "sets", durationMin: 20, items: [] });
  const [guidance, setGuidance] = useState<string[] | undefined>();
  const [picking, setPicking] = useState(false);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<PickerFilter>("all");
  const [saved, setSaved] = useState<CustomWorkoutTemplate[]>([]);
  const [savedNotice, setSavedNotice] = useState("");
  // Guided start (design feedback 2026-11-18): what are you up for, then a starting point, then the editor.
  const [stage, setStage] = useState<"goal" | "start" | "build">(initial ? "build" : "goal");
  const [goal, setGoal] = useState<CustomWorkoutGoal>("lift");
  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);
  // Saved workouts live in this device's storage; read after mount (never during server render).
  useEffect(() => { const timer = window.setTimeout(() => setSaved(readSavedWorkouts()), 0); return () => window.clearTimeout(timer); }, []);

  const soreness = useMemo(() => {
    const map = new Map<string, "sore" | "pain">();
    for (const item of readiness?.muscleSoreness ?? []) if (item.severity !== "mild") map.set(item.muscle, "sore");
    for (const muscle of readiness?.painAreas ?? []) map.set(muscle, "pain");
    return map;
  }, [readiness]);
  const flagFor = (exerciseId: string) => {
    const muscles = exerciseById.get(exerciseId)?.primaryMuscles ?? [];
    return muscles.some((muscle) => soreness.get(muscle) === "pain") ? "pain" : muscles.some((muscle) => soreness.has(muscle)) ? "sore" : undefined;
  };

  const results = useMemo(() => {
    const text = query.trim().toLowerCase();
    return exercises
      .filter((exercise) => !exercise.legacyOnly && exercise.category !== "recovery" && matchesFilter(exercise, filter))
      .filter((exercise) => !text || exercise.name.toLowerCase().includes(text) || exercise.primaryMuscles.some((muscle) => muscleLabels[muscle].toLowerCase().includes(text)))
      .sort((a, b) => Number(isKettlebellExercise(b.id)) - Number(isKettlebellExercise(a.id)) || a.name.localeCompare(b.name))
      .slice(0, 80);
  }, [query, filter]);
  const chosen = new Set(draft.items.map((item) => item.exerciseId));

  const update = (index: number, patch: Partial<CustomWorkoutItem>) => setDraft((current) => ({ ...current, items: current.items.map((item, itemIndex) => (itemIndex === index ? { ...item, ...patch } : item)) }));
  const move = (index: number, delta: number) => setDraft((current) => {
    const items = [...current.items];
    const target = index + delta;
    if (target < 0 || target >= items.length) return current;
    [items[index], items[target]] = [items[target], items[index]];
    return { ...current, items };
  });
  const remove = (index: number) => setDraft((current) => ({ ...current, items: current.items.filter((_, itemIndex) => itemIndex !== index) }));
  const toggleExercise = (exercise: Exercise) => setDraft((current) => current.items.some((item) => item.exerciseId === exercise.id)
    ? { ...current, items: current.items.filter((item) => item.exerciseId !== exercise.id) }
    : { ...current, items: [...current.items, defaultItem(exercise, current.kind)] });
  const loadTemplate = (template: CustomWorkoutTemplate) => {
    setDraft(draftFromTemplate(template));
    setGuidance(template.guidance);
    setSavedNotice("");
    setStage("build");
  };
  const chooseGoal = (next: CustomWorkoutGoal) => {
    setGoal(next);
    setStage("start");
  };
  const startFromScratch = () => {
    setDraft({ title: "", kind: goal === "amrap" ? "amrap" : "sets", durationMin: 20, items: [] });
    setGuidance(undefined);
    setFilter(goal === "amrap" ? "kettlebell" : goal === "cardio" ? "cardio" : "all");
    setStage("build");
    setPicking(true);
  };
  const goalTemplates = [...BUILT_IN_TEMPLATES, ...saved].filter((template) => templateGoal(template) === goal);
  const title = draft.title.trim() || defaultCustomTitle(draft);
  const canStart = draft.items.length > 0 && (draft.kind === "sets" || (draft.durationMin >= 1 && draft.durationMin <= 60));

  return <dialog ref={dialog} className="training-checkin-dialog training-builder" aria-labelledby="builder-title" data-testid="workout-builder" onCancel={(event) => { event.preventDefault(); if (picking) setPicking(false); else onClose(); }}>
    <div className="training-checkin-dialog__top">
      {picking
        ? <button type="button" className="training-round-action" aria-label="Back to your workout" title="Back" onClick={() => setPicking(false)}><ArrowLeft size={21} /></button>
        : stage === "start" || (stage === "build" && !initial)
          ? <button type="button" className="training-round-action" aria-label="Back" title="Back" onClick={() => setStage(stage === "start" ? "goal" : "start")}><ArrowLeft size={21} /></button>
          : <button type="button" className="training-round-action" aria-label="Close the workout builder" title="Close" onClick={onClose}><X size={21} /></button>}
      <span>{picking ? "Add exercises" : "Build your workout"}</span>
      {stage === "build" ? <small>{draft.items.length} picked</small> : null}
    </div>

    {picking ? <section className="training-builder-picker" aria-label="Find exercises">
      <label className="training-builder-search"><Search size={18} aria-hidden="true" /><input data-testid="builder-search" aria-label="Search exercises" placeholder="Search by name or muscle" value={query} onChange={(event) => setQuery(event.target.value)} autoComplete="off" /></label>
      <div className="training-builder-filters" role="group" aria-label="Filter exercises">
        {filters.map((item) => <button key={item.id} type="button" aria-pressed={filter === item.id} onClick={() => setFilter(item.id)}>{item.label}</button>)}
      </div>
      <ul className="training-builder-results">
        {results.map((exercise) => {
          const picked = chosen.has(exercise.id);
          return <li key={exercise.id}>
            <button type="button" aria-pressed={picked} aria-label={`${picked ? "Remove" : "Add"} ${exercise.name}`} onClick={() => toggleExercise(exercise)}>
              <span><strong>{exercise.name}</strong><small>{exercise.primaryMuscles.map((muscle) => muscleLabels[muscle]).slice(0, 3).join(" · ") || exercise.category} · {exercise.equipment.slice(0, 2).join(", ")}</small></span>
              <i aria-hidden="true">{picked ? <Check size={18} /> : <Plus size={18} />}</i>
            </button>
          </li>;
        })}
        {results.length === 0 ? <li className="training-builder-empty">No exercises match. Try another word or filter.</li> : null}
      </ul>
      {/* Floating check: always in reach, so adding never needs a scroll to the bottom of the list. */}
      <FloatingAction variant="round" className="training-builder-fab">
        <button type="button" className="training-primary-button" data-testid="builder-picker-done" aria-label={`Done · ${draft.items.length} picked`} title="Done" onClick={() => setPicking(false)}>
          <Check size={28} strokeWidth={2.6} aria-hidden="true" />
          {draft.items.length > 0 ? <span key={draft.items.length} aria-hidden="true">{draft.items.length}</span> : null}
        </button>
      </FloatingAction>
    </section> : stage === "goal" ? <>
      <h2 id="builder-title">What are you up for today?</h2>
      <p className="training-checkin-dialog__intro">Pick one and you get a few good starting points. Your coach still logs and tracks it like any other session.</p>
      <div className="training-builder-goals" role="list">
        {([
          ["lift", "Lift weights", "Sets and reps, with rest and the set coach", <Dumbbell key="i" size={22} aria-hidden="true" />],
          ["amrap", "AMRAP or circuit", "As many rounds as possible against the clock", <Timer key="i" size={22} aria-hidden="true" />],
          ["cardio", "Cardio", "A run, the crosstrainer or intervals", <HeartPulse key="i" size={22} aria-hidden="true" />]
        ] as const).map(([id, label, detail, icon]) => <button key={id} type="button" role="listitem" data-testid={`builder-goal-${id}`} onClick={() => chooseGoal(id)}>
          <i>{icon}</i><span><strong>{label}</strong><small>{detail}</small></span><ChevronRight size={18} aria-hidden="true" />
        </button>)}
      </div>
      {saved.length ? <section className="training-builder-section" aria-label="Your saved workouts">
        <span className="training-label">Or one of yours</span>
        <div className="training-builder-templates">{saved.map((template: CustomWorkoutTemplate) => <div key={template.id} className="training-builder-template">
            <button type="button" data-testid={`builder-template-${template.id}`} onClick={() => loadTemplate(template)}>
              {template.kind === "amrap" ? <Timer size={18} aria-hidden="true" /> : templateGoal(template) === "cardio" ? <HeartPulse size={18} aria-hidden="true" /> : <Dumbbell size={18} aria-hidden="true" />}
              <span><strong>{template.title}</strong><small>{template.summary}</small></span>
            </button>
            {template.id.startsWith("saved-") ? <button type="button" className="training-builder-template__delete" aria-label={`Delete saved workout ${template.title}`} onClick={() => setSaved(deleteSavedWorkout(template.id))}><X size={14} /></button> : null}
          </div>)}</div>
      </section> : null}
    </> : stage === "start" ? <>
      <h2 id="builder-title">{goal === "lift" ? "Pick a starting point" : goal === "amrap" ? "Pick a circuit" : "Pick your cardio"}</h2>
      <p className="training-checkin-dialog__intro">Everything is editable on the next screen: exercises, sets, reps and weights.</p>
      <div className="training-builder-templates">
        {goalTemplates.map((template: CustomWorkoutTemplate) => <div key={template.id} className="training-builder-template">
            <button type="button" data-testid={`builder-template-${template.id}`} onClick={() => loadTemplate(template)}>
              {template.kind === "amrap" ? <Timer size={18} aria-hidden="true" /> : templateGoal(template) === "cardio" ? <HeartPulse size={18} aria-hidden="true" /> : <Dumbbell size={18} aria-hidden="true" />}
              <span><strong>{template.title}</strong><small>{template.summary}</small></span>
            </button>
            {template.id.startsWith("saved-") ? <button type="button" className="training-builder-template__delete" aria-label={`Delete saved workout ${template.title}`} onClick={() => setSaved(deleteSavedWorkout(template.id))}><X size={14} /></button> : null}
          </div>)}
        <div className="training-builder-template"><button type="button" data-testid="builder-from-scratch" onClick={startFromScratch}><PenLine size={18} aria-hidden="true" /><span><strong>Start from scratch</strong><small>Pick your own exercises</small></span></button></div>
      </div>
    </> : <>
      <h2 id="builder-title">Your workout, your way.</h2>
      <p className="training-checkin-dialog__intro">Adjust anything, then start. Save it for later to find it on Today.</p>

      <label className="training-set-field training-builder-name"><small>Name (optional)</small><input aria-label="Workout name" placeholder={defaultCustomTitle(draft)} value={draft.title} maxLength={60} onChange={(event) => setDraft((current) => ({ ...current, title: event.target.value }))} /></label>

      <section className="training-builder-section" aria-label="Format">
        <span className="training-label">Format</span>
        <div className="training-builder-format" role="group" aria-label="Workout format">
          <button type="button" aria-pressed={draft.kind === "sets"} onClick={() => setDraft((current) => ({ ...current, kind: "sets" }))}><strong>Sets &amp; reps</strong><small>Guided, with rest and set coaching</small></button>
          <button type="button" aria-pressed={draft.kind === "amrap"} onClick={() => setDraft((current) => ({ ...current, kind: "amrap" }))}><strong>AMRAP</strong><small>As many rounds as possible</small></button>
        </div>
        {draft.kind === "amrap" ? <div className="training-builder-amrap">
          <span>Time cap</span>
          <div className="training-builder-minutes" role="group" aria-label="AMRAP time cap">
            {AMRAP_MINUTES.map((minutes) => <button key={minutes} type="button" aria-pressed={draft.durationMin === minutes} onClick={() => setDraft((current) => ({ ...current, durationMin: minutes }))}>{minutes} min</button>)}
          </div>
          <label className="training-set-field"><small>Or minutes</small><DecimalInput aria-label="AMRAP minutes" value={draft.durationMin} onValue={(minutes) => setDraft((current) => ({ ...current, durationMin: Math.max(0, Math.min(60, Math.round(minutes ?? 0))) }))} /></label>
          {guidance?.length ? <ul className="training-builder-guidance">{guidance.map((line) => <li key={line}>{line}</li>)}</ul> : null}
        </div> : null}
      </section>

      <section className="training-builder-section" aria-label="Exercises">
        <span className="training-label">{draft.kind === "amrap" ? "Circuit · one round" : "Exercises"}</span>
        {draft.items.length === 0 ? <p className="training-builder-empty">No exercises yet. Add some, or start from a template above.</p> : null}
        {(() => {
          // You pick the exercises, the coach sets the numbers (2026-11-24): one switch for all, or per exercise.
          const coachable = draft.items.filter((item) => coachCanPrescribe(item, draft.kind));
          if (!coachable.length) return null;
          const allCoach = coachable.every((item) => item.coach);
          return (
            <label className="training-builder-coach-all training-switch-row" data-testid="builder-coach-all">
              <span><Sparkles size={16} aria-hidden="true" />Coach sets reps &amp; weight<small>For every exercise: from your history and today&apos;s check-in, within the same limits as the coach&apos;s own plans.</small></span>
              <input type="checkbox" role="switch" checked={allCoach} onChange={(event) => setDraft((current) => ({ ...current, items: current.items.map((item) => (coachCanPrescribe(item, current.kind) ? { ...item, coach: event.target.checked } : item)) }))} />
            </label>
          );
        })()}
        <ol className="training-builder-list">
          {draft.items.map((item, index) => {
            const exercise = exerciseById.get(item.exerciseId);
            const name = exercise?.name ?? "Exercise";
            const flag = flagFor(item.exerciseId);
            return <li key={`${item.exerciseId}-${index}`} className="training-builder-row" data-testid={`builder-row-${item.exerciseId}`}>
              <div className="training-builder-row__head">
                <em>{String(index + 1).padStart(2, "0")}</em>
                <div><strong>{name}</strong><small>{exercise?.primaryMuscles.map((muscle) => muscleLabels[muscle]).slice(0, 2).join(" · ")}{item.note ? ` · ${item.note}` : ""}</small></div>
                {flag ? <span className="training-builder-row__flag" data-tone={flag}>{flag === "pain" ? "Pain area today" : "Sore today"}</span> : null}
              </div>
              {coachCanPrescribe(item, draft.kind) ? (
                <label className="training-builder-coach-one" data-testid={`builder-coach-${item.exerciseId}`}>
                  <input type="checkbox" role="switch" checked={Boolean(item.coach)} onChange={(event) => update(index, { coach: event.target.checked })} />
                  <span>Coach sets reps &amp; weight</span>
                </label>
              ) : null}
              {item.coach && coachCanPrescribe(item, draft.kind) ? (
                <p className="training-builder-coach-note">Sets, reps, weight and rest are set when you start.</p>
              ) : <div className="training-builder-row__controls">
                {draft.kind === "sets" && exercise?.category === "cardio" ? <Stepper label="Minutes" value={item.reps} min={5} max={180} name={name} onChange={(reps) => update(index, { reps })} /> : <>
                {draft.kind === "sets" ? <Stepper label="Sets" value={item.sets} min={1} max={10} name={name} onChange={(sets) => update(index, { sets })} /> : null}
                <Stepper label={draft.kind === "amrap" ? "Reps per round" : "Reps"} value={item.reps} min={1} max={60} name={name} onChange={(reps) => update(index, { reps })} />
                <label className="training-set-field training-builder-weight"><small>Weight · kg</small><DecimalInput aria-label={`Weight in kg for ${name}`} placeholder="By feel" value={item.weightKg} onValue={(weightKg) => update(index, { weightKg })} /></label>
                </>}
              </div>}
              {isKettlebellExercise(item.exerciseId) ? <div className="training-builder-bells" role="group" aria-label={`Kettlebell for ${name}`}>
                {KETTLEBELL_WEIGHTS.map((kg) => <button key={kg} type="button" aria-pressed={item.weightKg === kg} onClick={() => update(index, { weightKg: kg })}>{kg}</button>)}
                {draft.items.length > 1 && item.weightKg ? <button type="button" className="training-builder-bells__all" onClick={() => setDraft((current) => ({ ...current, items: current.items.map((other) => (isKettlebellExercise(other.exerciseId) ? { ...other, weightKg: item.weightKg } : other)) }))}>Use {item.weightKg} kg for all bells</button> : null}
              </div> : null}
              <div className="training-builder-row__actions">
                <button type="button" aria-label={`Move ${name} up`} disabled={index === 0} onClick={() => move(index, -1)}><ArrowUp size={16} /></button>
                <button type="button" aria-label={`Move ${name} down`} disabled={index === draft.items.length - 1} onClick={() => move(index, 1)}><ArrowDown size={16} /></button>
                <button type="button" aria-label={`Remove ${name}`} onClick={() => remove(index)}><Trash2 size={16} /></button>
              </div>
            </li>;
          })}
        </ol>
        <button type="button" className="training-ghost-button training-ghost-button--wide training-builder-add" data-testid="builder-add-exercise" onClick={() => setPicking(true)}><Plus size={18} />Add exercises</button>
      </section>

      <footer className="training-checkin-dialog__footer training-builder-footer">
        {replacingLoggedSets > 0 ? <p className="training-builder-warning" role="note">Starting replaces the workout in progress ({replacingLoggedSets} set{replacingLoggedSets === 1 ? "" : "s"} logged, not saved yet).</p> : null}
        <button type="button" className="training-primary-button training-primary-button--wide" data-testid="builder-start" disabled={!canStart} onClick={() => onStart({ ...draft, title })}>
          <Play size={18} fill="currentColor" />{replacingLoggedSets > 0 ? "Replace and start" : draft.kind === "amrap" ? `Start ${draft.durationMin}-min AMRAP` : "Start workout"}
        </button>
        <button type="button" className="training-text-action" data-testid="builder-save" disabled={draft.items.length === 0} onClick={() => { setSaved(saveWorkoutTemplate(draft, title)); setSavedNotice(`Saved "${title}" for later.`); }}><Check size={16} />Save for later</button>
        {savedNotice ? <p className="training-builder-saved" role="status">{savedNotice}</p> : null}
      </footer>
    </>}
  </dialog>;
}

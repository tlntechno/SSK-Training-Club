"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Check, ShieldAlert, Sparkles, X, Zap } from "lucide-react";
import { muscleLabels, type IllnessLevel, type MuscleGroup, type MuscleSorenessSeverity, type ReadinessCheckIn } from "@/features/training/types";
import { EffortIntentSlider } from "./EffortIntentSlider";
import { clearCheckInDraft, readCheckInDraft, writeCheckInDraft } from "./checkInDraft";
import { FloatingAction } from "./FloatingAction";
import "./checkin-polish.css";

export const illnessLabels = ["Feeling well", "Coming down with something", "Ill", "Very ill / feverish", "Recovering from illness"] as const;
const groups: { title: string; muscles: MuscleGroup[] }[] = [
  { title: "Upper body", muscles: ["chest", "frontDelts", "sideDelts", "rearDelts", "upperBackTraps", "lats", "biceps", "triceps", "forearmsGrip", "rotatorCuffScapula"] },
  { title: "Lower body", muscles: ["quads", "hamstrings", "glutes", "lowerBack", "calves"] },
  { title: "Core", muscles: ["abs", "obliques"] }
];
const severityLabels = { mild: "Mild", sore: "Sore", verySore: "Very sore", pain: "Pain" };
const severityChoices: (MuscleSorenessSeverity | "pain")[] = ["mild", "sore", "verySore", "pain"];
const steps = ["Body signals", "Session setup", "Sore areas"];

export function WorkoutCheckIn({ initial, dayKey, aiEnabled, aiQualityModel, aiSpeedDefault = "quality", onClose, onSave }: {
  aiSpeedDefault?: "fast" | "quality";
  initial: ReadinessCheckIn;
  /** The slower, better model a plan can use; when set, the check-in offers Fast or Best quality (2026-11-20). */
  aiQualityModel?: string;
  /** Local day of this check-in; unsaved input is kept per day across reloads and timer/visibility refreshes. */
  dayKey: string;
  aiEnabled: boolean;
  onClose: () => void;
  onSave: (value: ReadinessCheckIn, generate: boolean) => void;
}) {
  const [restored] = useState(() => readCheckInDraft(dayKey));
  const [value, setValue] = useState(() => restored?.value ?? initial);
  const [step, setStep] = useState(() => restored?.step ?? 0);
  useEffect(() => { writeCheckInDraft({ dayKey, step, value }); }, [dayKey, step, value]);
  const close = () => { clearCheckInDraft(); onClose(); };
  const dialog = useRef<HTMLDialogElement>(null);
  const durationInput = useRef<HTMLInputElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    const element = dialog.current;
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    element?.showModal();
    return () => {
      element?.close();
      document.body.style.overflow = overflow;
      if (previousFocus?.isConnected) previousFocus.focus({ preventScroll: true });
    };
  }, []);
  const validateSession = () => {
    if (durationInput.current?.checkValidity()) return true;
    setStep(1);
    window.requestAnimationFrame(() => durationInput.current?.reportValidity());
    return false;
  };
  const changeStep = (next: number) => {
    if (next > step && next > 1 && !validateSession()) return;
    setStep(next);
    dialog.current?.scrollTo({ top: 0 });
    heading.current?.focus();
  };
  const setMuscle = (muscle: MuscleGroup, next: MuscleSorenessSeverity | "pain" | undefined) => setValue((current) => {
    const sore = (current.muscleSoreness ?? []).filter((item) => item.muscle !== muscle);
    const pain = (current.painAreas ?? []).filter((item) => item !== muscle);
    return { ...current, muscleSoreness: next && next !== "pain" ? [...sore, { muscle, severity: next }] : sore, painAreas: next === "pain" ? [...pain, muscle] : pain };
  });
  const submit = (generate: boolean) => {
    if (!validateSession()) return;
    clearCheckInDraft();
    onSave(value, generate);
  };
  return <dialog ref={dialog} className="training-checkin-dialog" aria-labelledby="checkin-title" onCancel={(event) => { event.preventDefault(); close(); }}>
    <div className="training-checkin-dialog__top">
      <button type="button" className="training-round-action" aria-label={step ? "Previous check-in step" : "Close check-in"} title={step ? "Back" : "Close"} onClick={() => step ? changeStep(step - 1) : close()}>{step ? <ArrowLeft size={21} /> : <X size={21} />}</button>
      <span>Before we begin</span><small>{step + 1} / 3</small>
    </div>
    <div className="training-checkin-step-nav" role="tablist" aria-label="Check-in steps">
      {steps.map((label, index) => <button key={label} type="button" role="tab" id={`checkin-tab-${index}`} aria-controls={`checkin-step-${index}`} aria-selected={step === index} tabIndex={step === index ? 0 : -1} onClick={() => changeStep(index)} onKeyDown={(event) => {
        const next = event.key === "ArrowRight" ? (step + 1) % 3 : event.key === "ArrowLeft" ? (step + 2) % 3 : undefined;
        if (next === undefined) return;
        event.preventDefault(); changeStep(next);
        document.getElementById(`checkin-tab-${next}`)?.focus();
      }}><i />{label}</button>)}
    </div>
    <h2 id="checkin-title" ref={heading} tabIndex={-1}>{["How are you feeling?", "Make it fit your day.", "Anything feeling sore?"][step]}</h2>
    <p className="training-checkin-dialog__intro">{["Meet yourself where you are today.", "A little time for yourself. Your pace.", "Give your coach a little more context."][step]}</p>
    <form noValidate onSubmit={(event) => { event.preventDefault(); if (step < 2) changeStep(step + 1); else submit(aiEnabled); }}>
      <section id="checkin-step-0" role="tabpanel" aria-labelledby="checkin-tab-0" hidden={step !== 0} className="training-checkin-fields">
        {([
          ["sleepQuality", "sleep", "Sleep", "Poor", "Great"], ["energy", "energy", "Energy", "Low", "Charged"],
          ["soreness", "soreness", "Soreness", "Fresh", "Very sore"], ["motivation", "focus", "Focus", "Flat", "Locked in"],
          ["stress", "stress", "Stress", "Calm", "High"]
        ] as const).map(([key, testId, label, low, high]) => <label key={key} className="training-readiness-slider">
          <span>{label}<strong>{value[key] ?? 3}<small> / 5</small></strong></span>
          <input type="range" min="1" max="5" data-testid={`readiness-${testId}`} aria-label={`${label} readiness score`} value={value[key] ?? 3} onChange={(event) => setValue((current) => ({ ...current, [key]: Number(event.target.value) }))} />
          <small><em>{low}</em><em>{high}</em></small>
        </label>)}
        <label className="training-readiness-slider training-illness-slider"><span>Sickness / recovery<strong>{illnessLabels[value.illnessLevel ?? 0]}</strong></span>
          <input type="range" min="0" max="4" step="1" data-testid="readiness-illness" aria-label="Sickness and recovery" aria-valuetext={illnessLabels[value.illnessLevel ?? 0]} value={value.illnessLevel ?? 0} onChange={(event) => setValue((current) => ({ ...current, illnessLevel: Number(event.target.value) as IllnessLevel }))} />
          <small><em>Well</em><em>Coming down</em><em>Ill</em><em>Very ill</em><em>Recovering</em></small>
          {value.illnessLevel ? <p>{value.illnessLevel === 2 || value.illnessLevel === 3 ? "Rest today. Fever, chest symptoms, or widespread aches mean no workout." : "Keep it calm: lighter work, extra reserve, and no cardio. Rest if symptoms worsen."}</p> : null}
        </label>
        <label className="training-pain-toggle"><input type="checkbox" aria-label="Fever, chest symptoms, or widespread aches" checked={value.illnessSymptomsSevere === true} onChange={(event) => setValue((current) => ({ ...current, illnessSymptomsSevere: event.target.checked }))} /><span><ShieldAlert size={18} />Fever, chest symptoms, or widespread aches</span></label>
      </section>
      <section id="checkin-step-1" role="tabpanel" aria-labelledby="checkin-tab-1" hidden={step !== 1} className="training-checkin-fields">
        <label className="training-set-field"><small>Time available · minutes</small><input ref={durationInput} type="number" inputMode="numeric" min="15" max="180" required aria-label="Preferred workout duration in minutes" value={value.timeAvailableMin === 0 ? "" : value.timeAvailableMin ?? 60} onChange={(event) => setValue((current) => ({ ...current, timeAvailableMin: event.target.value === "" ? 0 : Number(event.target.value) }))} /></label>
        <EffortIntentSlider value={value.effortIntent} onChange={(effortIntent) => setValue((current) => ({ ...current, effortIntent }))} />
        <label className="training-set-field"><small>Time of day</small><select aria-label="Session slot" value={value.sessionSlot ?? "afternoon"} onChange={(event) => setValue((current) => ({ ...current, sessionSlot: event.target.value as ReadinessCheckIn["sessionSlot"] }))}>{["morning", "midday", "afternoon", "evening"].map((slot) => <option key={slot} value={slot}>{slot[0].toUpperCase() + slot.slice(1)}</option>)}</select></label>
        {aiEnabled && aiQualityModel ? (
          <div className="training-ai-speed" role="radiogroup" aria-label="How the AI builds your plan" data-testid="ai-speed">
            <small>AI plan</small>
            <button type="button" role="radio" aria-checked={(value.aiSpeed ?? aiSpeedDefault) === "fast"} data-testid="ai-speed-fast" onClick={() => setValue((current) => ({ ...current, aiSpeed: "fast" }))}>
              <Zap size={17} aria-hidden="true" /><span><strong>Fast</strong><small>Ready in seconds</small></span>
            </button>
            <button type="button" role="radio" aria-checked={(value.aiSpeed ?? aiSpeedDefault) === "quality"} data-testid="ai-speed-quality" onClick={() => setValue((current) => ({ ...current, aiSpeed: "quality" }))}>
              <Sparkles size={17} aria-hidden="true" /><span><strong>Best quality</strong><small>{aiQualityModel} · can take a minute or two</small></span>
            </button>
          </div>
        ) : null}
        <label className="training-pain-toggle"><input type="checkbox" aria-label="Pain flag" checked={value.pain} onChange={(event) => setValue((current) => ({ ...current, pain: event.target.checked }))} /><span><ShieldAlert size={18} />I have pain today</span></label>
        <label className="training-checkin-note">Anything else?<textarea aria-label="Optional check-in note" value={value.note ?? ""} onChange={(event) => setValue((current) => ({ ...current, note: event.target.value }))} placeholder="What should your coach know?" /></label>
      </section>
      <section id="checkin-step-2" role="tabpanel" aria-labelledby="checkin-tab-2" hidden={step !== 2} className="training-checkin-fields training-sore-picker">
        {/* Tap what feels sore (it starts as "Sore"), fine-tune how much below, tap again to clear. */}
        <p className="training-sore-picker__hint">Tap a muscle to mark it. Nothing sore? Just continue.</p>
        {groups.map((group) => {
          const marked = group.muscles.filter((muscle) => value.painAreas?.includes(muscle) || value.muscleSoreness?.some((item) => item.muscle === muscle));
          return <div key={group.title} className="training-sore-area-group">
            <strong>{group.title}</strong>
            <div className="training-sore-chips">{group.muscles.map((muscle) => {
              const severity = value.painAreas?.includes(muscle) ? "pain" : value.muscleSoreness?.find((item) => item.muscle === muscle)?.severity;
              return <button key={muscle} type="button" className="training-sore-chip" aria-pressed={Boolean(severity)} data-severity={severity ?? "none"} onClick={() => setMuscle(muscle, severity ? undefined : "sore")}>{muscleLabels[muscle]}</button>;
            })}</div>
            {marked.map((muscle) => {
              const severity = value.painAreas?.includes(muscle) ? "pain" : value.muscleSoreness?.find((item) => item.muscle === muscle)?.severity;
              return <div key={muscle} className="training-sore-level" role="radiogroup" aria-label={`${muscleLabels[muscle]} soreness`}>
                <span>{muscleLabels[muscle]}</span>
                {severityChoices.map((level) => <button key={level} type="button" role="radio" aria-checked={severity === level} data-level={level} onClick={() => setMuscle(muscle, level)}>{severityLabels[level]}</button>)}
              </div>;
            })}
          </div>;
        })}
      </section>
      {/* Floating on every step: the next step (with an arrow) and a quiet "save and close". */}
      <FloatingAction className="training-checkin-dock" label="Check-in actions">
        <button type="button" data-testid="save-readiness" className="training-checkin-dock__save" onClick={() => submit(false)}><Check size={16} />Save check-in</button>
        <button type="submit" className="training-primary-button">{step < 2 ? <>Continue<ArrowRight size={19} /></> : aiEnabled ? <><Sparkles size={18} />Generate my workout<ArrowRight size={19} /></> : <>See my workout<ArrowRight size={19} /></>}</button>
      </FloatingAction>
    </form>
  </dialog>;
}

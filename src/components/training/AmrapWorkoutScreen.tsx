"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowLeft, Check, Pause, Play, RotateCcw, Square, Trash2, Undo2 } from "lucide-react";
import { advanceAmrap, amrapElapsedMs, amrapIsOver, amrapPace, amrapPartialReps, amrapRemainingMs, buildAmrapLog, finishAmrapEarly, isKettlebellExercise, startAmrap, toggleAmrapPause, undoAmrap } from "@/features/training/customWorkout";
import { exerciseById } from "@/features/training/seed";
import type { AmrapFormat, WorkoutSession } from "@/features/training/types";
import { playDoneChime } from "./chime";
import { currentTime } from "./clock";
import { newId } from "./workoutUiUtils";
import "./amrap.css";

const difficultyOptions = [
  { value: 1, label: "Breezy" },
  { value: 2, label: "Comfy" },
  { value: 3, label: "Just right" },
  { value: 4, label: "Tough" },
  { value: 5, label: "Brutal" }
] as const;

function clock(ms: number) {
  const total = Math.ceil(ms / 1000);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}

/**
 * AMRAP runner: as many rounds as possible in the time cap. One big "Done" button walks through the stations;
 * finishing the last station completes a round. The clock is stored as timestamps on the workout, so leaving the
 * screen or reloading never loses it. At the end, rounds and extra reps are confirmed and saved as logged sets.
 */
export function AmrapWorkoutScreen({ workout, onUpdateFormat, onLeave, onSave, onDiscard }: {
  workout: WorkoutSession;
  onUpdateFormat: (format: AmrapFormat) => void;
  onLeave: () => void;
  onSave: (logged: WorkoutSession) => void;
  onDiscard: () => void;
}) {
  const format = workout.format as AmrapFormat;
  const stations = workout.exercises;
  const [now, setNow] = useState(0);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [finish, setFinish] = useState<{ rounds: number; extraReps: number; difficulty?: 1 | 2 | 3 | 4 | 5; note: string } | null>(null);
  const screenRef = useRef<HTMLElement>(null);
  const chimed = useRef(false);

  const started = Boolean(format.startedAt);
  const over = started && now > 0 && amrapIsOver(format, now);
  const remaining = amrapRemainingMs(format, now || Date.parse(format.startedAt ?? "") || 0);
  const elapsed = amrapElapsedMs(format, now);
  const rounds = format.roundTimes?.length ?? 0;
  const cursor = format.cursor ?? 0;
  // Pace only once a round took a believable time (quick taps through the circuit would project silly numbers).
  const rawPace = now ? amrapPace(format, now) : undefined;
  const pace = rawPace && rawPace.averageMs >= 10000 ? rawPace : undefined;
  const current = stations[cursor];
  const next = stations[(cursor + 1) % Math.max(1, stations.length)];
  const allKettlebell = stations.length > 0 && stations.every((entry) => isKettlebellExercise(entry.exerciseId));
  const urgent = started && !over && remaining <= 10000;

  // Clock tick (also while paused, so the screen stays honest).
  useEffect(() => {
    const tick = () => setNow(currentTime());
    const first = window.setTimeout(tick, 0);
    const timer = window.setInterval(tick, 250);
    return () => { window.clearTimeout(first); window.clearInterval(timer); };
  }, []);

  // 3-2-1 before the clock starts.
  useEffect(() => {
    if (countdown === null) return;
    const timer = window.setTimeout(() => {
      if (countdown <= 1) {
        setCountdown(null);
        navigator.vibrate?.(40);
        onUpdateFormat(startAmrap(format, currentTime()));
      } else setCountdown(countdown - 1);
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [countdown, format, onUpdateFormat]);

  // Time's up: chime once (not when finishing early by hand).
  useEffect(() => {
    if (!over || chimed.current) return;
    chimed.current = true;
    if (!format.endedAt) playDoneChime();
  }, [over, format.endedAt]);

  // The finish form opens with what the clock already knows.
  if (over && !finish) setFinish({ rounds, extraReps: amrapPartialReps(workout), note: "" });
  if (!over && finish) setFinish(null);

  // Focus mode while the AMRAP is running: the app's tab bar steps aside (same as the guided workout).
  useEffect(() => {
    const app = screenRef.current?.closest<HTMLElement>(".training-app");
    if (!app || !started) return;
    app.dataset.workoutActive = "true";
    return () => { delete app.dataset.workoutActive; };
  }, [started]);

  const done = () => {
    const advanced = advanceAmrap(format, stations.length, currentTime());
    if ((advanced.roundTimes?.length ?? 0) > rounds) navigator.vibrate?.([20, 40, 20]);
    else navigator.vibrate?.(12);
    onUpdateFormat(advanced);
  };

  const ringSize = 248;
  const stroke = 10;
  const radius = (ringSize - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const progress = format.durationMin > 0 ? Math.min(1, elapsed / (format.durationMin * 60000)) : 0;

  return <section ref={screenRef} className="training-screen training-amrap" data-testid="amrap-screen" data-state={!started ? "ready" : over ? "finished" : format.pausedAt ? "paused" : "running"}>
    <header className="training-amrap__top">
      <button type="button" className="training-workout-leave" data-testid="leave-workout" aria-label="Back to Today. Your workout is saved and the clock keeps running." title="Back to Today" onClick={onLeave}><ArrowLeft size={20} /></button>
      <div>
        <span className="training-label">AMRAP · {format.durationMin} min</span>
        <h2>{workout.title ?? "AMRAP"}</h2>
      </div>
    </header>

    {!started ? <div className="training-amrap__intro">
      <p className="training-amrap__explain">Work through the circuit in order and fit in as many rounds as you can in <strong>{format.durationMin} minutes</strong>. Rest whenever you need to; the clock keeps running. Tap <strong>Done</strong> after each exercise.</p>
      <ol className="training-amrap__circuit">
        {stations.map((entry, index) => <li key={entry.id}>
          <em>{entry.targetRepRange[0]}</em>
          <span><strong>{exerciseById.get(entry.exerciseId)?.name ?? "Exercise"}</strong><small>{[entry.notes, entry.recommendedWeightKg ? `${entry.recommendedWeightKg} kg` : "weight by feel"].filter(Boolean).join(" · ")}</small></span>
          <i aria-hidden="true">{String(index + 1).padStart(2, "0")}</i>
        </li>)}
      </ol>
      {allKettlebell ? <p className="training-amrap__tip">Warm up first: a few easy swings, halos and goblet squats. Pick a bell you can move with clean form for every round.</p> : null}
      <button type="button" className="training-primary-button training-primary-button--wide training-amrap__start" data-testid="amrap-start" disabled={stations.length === 0 || countdown !== null} onClick={() => setCountdown(3)}><Play size={20} fill="currentColor" />Start the {format.durationMin}-min clock</button>
      <button type="button" className="training-text-action training-amrap__discard" onClick={() => setConfirmDiscard(true)}><Trash2 size={16} />Discard this workout</button>
    </div> : null}

    {countdown !== null ? <div className="training-amrap__countdown" role="status" aria-live="assertive"><span key={countdown}>{countdown}</span><small>Get ready</small></div> : null}

    {started && !over ? <div className="training-amrap__live">
      <div className={`training-amrap__ring ${urgent ? "is-urgent" : ""} ${format.pausedAt ? "is-paused" : ""}`} role="timer" aria-label={`${clock(remaining)} left`}>
        <svg width={ringSize} height={ringSize} viewBox={`0 0 ${ringSize} ${ringSize}`} aria-hidden="true">
          <circle cx={ringSize / 2} cy={ringSize / 2} r={radius} strokeWidth={stroke} className="training-amrap__ring-track" />
          <circle cx={ringSize / 2} cy={ringSize / 2} r={radius} strokeWidth={stroke} className="training-amrap__ring-fill" strokeDasharray={circumference} strokeDashoffset={circumference * progress} transform={`rotate(-90 ${ringSize / 2} ${ringSize / 2})`} />
        </svg>
        <div><strong data-testid="amrap-clock">{clock(remaining)}</strong><small>{format.pausedAt ? "Paused" : "left"}</small></div>
      </div>
      <div className="training-amrap__round"><span key={rounds} data-testid="amrap-round">Round {rounds + 1}</span><small>{pace ? `${clock(pace.averageMs)} per round · on pace for ${pace.projectedRounds}` : rounds === 0 ? "First round" : ""}</small></div>

      {current ? <div className="training-amrap__now" key={`${rounds}-${cursor}`}>
        <span className="training-label">Now · {cursor + 1} of {stations.length}</span>
        <p><strong>{current.targetRepRange[0]}</strong>{exerciseById.get(current.exerciseId)?.name ?? "Exercise"}</p>
        <small>{[current.notes, current.recommendedWeightKg ? `${current.recommendedWeightKg} kg` : undefined].filter(Boolean).join(" · ")}</small>
      </div> : null}
      <button type="button" className="training-amrap__done" data-testid="amrap-done" disabled={Boolean(format.pausedAt)} onClick={done}>
        <Check size={26} strokeWidth={2.6} /><span>Done</span>
      </button>
      {next && stations.length > 1 ? <p className="training-amrap__next">Next: {next.targetRepRange[0]} {exerciseById.get(next.exerciseId)?.name}{cursor === stations.length - 1 ? " · new round" : ""}</p> : null}

      <div className="training-amrap__controls">
        <button type="button" data-testid="amrap-undo" disabled={cursor === 0 && rounds === 0} onClick={() => onUpdateFormat(undoAmrap(format, stations.length))}><Undo2 size={18} />Undo</button>
        <button type="button" data-testid="amrap-pause" onClick={() => onUpdateFormat(toggleAmrapPause(format, currentTime()))}>{format.pausedAt ? <><Play size={18} />Resume</> : <><Pause size={18} />Pause</>}</button>
        <button type="button" data-testid="amrap-finish-early" onClick={() => onUpdateFormat(finishAmrapEarly(format, currentTime()))}><Square size={16} />Finish</button>
      </div>

      <ol className="training-amrap__strip" aria-label="This round">
        {stations.map((entry, index) => <li key={entry.id} data-state={index < cursor ? "done" : index === cursor ? "now" : "next"}><i aria-hidden="true">{index < cursor ? <Check size={12} /> : index + 1}</i>{exerciseById.get(entry.exerciseId)?.name}</li>)}
      </ol>
    </div> : null}

    {over && finish ? <form className="training-amrap__finish" data-testid="amrap-finish" onSubmit={(event) => {
      event.preventDefault();
      onSave(buildAmrapLog(workout, { rounds: finish.rounds, extraReps: finish.extraReps, difficulty: finish.difficulty, note: finish.note, completedAt: new Date(currentTime()), newId }));
    }}>
      <div className="training-amrap__finish-head">
        <span className="training-amrap__time-up" aria-live="polite">{format.endedAt ? "Finished" : "Time!"}</span>
        <p>{clock(elapsed)} of work. Check the numbers, then save.</p>
      </div>
      <div className="training-amrap__finish-numbers">
        <div className="training-stepper" role="group" aria-label="Full rounds">
          <span>Full rounds</span>
          <div>
            <button type="button" aria-label="Fewer full rounds" disabled={finish.rounds <= 0} onClick={() => setFinish({ ...finish, rounds: finish.rounds - 1 })}>−</button>
            <output data-testid="amrap-rounds">{finish.rounds}</output>
            <button type="button" aria-label="More full rounds" onClick={() => setFinish({ ...finish, rounds: finish.rounds + 1 })}>+</button>
          </div>
        </div>
        <label className="training-set-field"><small>Extra reps in the last round</small><input inputMode="numeric" aria-label="Extra reps in the last round" value={finish.extraReps || ""} placeholder="0" onChange={(event) => setFinish({ ...finish, extraReps: Math.max(0, Math.min(999, Number(event.target.value.replace(/\D/g, "")) || 0)) })} /></label>
      </div>
      <div className="training-amrap__feel" role="group" aria-label="How hard was it?">
        <span>How hard was it?</span>
        <div>{difficultyOptions.map(({ value, label }) => <button key={value} type="button" aria-pressed={finish.difficulty === value} onClick={() => setFinish({ ...finish, difficulty: finish.difficulty === value ? undefined : value })}><strong>{value}</strong><small>{label}</small></button>)}</div>
      </div>
      <label className="training-checkin-note">Note (optional)<textarea aria-label="AMRAP note" value={finish.note} maxLength={500} placeholder="Bell, form, how it went" onChange={(event) => setFinish({ ...finish, note: event.target.value })} /></label>
      <button type="submit" className="training-primary-button training-primary-button--wide" data-testid="amrap-save"><Check size={19} />Save workout</button>
      {format.endedAt && amrapRemainingMs(format, now) > 0 ? <button type="button" className="training-text-action" onClick={() => {
        const resumedAt = currentTime();
        onUpdateFormat({ ...format, endedAt: undefined, pausedMs: (format.pausedMs ?? 0) + Math.max(0, resumedAt - Date.parse(format.endedAt!)) });
      }}><RotateCcw size={16} />Keep going</button> : null}
      <button type="button" className="training-text-action training-amrap__discard" onClick={() => setConfirmDiscard(true)}><Trash2 size={16} />Discard without saving</button>
    </form> : null}

    {confirmDiscard ? <div className="training-reset-confirm training-amrap__confirm" role="alertdialog" aria-labelledby="amrap-discard-title">
      <p id="amrap-discard-title"><strong>Discard this AMRAP?</strong> Nothing is saved and today&apos;s planned workout comes back.</p>
      <div>
        <button type="button" className="training-ghost-button" onClick={() => setConfirmDiscard(false)}>Keep it</button>
        <button type="button" className="training-ghost-button training-reset-confirm__danger" data-testid="amrap-discard-confirm" onClick={onDiscard}><Trash2 size={17} />Discard</button>
      </div>
    </div> : null}
  </section>;
}

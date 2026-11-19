"use client";

import { useMemo, useState } from "react";
import { AlertTriangle, Clock, Dumbbell, Flame, Gauge, PlayCircle, ShieldCheck } from "lucide-react";
import { buildSessionBriefing } from "@/features/training/sessionBriefing";
import type { WorkoutWarmupPlan } from "@/features/training/planner";
import type { WorkoutSession } from "@/features/training/types";
import { currentTime } from "./clock";
import { FloatingAction } from "./FloatingAction";
import type { EffortLanguage } from "./effortLanguage";
import "./session-briefing.css";

/** Before the first set: what the session is, how long and how hard, what it works, and the plan in order. */
export function SessionBriefingCard({ workout, durationMin, warmup, effortLanguage, warning, onStart }: {
  workout: WorkoutSession;
  /** A plan constraint worth knowing before starting (re-entry rules, falling performance). */
  warning?: string;
  durationMin: number;
  warmup: WorkoutWarmupPlan;
  effortLanguage: EffortLanguage;
  onStart: () => void;
}) {
  const briefing = useMemo(() => buildSessionBriefing(workout), [workout]);
  const [openedAt] = useState(() => currentTime());
  const doneBy = new Date(openedAt + durationMin * 60000).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  const effort = briefing.effortRange
    ? `${briefing.effortRange[0] === briefing.effortRange[1] ? briefing.effortRange[0] : `${briefing.effortRange[0]}–${briefing.effortRange[1]}`}`
    : null;
  const hasWarmup = warmup.steps.length > 0;

  return <section className="training-flow-hero training-briefing" data-testid="session-briefing" aria-labelledby="briefing-title">
    <header className="training-briefing__head">
      <span className="training-label">Today&rsquo;s session{briefing.blockName ? <em>{briefing.blockName}</em> : null}</span>
      <h2 id="briefing-title">{briefing.title}</h2>
      {briefing.why ? <p>{briefing.why}</p> : null}
      {warning ? <p className="training-briefing__warning"><AlertTriangle size={15} aria-hidden="true" />{warning}</p> : null}
    </header>

    <dl className="training-briefing__stats">
      <div><dt><Clock size={15} aria-hidden="true" />Time</dt><dd>{durationMin}<small> min</small></dd><span>done ≈ {doneBy}</span></div>
      <div><dt><Dumbbell size={15} aria-hidden="true" />Work</dt><dd>{briefing.workingSets}<small> {briefing.workingSets === 1 ? "set" : "sets"}</small></dd><span>{briefing.exerciseCount} {briefing.exerciseCount === 1 ? "exercise" : "exercises"}</span></div>
      {effort ? <div><dt><Gauge size={15} aria-hidden="true" />Effort</dt><dd>{effort}<small>{effortLanguage === "technical" ? " RIR" : " left"}</small></dd><span>{effortLanguage === "technical" ? "reps in reserve" : "in the tank"}</span></div> : null}
      {briefing.cardioMinutes ? <div><dt><Flame size={15} aria-hidden="true" />Cardio</dt><dd>{briefing.cardioMinutes}<small> min</small></dd><span>easy to moderate</span></div> : null}
    </dl>

    {briefing.focusMuscles.length ? <div className="training-briefing__muscles">
      <span>Works</span>
      <ul>{briefing.focusMuscles.map((muscle) => <li key={muscle}>{muscle}</li>)}</ul>
    </div> : null}
    {briefing.easyOn.length ? <p className="training-briefing__easy"><ShieldCheck size={16} aria-hidden="true" />Going easy on {briefing.easyOn.join(", ").toLowerCase()} today.</p> : null}

    <ol className="training-briefing__plan" aria-label="The plan in order">
      {briefing.items.map((item, index) => <li key={item.ids.join("+")} data-role={item.role}>
        <i aria-hidden="true">{index + 1}</i>
        <span><strong>{item.name}</strong><small>{item.detail}</small></span>
        {item.role === "main" ? <em>Main lift</em> : null}
      </li>)}
    </ol>

    <footer className="training-briefing__start">
      {hasWarmup ? <p><strong>Warm-up first</strong> · {warmup.durationMin} min{warmup.focusLabels.length ? ` · ${warmup.focusLabels.slice(0, 2).join(" & ").toLowerCase()}` : ""}</p> : null}
      {/* Floating above the tab bar so starting never needs a scroll past the plan. */}
      <FloatingAction moreBelow>
        <button type="button" className="training-primary-button training-primary-button--wide" data-testid="briefing-start" onClick={onStart}>
          <PlayCircle size={19} />
          Start workout
        </button>
      </FloatingAction>
      <small>Log each set as you go and rate how it felt. The coach tunes the next set from that.</small>
    </footer>
  </section>;
}

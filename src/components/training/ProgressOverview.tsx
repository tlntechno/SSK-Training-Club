"use client";

import { useState } from "react";
import { Dumbbell, Flame, HeartPulse, Ruler, Scale, Snowflake, TrendingDown, TrendingUp, Trophy } from "lucide-react";
import type { BodyTrend, LiftTrend, TrendPoint, WeekSummary } from "@/features/training/progressSummary";
import type { BodyMetric } from "@/features/training/types";
import { DecimalInput } from "./DecimalInput";
import { newId } from "./workoutUiUtils";
import "./progress.css";

/** A small line chart; the last point is marked. */
export function Sparkline({ points, label, tone = "mint" }: { points: TrendPoint[]; label: string; tone?: "mint" | "cyan" }) {
  if (points.length < 2) return <div className="training-sparkline training-sparkline--empty" aria-hidden="true" />;
  const values = points.map((point) => point.value);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const coords = points.map((point, index) => [(index / (points.length - 1)) * 100, 34 - ((point.value - min) / span) * 28]);
  const line = coords.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
  const [lastX, lastY] = coords[coords.length - 1];
  return <svg className="training-sparkline" data-tone={tone} viewBox="-3 0 106 40" preserveAspectRatio="none" role="img" aria-label={label}>
    <polyline points={`0,40 ${line} 100,40`} className="training-sparkline__area" />
    <polyline points={line} className="training-sparkline__line" vectorEffect="non-scaling-stroke" />
    <circle cx={lastX} cy={lastY} r="2.6" className="training-sparkline__dot" />
  </svg>;
}

function formatKg(value: number) {
  return Number.isInteger(value) ? `${value}` : value.toFixed(1);
}

function signed(value: number, unit: string) {
  return `${value > 0 ? "+" : value < 0 ? "−" : "±"}${formatKg(Math.abs(value))} ${unit}`;
}

/** This week: the day strip, workouts against the weekly target and the supporting numbers. */
export function ProgressWeekCard({ week }: { week: WeekSummary }) {
  const ratio = Math.min(1, week.workouts / week.target);
  const radius = 34;
  const circumference = 2 * Math.PI * radius;
  const left = Math.max(0, week.target - week.workouts);
  return <section className="training-panel training-progress-week" data-testid="progress-week" aria-label="This week">
    <div className="training-progress-week__top">
      <div className="training-progress-week__ring" aria-hidden="true">
        <svg viewBox="0 0 80 80"><circle cx="40" cy="40" r={radius} className="training-progress-week__track" /><circle cx="40" cy="40" r={radius} className="training-progress-week__fill" strokeDasharray={circumference} strokeDashoffset={circumference * (1 - ratio)} /></svg>
        <strong>{week.workouts}<small>/{week.target}</small></strong>
      </div>
      <div>
        <span className="training-label">This week</span>
        <h2>{week.workouts >= week.target ? "Weekly goal reached" : `${left} ${left === 1 ? "workout" : "workouts"} to go`}</h2>
        <p>{week.streakWeeks > 0 ? <><Trophy size={14} aria-hidden="true" /> {week.streakWeeks} {week.streakWeeks === 1 ? "week" : "weeks"} in a row on target</> : `Goal: ${week.target} strength sessions`}</p>
      </div>
    </div>
    <ol className="training-progress-week__days" aria-label="Training days this week">
      {week.days.map((day) => <li key={day.date.toISOString()} data-today={day.isToday || undefined} data-future={day.isFuture || undefined} aria-label={`${day.date.toLocaleDateString("en-US", { weekday: "long" })}: ${[day.strength ? "strength" : "", day.cardio ? "cardio" : "", day.recovery ? "recovery" : ""].filter(Boolean).join(", ") || (day.isFuture ? "coming up" : "rest")}`}>
        <span>{day.label}</span>
        <i data-strength={day.strength || undefined}>{day.strength ? <Dumbbell size={14} aria-hidden="true" /> : null}</i>
        <em>{day.cardio ? <b data-kind="cardio" /> : null}{day.recovery ? <b data-kind="recovery" /> : null}</em>
      </li>)}
    </ol>
    <dl className="training-progress-week__stats">
      <div><dt>Hard sets</dt><dd>{week.hardSets}</dd></div>
      <div><dt><HeartPulse size={13} aria-hidden="true" /> Cardio</dt><dd>{week.cardioMinutes}<small> min</small></dd></div>
      <div><dt><Flame size={13} aria-hidden="true" /> Sauna</dt><dd>{week.sauna}</dd></div>
      <div><dt><Snowflake size={13} aria-hidden="true" /> Cold</dt><dd>{week.cold}</dd></div>
    </dl>
    <p className="training-progress-week__legend" aria-hidden="true"><span><i data-strength="true" /> Strength</span><span><b data-kind="cardio" /> Cardio</span><span><b data-kind="recovery" /> Sauna / cold</span></p>
  </section>;
}

/** Getting stronger: estimated max per main lift over the last weeks. */
export function ProgressStrengthCard({ lifts }: { lifts: LiftTrend[] }) {
  return <section className="training-panel training-progress-strength" data-testid="progress-strength" aria-label="Strength trends">
    <div className="training-progress-card-head">
      <div><span className="training-label">Getting stronger</span><h2>Main lifts</h2></div>
      <small>Estimated 1-rep max</small>
    </div>
    {lifts.length === 0 ? <p className="training-progress-empty">Log a few sessions with a main lift (squat, bench, deadlift, press, row) and its trend shows up here.</p> : <ul className="training-progress-lifts">
      {lifts.map((lift) => <li key={lift.exerciseId}>
        <div className="training-progress-lifts__name">
          <strong>{lift.name}</strong>
          <small>{lift.points.length} {lift.points.length === 1 ? "session" : "sessions"} · best {formatKg(lift.best)} kg</small>
        </div>
        <Sparkline points={lift.points} label={`${lift.name} trend`} />
        <div className="training-progress-lifts__value">
          <strong>{formatKg(lift.latest)}<small> kg</small></strong>
          {lift.change !== undefined ? <span data-direction={lift.change > 0 ? "up" : lift.change < 0 ? "down" : "flat"}>{lift.change > 0 ? <TrendingUp size={13} aria-hidden="true" /> : lift.change < 0 ? <TrendingDown size={13} aria-hidden="true" /> : null}{signed(lift.change, "kg")}</span> : <span data-direction="flat">first log</span>}
        </div>
      </li>)}
    </ul>}
  </section>;
}

/** Body: weight and waist trends, with a quick way to log today's numbers. */
export function ProgressBodyCard({ weight, waist, onSaveMetric }: { weight: BodyTrend; waist: BodyTrend; onSaveMetric: (metric: BodyMetric) => void }) {
  const [logging, setLogging] = useState(false);
  const [weightKg, setWeightKg] = useState<number | undefined>(undefined);
  const [waistCm, setWaistCm] = useState<number | undefined>(undefined);
  const rows = [
    { key: "weight", icon: <Scale size={16} aria-hidden="true" />, label: "Weight", unit: "kg", trend: weight },
    { key: "waist", icon: <Ruler size={16} aria-hidden="true" />, label: "Waist", unit: "cm", trend: waist }
  ];
  return <section className="training-panel training-progress-body" data-testid="progress-body" aria-label="Body trends">
    <div className="training-progress-card-head">
      <div><span className="training-label">Body</span><h2>Weight and waist</h2></div>
      {!logging ? <button type="button" className="training-progress-body__log" onClick={() => setLogging(true)}>Log today</button> : null}
    </div>
    <ul className="training-progress-lifts">
      {rows.map((row) => <li key={row.key}>
        <div className="training-progress-lifts__name"><strong>{row.icon}{row.label}</strong><small>{row.trend.points.length ? `${row.trend.points.length} ${row.trend.points.length === 1 ? "entry" : "entries"}` : "No entries yet"}</small></div>
        <Sparkline points={row.trend.points} label={`${row.label} trend`} tone="cyan" />
        <div className="training-progress-lifts__value">
          <strong>{row.trend.latest !== undefined ? <>{formatKg(row.trend.latest)}<small> {row.unit}</small></> : "–"}</strong>
          {row.trend.change !== undefined ? <span data-direction={row.trend.change < 0 ? "down-good" : row.trend.change > 0 ? "up-neutral" : "flat"}>{signed(row.trend.change, row.unit)}</span> : null}
        </div>
      </li>)}
    </ul>
    {logging ? <form className="training-progress-body__form" onSubmit={(event) => { event.preventDefault(); if (!weightKg && !waistCm) return; onSaveMetric({ id: newId("metric"), date: new Date().toISOString(), ...(weightKg ? { weightKg } : {}), ...(waistCm ? { waistCm } : {}) }); setLogging(false); setWeightKg(undefined); setWaistCm(undefined); }}>
      <label><span>Weight <small>kg</small></span><DecimalInput value={weightKg} onValue={setWeightKg} aria-label="Body weight today in kilograms" placeholder="e.g. 112" /></label>
      <label><span>Waist <small>cm</small></span><DecimalInput value={waistCm} onValue={setWaistCm} aria-label="Waist today in centimeters" placeholder="e.g. 102" /></label>
      <div><button type="submit" className="training-primary-button" disabled={!weightKg && !waistCm}>Save</button><button type="button" className="training-text-action" onClick={() => setLogging(false)}>Cancel</button></div>
    </form> : null}
  </section>;
}

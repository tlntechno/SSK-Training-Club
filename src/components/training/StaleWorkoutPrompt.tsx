"use client";

import { Clock } from "lucide-react";
import "./workout-picker.css";

/** A started workout left alone for hours (Pontus, 2026-11-19): it was most likely abandoned, so offer a fresh start. */
export const STALE_WORKOUT_HOURS = 3;

export function StaleWorkoutPrompt({
  title,
  lastActivity,
  now,
  loggedSets,
  onStartFresh,
  onSaveLogged,
  onKeepGoing
}: {
  title: string;
  lastActivity: Date;
  now: Date;
  loggedSets: number;
  onStartFresh: () => void;
  onSaveLogged: () => void;
  onKeepGoing: () => void;
}) {
  const sameDay = lastActivity.toDateString() === now.toDateString();
  const time = lastActivity.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
  const when = sameDay ? `today at ${time}` : `${lastActivity.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "short" })} at ${time}`;
  return (
    <section className="training-screen" data-testid="stale-workout">
      <div className="training-stale-workout" role="alertdialog" aria-labelledby="stale-workout-title" aria-describedby="stale-workout-body">
        <span className="training-label"><Clock size={14} aria-hidden="true" /> Still open</span>
        <h1 id="stale-workout-title">You still have a workout open</h1>
        <p id="stale-workout-body">
          <strong>{title}</strong> was last touched {when}
          {loggedSets > 0 ? `, with ${loggedSets} ${loggedSets === 1 ? "set" : "sets"} logged` : ", with nothing logged"}. You probably left it behind. Drop it and start fresh?
        </p>
        <div className="training-stale-workout__buttons">
          <button type="button" className="training-primary-button training-primary-button--wide" data-testid="stale-start-fresh" onClick={onStartFresh}>Discard it and start fresh</button>
          {loggedSets > 0 ? <button type="button" className="training-ghost-button training-ghost-button--wide" data-testid="stale-save-logged" onClick={onSaveLogged}>Save the logged {loggedSets === 1 ? "set" : "sets"} as a finished workout</button> : null}
          <button type="button" className="training-ghost-button training-ghost-button--wide" data-testid="stale-keep-going" onClick={onKeepGoing}>No, keep going</button>
        </div>
      </div>
    </section>
  );
}

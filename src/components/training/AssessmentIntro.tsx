"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowRight, X } from "lucide-react";
import { ASSESSMENT_TIME_OPTIONS, assessmentPatternLabels, buildAssessmentWorkout, planAssessment } from "@/features/training/assessment";
import { estimateWorkoutDuration } from "@/features/training/planner";
import { exercises as exerciseCatalog } from "@/features/training/seed";
import type { MovementPattern, UserProfile } from "@/features/training/types";
import "./assessment-intro.css";

type AssessmentProfile = Pick<UserProfile, "trainingLocation" | "limitationAreas" | "cardioPreferences" | "runsPerWeek" | "preferredSessionMin">;

const closestOption = (minutes: number | undefined) =>
  ASSESSMENT_TIME_OPTIONS.reduce((best, option) => (Math.abs(option - (minutes ?? 60)) < Math.abs(best - (minutes ?? 60)) ? option : best), 60 as number);

/**
 * How the starting point test works (design feedback 2026-11-19): shown before the test starts, with a choice of how
 * long the user has today. Only what fits is tested today; the rest continues next time.
 */
export function AssessmentIntroContent({ profile, patterns, cardioNeeded, continuing, minutes, onMinutes }: {
  profile: AssessmentProfile;
  /** Patterns still to test (all of them the first time). */
  patterns?: MovementPattern[];
  cardioNeeded: boolean;
  continuing: boolean;
  minutes: number;
  onMinutes: (minutes: number) => void;
}) {
  const plan = planAssessment(profile, exerciseCatalog, { minutes, patterns, cardioNeeded });
  // The same estimate the workout screen shows, so the two never disagree (Grok round 1).
  let previewId = 0;
  const previewMinutes = estimateWorkoutDuration(buildAssessmentWorkout(profile, exerciseCatalog, { blockId: "cutRecomp", newId: (prefix) => `${prefix}-intro-${++previewId}`, minutes, patterns, cardioNeeded }));
  const short = (pattern: MovementPattern) => assessmentPatternLabels[pattern].split(" (")[0];
  return (
    <div className="training-assessment-intro" data-testid="assessment-intro">
      {/* Time first: below the steps it sat under the sticky buttons on a phone (Grok round 2). */}
      <h3 className="training-assessment-intro__subhead">How long do you have today?</h3>
      <div className="training-assessment-intro__times" role="radiogroup" aria-label="Time for the test today">
        {ASSESSMENT_TIME_OPTIONS.map((option) => (
          <button key={option} type="button" role="radio" aria-checked={minutes === option} onClick={() => onMinutes(option)}>
            <strong>{option === 90 ? "90+" : option}</strong><small>min</small>
          </button>
        ))}
      </div>

      <ol className="training-assessment-intro__how" aria-label="How the test works">
        <li><strong>Warm up first.</strong> A short guided warm-up, about 8 minutes.</li>
        <li><strong>Each lift: warm-up sets, then one test set.</strong> Tap Warmup for one or two lighter sets. They also test the suggested weight: if it feels too light or too heavy, adjust it before the test set. Then pick a weight you can lift 6-10 times and stop when 2 more reps would be possible. No maxing out.</li>
        <li><strong>Rest 2-3 minutes before each test set</strong> so it shows what you can really do.</li>
        <li><strong>Log weight, reps and reps left.</strong> That is all the coach needs to set your starting weights.</li>
        {plan.cardioToday ? <li><strong>Finish with 6 minutes of steady cardio</strong> to measure your fitness.</li> : null}
        {plan.cardioLater ? <li><strong>A later part ends with 6 minutes of steady cardio</strong> to measure your fitness.</li> : null}
      </ol>

      <section className="training-assessment-intro__plan" aria-label="What gets tested">
        <div>
          <span className="training-label">Today · about {previewMinutes} min</span>
          <ul data-testid="assessment-today">
            {plan.today.map(({ pattern, exercise }) => <li key={pattern}><strong>{exercise.name}</strong><small>{short(pattern)}</small></li>)}
            {plan.cardioToday ? <li><strong>{plan.cardioToday.name}</strong><small>Fitness, 6 minutes</small></li> : null}
          </ul>
        </div>
        {plan.later.length || plan.cardioLater ? (
          <div className="training-assessment-intro__later" data-testid="assessment-later">
            <span className="training-label">Next time</span>
            <p>{[...plan.later.map(short), ...(plan.cardioLater ? ["Fitness"] : [])].join(", ")}</p>
          </div>
        ) : (
          <p className="training-assessment-intro__all">{continuing ? "This finishes the test." : "The whole test fits today."}</p>
        )}
      </section>
    </div>
  );
}

/** The intro as a dialog, used from Today ("Start" or "Continue the starting point test"). */
export function AssessmentIntroDialog({ profile, patterns, cardioNeeded, continuing, onStart, onClose }: {
  profile: AssessmentProfile;
  patterns?: MovementPattern[];
  cardioNeeded: boolean;
  continuing: boolean;
  onStart: (minutes: number) => void;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [minutes, setMinutes] = useState(() => closestOption(profile.preferredSessionMin));
  useEffect(() => {
    const element = dialog.current;
    if (element && !element.open) element.showModal();
    return () => element?.close();
  }, []);
  return (
    <dialog ref={dialog} className="training-assessment-dialog" aria-labelledby="assessment-intro-title" data-testid="assessment-dialog" onCancel={(event) => { event.preventDefault(); onClose(); }}>
      <header>
        <div>
          <span className="training-label">Starting point test</span>
          <h2 id="assessment-intro-title">{continuing ? "Continue the starting point test" : "How the starting point test works"}</h2>
        </div>
        <button type="button" className="training-assessment-dialog__close" aria-label="Close" onClick={onClose}><X size={20} /></button>
      </header>
      <AssessmentIntroContent profile={profile} patterns={patterns} cardioNeeded={cardioNeeded} continuing={continuing} minutes={minutes} onMinutes={setMinutes} />
      <footer>
        <button type="button" className="training-primary-button" data-testid="assessment-start" onClick={() => onStart(minutes)}>
          {continuing ? "Start today's part" : "Start the test"}<ArrowRight size={18} />
        </button>
      </footer>
    </dialog>
  );
}

export { closestOption as closestAssessmentMinutes };

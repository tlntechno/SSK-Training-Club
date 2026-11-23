"use client";

import { useState } from "react";
import { Brain, Check, ClipboardList, Gift } from "lucide-react";
import { CALIBRATION_REWARD_DAYS, CALIBRATION_REWARD_POINTS } from "@/features/training/accountTiers";
import { workoutsLeftLabel, type CoachCalibration } from "@/features/training/coachCalibration";

/**
 * "Coach is learning you" on Today (user request 2026-11-19): how much the coach knows about the user's strength and
 * fitness, how many workouts are left, what to do next, and the reward for getting to 100%.
 */
export function CoachLearningCard({ calibration, setupDone, fullAccess, onFinishSetup, onStartTest, onSkipTest, workoutsLeftWithoutTest }: {
  calibration: CoachCalibration;
  /** Skip the starting point test and learn from normal training instead (2026-11-20). */
  onSkipTest?: () => void;
  /** About how many workouts the coach needs without the test, to say what skipping costs. */
  workoutsLeftWithoutTest?: number;
  setupDone: boolean;
  /** Admins and the owner already have full AI access, so the Premium week doesn't apply. */
  fullAccess: boolean;
  onFinishSetup: () => void;
  onStartTest: () => void;
}) {
  return (
    <section className="training-panel training-coach-learning" data-testid="coach-learning" aria-label="Coach is learning you">
      <header>
        <i aria-hidden="true"><Brain size={20} /></i>
        <div>
          <span className="training-label">{calibration.ownTraining ? "Coach is learning from your training" : "Coach is learning you"}</span>
          <h2>{calibration.percent}% · {workoutsLeftLabel(calibration)}</h2>
        </div>
      </header>
      <div className="training-coach-learning__bar" role="progressbar" aria-label="How well the coach knows you" aria-valuemin={0} aria-valuemax={100} aria-valuenow={calibration.percent}>
        <i style={{ width: `${calibration.percent}%` }} />
      </div>
      <p className="training-coach-learning__next"><strong>Next:</strong> {setupDone ? calibration.nextStep : "Finish your setup so the coach can plan around you."}</p>
      {!setupDone ? (
        <button type="button" className="training-primary-button" data-testid="finish-setup" onClick={onFinishSetup}><ClipboardList size={17} />Finish your setup</button>
      ) : calibration.ownTraining ? (
        <button type="button" className="training-coach-learning__optional-test" data-testid="start-assessment" onClick={onStartTest}>Want the coach to learn faster? Do the starting point test</button>
      ) : !calibration.assessmentDone ? (
        <>
          <button type="button" className="training-primary-button" data-testid="start-assessment" onClick={onStartTest}>{calibration.assessmentStarted ? "Continue the starting point test" : "Start the starting point test"}</button>
          {onSkipTest ? <SkipTest calibration={calibration} workoutsLeftWithoutTest={workoutsLeftWithoutTest} onSkip={onSkipTest} /> : null}
        </>
      ) : null}
      <details className="training-coach-learning__details">
        <summary>What the coach still needs</summary>
        <ul>
          {calibration.items.map((item) => (
            <li key={item.id} className={item.done ? "is-done" : ""}>
              <span aria-hidden="true">{item.done ? <Check size={15} /> : `${Math.round(item.progress * 100)}%`}</span>
              <div><strong>{item.label}</strong><small>{item.detail}</small></div>
            </li>
          ))}
        </ul>
        <p>Until then the coach keeps weights conservative and plans to fill the gaps first.</p>
      </details>
      <p className="training-coach-learning__reward">
        <Gift size={16} aria-hidden="true" />
        {fullAccess
          ? `Reach 100% for +${CALIBRATION_REWARD_POINTS} Momentum points.`
          : `Reach 100% for +${CALIBRATION_REWARD_POINTS} Momentum points and ${CALIBRATION_REWARD_DAYS} days of Premium coach.`}
      </p>
    </section>
  );
}

/**
 * Skip the starting point test (2026-11-20): someone who has trained for years can let the coach learn from normal
 * training instead. Says first what it costs: more workouts before the coach knows them, conservative weights meanwhile.
 */
function SkipTest({ calibration, workoutsLeftWithoutTest, onSkip }: { calibration: CoachCalibration; workoutsLeftWithoutTest?: number; onSkip: () => void }) {
  const [asking, setAsking] = useState(false);
  if (!asking) return <button type="button" className="training-coach-learning__optional-test" data-testid="skip-assessment" onClick={() => setAsking(true)}>Trained for a while? Skip the test</button>;
  const withTest = calibration.workoutsLeft;
  const without = Math.max(workoutsLeftWithoutTest ?? withTest, withTest + 1);
  return (
    <div className="training-coach-learning__skip" role="group" aria-label="Skip the starting point test" data-testid="skip-assessment-confirm">
      <p>
        <strong>Skipping is fine.</strong> The coach learns from your normal training instead. It takes longer: about {without} workouts instead of {withTest},
        and weights stay on the careful side until then. Anything you already tested still counts, and you can do the test later.
      </p>
      <div>
        <button type="button" className="training-ghost-button" data-testid="skip-assessment-yes" onClick={onSkip}>Skip the test</button>
        <button type="button" className="training-text-action" onClick={() => setAsking(false)}>Keep the test</button>
      </div>
    </div>
  );
}

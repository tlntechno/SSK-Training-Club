"use client";

import { ChevronRight, ClipboardCheck, Hammer, Play, Sparkles, Target } from "lucide-react";
import type { CustomWorkoutDraft } from "@/features/training/customWorkout";
import type { AdaptivePlanOption, WorkoutSession } from "@/features/training/types";
import { SavedWorkoutsRow } from "./SavedWorkoutsRow";
import "./today-polish.css";
import "./workout-picker.css";

/**
 * The Workout tab when no workout is in progress (Pontus, 2026-11-19): choose what to do instead of landing in a
 * draft nobody picked. Coach plan (check-in, AI or prebuilt), today's prebuilt workout, other options, your own.
 */
export function WorkoutPickerScreen({
  hasFreshCheckIn,
  aiEnabled,
  recommended,
  recommendedDraft,
  alternatives,
  testAvailable,
  onPlanWithCoach,
  onStartOption,
  onBuild,
  onStartSaved,
  onStartTest
}: {
  hasFreshCheckIn: boolean;
  aiEnabled: boolean;
  recommended: AdaptivePlanOption | undefined;
  recommendedDraft: WorkoutSession | null;
  alternatives: AdaptivePlanOption[];
  testAvailable: boolean;
  onPlanWithCoach: () => void;
  onStartOption: (option: AdaptivePlanOption) => void;
  onBuild: () => void;
  onStartSaved: (draft: CustomWorkoutDraft) => void;
  onStartTest?: () => void;
}) {
  const exerciseCount = recommendedDraft?.exercises.length ?? 0;
  return (
    <section className="training-screen training-workout-picker" data-testid="workout-picker" aria-labelledby="workout-picker-title">
      <header className="training-workout-picker__head">
        <span className="training-label">Workout</span>
        <h1 id="workout-picker-title">What are we doing today?</h1>
        <p>No workout is in progress. Pick one to start.</p>
      </header>

      <button type="button" className="training-workout-picker__option is-primary" data-testid="picker-plan-with-coach" onClick={onPlanWithCoach}>
        <i aria-hidden="true">{hasFreshCheckIn ? <Sparkles size={20} /> : <ClipboardCheck size={20} />}</i>
        <span>
          <strong>{hasFreshCheckIn ? "Review today's plan" : "Check in and get a plan"}</strong>
          <small>{aiEnabled ? "Tell the coach how you feel. Get an AI plan or the prebuilt one." : "Tell the coach how you feel. The plan adapts to it."}</small>
        </span>
        <ChevronRight size={18} aria-hidden="true" />
      </button>

      {recommended ? (
        <button type="button" className="training-workout-picker__option" data-testid="picker-start-recommended" onClick={() => onStartOption(recommended)}>
          <i aria-hidden="true"><Play size={20} /></i>
          <span>
            <strong>Start the prebuilt workout</strong>
            <small>{recommendedDraft?.title ?? recommended.title}{exerciseCount ? ` · ${exerciseCount} ${exerciseCount === 1 ? "exercise" : "exercises"}` : ""}. Skips the check-in.</small>
          </span>
          <ChevronRight size={18} aria-hidden="true" />
        </button>
      ) : null}

      <button type="button" className="training-workout-picker__option" data-testid="picker-build" onClick={onBuild}>
        <i aria-hidden="true"><Hammer size={20} /></i>
        <span><strong>Build your own</strong><small>Pick the exercises, sets and reps yourself.</small></span>
        <ChevronRight size={18} aria-hidden="true" />
      </button>

      {testAvailable && onStartTest ? (
        <button type="button" className="training-workout-picker__option" data-testid="picker-start-test" onClick={onStartTest}>
          <i aria-hidden="true"><Target size={20} /></i>
          <span><strong>Starting point test</strong><small>One test set per lift, so the coach learns your starting point.</small></span>
          <ChevronRight size={18} aria-hidden="true" />
        </button>
      ) : null}

      <SavedWorkoutsRow onStart={onStartSaved} />

      {alternatives.length ? (
        <section className="training-workout-picker__more" aria-label="Other options for today">
          <span className="training-label">Other options for today</span>
          <ul>
            {alternatives.map((option) => (
              <li key={option.id}>
                <button type="button" data-testid={`picker-option-${option.id}`} onClick={() => onStartOption(option)}>
                  <span><strong>{option.title}</strong>{option.summary ? <small>{option.summary}</small> : null}</span>
                  <ChevronRight size={16} aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </section>
  );
}

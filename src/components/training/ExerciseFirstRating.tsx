"use client";

import { useEffect, useRef } from "react";
import { Heart, Meh, ThumbsDown, ThumbsUp } from "lucide-react";
import type { ExercisePreference } from "@/features/training/types";

const CHOICES: Array<{ value: ExercisePreference; label: string; detail: string; icon: typeof Heart }> = [
  { value: "love", label: "Love it", detail: "Plan it often", icon: Heart },
  { value: "like", label: "I like it", detail: "Happy to see it again", icon: ThumbsUp },
  { value: "neutral", label: "It was okay", detail: "No preference", icon: Meh },
  { value: "avoid", label: "Not for me", detail: "Leave it out of my plans", icon: ThumbsDown }
];

/**
 * "How did you like that exercise?" (user request 2026-11-19): asked once, when the user moves on from an exercise
 * they had never logged before. The answer is the same preference as the thumbs on the exercise card.
 */
export function ExerciseFirstRating({ exerciseName, onChoose, onSkip }: {
  exerciseName: string;
  onChoose: (value: ExercisePreference) => void;
  onSkip: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = dialog.current;
    if (element && !element.open) element.showModal();
    return () => element?.close();
  }, []);
  return (
    <dialog ref={dialog} className="training-first-rating" aria-labelledby="first-rating-title" data-testid="exercise-first-rating" onCancel={(event) => { event.preventDefault(); onSkip(); }}>
      <section>
        <span className="training-label">New exercise</span>
        <h2 id="first-rating-title">How did you like {exerciseName}?</h2>
        <p>The coach plans exercises you like more often and leaves out the ones you don&apos;t.</p>
        <div className="training-first-rating__choices">
          {CHOICES.map((choice) => (
            <button key={choice.value} type="button" data-choice={choice.value} onClick={() => onChoose(choice.value)}>
              <choice.icon size={20} aria-hidden="true" />
              <span><strong>{choice.label}</strong><small>{choice.detail}</small></span>
            </button>
          ))}
        </div>
        <button type="button" className="training-first-rating__skip" onClick={onSkip}>Skip</button>
      </section>
    </dialog>
  );
}

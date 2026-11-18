"use client";

import { useEffect, useState } from "react";
import { ChevronRight, Hammer, Play } from "lucide-react";
import { draftFromTemplate, type CustomWorkoutDraft, type CustomWorkoutTemplate } from "@/features/training/customWorkout";
import { readSavedWorkouts } from "./savedWorkouts";

/** Today: the workouts you saved in the builder, one tap from starting (design feedback 2026-11-18). */
export function SavedWorkoutsRow({ onStart, onBuild }: { onStart: (draft: CustomWorkoutDraft) => void; onBuild?: () => void }) {
  const [saved, setSaved] = useState<CustomWorkoutTemplate[]>([]);
  // Saved workouts live in this browser's storage; read them after mount.
  useEffect(() => {
    const timer = window.setTimeout(() => setSaved(readSavedWorkouts()), 0);
    return () => window.clearTimeout(timer);
  }, []);
  if (saved.length === 0) return null;
  return <section className="training-saved-workouts" aria-label="Your saved workouts" data-testid="saved-workouts-row">
    <div className="training-saved-workouts__head">
      <span className="training-label">Your workouts</span>
      {onBuild ? <button type="button" onClick={onBuild}><Hammer size={14} aria-hidden="true" />Build new</button> : null}
    </div>
    <ul>
      {saved.slice(0, 4).map((template) => <li key={template.id}>
        <button type="button" onClick={() => onStart(draftFromTemplate(template))} aria-label={`Start ${template.title}`}>
          <i aria-hidden="true"><Play size={15} /></i>
          <span><strong>{template.title}</strong><small>{template.summary}</small></span>
          <ChevronRight size={16} aria-hidden="true" />
        </button>
      </li>)}
    </ul>
  </section>;
}

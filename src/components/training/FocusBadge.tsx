"use client";

import { useId, useState } from "react";
import type { ExerciseEntry } from "@/features/training/types";
import "./focus-badge.css";

/**
 * What an exercise is for today, as a tappable badge that explains itself (2026-12-03). Max strength is red; a
 * muscle-building exercise that goes to failure says so; the others explain in a line or two. The badge carries the
 * words, the color only reinforces them.
 */
export function focusBadgeInfo(entry: Pick<ExerciseEntry, "trainingFocus" | "targetRir" | "lastSetTargetRir">) {
  switch (entry.trainingFocus) {
    case "strength":
      return {
        kind: "strength",
        label: "Max strength",
        title: "Max strength",
        body: "Heavy weight, low reps, close to your limit: that's what builds strength. Rest long between sets, brace hard, and use safety pins or a spotter on the big lifts."
      };
    case "hypertrophy": {
      const allSets = entry.targetRir === 0;
      const lastSet = !allSets && entry.lastSetTargetRir === 0;
      return allSets || lastSet
        ? {
          kind: "failure",
          label: allSets ? "To failure" : "Last set to failure",
          title: "Why to failure?",
          body: `Muscle grows best when the last reps are a real fight. Keep going until you can't do another clean rep, and keep the form.${lastSet ? " On heavy barbell lifts only the last set goes all the way; the others stop one rep short." : ""}`
        }
        : { kind: "hypertrophy", label: "Muscle building", title: "Muscle building", body: "Moderate weight for more reps, close to your limit. Steady, controlled reps build muscle." };
    }
    case "endurance":
      return { kind: "endurance", label: "Endurance", title: "Endurance", body: "Lighter work for longer: builds your engine and work capacity. Keep a pace you could hold a bit longer." };
    case "prehab":
      return { kind: "prehab", label: "Prehab", title: "Prehab", body: "Light, careful work that keeps joints and small muscles strong so the big lifts stay pain-free. It should feel easy." };
    case "recovery":
      return { kind: "recovery", label: "Recovery", title: "Recovery", body: "Easy movement to get blood flowing and help you recover. No grinding, nothing heavy." };
    case "explosive":
      return { kind: "explosive", label: "Explosive", title: "Explosive", body: "Lighter weight moved as fast as you can. Stop the set while every rep is still crisp." };
    default:
      return { kind: "training", label: "Training", title: "Training", body: "General training: follow the reps and effort shown." };
  }
}

export function FocusBadge({ entry, compact = false }: { entry: Pick<ExerciseEntry, "trainingFocus" | "targetRir" | "lastSetTargetRir">; compact?: boolean }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const info = focusBadgeInfo(entry);
  return (
    <span className="training-focus-badge-wrap">
      <button type="button" className={`training-focus-badge${compact ? " training-focus-badge--compact" : ""}`} data-focus-kind={info.kind} data-testid="focus-badge" aria-expanded={open} aria-controls={id} onClick={() => setOpen((value) => !value)}>
        {info.label}
      </button>
      {open ? (
        <span className="training-focus-explainer" id={id} role="note" data-testid="focus-explainer">
          <strong>{info.title}</strong>
          <span>{info.body}</span>
        </span>
      ) : null}
    </span>
  );
}

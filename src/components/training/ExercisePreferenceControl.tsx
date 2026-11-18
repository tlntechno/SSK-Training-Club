import { ThumbsDown, ThumbsUp } from "lucide-react";
import type { ExercisePreference } from "@/features/training/types";

const choices: { value: Exclude<ExercisePreference, "neutral">; label: string; caption: string }[] = [
  { value: "avoid", label: "Avoid", caption: "Not for me" },
  { value: "like", label: "Like", caption: "I like this" },
  { value: "love", label: "Love", caption: "Love this!" }
];

/**
 * Thumbs rating (design feedback 2026-11-18): down, up and double up. No choice means neutral; tapping the chosen
 * thumb again clears it back to neutral.
 */
export function ExercisePreferenceControl({ exerciseId, value = "neutral", onChange }: { exerciseId: string; value?: ExercisePreference; onChange: (id: string, value: ExercisePreference) => void }) {
  const chosen = choices.find((choice) => choice.value === value);
  return <div className="training-exercise-preferences training-thumbs" role="group" aria-label="Exercise preference">
    {choices.map((choice) => <button key={choice.value} type="button" aria-label={choice.label} title={choice.caption} aria-pressed={value === choice.value} data-choice={choice.value} onClick={() => onChange(exerciseId, value === choice.value ? "neutral" : choice.value)}>
      {choice.value === "avoid" ? <ThumbsDown size={19} aria-hidden="true" /> : choice.value === "like" ? <ThumbsUp size={19} aria-hidden="true" /> : <span className="training-thumbs__double" aria-hidden="true"><ThumbsUp size={17} /><ThumbsUp size={17} /></span>}
    </button>)}
    <span className="training-thumbs__caption" aria-live="polite">{chosen ? chosen.caption : "Rate this exercise"}</span>
  </div>;
}

import { exercisePreferenceOptions } from "@/features/training/exercisePreferences";
import type { ExercisePreference } from "@/features/training/types";

export function ExercisePreferenceControl({ exerciseId, value = "neutral", onChange }: { exerciseId: string; value?: ExercisePreference; onChange: (id: string, value: ExercisePreference) => void }) {
  return <div className="training-exercise-preferences" role="group" aria-label="Exercise preference">{exercisePreferenceOptions.map((option) => <button key={option.value} type="button" aria-pressed={value === option.value} onClick={() => onChange(exerciseId, option.value)}>{option.label}</button>)}</div>;
}

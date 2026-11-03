import { useEffect, useState } from "react";
import { exerciseById, exercises } from "@/features/training/seed";
import { suggestSubstitutions } from "@/features/training/substitutions";
import type { WorkoutSession } from "@/features/training/types";
import type { ExercisePickerState, ExercisePickerTab } from "./trainingUiTypes";

export function ExercisePickerModal({
  state,
  workout,
  onClose,
  onSelect
}: {
  state: ExercisePickerState;
  workout: WorkoutSession;
  onClose: () => void;
  onSelect: (exerciseId: string) => void;
}) {
  const [activeTab, setActiveTab] = useState<ExercisePickerTab>(state.initialTab);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  const [equipment, setEquipment] = useState("");
  const sourceExercise = state.sourceExerciseId ? exerciseById.get(state.sourceExerciseId) : undefined;
  const currentExerciseIds = new Set(workout.exercises.map((entry) => entry.exerciseId));
  const similarContext = sourceExercise?.goals.includes("strength") ? { preferSameEquipment: true, goal: "strength" as const } : { preferSameEquipment: true };

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  const similarOptions = sourceExercise
    ? suggestSubstitutions(sourceExercise, exercises.filter((exercise) => !exercise.legacyOnly), similarContext).map((suggestion) => ({
        exercise: suggestion.exercise,
        reason: `${suggestion.reason} Use ${suggestion.adjustedRepRange[0]}-${suggestion.adjustedRepRange[1]} reps.`
      }))
    : [];
  const normalizedQuery = query.trim().toLowerCase();
  const allOptions = exercises
    .filter((exercise) => !exercise.legacyOnly)
    .filter((exercise) => (!category || exercise.category === category) && (!equipment || exercise.equipment.includes(equipment)))
    .filter((exercise) => {
      if (!normalizedQuery) {
        return true;
      }

      return `${exercise.name} ${exercise.category} ${exercise.movementPattern} ${exercise.primaryMuscles.join(" ")} ${exercise.secondaryMuscles.join(" ")} ${exercise.equipment.join(" ")}`
        .toLowerCase()
        .includes(normalizedQuery);
    })
    .map((exercise) => ({
      exercise,
      reason: `${exercise.category} · ${exercise.suggestedRepRange[0]}-${exercise.suggestedRepRange[1]} reps · ${exercise.equipment.join(", ")}`
    }));
  const options = activeTab === "similar" ? similarOptions : allOptions;
  const title = state.mode === "replace" ? "Change exercise" : "Add exercise";
  const subtitle =
    state.mode === "replace"
      ? sourceExercise
        ? `Replace ${sourceExercise.name}. Similar keeps the pattern; All lets you choose anything.`
        : "Choose a replacement from the active exercise library."
      : "Add any exercise from the active library. Favorites added later will appear here too.";

  return (
    <div className="training-picker-overlay" role="presentation" onMouseDown={(event) => {
      if (event.currentTarget === event.target) {
        onClose();
      }
    }}>
      <section className="training-picker-dialog" role="dialog" aria-modal="true" aria-labelledby="exercise-picker-title" data-testid="exercise-picker-modal">
        <div className="training-picker-header">
          <div>
            <span className="training-label">{state.mode === "replace" ? "Swap" : "Workout builder"}</span>
            <h2 id="exercise-picker-title">{title}</h2>
            <p>{subtitle}</p>
          </div>
          <button type="button" className="training-ghost-button" onClick={onClose}>
            Close
          </button>
        </div>

        <div className="training-picker-tabs" role="tablist" aria-label="Exercise picker mode">
          <button type="button" role="tab" aria-selected={activeTab === "similar"} className={activeTab === "similar" ? "is-active" : ""} data-testid="exercise-picker-tab-similar" onClick={() => setActiveTab("similar")} disabled={!sourceExercise}>
            Similar
          </button>
          <button type="button" role="tab" aria-selected={activeTab === "all"} className={activeTab === "all" ? "is-active" : ""} data-testid="exercise-picker-tab-all" onClick={() => setActiveTab("all")}>
            All
          </button>
        </div>

        {activeTab === "all" ? (
          <label className="training-picker-search">
            <span>Search exercises</span>
            <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Exercise, muscle, equipment" aria-label="Search exercises" />
          </label>
        ) : null}
        {activeTab === "all" ? <div className="training-picker-filters">
          <label>Category<select aria-label="Picker category" value={category} onChange={(event) => setCategory(event.target.value)}><option value="">All categories</option>{[...new Set(exercises.filter((exercise) => !exercise.legacyOnly).map((exercise) => exercise.category))].sort().map((item) => <option key={item}>{item}</option>)}</select></label>
          <label>Equipment<select aria-label="Picker equipment" value={equipment} onChange={(event) => setEquipment(event.target.value)}><option value="">All equipment</option>{[...new Set(exercises.filter((exercise) => !exercise.legacyOnly).flatMap((exercise) => exercise.equipment))].sort().map((item) => <option key={item}>{item}</option>)}</select></label>
        </div> : null}

        <div className="training-picker-list">
          {options.length === 0 ? (
            <p className="training-empty">{activeTab === "similar" ? "No close substitutions found. Use All to choose freely." : "No exercises match that search."}</p>
          ) : null}
          {options.map(({ exercise, reason }) => {
            const isSource = sourceExercise?.id === exercise.id;
            const alreadyInWorkout = currentExerciseIds.has(exercise.id);

            return (
              <button
                key={exercise.id}
                type="button"
                className="training-picker-option"
                data-testid={`exercise-picker-option-${exercise.id}`}
                onClick={() => onSelect(exercise.id)}
                disabled={state.mode === "replace" && isSource}
              >
                <span>
                  <strong>{exercise.name}</strong>
                  <small>{reason}</small>
                </span>
                <span className="training-picker-option__meta">
                  {alreadyInWorkout ? <em>in workout</em> : null}
                  {exercise.mainLift ? <em>main</em> : null}
                  <em>{exercise.riskLevel}</em>
                </span>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
}

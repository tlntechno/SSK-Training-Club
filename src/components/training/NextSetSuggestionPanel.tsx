import type { ExerciseEntry, NextSetCoachResponse } from "@/features/training/types";
import type { NextSetSuggestionState } from "./trainingUiTypes";
import { getEntryLabel } from "./workoutUiUtils";
import { formatReserve, useEffortLanguage } from "./effortLanguage";

/**
 * Compact next-set suggestion in the floating panel, in place of the rating it followed. It only exists after the
 * user rated the latest saved set, skipped the rating, or asked for it; Save alone never shows one. The target and
 * Apply are always visible, the reason is collapsed under "Why", and cautions/stop advice are never hidden. Apply
 * creates an editable draft; nothing is saved automatically.
 */
export function NextSetSuggestionPanel({ entry, state, onApply }: {
  entry: ExerciseEntry;
  state: NextSetSuggestionState;
  onApply: (suggestion: NextSetCoachResponse) => void;
}) {
  const nextSet = state.response;
  const effortLanguage = useEffortLanguage();
  const testKey = getEntryLabel(entry).toLowerCase().replace(/[^a-z0-9]+/g, "-");
  const target = nextSet?.stopTraining ? "Rest today" : state.busy ? "Checking..." : `${typeof nextSet?.recommendedAssistanceKg === "number"
    ? `${nextSet.recommendedAssistanceKg} kg assist · `
    : nextSet?.recommendedWeightKg
      ? `${nextSet.recommendedWeightKg} kg · `
      : ""}${nextSet?.targetReps ?? entry.targetRepRange[1]} reps · ${formatReserve(nextSet?.targetRir ?? entry.targetRir ?? 2, effortLanguage)}`;
  const why = [nextSet?.stopTraining ? undefined : nextSet?.reason, nextSet?.restReason && !nextSet.stopTraining ? nextSet.restReason : undefined].filter(Boolean);
  return (
    <div className="training-next-set-panel training-float-suggestion" data-testid={`next-set-suggestion-${testKey}`} data-source={nextSet?.source ?? "rules"} data-set-id={state.setId} role="group" aria-label={`Next set suggestion for ${getEntryLabel(entry)}`}>
      <div className="training-float-suggestion__row">
        <span className="training-float-suggestion__label">Next set</span>
        <strong>{target}</strong>
        {nextSet && !nextSet.stopTraining ? (
          <button type="button" disabled={state.busy} onClick={() => onApply(nextSet)}>Apply</button>
        ) : null}
      </div>
      {nextSet?.stopTraining ? <p className="is-warning">{nextSet.reason}</p> : null}
      {nextSet?.caution ? <p className="is-warning">{nextSet.caution}</p> : null}
      {why.length ? (
        <details className="training-float-suggestion__why">
          <summary>Why</summary>
          {why.map((line) => <p key={line}>{line}</p>)}
        </details>
      ) : null}
    </div>
  );
}

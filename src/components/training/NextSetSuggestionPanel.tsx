import type { ExerciseEntry, NextSetCoachResponse } from "@/features/training/types";
import type { NextSetSuggestionState } from "./trainingUiTypes";
import { entryLogsPerHand, getEntryLabel } from "./workoutUiUtils";
import { formatReserve, useEffortLanguage } from "./effortLanguage";
import { Gauge } from "lucide-react";

/**
 * Compact next-set suggestion in the floating panel, in place of the rating it followed. It only exists after the
 * user rated the latest saved set, skipped the rating, or asked for it; Save alone never shows one. The target and
 * Apply are always visible, the reason is collapsed under "Why", and cautions/stop advice are never hidden. Apply
 * creates an editable draft; nothing is saved automatically.
 */
export function NextSetSuggestionPanel({ entry, state, onApply, onSkip }: {
  entry: ExerciseEntry;
  state: NextSetSuggestionState;
  onApply: (suggestion: NextSetCoachResponse) => void;
  /** Dismiss the suggestion without using it (then the user is asked how it was). */
  onSkip?: () => void;
}) {
  const nextSet = state.response;
  const effortLanguage = useEffortLanguage();
  const testKey = getEntryLabel(entry).toLowerCase().replace(/[^a-z0-9]+/g, "-");
  // Same layout as a logged set: "75 kg x 6" on top, reps left as a badge underneath.
  // Per-hand exercises read per hand, like their logged sets: "5 kg/hand (10 kg total) x 12" (2026-11-25).
  const perHandKg = nextSet?.recommendedPerHandKg ?? (entryLogsPerHand(entry) && nextSet?.recommendedWeightKg ? nextSet.recommendedWeightKg / 2 : undefined);
  const load = typeof nextSet?.recommendedAssistanceKg === "number"
    ? `${nextSet.recommendedAssistanceKg} kg assist x `
    : typeof perHandKg === "number" && nextSet?.recommendedWeightKg
      ? `${perHandKg} kg/hand (${nextSet.recommendedWeightKg} kg total) x `
      : nextSet?.recommendedWeightKg ? `${nextSet.recommendedWeightKg} kg x ` : "";
  const reps = nextSet?.targetReps ?? entry.targetRepRange[1];
  const target = nextSet?.stopTraining ? "Rest today" : state.busy ? "Checking..." : `${load}${reps}${load ? "" : " reps"}`;
  const reserve = nextSet?.stopTraining || state.busy ? undefined : formatReserve(nextSet?.targetRir ?? entry.targetRir ?? 2, effortLanguage);
  const why = [nextSet?.stopTraining ? undefined : nextSet?.reason, nextSet?.restReason && !nextSet.stopTraining ? nextSet.restReason : undefined].filter(Boolean);
  return (
    <div className="training-next-set-panel training-float-suggestion" data-testid={`next-set-suggestion-${testKey}`} data-source={nextSet?.source ?? "rules"} data-set-id={state.setId} role="group" aria-label={`Next set suggestion for ${getEntryLabel(entry)}`}>
      <div className="training-float-suggestion__row">
        <span className="training-float-suggestion__label">Next set</span>
        <div className="training-set-line">
          <strong>{target}</strong>
          {reserve ? <div className="training-set-line__meta"><span className="training-set-badge"><Gauge size={12} aria-hidden="true" />{reserve}</span></div> : null}
        </div>
        {nextSet && !nextSet.stopTraining ? (
          <div className="training-float-suggestion__actions">
            <button type="button" disabled={state.busy} onClick={() => onApply(nextSet)}>Apply</button>
            {onSkip ? <button type="button" className="training-float-suggestion__skip" data-testid="next-set-skip" onClick={onSkip}>Skip</button> : null}
          </div>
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

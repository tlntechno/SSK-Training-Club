import { CheckCircle2, Copy, Ellipsis, Plus, Shuffle, SkipForward, TimerReset, Zap } from "lucide-react";
import type { ExerciseEntry, NextSetCoachResponse, WorkoutSession } from "@/features/training/types";
import type { ReactNode } from "react";
import type { NextSetSuggestionState } from "./trainingUiTypes";
import { canSuggestNextSetForEntry, getEntryLabel, getEntryLoggedCount, getEntryWorkingRowCount, getSupersetEntries } from "./workoutUiUtils";

function entryTestKey(entry: ExerciseEntry) {
  return getEntryLabel(entry).toLowerCase().replace(/[^a-z0-9]+/g, "-");
}

export function WorkoutNextActions({
  workout,
  entry,
  nextSupersetLeg,
  nextVisibleEntry,
  expandedSetId,
  allWorkDone,
  nextSetState,
  isCardio,
  restTimer,
  supportContent,
  extraSetBlockedReason,
  onStartSet,
  onAddExtraSet,
  onDuplicate,
  onRestLast,
  onStartNextSuperset,
  onStartNextRound,
  onMoveNext,
  onSkip,
  onSuggestNext,
  onApplyNext,
  onPostSession
}: {
  workout: WorkoutSession;
  entry: ExerciseEntry;
  nextSupersetLeg?: ExerciseEntry;
  nextVisibleEntry?: ExerciseEntry;
  expandedSetId?: string | null;
  allWorkDone: boolean;
  nextSetState?: NextSetSuggestionState;
  isCardio?: boolean;
  restTimer?: ReactNode;
  supportContent?: ReactNode;
  /** Set when illness, pain or a stop decision rules out work beyond the planned sets. */
  extraSetBlockedReason?: string;
  onStartSet: () => void;
  /** Explicit choice to add an editable draft set after the planned sets are done (never auto-logged). */
  onAddExtraSet: () => void;
  onDuplicate: () => void;
  onRestLast: () => void;
  onStartNextSuperset: () => void;
  onStartNextRound: () => void;
  onMoveNext: () => void;
  onSkip: () => void;
  onSuggestNext: () => void;
  onApplyNext: (suggestion: NextSetCoachResponse) => void;
  onPostSession: () => void;
}) {
  const loggedSets = getEntryLoggedCount(entry);
  const hasOpenSet = Boolean(expandedSetId);
  const lastSet = entry.sets.at(-1);
  const nextSet = nextSetState?.response;
  const canSuggestNextSet = !isCardio && canSuggestNextSetForEntry(workout, entry);
  const nextSupersetLoggedSets = nextSupersetLeg ? getEntryLoggedCount(nextSupersetLeg) : 0;
  const nextSupersetIsBehind = nextSupersetLeg ? loggedSets > nextSupersetLoggedSets && nextSupersetLoggedSets < nextSupersetLeg.plannedSets : false;
  const firstSupersetLeg = getSupersetEntries(workout, entry)[0];
  const canStartNextRound = Boolean(!nextSupersetLeg && firstSupersetLeg && getEntryLoggedCount(firstSupersetLeg) < firstSupersetLeg.plannedSets && loggedSets > 0);
  const transitionReady = !nextSupersetIsBehind && !canStartNextRound && loggedSets >= entry.plannedSets;
  const offerExtraSet = transitionReady && !isCardio;
  const testKey = entryTestKey(entry);

  return (
    <div className={`training-flow-actions ${transitionReady ? "is-transition-ready" : ""}`}>
      {!hasOpenSet || restTimer ? (
        <div className={`training-workout-dock ${hasOpenSet ? "training-workout-dock--editing" : ""}`} data-testid="workout-dock">
        {!hasOpenSet ? <div className="training-flow-actions__primary">
          {nextSupersetLeg && nextSupersetIsBehind ? (
            <button type="button" className="training-primary-button" onClick={onStartNextSuperset}>
              <Shuffle size={17} />
              Start next
            </button>
          ) : canStartNextRound && firstSupersetLeg ? (
            <button type="button" className="training-primary-button" onClick={onStartNextRound}>
              <Shuffle size={17} />
              Start next round
            </button>
          ) : loggedSets < entry.plannedSets ? (
            <button type="button" className="training-primary-button" data-testid={`add-set-${testKey}`} onClick={onStartSet}>
              <Plus size={17} />
              {isCardio ? "Log cardio" : `Set ${getEntryWorkingRowCount(entry) + 1}`}
            </button>
          ) : allWorkDone ? (
            <button type="button" className="training-primary-button" onClick={onPostSession}>
              <CheckCircle2 size={17} />
              Post-session check
            </button>
          ) : (
            <button type="button" className="training-primary-button training-next-exercise-button" data-testid="next-exercise-prompt" onClick={onMoveNext}>
              Next exercise
            </button>
          )}

          {nextSupersetLeg && nextSupersetIsBehind ? (
            <div className="training-flow-next">
              <span>Next in superset: {getEntryLabel(nextSupersetLeg)}</span>
            </div>
          ) : null}

          {canStartNextRound && firstSupersetLeg ? (
            <div className="training-flow-next">
              <span>Next round: {getEntryLabel(firstSupersetLeg)}</span>
            </div>
          ) : null}

          {transitionReady && nextVisibleEntry ? <span className="training-next-exercise-name">{getEntryLabel(nextVisibleEntry)}</span> : null}

          {offerExtraSet ? (
            <button type="button" className="training-ghost-button training-add-extra-set" data-testid={`add-extra-set-${testKey}`} disabled={Boolean(extraSetBlockedReason)} onClick={onAddExtraSet} aria-describedby={extraSetBlockedReason ? `extra-set-blocked-${testKey}` : undefined}>
              <Plus size={17} />
              Add set
            </button>
          ) : null}
          {offerExtraSet && extraSetBlockedReason ? <small id={`extra-set-blocked-${testKey}`} className="training-add-extra-set__reason">{extraSetBlockedReason}</small> : null}
        </div> : null}
        {restTimer}
        </div>
      ) : null}

      <details className="training-workout-tools">
        <summary><Ellipsis size={18} /> More</summary>
        <div className="training-workout-more-body">
          <div className="training-card-actions">
            {!isCardio ? (
              <>
                <button type="button" onClick={onDuplicate} disabled={entry.sets.length === 0}>
                  <Copy size={17} />
                  Duplicate last
                </button>
                <button type="button" data-testid={`start-rest-${testKey}`} onClick={onRestLast} disabled={!lastSet}>
                  <TimerReset size={17} />
                  Rest last
                </button>
              </>
            ) : null}
            <button type="button" onClick={onSkip}>
              <SkipForward size={17} />
              Skip exercise
            </button>
            {canSuggestNextSet ? (
              <button type="button" data-testid={`suggest-next-set-${testKey}`} onClick={onSuggestNext}>
                <Zap size={17} />
                Suggest next set
              </button>
            ) : null}
          </div>
          {supportContent}
        </div>
      </details>

      {canSuggestNextSet && nextSetState ? (
        <div className="training-next-set-panel" data-testid={`next-set-suggestion-${testKey}`} data-source={nextSet?.source ?? "rules"}>
          <div>
            <span className="training-label">Next set suggestion</span>
            <strong>
              {nextSet?.stopTraining ? "Rest today" : nextSetState.busy ? "Checking..." : `${typeof nextSet?.recommendedAssistanceKg === "number"
                ? `${nextSet.recommendedAssistanceKg} kg assist · `
                : nextSet?.recommendedWeightKg
                  ? `${nextSet.recommendedWeightKg} kg · `
                  : ""}${nextSet?.targetReps ?? entry.targetRepRange[1]} reps · ${nextSet?.targetRir ?? entry.targetRir ?? 2} RIR`}
            </strong>
            {nextSet?.reason ? <p>{nextSet.reason}</p> : null}
            {nextSet?.restReason ? <p>{nextSet.restReason}</p> : null}
            {nextSet?.caution ? <p className="is-warning">{nextSet.caution}</p> : null}
          </div>
          {nextSet && !nextSet.stopTraining ? (
            <button type="button" disabled={nextSetState.busy} onClick={() => onApplyNext(nextSet)}>
              Apply
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

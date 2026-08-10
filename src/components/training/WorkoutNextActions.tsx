import { CheckCircle2, Copy, Ellipsis, Plus, Shuffle, SkipForward, TimerReset, Zap } from "lucide-react";
import type { ExerciseEntry, NextSetCoachResponse, WorkoutSession } from "@/features/training/types";
import type { NextSetSuggestionState } from "./trainingUiTypes";
import { canSuggestNextSetForEntry, getEntryLabel, getEntryLoggedCount, getSupersetEntries, setIsLogged } from "./workoutUiUtils";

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
  restActive,
  onStartSet,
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
  restActive?: boolean;
  onStartSet: () => void;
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
  const loggedSets = entry.sets.filter(setIsLogged).length;
  const hasOpenSet = Boolean(expandedSetId);
  const lastSet = entry.sets.at(-1);
  const nextSet = nextSetState?.response;
  const canSuggestNextSet = !isCardio && canSuggestNextSetForEntry(workout, entry);
  const nextSupersetLoggedSets = nextSupersetLeg ? getEntryLoggedCount(nextSupersetLeg) : 0;
  const nextSupersetIsBehind = nextSupersetLeg ? loggedSets > nextSupersetLoggedSets && nextSupersetLoggedSets < nextSupersetLeg.plannedSets : false;
  const firstSupersetLeg = getSupersetEntries(workout, entry)[0];
  const canStartNextRound = Boolean(!nextSupersetLeg && firstSupersetLeg && getEntryLoggedCount(firstSupersetLeg) < firstSupersetLeg.plannedSets && loggedSets > 0);
  const transitionReady = !restActive && !nextSupersetIsBehind && !canStartNextRound && loggedSets >= entry.plannedSets;
  const testKey = entryTestKey(entry);

  return (
    <div className={`training-flow-actions ${transitionReady ? "is-transition-ready" : ""}`}>
      {!hasOpenSet ? (
        <div className="training-flow-actions__primary">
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
              {isCardio ? "Log cardio" : `Set ${entry.sets.length + 1}`}
            </button>
          ) : restActive && loggedSets >= entry.plannedSets ? null : allWorkDone ? (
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
        </div>
      ) : null}

      <details className="training-workout-tools">
        <summary><Ellipsis size={18} /> More</summary>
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
          <button type="button" onClick={onPostSession}>
            <CheckCircle2 size={17} />
            Post-session check
          </button>
        </div>
      </details>

      {canSuggestNextSet && nextSetState ? (
        <div className="training-next-set-panel" data-testid={`next-set-suggestion-${testKey}`} data-source={nextSet?.source ?? "rules"}>
          <div>
            <span className="training-label">Next set suggestion</span>
            <strong>
              {nextSetState.busy ? "Checking..." : `${typeof nextSet?.recommendedAssistanceKg === "number"
                ? `${nextSet.recommendedAssistanceKg} kg assist · `
                : nextSet?.recommendedWeightKg
                  ? `${nextSet.recommendedWeightKg} kg · `
                  : ""}${nextSet?.targetReps ?? entry.targetRepRange[1]} reps · ${nextSet?.targetRir ?? entry.targetRir ?? 2} RIR`}
            </strong>
            {nextSet?.reason ? <p>{nextSet.reason}</p> : null}
            {nextSet?.restReason ? <p>{nextSet.restReason}</p> : null}
            {nextSet?.caution ? <p className="is-warning">{nextSet.caution}</p> : null}
          </div>
          {nextSet ? (
            <button type="button" onClick={() => onApplyNext(nextSet)}>
              Apply
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

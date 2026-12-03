import { useState } from "react";
import { CheckCircle2, Copy, Ellipsis, Flag, Plus, Shuffle, SkipForward, TimerReset, Zap } from "lucide-react";
import type { ExerciseEntry, WorkoutSession } from "@/features/training/types";
import type { ReactNode } from "react";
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
  isCardio,
  restTimer,
  dockInFloat,
  supportContent,
  onStartSet,
  onAddExtraSet,
  onDuplicate,
  onRestLast,
  onStartNextSuperset,
  onStartNextRound,
  onMoveNext,
  onSkip,
  onSuggestNext,
  onPostSession,
  totalLoggedSets = 0,
  onFinishEarly,
  onEndWithoutSaving
}: {
  workout: WorkoutSession;
  entry: ExerciseEntry;
  nextSupersetLeg?: ExerciseEntry;
  nextVisibleEntry?: ExerciseEntry;
  expandedSetId?: string | null;
  allWorkDone: boolean;
  isCardio?: boolean;
  restTimer?: ReactNode;
  /** The primary dock renders inside the floating rest/rating pane instead (GuidedWorkoutScreen). */
  dockInFloat?: boolean;
  supportContent?: ReactNode;
  onStartSet: () => void;
  /**
   * The user's own choice to add an editable draft set once the planned sets are done (last exercise included).
   * User decision 2026-11-16: always visible and clickable, with no block or explanation. It never logs a set or
   * navigates, and it is separate from the AI's next-set answer and its safety decisions.
   */
  onAddExtraSet: () => void;
  onDuplicate: () => void;
  onRestLast: () => void;
  onStartNextSuperset: () => void;
  onStartNextRound: () => void;
  onMoveNext: () => void;
  onSkip: () => void;
  onSuggestNext: () => void;
  onPostSession: () => void;
  /** Sets logged in the whole workout: finishing early saves them, or ends without saving when there are none. */
  totalLoggedSets?: number;
  onFinishEarly?: () => void;
  onEndWithoutSaving?: () => void;
}) {
  const [confirmFinish, setConfirmFinish] = useState(false);
  const hasOpenSet = Boolean(expandedSetId);
  const lastSet = entry.sets.at(-1);
  const canSuggestNextSet = !isCardio && canSuggestNextSetForEntry(workout, entry);
  const { transitionReady } = getDockState(workout, entry, nextSupersetLeg, isCardio);
  const testKey = entryTestKey(entry);

  return (
    <div className={`training-flow-actions ${transitionReady ? "is-transition-ready" : ""}`}>
      {(!hasOpenSet && !dockInFloat) || restTimer ? (
        <div className={`training-workout-dock ${hasOpenSet ? "training-workout-dock--editing" : ""}`} data-testid="workout-dock">
        {!hasOpenSet ? <WorkoutDockPrimary workout={workout} entry={entry} nextSupersetLeg={nextSupersetLeg} nextVisibleEntry={nextVisibleEntry} allWorkDone={allWorkDone} isCardio={isCardio} onStartSet={onStartSet} onAddExtraSet={onAddExtraSet} onStartNextSuperset={onStartNextSuperset} onStartNextRound={onStartNextRound} onMoveNext={onMoveNext} onPostSession={onPostSession} /> : null}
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
            <button type="button" onClick={onSkip} data-testid={`finish-exercise-${testKey}`}>
              {entry.sets.some((set) => set.completedAt && set.type !== "warmup") ? <CheckCircle2 size={17} /> : <SkipForward size={17} />}
              {entry.sets.some((set) => set.completedAt && set.type !== "warmup") ? "Finish exercise" : "Skip exercise"}
            </button>
            {canSuggestNextSet ? (
              <button type="button" data-testid={`suggest-next-set-${testKey}`} onClick={onSuggestNext}>
                <Zap size={17} />
                Suggest next set
              </button>
            ) : null}
          </div>
          {onFinishEarly ? (
            <div className="training-finish-early" data-testid="finish-early">
              {confirmFinish ? (
                <>
                  <p>{totalLoggedSets > 0
                    ? `Finish now? Your ${totalLoggedSets} logged ${totalLoggedSets === 1 ? "set is" : "sets are"} saved; exercises you haven't logged are left out.`
                    : "Nothing is logged yet, so there's nothing to save. End the workout and go back to Today?"}</p>
                  <div className="training-card-actions">
                    <button type="button" className="training-primary-button" data-testid="finish-early-confirm" onClick={() => { setConfirmFinish(false); if (totalLoggedSets > 0) onFinishEarly(); else onEndWithoutSaving?.(); }}>
                      {totalLoggedSets > 0 ? "Finish workout" : "End workout"}
                    </button>
                    <button type="button" className="training-ghost-button" onClick={() => setConfirmFinish(false)}>Keep going</button>
                  </div>
                </>
              ) : (
                <button type="button" className="training-ghost-button" data-testid="finish-early-start" onClick={() => setConfirmFinish(true)}>
                  <Flag size={17} />Finish workout now
                </button>
              )}
            </div>
          ) : null}
          {supportContent}
        </div>
      </details>

      {/* The next-set suggestion renders under the saved set it was built from (GuidedWorkoutScreen). */}
    </div>
  );
}

type DockPrimaryProps = {
  workout: WorkoutSession;
  entry: ExerciseEntry;
  nextSupersetLeg?: ExerciseEntry;
  nextVisibleEntry?: ExerciseEntry;
  allWorkDone: boolean;
  isCardio?: boolean;
  onStartSet: () => void;
  onAddExtraSet: () => void;
  onStartNextSuperset: () => void;
  onStartNextRound: () => void;
  onMoveNext: () => void;
  onPostSession: () => void;
};

function getDockState(workout: WorkoutSession, entry: ExerciseEntry, nextSupersetLeg: ExerciseEntry | undefined, isCardio: boolean | undefined) {
  const loggedSets = getEntryLoggedCount(entry);
  const nextSupersetLoggedSets = nextSupersetLeg ? getEntryLoggedCount(nextSupersetLeg) : 0;
  const nextSupersetIsBehind = nextSupersetLeg ? loggedSets > nextSupersetLoggedSets && nextSupersetLoggedSets < nextSupersetLeg.plannedSets : false;
  const firstSupersetLeg = getSupersetEntries(workout, entry)[0];
  const canStartNextRound = Boolean(!nextSupersetLeg && firstSupersetLeg && getEntryLoggedCount(firstSupersetLeg) < firstSupersetLeg.plannedSets && loggedSets > 0);
  const transitionReady = !nextSupersetIsBehind && !canStartNextRound && loggedSets >= entry.plannedSets;
  return { loggedSets, nextSupersetIsBehind, firstSupersetLeg, canStartNextRound, transitionReady, offerExtraSet: transitionReady && !isCardio };
}

/** Next step for the exercise on screen: next set, next superset leg, next exercise, or the extra-set choice. */
export function WorkoutDockPrimary({ workout, entry, nextSupersetLeg, nextVisibleEntry, allWorkDone, isCardio, onStartSet, onAddExtraSet, onStartNextSuperset, onStartNextRound, onMoveNext, onPostSession }: DockPrimaryProps) {
  const { loggedSets, nextSupersetIsBehind, firstSupersetLeg, canStartNextRound, offerExtraSet } = getDockState(workout, entry, nextSupersetLeg, isCardio);
  const testKey = entryTestKey(entry);
  return (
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
              {isCardio ? "Log cardio" : `Set ${getEntryWorkingRowCount(entry) + 1}`}
            </button>
          ) : allWorkDone ? (
            <button type="button" className="training-primary-button" onClick={onPostSession}>
              <CheckCircle2 size={17} />
              {workout.finisher && !workout.continuesWorkoutId ? "Finish lifts · AMRAP next" : "Post-session check"}
            </button>
          ) : (
            <button type="button" className="training-primary-button training-next-exercise-button" data-testid="next-exercise-prompt" onClick={onMoveNext}>
              <span><small>Next exercise</small>{nextVisibleEntry ? <strong>{getEntryLabel(nextVisibleEntry)}</strong> : null}</span>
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


          {offerExtraSet ? (
            <button type="button" className="training-ghost-button training-add-extra-set" data-testid={`add-extra-set-${testKey}`} onClick={onAddExtraSet}>
              <Plus size={17} />
              Add set
            </button>
          ) : null}
    </div>
  );
}

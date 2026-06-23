import type { ActiveRestTimer } from "./trainingUiTypes";
import { formatRestTime } from "./workoutUiUtils";

export function RestTimer({
  timer,
  remainingSec,
  onPause,
  onSkip,
  onAddThirty,
  onDone
}: {
  timer: ActiveRestTimer;
  remainingSec: number;
  onPause: () => void;
  onSkip: () => void;
  onAddThirty: () => void;
  onDone: () => void;
}) {
  const elapsed = Math.max(0, timer.durationSec - remainingSec);
  const progress = timer.durationSec > 0 ? Math.max(0, Math.min(100, (elapsed / timer.durationSec) * 100)) : 0;

  return (
    <section className="training-rest-timer" data-testid={`rest-timer-${timer.exerciseEntryId}`}>
      <div>
        <span>Resting after {timer.exerciseName} - Set {timer.setNumber}</span>
        <strong>{formatRestTime(remainingSec)} remaining</strong>
      </div>
      <div className="training-rest-timer__bar" aria-hidden="true">
        <i style={{ width: `${progress}%` }} />
      </div>
      <div className="training-rest-timer__actions">
        <button type="button" onClick={onPause}>
          {timer.status === "paused" ? "Resume" : "Pause"}
        </button>
        <button type="button" onClick={onSkip}>
          Skip
        </button>
        <button type="button" onClick={onAddThirty}>
          Add 30 sec
        </button>
        <button type="button" onClick={onDone}>
          Done
        </button>
      </div>
    </section>
  );
}

import { ChevronDown, ChevronUp } from "lucide-react";
import { useState } from "react";
import type { ActiveRestTimer } from "./trainingUiTypes";
import { formatRestTime } from "./workoutUiUtils";

export function RestTimer({
  timer,
  remainingSec,
  alertStatus,
  onPause,
  onSkip,
  onAddThirty,
  onDone
}: {
  timer: ActiveRestTimer;
  remainingSec: number;
  alertStatus: string;
  onPause: () => void;
  onSkip: () => void;
  onAddThirty: () => void;
  onDone: () => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const elapsed = Math.max(0, timer.durationSec - remainingSec);
  const progress = timer.durationSec > 0 ? Math.max(0, Math.min(100, (elapsed / timer.durationSec) * 100)) : 0;

  return (
    <section className={`training-rest-timer ${expanded ? "is-expanded" : ""}`} data-testid="sticky-rest-timer" data-rest-entry-id={timer.exerciseEntryId}>
      <div className="training-rest-timer__summary">
        <button type="button" className="training-rest-timer__toggle" onClick={() => setExpanded((current) => !current)} aria-expanded={expanded} aria-label={expanded ? "Hide rest controls" : "Show rest controls"}>
          {expanded ? <ChevronDown size={18} /> : <ChevronUp size={18} />}
        </button>
        <span>{timer.exerciseName} set {timer.setNumber}</span>
        <strong>{formatRestTime(remainingSec)}</strong>
        {/* Skips the rest only; rating the set is separate ("Skip rating"). */}
        <button type="button" className="training-rest-timer__skip" onClick={onSkip}>Skip rest</button>
      </div>
      <div className="training-rest-timer__bar" aria-hidden="true">
        <i style={{ width: `${progress}%` }} />
      </div>
      {expanded ? (
        <div className="training-rest-timer__details">
          {timer.reason ? <p>{timer.reason}</p> : null}
          <div className="training-rest-timer__actions">
            <button type="button" onClick={onPause}>{timer.status === "paused" ? "Resume" : "Pause"}</button>
            <button type="button" onClick={onAddThirty}>Add 30 sec</button>
            <button type="button" onClick={onDone}>Done</button>
          </div>
          <small className="training-rest-timer__status">{alertStatus}</small>
        </div>
      ) : null}
    </section>
  );
}

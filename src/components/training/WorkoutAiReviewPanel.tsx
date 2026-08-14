import { CheckCircle2 } from "lucide-react";
import { exerciseById } from "@/features/training/seed";
import type { CoachDraftResponse } from "@/features/training/types";
import type { AiProgressState } from "./trainingUiTypes";
import { FormattedAiText } from "./FormattedAiText";

export function WorkoutAiReviewPanel({
  response,
  notice,
  busy,
  progress,
  canApply,
  onApply,
  onCancel
}: {
  response: CoachDraftResponse | null;
  notice: string | null;
  busy: boolean;
  progress: AiProgressState | null;
  canApply: boolean;
  onApply: () => void;
  onCancel: () => void;
}) {
  const draft = response?.workoutDraft;
  const summary = response?.proposal?.summary ?? response?.note ?? notice ?? "AI is checking the workout.";
  const explanation = response?.explanation?.slice(0, 3) ?? [];
  const warnings = response?.warnings?.slice(0, 3) ?? [];
  const overrideRequired = response?.requiresUserOverride === true;
  const draftExercises = draft?.exercises
    .map((entry) => {
      const exercise = exerciseById.get(entry.exerciseId);
      return exercise ? `${exercise.name} · ${entry.plannedSets} x ${entry.targetRepRange[0]}-${entry.targetRepRange[1]}` : "";
    })
    .filter(Boolean)
    .slice(0, 6);

  return (
    <section className="training-workout-ai-panel" data-testid="workout-ai-panel" data-source={response?.source ?? "pending"} data-override={overrideRequired ? "true" : "false"}>
      <div className="training-workout-ai-panel__heading">
        <span className="training-label">{overrideRequired ? "Workout AI · manual override" : "Workout AI"}</span>
        <strong>{busy ? "Reviewing workout..." : <FormattedAiText text={summary} />}</strong>
      </div>
      {busy && progress ? (
        <div className="training-ai-progress" role="status" data-stage={progress.stage}>
          <div><span>{progress.stage === "queued" ? "Queued" : progress.stage === "generating" ? "Generating" : "Validating"}</span><small>{progress.elapsedSec}s</small></div>
          <progress aria-label="AI request in progress" />
          <button type="button" className="training-ghost-button" onClick={onCancel}>Cancel</button>
        </div>
      ) : null}
      {notice && notice !== summary ? <p><FormattedAiText text={notice} /></p> : null}
      {explanation.length > 0 ? (
        <ul>
          {explanation.map((item) => (
            <li key={item}><FormattedAiText text={item} /></li>
          ))}
        </ul>
      ) : null}
      {warnings.length > 0 ? (
        <div className="training-workout-ai-panel__warnings">
          {warnings.map((warning) => (
            <span key={warning}>{warning}</span>
          ))}
        </div>
      ) : null}
      {draftExercises && draftExercises.length > 0 ? (
        <div className="training-workout-ai-panel__draft">
          <small>Suggested draft</small>
          <div>
            {draftExercises.map((item) => (
              <span key={item}>{item}</span>
            ))}
          </div>
        </div>
      ) : null}
      {draft ? (
        <div className="training-workout-ai-panel__actions">
          <button type="button" className="training-primary-button" onClick={onApply} disabled={!canApply || busy}>
            <CheckCircle2 size={17} />
            {overrideRequired ? "Apply AI edits anyway" : "Apply AI edits"}
          </button>
          {overrideRequired ? <small>Local coach checks rejected this draft; applying is a manual override.</small> : null}
          {!canApply ? <small>Logged sets stay untouched, so use this as guidance.</small> : null}
        </div>
      ) : null}
    </section>
  );
}

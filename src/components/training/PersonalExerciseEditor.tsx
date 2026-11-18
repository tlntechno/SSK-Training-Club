import { useState } from "react";
import type { Exercise, PersonalExerciseDefinition } from "@/features/training/types";
import { isPersonalExerciseDefinition, makePersonalExerciseDefinition } from "@/features/training/exerciseOverrides";

export function PersonalExerciseEditor({ exercise, definition, onSave }: {
  exercise: Exercise;
  definition?: PersonalExerciseDefinition;
  onSave: (id: string, definition: PersonalExerciseDefinition | null) => Promise<void>;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(() => makePersonalExerciseDefinition(exercise, definition?.loggingNotes, definition ?? {}));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const persist = async (value: PersonalExerciseDefinition | null) => {
    setBusy(true); setError("");
    try { await onSave(exercise.id, value); setEditing(false); }
    catch { setError("Could not save your exercise. Your previous definition is unchanged. Please try again."); }
    finally { setBusy(false); }
  };
  return (
    <section className="training-personal-exercise" aria-label="Personal exercise definition">
      {!editing && (definition?.assisted || definition?.unilateral) ? <p className="training-personal-exercise__current">Your setup: {[definition.assisted ? "assisted (kg = assistance)" : "", definition.unilateral ? "one side at a time (per-side kg and reps)" : ""].filter(Boolean).join(" · ")}</p> : null}
      {!editing ? <button type="button" className="training-ghost-button" onClick={() => { setDraft(makePersonalExerciseDefinition(exercise, definition?.loggingNotes, definition ?? {})); setError(""); setEditing(true); }}>Edit exercise</button> : (
        <form onSubmit={(event) => { event.preventDefault(); if (isPersonalExerciseDefinition(draft)) void persist(draft); }}>
          <p className="training-personal-exercise__note">Your own version of this exercise: saved here, synced between your devices when signed in, and included in JSON backups.</p>
          <label>Exercise name<input required maxLength={160} value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} /></label>
          <label>Technique cues · one per line<textarea maxLength={30000} value={draft.techniqueCues.join("\n")} onChange={(event) => setDraft({ ...draft, techniqueCues: event.target.value.split("\n") })} /></label>
          <label>How I log this exercise<textarea maxLength={2000} value={draft.loggingNotes} placeholder="For example: one arm at a time; 12 reps per arm; record the cable stack shown." onChange={(event) => setDraft({ ...draft, loggingNotes: event.target.value })} /></label>
          <fieldset className="training-personal-exercise__setup">
            <legend>How you do this exercise</legend>
            <label className="training-pain-toggle"><input type="checkbox" checked={draft.assisted === true} onChange={(event) => setDraft({ ...draft, assisted: event.target.checked || undefined })} /><span>Assisted · kg is help from the machine or band (less assistance = harder)</span></label>
            <label className="training-pain-toggle"><input type="checkbox" checked={draft.unilateral === true} onChange={(event) => setDraft({ ...draft, unilateral: event.target.checked || undefined })} /><span>One arm or leg at a time · kg and reps are per side</span></label>
          </fieldset>
          <p>These settings apply to new sets and suggestions. Per-side values are never halved or doubled. Sets you already logged keep their recorded values and meaning.</p>
          <details>
            <summary>Detailed instructions</summary>
            {(["setup", "breathing", "execution", "mistakes", "tips"] as const).map((key) => {
              const guidance = draft.guidance ?? { setup: "", breathing: "", execution: [], mistakes: [], tips: [] };
              const value = guidance[key];
              return <label key={key}>{({ setup: "Setup", breathing: "Breathing", execution: "Execution · one step per line", mistakes: "Common mistakes · one per line", tips: "Tips · one per line" })[key]}<textarea maxLength={typeof value === "string" ? key === "setup" ? 2000 : 1000 : 30000} value={Array.isArray(value) ? value.join("\n") : value} onChange={(event) => setDraft({ ...draft, guidance: { ...guidance, [key]: Array.isArray(value) ? event.target.value.split("\n") : event.target.value } })} /></label>;
            })}
          </details>
          <p>Exercise identity, equipment, muscle groups, safety warnings and training targets stay with the original exercise.</p>
          <div className="training-personal-exercise__actions">
            <button type="submit" className="training-primary-button" disabled={busy || !isPersonalExerciseDefinition(draft)}>{busy ? "Saving…" : "Save exercise"}</button>
            <button type="button" disabled={busy} onClick={() => { setEditing(false); setError(""); }}>Cancel</button>
            {definition ? <button type="button" disabled={busy} onClick={() => { if (window.confirm("Restore this exercise's default name and instructions on this device? Your training history stays unchanged.")) void persist(null); }}>Restore default</button> : null}
          </div>
        </form>
      )}
      {error ? <p role="alert">{error}</p> : null}
    </section>
  );
}

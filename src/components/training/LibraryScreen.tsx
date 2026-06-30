import { useState, type FormEvent } from "react";
import { Brain, Plus, Save } from "lucide-react";
import { exerciseById, exercises } from "@/features/training/seed";
import { suggestSubstitutions } from "@/features/training/substitutions";
import { muscleLabels } from "@/features/training/types";
import type { CoachProviderConfig, Exercise, LibraryExerciseAiResponse } from "@/features/training/types";
import { FormattedAiText } from "./FormattedAiText";

export function LibraryScreen({
  customExerciseCount,
  providerConfig,
  aiResponse,
  aiBusy,
  aiNotice,
  onGenerateExercise,
  onSaveExercise
}: {
  customExerciseCount: number;
  providerConfig: CoachProviderConfig;
  aiResponse: LibraryExerciseAiResponse | null;
  aiBusy: boolean;
  aiNotice: string | null;
  onGenerateExercise: (prompt: string) => void | Promise<void>;
  onSaveExercise: (exercise: Exercise) => Promise<string>;
}) {
  const [query, setQuery] = useState("");
  const [aiPrompt, setAiPrompt] = useState("");
  const [selectedId, setSelectedId] = useState("leg-press");
  const selected = exerciseById.get(selectedId) ?? exercises[0];
  const filtered = exercises.filter((exercise) => `${exercise.name} ${exercise.category} ${exercise.equipment.join(" ")}`.toLowerCase().includes(query.toLowerCase()));
  const substitutions = suggestSubstitutions(selected, exercises, { preferSameEquipment: true });
  const draftExercise = aiResponse?.exercise;
  const resultSummary = query.trim()
    ? `${filtered.length} match${filtered.length === 1 ? "" : "es"} for "${query.trim()}"`
    : `${exercises.length} exercises available`;

  const submitAiPrompt = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void onGenerateExercise(aiPrompt);
  };

  const saveDraft = async () => {
    if (!draftExercise) {
      return;
    }

    const savedId = await onSaveExercise(draftExercise);
    setSelectedId(savedId);
    setQuery(draftExercise.name);
    setAiPrompt("");
  };

  return (
    <section className="training-screen">
      <div className="training-section-heading">
        <div>
          <span className="training-label">Library</span>
          <h2>Exercises</h2>
          <p>
            {customExerciseCount > 0
              ? `${customExerciseCount} custom exercise${customExerciseCount === 1 ? "" : "s"} saved · swaps by pattern, muscle, fatigue, and equipment.`
              : "Swaps by pattern, muscle, fatigue, and equipment."}
          </p>
        </div>
      </div>

      <details className="training-library-ai" data-testid="library-ai-panel" open={aiBusy || Boolean(aiResponse || aiNotice) ? true : undefined}>
        <summary className="training-library-ai__heading">
          <div>
            <span className="training-label">AI exercise builder</span>
            <strong>Add a library exercise</strong>
          </div>
          <Brain size={21} />
        </summary>
        <div className="training-library-ai__body">
          <p className="training-library-ai__hint">Describe the movement, equipment, and what you want it for. AI drafts only; you choose whether to save.</p>
          <form className="training-library-ai__form" onSubmit={submitAiPrompt}>
            <label>
              Describe exercise
              <textarea
                value={aiPrompt}
                onChange={(event) => setAiPrompt(event.target.value)}
                placeholder="Cable fly slightly in front, chest isolation, cable machine"
                rows={3}
                aria-label="Describe exercise for AI"
                data-testid="library-ai-prompt"
              />
            </label>
            <button type="submit" className="training-primary-button" disabled={aiBusy || !aiPrompt.trim()} data-testid="library-ai-generate">
              <Plus size={17} />
              {aiBusy ? "Drafting..." : "Generate"}
            </button>
          </form>
          {providerConfig.mode === "rulesOnly" ? <p className="training-library-ai__notice">AI exercise creation needs AI assist enabled in Profile.</p> : null}
          {aiNotice ? <p className="training-library-ai__notice">{aiNotice}</p> : null}
          {draftExercise ? (
            <article className="training-library-ai__draft" data-testid="library-ai-draft">
              <div className="training-library-ai__draft-title">
                <div>
                  <span>{draftExercise.category}</span>
                  <strong>{draftExercise.name}</strong>
                </div>
                <small>{draftExercise.suggestedRepRange[0]}-{draftExercise.suggestedRepRange[1]} reps · {draftExercise.riskLevel} risk</small>
              </div>
              <div className="training-chip-row">
                {draftExercise.primaryMuscles.map((muscle) => <span key={muscle}>{muscleLabels[muscle]}</span>)}
              </div>
              <p><FormattedAiText text={draftExercise.techniqueCues.slice(0, 3).join(" · ")} /></p>
              {aiResponse.rationale.length > 0 ? (
                <div className="training-library-ai__notes">
                  {aiResponse.rationale.slice(0, 3).map((item) => <span key={item}><FormattedAiText text={item} /></span>)}
                </div>
              ) : null}
              {draftExercise.warnings.length > 0 || aiResponse.cautions.length > 0 ? (
                <div className="training-library-ai__warnings">
                  {[...draftExercise.warnings, ...aiResponse.cautions].slice(0, 4).map((item) => <span key={item}><FormattedAiText text={item} /></span>)}
                </div>
              ) : null}
              <div className="training-library-ai__actions">
                <button type="button" className="training-primary-button" onClick={saveDraft} data-testid="library-ai-save">
                  <Save size={17} />
                  Add to library
                </button>
                <small>Saved exercises become available to the library and future planning context.</small>
              </div>
            </article>
          ) : null}
        </div>
      </details>

      <input
        className="training-search"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder="Search exercise, muscle, equipment"
        aria-label="Search exercise library"
      />
      <div className="training-library-layout">
        <details className="training-library-browser" open={query.trim().length > 0 ? true : undefined}>
          <summary>
            <div>
              <span className="training-label">Exercise picker</span>
              <strong>{resultSummary}</strong>
            </div>
          </summary>
          <div className="training-library-list">
            {filtered.length > 0 ? (
              filtered.map((exercise) => (
                <button key={exercise.id} type="button" className={exercise.id === selected.id ? "is-active" : ""} onClick={() => setSelectedId(exercise.id)}>
                  <strong>{exercise.name}</strong>
                  <span>{exercise.category} · {exercise.suggestedRepRange[0]}-{exercise.suggestedRepRange[1]} reps{exercise.id.startsWith("custom-") ? " · custom" : ""}</span>
                </button>
              ))
            ) : (
              <p className="training-empty-state">No exercises match that search.</p>
            )}
          </div>
        </details>
        <details className="training-panel training-library-detail" open={query.trim().length > 0 ? true : undefined}>
          <summary>
            <div>
              <span className="training-label">Selected exercise</span>
              <strong>{selected.name}</strong>
              <small>{selected.category} · {selected.primaryMuscles.map((muscle) => muscleLabels[muscle]).join(", ")}</small>
            </div>
          </summary>
          <div className="training-library-detail__body">
            <p>{selected.techniqueCues.join(" · ")}</p>
            <div className="training-chip-row">
              {selected.primaryMuscles.map((muscle) => <span key={muscle}>{muscleLabels[muscle]}</span>)}
            </div>
            <details className="training-library-substitutions">
              <summary>
                <div>
                  <span className="training-label">Machine taken</span>
                  <strong>{substitutions.length} swap{substitutions.length === 1 ? "" : "s"} that fit</strong>
                </div>
              </summary>
              <div className="training-library-substitutions__body">
                {substitutions.map((suggestion) => (
                  <div key={suggestion.exercise.id} className="training-sub-row">
                    <strong>{suggestion.exercise.name}</strong>
                    <span>{suggestion.reason}</span>
                    {suggestion.caution ? <small>{suggestion.caution}</small> : null}
                  </div>
                ))}
              </div>
            </details>
          </div>
        </details>
      </div>
    </section>
  );
}

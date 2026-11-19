import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Plus, Save, Sparkles, X } from "lucide-react";
import { exerciseById, exercises } from "@/features/training/seed";
import { suggestSubstitutions } from "@/features/training/substitutions";
import { muscleLabels } from "@/features/training/types";
import type { CoachProviderConfig, Exercise, ExercisePreference, LibraryExerciseAiResponse } from "@/features/training/types";
import { ExercisePreferenceControl } from "./ExercisePreferenceControl";
import { FormattedAiText } from "./FormattedAiText";
import "./library.css";

export function LibraryScreen({
  customExerciseCount,
  exercisePreferences = {},
  onExercisePreference,
  providerConfig,
  aiResponse,
  aiBusy,
  aiNotice,
  onGenerateExercise,
  onSaveExercise
}: {
  customExerciseCount: number;
  exercisePreferences?: Record<string, ExercisePreference>;
  onExercisePreference: (id: string, value: ExercisePreference) => void;
  providerConfig: CoachProviderConfig;
  aiResponse: LibraryExerciseAiResponse | null;
  aiBusy: boolean;
  aiNotice: string | null;
  onGenerateExercise: (prompt: string) => void | Promise<void>;
  onSaveExercise: (exercise: Exercise) => Promise<string>;
}) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  const [muscle, setMuscle] = useState("");
  const [equipment, setEquipment] = useState("");
  const [preference, setPreference] = useState("");
  const [aiPrompt, setAiPrompt] = useState("");
  const [aiOpen, setAiOpen] = useState(false);
  const openAi = (prompt?: string) => {
    if (prompt) setAiPrompt(prompt);
    setAiOpen(true);
  };
  const [selectedId, setSelectedId] = useState("");
  const detail = useRef<HTMLDetailsElement>(null);
  const selected = exerciseById.get(selectedId) ?? exercises[0];
  const visible = exercises.filter((exercise) => !exercise.legacyOnly);
  const filtered = visible.filter((exercise) => `${exercise.name} ${exercise.category} ${[...exercise.primaryMuscles, ...exercise.secondaryMuscles].map((item) => muscleLabels[item]).join(" ")} ${exercise.equipment.join(" ")}`.toLowerCase().includes(query.toLowerCase()) && (!category || exercise.category === category) && (!muscle || [...exercise.primaryMuscles, ...exercise.secondaryMuscles].includes(muscle as keyof typeof muscleLabels)) && (!equipment || exercise.equipment.includes(equipment)) && (!preference || (exercisePreferences[exercise.id] ?? "neutral") === preference));
  const filtering = Boolean(query.trim() || category || muscle || equipment || preference);
  const selectionVisible = Boolean(selectedId) && filtered.some((exercise) => exercise.id === selectedId);
  const selectExercise = (id: string) => {
    setSelectedId(id);
    requestAnimationFrame(() => {
      if (!detail.current) return;
      detail.current.open = true;
      detail.current.scrollIntoView({ block: "start", behavior: "instant" });
      detail.current.querySelector("summary")?.focus({ preventScroll: true });
    });
  };
  const substitutions = suggestSubstitutions(selected, exercises, { preferSameEquipment: true });
  const draftExercise = aiResponse?.exercise;
  const resultSummary = filtering
    ? `${filtered.length} match${filtered.length === 1 ? "" : "es"}${query.trim() ? ` for "${query.trim()}"` : ""}`
    : `${visible.length} ${visible.length === 1 ? "exercise" : "exercises"} available`;

  const submitAiPrompt = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void onGenerateExercise(aiPrompt);
  };

  const saveDraft = async () => {
    if (!draftExercise) {
      return;
    }

    const savedId = await onSaveExercise(draftExercise);
    setAiOpen(false);
    setQuery(draftExercise.name);
    setAiPrompt("");
    selectExercise(savedId);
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
        <button type="button" className="training-library-create" data-testid="library-ai-open" onClick={() => openAi()}><Sparkles size={16} />Create with AI</button>
      </div>

      <input className="training-search" value={query} onChange={(event) => { setQuery(event.target.value); setSelectedId(""); }} placeholder="Search exercise, muscle, equipment" aria-label="Search exercise library" />

      <div className="training-library-layout">
        <details className="training-library-filter-disclosure"><summary>Filters</summary>
        <div className="training-library-filters">
          <label>Category<select aria-label="Filter exercise category" value={category} onChange={(event) => setCategory(event.target.value)}><option value="">All categories</option>{[...new Set(visible.map((item) => item.category))].sort().map((item) => <option key={item}>{item}</option>)}</select></label>
          <label>Muscle<select aria-label="Filter exercise muscle" value={muscle} onChange={(event) => setMuscle(event.target.value)}><option value="">All muscles</option>{Object.entries(muscleLabels).map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select></label>
          <label>Equipment<select aria-label="Filter exercise equipment" value={equipment} onChange={(event) => setEquipment(event.target.value)}><option value="">All equipment</option>{[...new Set(visible.flatMap((item) => item.equipment))].sort().map((item) => <option key={item}>{item}</option>)}</select></label>
          <label>Preference<select aria-label="Filter exercise preference" value={preference} onChange={(event) => setPreference(event.target.value)}><option value="">All preferences</option>{["avoid", "neutral", "like", "love"].map((item) => <option key={item} value={item}>{item}</option>)}</select></label>
        </div>
        </details>
        <details className="training-library-browser" open={filtering ? true : undefined}>
          <summary>
            <div>
              <span className="training-label">Exercise picker</span>
              <strong>{resultSummary}</strong>
            </div>
          </summary>
          <div className="training-library-list">
            {filtered.length > 0 ? (
              filtered.map((exercise) => (
                <button key={exercise.id} type="button" className={exercise.id === selectedId ? "is-active" : ""} onClick={() => selectExercise(exercise.id)}>
                  <strong>{exercise.name}</strong>
                  <span>{exercise.category} · {exercise.suggestedRepRange[0]}-{exercise.suggestedRepRange[1]} {exercise.doseUnit ?? "reps"}{exercise.id.startsWith("custom-") ? " · custom" : ""}</span>
                </button>
              ))
            ) : (
              <p className="training-empty-state">No exercises match that search.</p>
            )}
          </div>
          <button type="button" className="training-library-missing" onClick={() => openAi(query.trim() || undefined)}>
            <Sparkles size={16} aria-hidden="true" />
            <span><strong>{query.trim() && filtered.length === 0 ? `Can't find "${query.trim()}"?` : "Missing an exercise?"}</strong><small>Describe it and AI drafts it for your library.</small></span>
          </button>
        </details>
        {selectionVisible ? <details key={selectedId} ref={detail} className="training-panel training-library-detail" open>
          <summary>
            <div>
              <span className="training-label">Selected exercise</span>
              <strong>{selected.name}</strong>
              <small>{selected.category} · {selected.primaryMuscles.map((muscle) => muscleLabels[muscle]).join(", ")}</small>
            </div>
          </summary>
          <div className="training-library-detail__body">
            <ExercisePreferenceControl exerciseId={selected.id} value={exercisePreferences[selected.id]} onChange={onExercisePreference} />
            {selected.guidance ? <div className="training-exercise-guide">
              <section><h4>Setup</h4><p>{selected.guidance.setup}</p></section>
              <section><h4>How to do it</h4><ol>{selected.guidance.execution.map((cue) => <li key={cue}>{cue}</li>)}</ol></section>
              <section><h4>Breathing</h4><p>{selected.guidance.breathing}</p></section>
              <section><h4>Common mistakes</h4><ul>{selected.guidance.mistakes.map((cue) => <li key={cue}>{cue}</li>)}</ul></section>
              <section><h4>Tips</h4><ul>{selected.guidance.tips.map((cue) => <li key={cue}>{cue}</li>)}</ul></section>
              <section><h4>Cautions</h4><ul>{(selected.warnings.length ? selected.warnings : ["Stop or adjust if this movement causes pain."]).map((cue) => <li key={cue}>{cue}</li>)}</ul></section>
              {selected.guidance.sourceUrl ? <a href={selected.guidance.sourceUrl} target="_blank" rel="noreferrer">Technique reference</a> : null}
            </div> : <p>{selected.techniqueCues.join(" · ")}</p>}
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
        </details> : filtered.length > 0 ? <p className="training-library-selection-hint">Choose an exercise to see its technique and tips.</p> : null}
      </div>
      {aiOpen ? <LibraryAiSheet onClose={() => setAiOpen(false)}>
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
      </LibraryAiSheet> : null}
    </section>
  );
}

/** Full-screen sheet for drafting a library exercise with AI (opened from the Library heading or the list). */
function LibraryAiSheet({ onClose, children }: { onClose: () => void; children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);
  return <dialog ref={dialog} className="training-checkin-dialog training-library-ai-sheet" aria-labelledby="library-ai-title" data-testid="library-ai-panel" onCancel={(event) => { event.preventDefault(); onClose(); }}>
    <div className="training-checkin-dialog__top">
      <button type="button" className="training-round-action" aria-label="Close exercise creator" title="Close" onClick={onClose}><X size={21} /></button>
      <span>New exercise</span>
    </div>
    <h2 id="library-ai-title">Create an exercise with AI</h2>
    {children}
  </dialog>;
}

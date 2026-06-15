"use client";

import { useState, type ComponentType, type ReactNode } from "react";
import { Activity, AlertTriangle, Brain, CheckCircle2, ChevronRight, Dumbbell, Flame, HeartPulse, Save, ShieldAlert, Snowflake, Zap } from "lucide-react";
import { MiniBarChart } from "./TrainingCharts";
import { TrainingHeatmap } from "./TrainingHeatmap";
import { exerciseById, getBlock, trainingBlocks } from "@/features/training/seed";
import { muscleLabels } from "@/features/training/types";
import type {
  AdaptivePlanOption,
  CoachDraftResponse,
  CoachDecision,
  CoachNote,
  CoachProviderConfig,
  MuscleStimulusScore,
  ReadinessCheckIn,
  TrainingBackup,
  TrainingBlockId,
  WorkoutSession,
  WorkoutPlan
} from "@/features/training/types";

interface TrainingCoachDashboardProps {
  data: TrainingBackup;
  plan: WorkoutPlan;
  activeBlockId: TrainingBlockId;
  onBlockChange: (blockId: TrainingBlockId) => void;
  decision: CoachDecision;
  recommendedDraft: WorkoutSession | null;
  providerConfig: CoachProviderConfig;
  aiCoachResponse: CoachDraftResponse | null;
  aiCoachBusy: boolean;
  aiCoachNotice: string | null;
  readinessCheckIn: ReadinessCheckIn;
  coachNote: CoachNote;
  muscleScores: MuscleStimulusScore[];
  weeklyCardio: {
    sessions: number;
    easyMinutes: number;
    moderateMinutes: number;
    hardMinutes: number;
    totalMinutes: number;
    runs: number;
    crosstrainer: number;
  };
  weeklyRecovery: {
    saunaSessions: number;
    coldSessions: number;
    contrastSessions: number;
    warnings: number;
    goodFeelings: number;
  };
  onSaveReadiness: (checkIn: ReadinessCheckIn) => void;
  onSaveCoachNote: (note: CoachNote) => void;
  onAcceptOption: (option: AdaptivePlanOption) => void;
  onRefineWithAi: () => void;
  quickLog: ReactNode;
}

const optionIcons: Record<AdaptivePlanOption["id"], typeof Dumbbell> = {
  planned: Dumbbell,
  easier: Zap,
  addon: Flame,
  recovery: Activity
};

function checkInValue(value: string) {
  return Number(value) as ReadinessCheckIn["sleepQuality"];
}

function formatImpact(impact: number) {
  if (impact === 0) {
    return "0";
  }

  return `${impact > 0 ? "+" : ""}${impact}`;
}

const largerMuscles = new Set(["chest", "upperBackTraps", "lats", "quads", "hamstrings", "glutes", "lowerBack"]);

function coverageTarget(muscle: MuscleStimulusScore["muscle"]) {
  return largerMuscles.has(muscle) ? 8 : 6;
}

function formatSetCount(value: number) {
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}

function coverageChip(muscle: MuscleStimulusScore["muscle"], muscleScores: MuscleStimulusScore[]) {
  const score = muscleScores.find((item) => item.muscle === muscle);
  return `${muscleLabels[muscle]} ${formatSetCount(score?.hardSets ?? 0)}/${coverageTarget(muscle)}`;
}

function cycleLabel(blockId: TrainingBlockId) {
  if (blockId === "cutRecomp") {
    return "Strength Cut/Recomp";
  }

  if (blockId === "strength") {
    return "Strength Intensification";
  }

  if (blockId === "explosive") {
    return "Explosive/Athletic";
  }

  if (blockId === "workCapacity") {
    return "Work Capacity";
  }

  return getBlock(blockId).name;
}

function cycleFitCopy(blockId: TrainingBlockId, sessionType: WorkoutPlan["days"][number]["type"] | undefined, sameDayCount: number) {
  if (sameDayCount > 0) {
    return "You already trained today, so this plan keeps the signal and trims fatigue.";
  }

  if (blockId === "cutRecomp") {
    return "Heavy-enough work to keep strength while the cut/recomp stays recoverable.";
  }

  if (blockId === "strength") {
    return "Main lifts stay first, accessories support them, and cardio stays mostly easy.";
  }

  if (blockId === "explosive") {
    return "Power work stays crisp before strength maintenance or low-fatigue accessories.";
  }

  if (blockId === "workCapacity") {
    return sessionType === "cardio" ? "This is the conditioning slot; keep it honest without wrecking lower-body work." : "Strength stays anchored while conditioning capacity builds around it.";
  }

  return "The plan matches the current block and adjusts for readiness.";
}

function cycleWeekNumber(data: TrainingBackup) {
  const firstWorkout = [...data.workouts].sort((a, b) => a.date.localeCompare(b.date))[0];
  if (!firstWorkout) {
    return 1;
  }

  const days = Math.max(0, Math.floor((Date.now() - new Date(firstWorkout.date).getTime()) / (24 * 60 * 60 * 1000)));
  return Math.min(24, Math.floor(days / 7) + 1);
}

export function TrainingCoachDashboard({
  data,
  plan,
  activeBlockId,
  onBlockChange,
  decision,
  recommendedDraft,
  providerConfig,
  aiCoachResponse,
  aiCoachBusy,
  aiCoachNotice,
  readinessCheckIn,
  coachNote,
  muscleScores,
  weeklyCardio,
  weeklyRecovery,
  onSaveReadiness,
  onSaveCoachNote,
  onAcceptOption,
  onRefineWithAi,
  quickLog
}: TrainingCoachDashboardProps) {
  const [draftCheckIn, setDraftCheckIn] = useState(readinessCheckIn);
  const [noteBody, setNoteBody] = useState(coachNote.body);
  const nextDay = plan.days[1];
  const recommended = decision.options.find((option) => option.id === decision.recommendedOptionId) ?? decision.options[0];
  const draftExercises = recommendedDraft?.exercises
    .map((entry) => ({ entry, exercise: exerciseById.get(entry.exerciseId) }))
    .filter((item): item is { entry: WorkoutSession["exercises"][number]; exercise: NonNullable<ReturnType<typeof exerciseById.get>> } => Boolean(item.exercise)) ?? [];
  const targetMuscles = Array.from(new Set(draftExercises.flatMap(({ exercise }) => exercise.primaryMuscles))).slice(0, 5);
  const protectedMuscles = decision.fatigueMuscles.slice(0, 5);
  const easierOption = decision.options.find((option) => option.id === "easier");
  const aiEnabled = providerConfig.mode !== "rulesOnly";
  const coachEngineTitle = providerConfig.mode === "aiAssistQuality" ? "AI assist: higher quality" : providerConfig.mode === "aiAssistCheap" ? "AI assist: cheap" : "Rules only";
  const coachEngineModel = providerConfig.model ?? (providerConfig.mode === "aiAssistQuality" ? "gpt-5.4-mini" : providerConfig.mode === "aiAssistCheap" ? "gpt-5.4-nano" : "rules");
  const hasSavedCheckIn = data.readiness.some((item) => new Date(item.date).toISOString().slice(0, 10) === new Date().toISOString().slice(0, 10));
  const sameDayWorkouts = data.workouts.filter((workout) => workout.completed && new Date(workout.date).toISOString().slice(0, 10) === new Date().toISOString().slice(0, 10));
  const sameDayCardio = data.cardio.filter((session) => new Date(session.date).toISOString().slice(0, 10) === new Date().toISOString().slice(0, 10));
  const sameDayRecovery = data.recovery.filter((session) => new Date(session.date).toISOString().slice(0, 10) === new Date().toISOString().slice(0, 10));
  const currentCycleLabel = cycleLabel(activeBlockId);
  const currentCycleWeek = cycleWeekNumber(data);
  const deloadHint = decision.readiness.band === "red" || protectedMuscles.length >= 3 || data.workouts.some((workout) => workout.postSession?.pain);
  const addonOption = decision.options.find((option) => option.id === "addon");
  const recoveryOption = decision.options.find((option) => option.id === "recovery");
  const secondaryOptions = decision.options.filter((option) => option.id !== recommended.id);
  const loggedTodayCount = sameDayWorkouts.length + sameDayCardio.length + sameDayRecovery.length;
  const readinessHeading = hasSavedCheckIn
    ? `${decision.readiness.value}/100 · ${decision.readiness.label === "Ready" ? "Ready to train" : `${decision.readiness.label} day`}`
    : "Quick body check";
  const readinessSummary = hasSavedCheckIn
    ? `${readinessCheckIn.sessionSlot ?? "session"} · energy ${readinessCheckIn.energy ?? 3}/5 · ${readinessCheckIn.timeAvailableMin ?? recommended.estimatedDurationMin} min`
    : "Save a check-in or use neutral readiness.";

  const saveCheckIn = () => {
    onSaveReadiness({
      ...draftCheckIn,
      date: new Date().toISOString()
    });
  };

  const saveNote = () => {
    onSaveCoachNote({
      ...coachNote,
      body: noteBody,
      updatedAt: new Date().toISOString()
    });
  };

  return (
    <section className="training-screen training-dashboard training-coach-dashboard" data-testid="adaptive-coach">
      <nav className="training-workflow-strip" aria-label="Training workflow">
        <span className={hasSavedCheckIn ? "is-done" : ""}>1 Check-in</span>
        <span className={recommendedDraft ? "is-done" : ""}>2 Plan</span>
        <span className={loggedTodayCount ? "is-done" : ""}>3 Log</span>
      </nav>

      <details className="training-panel training-checkin-panel training-checkin-panel--primary" open={!hasSavedCheckIn}>
        <summary>
          <div>
            <span className="training-label">1 · How do you feel today?</span>
            <strong>{readinessHeading}</strong>
            <small>{readinessSummary}</small>
          </div>
          {!hasSavedCheckIn ? (
            <button type="button" className="training-ghost-button" onClick={(event) => {
              event.preventDefault();
              saveCheckIn();
            }}>
              Use neutral readiness
            </button>
          ) : null}
        </summary>
        {hasSavedCheckIn ? (
          <div className="training-reason-grid training-reason-grid--compact">
            {decision.readiness.factors.slice(0, 5).map((factor) => (
              <span key={factor.id} className="training-reason-chip" data-tone={factor.tone} title={factor.detail}>
                {factor.label}
                <strong>{formatImpact(factor.impact)}</strong>
              </span>
            ))}
          </div>
        ) : null}
        <div className="training-checkin-grid">
          <ReadinessSlider testId="readiness-sleep" label="Sleep" value={draftCheckIn.sleepQuality} low="Poor" high="Great" onChange={(value) => setDraftCheckIn({ ...draftCheckIn, sleepQuality: value })} />
          <ReadinessSlider testId="readiness-soreness" label="Soreness" value={draftCheckIn.soreness} low="Fresh" high="Very sore" onChange={(value) => setDraftCheckIn({ ...draftCheckIn, soreness: value })} />
          <ReadinessSlider testId="readiness-focus" label="Focus" value={draftCheckIn.motivation} low="Flat" high="Locked in" onChange={(value) => setDraftCheckIn({ ...draftCheckIn, motivation: value })} />
          <ReadinessSlider testId="readiness-stress" label="Stress" value={draftCheckIn.stress} low="Calm" high="High" onChange={(value) => setDraftCheckIn({ ...draftCheckIn, stress: value })} />
          <ReadinessSlider testId="readiness-energy" label="Energy" value={draftCheckIn.energy ?? 3} low="Flat" high="Charged" onChange={(value) => setDraftCheckIn({ ...draftCheckIn, energy: value })} />
          <label className="training-set-field">
            <small>Time</small>
            <input type="number" inputMode="numeric" min="15" max="150" aria-label="Time available in minutes" value={draftCheckIn.timeAvailableMin ?? ""} onChange={(event) => setDraftCheckIn({ ...draftCheckIn, timeAvailableMin: Number(event.target.value) || undefined })} placeholder="Minutes" />
          </label>
          <label className="training-set-field">
            <small>Slot</small>
            <select aria-label="Session slot" value={draftCheckIn.sessionSlot ?? "afternoon"} onChange={(event) => setDraftCheckIn({ ...draftCheckIn, sessionSlot: event.target.value as typeof draftCheckIn.sessionSlot })}>
              <option value="morning">Morning</option>
              <option value="midday">Midday</option>
              <option value="afternoon">Afternoon</option>
              <option value="evening">Evening</option>
            </select>
          </label>
          <label className="training-pain-toggle">
            <input type="checkbox" checked={draftCheckIn.pain} onChange={(event) => setDraftCheckIn({ ...draftCheckIn, pain: event.target.checked })} />
            <span><ShieldAlert size={18} /> Pain flag</span>
          </label>
          <label className="training-checkin-note">
            Optional note
            <textarea value={draftCheckIn.note ?? ""} onChange={(event) => setDraftCheckIn({ ...draftCheckIn, note: event.target.value })} placeholder="Anything the rules should consider today?" />
          </label>
        </div>
        <button type="button" className="training-ghost-button training-checkin-save" data-testid="save-readiness" onClick={saveCheckIn}>
          <Save size={17} />
          Save check-in
        </button>
      </details>

      <section className="training-recommendation-panel training-recommendation-panel--workflow">
        <div className="training-recommendation-main">
          <span className="training-label">2 · Recommended now</span>
          <h2>{decision.primaryTitle}</h2>
          <p>{recommended.summary} · {decision.readiness.value}/100 readiness · stop if pain changes movement.</p>
          <div className="training-meta-row">
            <span><Dumbbell size={16} /> {recommended.sessionType}</span>
            <span><Activity size={16} /> {recommended.estimatedDurationMin} min</span>
            <span><HeartPulse size={16} /> {recommended.intensity}</span>
            <span><Flame size={16} /> fatigue {recommended.fatigueCost ?? 3}/5</span>
          </div>
          <div className="training-ai-inline">
            <div>
              <span>{coachEngineTitle}</span>
              <strong>{coachEngineModel}</strong>
              <small>AI suggests only. You approve.</small>
            </div>
            <button type="button" data-testid="refine-with-ai" className="training-ghost-button" onClick={onRefineWithAi} disabled={!aiEnabled || aiCoachBusy}>
              <Zap size={17} />
              {aiCoachBusy ? "Reviewing..." : "Refine with AI"}
            </button>
          </div>
          {aiCoachNotice ? (
            <div className="training-ai-status" data-tone={aiCoachResponse?.source === "ai" ? "success" : "neutral"}>
              {aiCoachResponse?.source === "ai" ? <CheckCircle2 size={16} /> : <AlertTriangle size={16} />}
              <span>{aiCoachNotice}</span>
            </div>
          ) : null}
          {aiCoachResponse?.source === "ai" ? (
            <div className="training-ai-response">
              <strong>{aiCoachResponse.proposal ? `AI proposal · ${aiCoachResponse.proposal.confidence} confidence` : `Confidence ${Math.round((aiCoachResponse.confidence ?? 0) * 100)}%`}</strong>
              {aiCoachResponse.proposal ? (
                <>
                  <p>{aiCoachResponse.proposal.summary}</p>
                  {aiCoachResponse.proposal.explanation.slice(0, 2).map((item) => <p key={item}>{item}</p>)}
                </>
              ) : (
                (aiCoachResponse.note ? [aiCoachResponse.note] : aiCoachResponse.explanation ?? []).slice(0, 2).map((item) => <p key={item}>{item}</p>)
              )}
              {aiCoachResponse.warnings?.slice(0, 1).map((warning) => <p key={warning} className="is-warning">{warning}</p>)}
              {aiCoachResponse.proposal?.cautions.slice(0, 1).map((caution) => <p key={caution} className="is-warning">{caution}</p>)}
            </div>
          ) : null}
          <div className="training-cycle-fit" data-testid="cycle-fit">
            <span>Current cycle</span>
            <strong>{currentCycleLabel}</strong>
            <p>{cycleFitCopy(activeBlockId, recommended.sessionType, sameDayWorkouts.length)}</p>
          </div>
          {recommendedDraft ? (
            <div className="training-session-preview">
              <strong>Session draft</strong>
              <div>
                {draftExercises.slice(0, 5).map(({ entry, exercise }) => (
                  <span key={entry.id}>
                    {exercise.name} · {entry.plannedSets} x {entry.targetRepRange[0]}-{entry.targetRepRange[1]}
                  </span>
                ))}
              </div>
            </div>
          ) : null}
          <div className="training-recommendation-actions">
            <button type="button" data-testid={`adaptive-option-${recommended.id}`} className="training-primary-button training-primary-button--wide" onClick={() => onAcceptOption(recommended)}>
              Start workout
              <ChevronRight size={18} />
            </button>
            {easierOption ? (
              <button type="button" className="training-ghost-button" onClick={() => onAcceptOption(easierOption)}>
                Easier variant
              </button>
            ) : null}
            {recoveryOption ? (
              <button type="button" className="training-ghost-button" onClick={() => onAcceptOption(recoveryOption)}>
                Cardio/recovery
              </button>
            ) : null}
          </div>
        </div>

        <aside className="training-plan-sidebar">
          <div className="training-adjustment-list">
            <span className="training-label">Why</span>
            {recommended.actions.slice(0, 4).map((action) => (
              <p key={action}>
                <CheckCircle2 size={16} />
                {action}
              </p>
            ))}
            {decision.conflict ? (
              <p className="is-warning">
                <AlertTriangle size={16} />
                {decision.conflict}
              </p>
            ) : null}
          </div>
          <div className="training-option-list">
            <span className="training-label">Other options</span>
            {secondaryOptions.map((option) => {
              const Icon = optionIcons[option.id] ?? Dumbbell;
              return (
                <button key={option.id} type="button" data-testid={`adaptive-option-${option.id}`} className={`training-plan-option training-plan-option--compact ${option.recommended ? "is-recommended" : ""}`} onClick={() => onAcceptOption(option)}>
                  <Icon size={18} />
                  <span>
                    <strong>{option.title}</strong>
                    <small>{option.estimatedDurationMin} min · fatigue {option.fatigueCost ?? 3}/5</small>
                  </span>
                  <ChevronRight size={16} />
                </button>
              );
            })}
          </div>
        </aside>
      </section>

      <section className="training-panel training-today-done" data-testid="completed-today">
        <div className="training-section-heading">
          <div>
            <span className="training-label">3 · Log</span>
            <h2>{loggedTodayCount ? `${loggedTodayCount} session${loggedTodayCount === 1 ? "" : "s"} done today` : "Nothing logged yet"}</h2>
          </div>
          {sameDayWorkouts.length ? <strong>Next: session {loggedTodayCount + 1}</strong> : null}
        </div>
        <div className="training-chip-row">
          {sameDayWorkouts.map((session) => <span key={session.id}>{session.sessionSlot ?? "today"} · {session.sessionType} · {session.durationMin ?? "?"} min</span>)}
          {sameDayCardio.map((session) => <span key={session.id}>{session.sessionSlot ?? "today"} · {session.type} · {session.durationMin} min</span>)}
          {sameDayRecovery.map((session) => <span key={session.id}>{session.sessionSlot ?? "today"} · recovery</span>)}
          {loggedTodayCount === 0 ? <span>First session today</span> : null}
        </div>
        <div className="training-recommendation-actions">
          {addonOption ? (
            <button type="button" className="training-ghost-button" onClick={() => onAcceptOption(addonOption)}>
              Start second session / short add-on
            </button>
          ) : null}
          {recoveryOption ? (
            <button type="button" className="training-ghost-button" onClick={() => onAcceptOption(recoveryOption)}>
              Cardio/recovery only
            </button>
          ) : null}
        </div>
      </section>

      <section className="training-panel training-panel--split training-coverage-panels">
        <div>
          <span className="training-label">Coverage gaps this week</span>
          <h2>{targetMuscles.length ? "Spend time here" : "No clear gaps yet"}</h2>
          <div className="training-chip-row">
            {(targetMuscles.length ? targetMuscles : decision.heatmapTargets).map((muscle) => <span key={muscle}>{coverageChip(muscle, muscleScores)}</span>)}
          </div>
          <p>These muscles have the biggest gap between useful hard sets and this week&apos;s target, so they shape today&apos;s draft.</p>
        </div>
        <div>
          <span className="training-label">Areas to take easy today</span>
          <h2>{protectedMuscles.length ? "Reduce fatigue here" : "No muscles need protection today"}</h2>
          <div className="training-chip-row">
            {protectedMuscles.length ? protectedMuscles.map((muscle) => <span key={muscle} data-tone="warning">{coverageChip(muscle, muscleScores)}</span>) : <span>None today</span>}
          </div>
          <p>If an area is carrying too much fatigue, the coach trims hard sets and aggressive progression there.</p>
        </div>
      </section>

      <section className="training-panel training-panel--split training-coach-explain">
        <div>
          <div className="training-section-heading">
            <div>
              <span className="training-label">Why this?</span>
              <h2>Why this session fits today</h2>
            </div>
            <Brain size={22} />
          </div>
          <div className="training-explanation-list">
            {decision.explanation.map((item) => (
              <p key={item}>
                <CheckCircle2 size={16} />
                {item}
              </p>
            ))}
          </div>
        </div>
        <div className="training-mini-focus">
          <span className="training-label">Heatmap focus</span>
          <div className="training-chip-row">
            {decision.heatmapTargets.map((muscle) => <span key={muscle}>{coverageChip(muscle, muscleScores)}</span>)}
            {decision.fatigueMuscles.map((muscle) => <span key={muscle} data-tone="warning">{coverageChip(muscle, muscleScores)}</span>)}
          </div>
          <TrainingHeatmap scores={muscleScores} compact />
        </div>
      </section>

      <section className="training-panel training-panel--split">
        <div>
          <div className="training-section-heading">
            <div>
              <span className="training-label">Conflicts / warnings</span>
              <h2>{decision.warnings.length ? "Adjust before adding fatigue" : "Nothing major to adjust"}</h2>
            </div>
          </div>
          <div className="training-warning-list">
            {decision.warnings.length ? decision.warnings.map((warning) => (
              <p key={warning}>
                <AlertTriangle size={17} />
                {warning}
              </p>
            )) : (
              <p>
                <CheckCircle2 size={17} />
                Planned work fits current local signals.
              </p>
            )}
          </div>
          <div className="training-next-card">
            <span>Up next</span>
            <strong>{nextDay?.type ?? "Plan tomorrow"}</strong>
            <small>{nextDay?.mainGoal ?? "Build the next plan from your profile."}</small>
          </div>
        </div>

        <div>
          <div className="training-section-heading">
            <div>
              <span className="training-label">Muscle focus this week</span>
              <h2>{data.workouts.filter((session) => session.completed).length} local workout logs</h2>
            </div>
          </div>
          <MiniBarChart scores={muscleScores} />
        </div>
      </section>

      <section className="training-panel training-recovery-guidance">
        <div className="training-section-heading">
          <div>
            <span className="training-label">Recovery guidance</span>
            <h2>Sauna, cold, hydration</h2>
          </div>
        </div>
        <div className="training-recovery-grid">
          <RecoveryItem icon={Flame} title="Sauna" body={decision.recoveryGuidance[0] ?? "Keep heat conservative."} stat={`${weeklyRecovery.saunaSessions} this week`} />
          <RecoveryItem icon={Snowflake} title="Cold" body={decision.recoveryGuidance[1] ?? "Short exposure is enough."} stat={`${weeklyRecovery.coldSessions} this week`} />
          <RecoveryItem icon={HeartPulse} title="Hydrate" body={decision.recoveryGuidance[2] ?? "Hydrate and stop if symptoms show up."} stat={`${weeklyCardio.totalMinutes} cardio min`} />
        </div>
      </section>

      <section className="training-panel training-note-panel">
        <div className="training-section-heading">
          <div>
            <span className="training-label">Coach notes</span>
            <h2>Editable local note</h2>
          </div>
          <button type="button" className="training-ghost-button" onClick={saveNote}>
            <Save size={17} />
            Save note
          </button>
        </div>
        <textarea value={noteBody} onChange={(event) => setNoteBody(event.target.value)} placeholder="Add anything you want the local coach note to remember today." />
      </section>

      <section className="training-panel">
        <div className="training-section-heading">
          <div>
            <span className="training-label">Training block</span>
            <h2>{currentCycleLabel} · week {currentCycleWeek}</h2>
            <p>{deloadHint ? "Deload may be useful if this pattern continues." : cycleFitCopy(activeBlockId, recommended.sessionType, sameDayWorkouts.length)}</p>
          </div>
          <strong>{getBlock(activeBlockId).emphasis.strength}% strength</strong>
        </div>
        <div className="training-cycle-status" data-testid="cycle-status">
          <span>Weekly focus: {plan.days[0]?.mainGoal ?? "Train the useful minimums"}</span>
          <span>Next transition: Strength Cut/Recomp -&gt; Strength Intensification -&gt; Explosive/Athletic + Work Capacity -&gt; Deload/Recovery</span>
          <span>{deloadHint ? "Recovery flag: watch fatigue and pain." : "Recovery flag: no deload needed yet."}</span>
        </div>
        <div className="training-block-picker">
          {trainingBlocks.map((block) => (
            <button key={block.id} type="button" className={block.id === activeBlockId ? "is-active" : ""} onClick={() => onBlockChange(block.id)}>
              <span>{block.name}</span>
              <small>{block.summary}</small>
            </button>
          ))}
        </div>
      </section>

      {quickLog}
    </section>
  );
}

function ReadinessSlider({
  testId,
  label,
  value,
  low,
  high,
  onChange
}: {
  testId: string;
  label: string;
  value: ReadinessCheckIn["sleepQuality"];
  low: string;
  high: string;
  onChange: (value: ReadinessCheckIn["sleepQuality"]) => void;
}) {
  return (
    <label className="training-readiness-slider">
      <span>
        {label}
        <strong>{value}/5</strong>
      </span>
      <input data-testid={testId} type="range" min="1" max="5" value={value} onChange={(event) => onChange(checkInValue(event.target.value))} />
      <small>
        <em>{low}</em>
        <em>{high}</em>
      </small>
    </label>
  );
}

function RecoveryItem({ icon: Icon, title, body, stat }: { icon: ComponentType<{ size?: number }>; title: string; body: string; stat: string }) {
  return (
    <article>
      <Icon size={20} />
      <div>
        <strong>{title}</strong>
        <p>{body}</p>
        <small>{stat}</small>
      </div>
    </article>
  );
}

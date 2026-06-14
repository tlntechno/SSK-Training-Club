"use client";

import { useState, type ComponentType, type CSSProperties, type ReactNode } from "react";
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
  const aiEnabled = providerConfig.mode !== "rulesOnly";
  const coachEngineTitle = providerConfig.mode === "aiAssistQuality" ? "AI assist: higher quality" : providerConfig.mode === "aiAssistCheap" ? "AI assist: cheap" : "Rules only";
  const coachEngineModel = providerConfig.model ?? (providerConfig.mode === "aiAssistQuality" ? "gpt-5.4-mini" : providerConfig.mode === "aiAssistCheap" ? "gpt-5.4-nano" : "rules");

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
      <section className="training-adaptive-hero" data-band={decision.readiness.band}>
        <div className="training-readiness-card">
          <div className="training-readiness-ring" style={{ "--score": decision.readiness.value } as CSSProperties} aria-label={`Readiness ${decision.readiness.value} out of 100`}>
            <strong>{decision.readiness.value}</strong>
            <span>/100</span>
          </div>
          <div>
            <span className="training-label">Readiness</span>
            <h2>{decision.readiness.label === "Ready" ? "You are ready to train." : `${decision.readiness.label} day.`}</h2>
            <p>{decision.primarySummary}</p>
          </div>
        </div>

        <div className="training-reason-grid">
          {decision.readiness.factors.slice(0, 6).map((factor) => (
            <span key={factor.id} className="training-reason-chip" data-tone={factor.tone} title={factor.detail}>
              {factor.label}
              <strong>{formatImpact(factor.impact)}</strong>
            </span>
          ))}
        </div>
      </section>

      <section className="training-recommendation-panel">
        <div className="training-recommendation-main">
          <span className="training-label">Today&apos;s recommendation</span>
          <h2>{decision.primaryTitle}</h2>
          <p>{recommended.summary}</p>
          <div className="training-meta-row">
            <span><Dumbbell size={16} /> {recommended.sessionType}</span>
            <span><Activity size={16} /> {recommended.estimatedDurationMin} min</span>
            <span><HeartPulse size={16} /> {recommended.intensity}</span>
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
          <button type="button" className="training-primary-button training-primary-button--wide" onClick={() => onAcceptOption(recommended)}>
            Accept recommended plan
            <ChevronRight size={18} />
          </button>
        </div>

        <div className="training-adjustment-list">
          <span className="training-label">Plan adjustments</span>
          {recommended.actions.map((action) => (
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
      </section>

      <section className="training-panel training-panel--split training-coverage-panels">
        <div>
          <span className="training-label">Coverage gaps this week</span>
          <h2>{targetMuscles.length ? "Spend time here" : "No target muscles yet"}</h2>
          <div className="training-chip-row">
            {(targetMuscles.length ? targetMuscles : decision.heatmapTargets).map((muscle) => <span key={muscle}>{muscleLabels[muscle]}</span>)}
          </div>
          <p>{recommendedDraft?.notes ?? "Save a check-in or accept a plan to create the first local suggestion."}</p>
        </div>
        <div>
          <span className="training-label">Protected muscles today</span>
          <h2>{protectedMuscles.length ? "Reduce fatigue here" : "No high-fatigue zones"}</h2>
          <div className="training-chip-row">
            {protectedMuscles.length ? protectedMuscles.map((muscle) => <span key={muscle} data-tone="warning">{muscleLabels[muscle]}</span>) : <span>None flagged</span>}
          </div>
          <p>High-fatigue zones can still move, but the coach trims hard sets and aggressive progression there.</p>
        </div>
      </section>

      <div className="training-option-grid">
        {decision.options.map((option) => {
          const Icon = optionIcons[option.id];
          return (
            <button key={option.id} type="button" data-testid={`adaptive-option-${option.id}`} className={`training-plan-option ${option.recommended ? "is-recommended" : ""}`} onClick={() => onAcceptOption(option)}>
              <Icon size={21} />
              <span>
                <strong>{option.title}</strong>
                <small>{option.summary}</small>
              </span>
              <ChevronRight size={17} />
            </button>
          );
        })}
      </div>

      <section className="training-panel training-checkin-panel">
        <div className="training-section-heading">
          <div>
            <span className="training-label">20-second check-in</span>
            <h2>Sleep, soreness, focus, stress, pain</h2>
          </div>
          <button type="button" className="training-ghost-button" data-testid="save-readiness" onClick={saveCheckIn}>
            <Save size={17} />
            Save check-in
          </button>
        </div>
        <div className="training-checkin-grid">
          <ReadinessSlider testId="readiness-sleep" label="Sleep" value={draftCheckIn.sleepQuality} low="Poor" high="Great" onChange={(value) => setDraftCheckIn({ ...draftCheckIn, sleepQuality: value })} />
          <ReadinessSlider testId="readiness-soreness" label="Soreness" value={draftCheckIn.soreness} low="Fresh" high="Very sore" onChange={(value) => setDraftCheckIn({ ...draftCheckIn, soreness: value })} />
          <ReadinessSlider testId="readiness-focus" label="Focus" value={draftCheckIn.motivation} low="Flat" high="Locked in" onChange={(value) => setDraftCheckIn({ ...draftCheckIn, motivation: value })} />
          <ReadinessSlider testId="readiness-stress" label="Stress" value={draftCheckIn.stress} low="Calm" high="High" onChange={(value) => setDraftCheckIn({ ...draftCheckIn, stress: value })} />
          <label className="training-pain-toggle">
            <input type="checkbox" checked={draftCheckIn.pain} onChange={(event) => setDraftCheckIn({ ...draftCheckIn, pain: event.target.checked })} />
            <span><ShieldAlert size={18} /> Pain flag</span>
          </label>
          <label className="training-checkin-note">
            Optional note
            <textarea value={draftCheckIn.note ?? ""} onChange={(event) => setDraftCheckIn({ ...draftCheckIn, note: event.target.value })} placeholder="Anything the rules should consider today?" />
          </label>
        </div>
      </section>

      <section className="training-panel training-panel--split training-coach-explain">
        <div>
          <div className="training-section-heading">
            <div>
              <span className="training-label">Why this?</span>
              <h2>Rules-only coach decision</h2>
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
          <span className="training-label">Heatmap gaps / fatigue</span>
          <div className="training-chip-row">
            {decision.heatmapTargets.map((muscle) => <span key={muscle}>{muscleLabels[muscle]}</span>)}
            {decision.fatigueMuscles.map((muscle) => <span key={muscle} data-tone="warning">{muscleLabels[muscle]}</span>)}
          </div>
          <TrainingHeatmap scores={muscleScores} compact />
        </div>
      </section>

      <section className="training-panel training-panel--split">
        <div>
          <div className="training-section-heading">
            <div>
              <span className="training-label">Conflicts / warnings</span>
              <h2>{decision.warnings.length ? "Adjust before adding fatigue" : "No major conflicts"}</h2>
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

      <section className="training-panel training-ai-panel">
        <Brain size={22} />
        <div className="training-ai-panel__body">
          <span className="training-label">Coach engine</span>
          <div className="training-ai-panel__heading">
            <h2>{coachEngineTitle}</h2>
            <span>{coachEngineModel}</span>
          </div>
          <p>
            {aiEnabled
              ? "The server route can refine the local draft when OPENAI_API_KEY is configured. Rules stay as fallback."
              : "Switch provider mode in Profile when your server-side OpenAI key is configured."}
          </p>
          <div className="training-ai-panel__actions">
            <button type="button" data-testid="refine-with-ai" className="training-ghost-button" onClick={onRefineWithAi} disabled={!aiEnabled || aiCoachBusy}>
              <Zap size={17} />
              {aiCoachBusy ? "Reviewing..." : "Refine with AI"}
            </button>
            {aiEnabled ? <small>{Math.max(1, providerConfig.dailyRequestLimit ?? 3)} daily drafts · {Math.max(1500, providerConfig.timeoutMs ?? 6000)} ms timeout</small> : null}
          </div>
          {aiCoachNotice ? (
            <div className="training-ai-status" data-tone={aiCoachResponse?.source === "ai" ? "success" : "neutral"}>
              {aiCoachResponse?.source === "ai" ? <CheckCircle2 size={16} /> : <AlertTriangle size={16} />}
              <span>{aiCoachNotice}</span>
            </div>
          ) : null}
          {aiCoachResponse?.source === "ai" ? (
            <div className="training-ai-response">
              <strong>Confidence {Math.round((aiCoachResponse.confidence ?? 0) * 100)}%</strong>
              {(aiCoachResponse.note ? [aiCoachResponse.note] : aiCoachResponse.explanation ?? []).slice(0, 3).map((item) => <p key={item}>{item}</p>)}
              {aiCoachResponse.warnings?.slice(0, 2).map((warning) => <p key={warning} className="is-warning">{warning}</p>)}
            </div>
          ) : null}
        </div>
      </section>

      <section className="training-panel">
        <div className="training-section-heading">
          <div>
            <span className="training-label">Training block</span>
            <h2>Switch emphasis without changing the app flow</h2>
          </div>
          <strong>{getBlock(activeBlockId).emphasis.strength}% strength</strong>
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

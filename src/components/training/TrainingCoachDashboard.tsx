"use client";

import { useState, type ComponentType, type ReactNode, type ToggleEvent } from "react";
import { Activity, AlertTriangle, Brain, CheckCircle2, ChevronRight, CircleHelp, Dumbbell, Flame, HeartPulse, Save, ShieldAlert, Snowflake, Zap } from "lucide-react";
import { MiniBarChart } from "./TrainingCharts";
import { TrainingHeatmap } from "./TrainingHeatmap";
import { exerciseById, getBlock } from "@/features/training/seed";
import { getStoredCoachModel } from "@/features/training/coachModels";
import { muscleLabels } from "@/features/training/types";
import type {
  AdaptivePlanOption,
  CoachDraftResponse,
  CoachDecision,
  CoachNote,
  CoachProviderConfig,
  MuscleGroup,
  MuscleSorenessSeverity,
  MuscleStimulusScore,
  ReadinessCheckIn,
  TrainingBackup,
  TrainingBlockId,
  WorkoutSession,
  WorkoutPlan
} from "@/features/training/types";
import type { AiProgressState } from "./trainingUiTypes";

interface TrainingCoachDashboardProps {
  data: TrainingBackup;
  currentDate: Date;
  plan: WorkoutPlan;
  activeBlockId: TrainingBlockId;
  decision: CoachDecision;
  recommendedDraft: WorkoutSession | null;
  providerConfig: CoachProviderConfig;
  aiCoachResponse: CoachDraftResponse | null;
  aiCoachBusy: boolean;
  aiCoachNotice: string | null;
  aiCoachProgress: AiProgressState | null;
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
  onAcceptOption: (option: AdaptivePlanOption, checkIn?: ReadinessCheckIn) => void;
  onAcceptRulesOption: (option: AdaptivePlanOption, checkIn?: ReadinessCheckIn) => void;
  onRefineWithAi: (checkIn?: ReadinessCheckIn) => void;
  onCancelAi: () => void;
  coachChat?: ReactNode;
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

const sorenessGroups: { title: string; muscles: MuscleGroup[] }[] = [
  { title: "Upper", muscles: ["chest", "frontDelts", "sideDelts", "rearDelts", "upperBackTraps", "lats", "biceps", "triceps", "forearmsGrip", "rotatorCuffScapula"] },
  { title: "Lower", muscles: ["quads", "hamstrings", "glutes", "lowerBack", "calves"] },
  { title: "Core", muscles: ["abs", "obliques"] }
];
type SoreAreaState = MuscleSorenessSeverity | "pain" | undefined;
const sorenessCycle: SoreAreaState[] = [undefined, "mild", "sore", "verySore", "pain"];

function nextSoreAreaState(current?: SoreAreaState) {
  const index = sorenessCycle.indexOf(current);
  return sorenessCycle[(index + 1) % sorenessCycle.length];
}

function sorenessSummary(checkIn: ReadinessCheckIn) {
  const sore = checkIn.muscleSoreness ?? [];
  const painAreas = checkIn.painAreas ?? [];
  if (sore.length === 0 && painAreas.length === 0) {
    return "No specific sore areas selected.";
  }

  const painLabels = painAreas.slice(0, 3).map((muscle) => `${muscleLabels[muscle]} pain`);
  const soreLabels = sore.slice(0, 4).map((item) => `${muscleLabels[item.muscle]} ${item.severity}`);
  return [...painLabels, ...soreLabels].slice(0, 4).join(" · ");
}

function formatSetCount(value: number) {
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}

function coverageChip(muscle: MuscleStimulusScore["muscle"], muscleScores: MuscleStimulusScore[]) {
  const score = muscleScores.find((item) => item.muscle === muscle);
  const target = score?.targetMin && score.targetMax ? `${score.targetMin}-${score.targetMax}` : "target";
  return `${muscleLabels[muscle]} ${formatSetCount(score?.qualitySets ?? score?.hardSets ?? 0)}/${target}`;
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

function cycleFitCopy(blockId: TrainingBlockId, sessionType: WorkoutPlan["days"][number]["type"] | undefined) {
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

function projectedWeekCopy(dateIso: string, currentDate: Date) {
  const days = Math.max(0, Math.ceil((new Date(dateIso).getTime() - currentDate.getTime()) / (24 * 60 * 60 * 1000)));
  if (days <= 7) {
    return "within a week";
  }
  return `in about ${Math.ceil(days / 7)} weeks`;
}

function cycleWeekNumber(data: TrainingBackup, currentDate: Date) {
  const firstWorkout = [...data.workouts].sort((a, b) => a.date.localeCompare(b.date))[0];
  if (!firstWorkout) {
    return 1;
  }

  const days = Math.max(0, Math.floor((currentDate.getTime() - new Date(firstWorkout.date).getTime()) / (24 * 60 * 60 * 1000)));
  return Math.min(24, Math.floor(days / 7) + 1);
}

export function TrainingCoachDashboard({
  data,
  currentDate,
  plan,
  activeBlockId,
  decision,
  recommendedDraft,
  providerConfig,
  aiCoachResponse,
  aiCoachBusy,
  aiCoachNotice,
  aiCoachProgress,
  readinessCheckIn,
  coachNote,
  muscleScores,
  weeklyCardio,
  weeklyRecovery,
  onSaveReadiness,
  onSaveCoachNote,
  onAcceptOption,
  onAcceptRulesOption,
  onRefineWithAi,
  onCancelAi,
  coachChat,
  quickLog
}: TrainingCoachDashboardProps) {
  const [draftCheckIn, setDraftCheckIn] = useState(readinessCheckIn);
  const [noteBody, setNoteBody] = useState(coachNote.body);
  const [checkInOpenOverride, setCheckInOpenOverride] = useState<boolean | null>(null);
  const nextDay = plan.days[1];
  const recommended = decision.options.find((option) => option.id === decision.recommendedOptionId) ?? decision.options[0];
  const trainingContext = decision.trainingContext;
  const draftExercises = recommendedDraft?.exercises
    .map((entry) => ({ entry, exercise: exerciseById.get(entry.exerciseId) }))
    .filter((item): item is { entry: WorkoutSession["exercises"][number]; exercise: NonNullable<ReturnType<typeof exerciseById.get>> } => Boolean(item.exercise)) ?? [];
  const targetMuscles = Array.from(new Set(draftExercises.flatMap(({ exercise }) => exercise.primaryMuscles))).slice(0, 5);
  const protectedMuscles = decision.fatigueMuscles.slice(0, 5);
  const easierOption = decision.options.find((option) => option.id === "easier");
  const aiEnabled = providerConfig.mode !== "rulesOnly";
  const coachEngineModel = providerConfig.model ?? getStoredCoachModel(providerConfig.mode);
  const currentDateKey = currentDate.toISOString().slice(0, 10);
  const hasSavedCheckIn = data.readiness.some((item) => new Date(item.date).toISOString().slice(0, 10) === currentDateKey);
  const sameDayWorkouts = data.workouts.filter((workout) => workout.completed && new Date(workout.date).toISOString().slice(0, 10) === currentDateKey);
  const sameDayCardio = data.cardio.filter((session) => new Date(session.date).toISOString().slice(0, 10) === currentDateKey);
  const sameDayRecovery = data.recovery.filter((session) => new Date(session.date).toISOString().slice(0, 10) === currentDateKey);
  const currentCycleLabel = cycleLabel(activeBlockId);
  const currentCycleWeek = cycleWeekNumber(data, currentDate);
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
  const checkInOpen = checkInOpenOverride ?? false;
  const aiPlanReady = aiCoachResponse?.source === "ai" && Boolean(aiCoachResponse.workoutDraft) && aiCoachResponse.requiresUserOverride !== true;
  const aiPlanOverrideRequired = aiCoachResponse?.source === "ai" && Boolean(aiCoachResponse.workoutDraft) && aiCoachResponse.requiresUserOverride === true;
  const aiPlanFallback = aiCoachResponse?.source === "rules" && aiCoachResponse.fallback === true;
  const showPrebuiltFallback = aiPlanReady || aiPlanOverrideRequired;
  const secondaryStartCount = (showPrebuiltFallback ? 1 : 0) + (easierOption ? 1 : 0) + (recoveryOption ? 1 : 0);
  const planSourceLabel = aiPlanOverrideRequired ? "Rejected AI draft preview" : aiPlanReady ? "AI plan preview" : "Prebuilt plan preview";
  const todayLogParts = [
    sameDayWorkouts.length > 0 ? `${sameDayWorkouts.length} strength` : "",
    sameDayCardio.length > 0 ? `${sameDayCardio.length} cardio` : "",
    sameDayRecovery.length > 0 ? `${sameDayRecovery.length} recovery` : ""
  ].filter(Boolean);
  const todayLogSummary = loggedTodayCount > 0
    ? [
      todayLogParts.join(" · "),
      sameDayWorkouts.length > 0 ? `next session ${loggedTodayCount + 1}` : ""
    ].filter(Boolean).join(" · ")
    : "First session today.";
  const planContext = [
    `${decision.readiness.value}/100 readiness`,
    `${readinessCheckIn.timeAvailableMin ?? recommended.estimatedDurationMin} min`,
    trainingContext?.returnRamp.active ? `re-entry ${trainingContext.returnRamp.daysSinceLastCompletedWorkout} days` : "",
    trainingContext?.pain.localizedPain ? "local pain routing" : "",
    trainingContext?.cardio.hardCardioCovered ? "hard cardio covered" : "",
    decision.recentMuscleRecovery?.trainedMuscles72h.length ? `trained recently ${decision.recentMuscleRecovery.trainedMuscles72h.slice(0, 3).map((muscle) => muscleLabels[muscle]).join(", ")}` : "",
    targetMuscles.length > 0 ? `focus ${targetMuscles.map((muscle) => muscleLabels[muscle]).join(", ")}` : currentCycleLabel,
    protectedMuscles.length > 0 ? `protect ${protectedMuscles.map((muscle) => muscleLabels[muscle]).join(", ")}` : "no protected muscles"
  ].filter(Boolean);
  const recoverySummary = [
    `${decision.readiness.label} day`,
    `${weeklyCardio.totalMinutes} cardio min`,
    `${weeklyRecovery.saunaSessions} sauna`
  ].join(" · ");
  const cycleProgress = trainingContext?.cycle;
  const cycleSummary = cycleProgress
    ? `${currentCycleLabel} ${cycleProgress.completedSessions}/${cycleProgress.targetSessions} · ${cycleLabel(cycleProgress.nextBlockId)} ${projectedWeekCopy(cycleProgress.projectedCompletionDate, currentDate)}`
    : `${currentCycleLabel} · week ${currentCycleWeek}`;
  const recommendationDuration = recommendedDraft?.estimatedDurationMin ?? recommendedDraft?.durationMin ?? recommended.estimatedDurationMin;

  const toggleMuscleSoreness = (muscle: MuscleGroup) => {
    setDraftCheckIn((current) => {
      const existing = current.muscleSoreness?.find((item) => item.muscle === muscle);
      const isPainArea = current.painAreas?.includes(muscle);
      const next = nextSoreAreaState(isPainArea ? "pain" : existing?.severity);
      const remaining = (current.muscleSoreness ?? []).filter((item) => item.muscle !== muscle);
      const remainingPainAreas = (current.painAreas ?? []).filter((item) => item !== muscle);
      return {
        ...current,
        muscleSoreness: next && next !== "pain" ? [...remaining, { muscle, severity: next }] : remaining,
        painAreas: next === "pain" ? [...remainingPainAreas, muscle] : remainingPainAreas
      };
    });
  };

  const handleSoreAreasToggle = (event: ToggleEvent<HTMLDetailsElement>) => {
    if (!event.currentTarget.open || typeof window === "undefined") {
      return;
    }

    const target = event.currentTarget;
    window.requestAnimationFrame(() => {
      target.scrollIntoView({ block: "center" });
    });
  };

  const saveCheckIn = () => {
    setCheckInOpenOverride(false);
    onSaveReadiness({
      ...draftCheckIn,
      date: currentDate.toISOString()
    });
  };

  const checkInForAction = () => {
    const checkIn = { ...draftCheckIn, date: currentDate.toISOString() };
    if (JSON.stringify({ ...draftCheckIn, date: undefined }) !== JSON.stringify({ ...readinessCheckIn, date: undefined })) {
      onSaveReadiness(checkIn);
    }
    return checkIn;
  };

  const saveNote = () => {
    onSaveCoachNote({
      ...coachNote,
      body: noteBody,
      updatedAt: currentDate.toISOString()
    });
  };

  return (
    <section className="training-screen training-dashboard training-coach-dashboard" data-testid="adaptive-coach">
      <nav className="training-workflow-strip" aria-label="Training workflow">
        <span className={hasSavedCheckIn ? "is-done" : ""}>1 Check-in</span>
        <span className={recommendedDraft ? "is-done" : ""}>2 Plan</span>
        <span className={loggedTodayCount ? "is-done" : ""}>3 Log</span>
      </nav>

      <details className="training-panel training-checkin-panel training-checkin-panel--primary" data-checkin-state={hasSavedCheckIn ? "saved" : "empty"} open={checkInOpen} onToggle={(event) => setCheckInOpenOverride(event.currentTarget.open)}>
        <summary>
          <div>
            <span className="training-label">1 · How do you feel today?</span>
            <strong>{readinessHeading}</strong>
            <small>{readinessSummary}</small>
          </div>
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
        {!hasSavedCheckIn ? (
          <div className="training-checkin-quick-actions">
            <button type="button" className="training-ghost-button" onClick={saveCheckIn}>
              Use neutral readiness
            </button>
          </div>
        ) : null}
        <div className="training-checkin-steps" aria-label="Check-in steps">
          <details className="training-checkin-step">
            <summary>
              <div>
                <span className="training-label">Step 1</span>
                <strong>Body signals</strong>
                <small>Sleep {draftCheckIn.sleepQuality}/5 · sore {draftCheckIn.soreness}/5 · energy {draftCheckIn.energy ?? 3}/5</small>
              </div>
            </summary>
            <div className="training-checkin-grid">
              <ReadinessSlider testId="readiness-sleep" label="Sleep" value={draftCheckIn.sleepQuality} low="Poor" high="Great" onChange={(value) => setDraftCheckIn((current) => ({ ...current, sleepQuality: value }))} />
              <ReadinessSlider testId="readiness-soreness" label="Soreness" value={draftCheckIn.soreness} low="Fresh" high="Very sore" onChange={(value) => setDraftCheckIn((current) => ({ ...current, soreness: value }))} />
              <ReadinessSlider testId="readiness-focus" label="Focus" value={draftCheckIn.motivation} low="Flat" high="Locked in" onChange={(value) => setDraftCheckIn((current) => ({ ...current, motivation: value }))} />
              <ReadinessSlider testId="readiness-stress" label="Stress" value={draftCheckIn.stress} low="Calm" high="High" onChange={(value) => setDraftCheckIn((current) => ({ ...current, stress: value }))} />
              <ReadinessSlider testId="readiness-energy" label="Energy" value={draftCheckIn.energy ?? 3} low="Flat" high="Charged" onChange={(value) => setDraftCheckIn((current) => ({ ...current, energy: value }))} />
            </div>
          </details>
          <details className="training-checkin-step">
            <summary>
              <div>
                <span className="training-label">Step 2</span>
                <strong>Session setup</strong>
                <small>{draftCheckIn.timeAvailableMin ?? recommended.estimatedDurationMin} min · {draftCheckIn.sessionSlot ?? "afternoon"} · {draftCheckIn.pain ? "pain flagged" : "no pain"}</small>
              </div>
            </summary>
            <div className="training-checkin-grid training-checkin-grid--session">
              <label className="training-set-field">
                <small>Preferred workout duration</small>
                <input type="number" inputMode="numeric" min="15" max="180" aria-label="Preferred workout duration in minutes" value={draftCheckIn.timeAvailableMin ?? ""} onChange={(event) => setDraftCheckIn((current) => ({ ...current, timeAvailableMin: Number(event.target.value) || undefined }))} placeholder="Minutes, e.g. 90" />
              </label>
              <label className="training-set-field">
                <small>Slot</small>
                <select aria-label="Session slot" value={draftCheckIn.sessionSlot ?? "afternoon"} onChange={(event) => setDraftCheckIn((current) => ({ ...current, sessionSlot: event.target.value as typeof draftCheckIn.sessionSlot }))}>
                  <option value="morning">Morning</option>
                  <option value="midday">Midday</option>
                  <option value="afternoon">Afternoon</option>
                  <option value="evening">Evening</option>
                </select>
              </label>
              <label className="training-pain-toggle">
                <input type="checkbox" aria-label="Pain flag" checked={draftCheckIn.pain} onChange={(event) => setDraftCheckIn((current) => ({ ...current, pain: event.target.checked }))} />
                <span><ShieldAlert size={18} /> Pain flag</span>
              </label>
              <label className="training-checkin-note">
                Optional note
                <textarea aria-label="Optional check-in note" value={draftCheckIn.note ?? ""} onChange={(event) => setDraftCheckIn((current) => ({ ...current, note: event.target.value }))} placeholder="Anything the rules should consider today?" />
              </label>
            </div>
          </details>
          <details className="training-checkin-step training-sore-areas" onToggle={handleSoreAreasToggle}>
            <summary>
              <div>
                <span className="training-label">Step 3</span>
                <strong>Sore areas</strong>
                <small>{sorenessSummary(draftCheckIn)}</small>
              </div>
            </summary>
            <div className="training-sore-area-groups">
              {sorenessGroups.map((group) => (
                <div key={group.title} className="training-sore-area-group">
                  <strong>{group.title}</strong>
                  <div>
                    {group.muscles.map((muscle) => {
                      const severity = draftCheckIn.muscleSoreness?.find((item) => item.muscle === muscle)?.severity;
                      const painArea = draftCheckIn.painAreas?.includes(muscle);
                      return (
                        <button key={muscle} type="button" className="training-sore-chip" data-severity={painArea ? "pain" : severity ?? "none"} onClick={() => toggleMuscleSoreness(muscle)}>
                          {muscleLabels[muscle]}
                          {painArea ? <span>Pain</span> : severity ? <span>{severity}</span> : null}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </details>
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
          <p>{recommended.summary}</p>
          <div className="training-meta-row">
            <span><Dumbbell size={16} /> {recommended.sessionType}</span>
            <span><Activity size={16} /> Preferred {draftCheckIn.timeAvailableMin ?? recommended.estimatedDurationMin} · estimated {recommendationDuration} min</span>
            <span><HeartPulse size={16} /> {recommended.intensity}</span>
            <span><Flame size={16} /> fatigue {recommended.fatigueCost ?? 3}/5</span>
          </div>
          <div className="training-recommendation-actions">
            <button type="button" data-testid={`adaptive-option-${recommended.id}`} className="training-primary-button training-primary-button--wide" onClick={() => onAcceptOption(recommended, checkInForAction())}>
              {aiPlanOverrideRequired ? "Use AI plan anyway" : aiPlanReady ? "Start AI plan" : "Start prebuilt plan"}
              <ChevronRight size={18} />
            </button>
          </div>
          <details className="training-inner-disclosure">
            <summary>
              <span>Plan support</span>
              <small>{secondaryStartCount} start option{secondaryStartCount === 1 ? "" : "s"} · {aiEnabled ? `${coachEngineModel} planner` : "prebuilt planner"}</small>
            </summary>
            <div className="training-inner-disclosure__body">
              <div className="training-ai-inline training-ai-inline--planner">
                <div>
                  <span>{aiEnabled ? "Tailored AI planner" : "Prebuilt planner"}</span>
                  <strong>{aiEnabled ? coachEngineModel : "Offline plan"}</strong>
                  <small>Uses your check-in, recent logs, weekly gaps, and current exercise library. You approve before logging.</small>
                </div>
                <button type="button" data-testid="generate-ai-plan" className="training-ghost-button" onClick={() => onRefineWithAi(checkInForAction())} disabled={!aiEnabled || aiCoachBusy}>
                  <Zap size={17} />
                  {aiCoachBusy ? "Generating..." : aiPlanReady ? "Regenerate AI plan" : "Generate AI plan"}
                </button>
              </div>
              {aiCoachBusy && aiCoachProgress ? (
                <div className="training-ai-progress" role="status">
                  <div><span>{aiCoachProgress.stage === "queued" ? "Queued" : aiCoachProgress.stage === "generating" ? "Generating" : "Validating"}</span><small>{aiCoachProgress.elapsedSec}s</small></div>
                  <progress aria-label="AI plan generation in progress" />
                  <button type="button" className="training-ghost-button" onClick={onCancelAi}>Cancel</button>
                </div>
              ) : null}
              {secondaryStartCount > 0 ? (
                <details className="training-start-options">
                  <summary>
                    <span>Other starts</span>
                    <small>{secondaryStartCount} option{secondaryStartCount === 1 ? "" : "s"}</small>
                  </summary>
                  <div className="training-start-options__body">
                    {showPrebuiltFallback ? (
                      <button type="button" data-testid="use-prebuilt-plan" className="training-ghost-button" onClick={() => onAcceptRulesOption(recommended, checkInForAction())}>
                        Use prebuilt plan
                      </button>
                    ) : null}
                    {easierOption ? (
                      <button type="button" className="training-ghost-button" onClick={() => onAcceptOption(easierOption, checkInForAction())}>
                        Easier variant
                      </button>
                    ) : null}
                    {recoveryOption ? (
                      <button type="button" className="training-ghost-button" onClick={() => onAcceptOption(recoveryOption, checkInForAction())}>
                        Cardio/recovery
                      </button>
                    ) : null}
                  </div>
                </details>
              ) : null}
              <div className="training-plan-context" aria-label="Plan inputs">
                {planContext.slice(0, 5).map((item) => <span key={item}>{item}</span>)}
              </div>
              {aiCoachNotice ? (
                <div className="training-ai-status" data-tone={aiPlanReady ? "success" : aiPlanOverrideRequired ? "warning" : aiPlanFallback ? "info" : "neutral"}>
                  {aiPlanReady ? <CheckCircle2 size={16} /> : aiPlanOverrideRequired ? <AlertTriangle size={16} /> : <Brain size={16} />}
                  <span>{aiCoachNotice}</span>
                </div>
              ) : null}
              {aiCoachResponse?.source === "ai" || aiPlanFallback ? (
                <div className="training-ai-response" data-override={aiPlanOverrideRequired ? "true" : "false"} data-fallback={aiPlanFallback ? "true" : "false"}>
                  <strong>
                    {aiPlanOverrideRequired
                      ? `AI draft rejected · manual override · ${aiCoachResponse.proposal?.confidence ?? "medium"} confidence`
                      : aiPlanFallback
                        ? "AI draft not applied · prebuilt plan active"
                        : aiCoachResponse.proposal
                          ? `AI plan · ${aiCoachResponse.proposal.confidence} confidence`
                          : `Confidence ${Math.round((aiCoachResponse.confidence ?? 0) * 100)}%`}
                  </strong>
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
              {recommendedDraft ? (
                <div className="training-session-preview">
                  <strong>{planSourceLabel}</strong>
                  <div>
                    {draftExercises.slice(0, 5).map(({ entry, exercise }) => (
                      <span key={entry.id}>
                        {exercise.name} · {entry.plannedSets} x {entry.targetRepRange[0]}-{entry.targetRepRange[1]}
                      </span>
                    ))}
                  </div>
                </div>
              ) : null}
              <details className="training-plan-sidebar training-plan-sidebar--details">
                <summary>
                  <span>Why and alternatives</span>
                  <small>{secondaryOptions.length} other option{secondaryOptions.length === 1 ? "" : "s"}</small>
                </summary>
                <div className="training-plan-sidebar__body">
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
                        <button key={option.id} type="button" data-testid={`adaptive-option-${option.id}`} className={`training-plan-option training-plan-option--compact ${option.recommended ? "is-recommended" : ""}`} onClick={() => onAcceptOption(option, checkInForAction())}>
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
                </div>
              </details>
            </div>
          </details>
        </div>
      </section>

      {coachChat}

      <DashboardTodayLog
        key={loggedTodayCount > 0 ? "today-log-active" : "today-log-empty"}
        loggedTodayCount={loggedTodayCount}
        todayLogSummary={todayLogSummary}
        sameDayWorkouts={sameDayWorkouts}
        sameDayCardio={sameDayCardio}
        sameDayRecovery={sameDayRecovery}
        addonOption={addonOption}
        recoveryOption={recoveryOption}
        onAcceptOption={onAcceptOption}
      />

      <DashboardDisclosure eyebrow="This week" title="Week and cycle" summary={cycleSummary}>
        {cycleProgress ? (
          <div className="training-cycle-timeline" data-testid="cycle-status">
            <div className="training-cycle-timeline__heading" data-testid="cycle-fit">
              <div>
                <span className="training-label">Current block</span>
                <strong>{currentCycleLabel} · {cycleProgress.completedSessions}/{cycleProgress.targetSessions} sessions</strong>
                <p>{cycleFitCopy(activeBlockId, recommended.sessionType)}</p>
              </div>
              <details className="training-info-popover">
                <summary aria-label="How cycle dates are calculated" title="How cycle dates are calculated"><CircleHelp size={18} /></summary>
                <p>Dates use completed sessions from the last 28 days, with your weekly availability as the fallback. Pain, fatigue, or falling performance can delay the next block or insert a deload.</p>
              </details>
            </div>
            <div className="training-cycle-timeline__progress" aria-label={`${cycleProgress.completedSessions} of ${cycleProgress.targetSessions} sessions complete`}>
              <i style={{ width: `${Math.min(100, (cycleProgress.completedSessions / cycleProgress.targetSessions) * 100)}%` }} />
            </div>
            <div className="training-cycle-milestones">
              <article className="is-current">
                <span>Now</span>
                <strong>{currentCycleLabel}</strong>
                <small>{cycleProgress.sessionsRemaining} sessions left</small>
              </article>
              {cycleProgress.projectedMilestones.map((milestone, index) => (
                <article key={`${milestone.blockId}-${milestone.projectedStartDate}`}>
                  <span>{index === 0 ? projectedWeekCopy(milestone.projectedStartDate, currentDate) : "Then"}</span>
                  <strong>{cycleLabel(milestone.blockId)}</strong>
                  <small>{milestone.targetSessions} sessions</small>
                </article>
              ))}
            </div>
          </div>
        ) : null}
        <div className="training-disclosure-grid training-disclosure-grid--split training-coverage-panels">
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
        </div>
        <div className="training-disclosure-grid training-disclosure-grid--split">
          <div className="training-mini-focus">
            <span className="training-label">Heatmap focus</span>
            <div className="training-chip-row">
              {decision.heatmapTargets.map((muscle) => <span key={muscle}>{coverageChip(muscle, muscleScores)}</span>)}
              {decision.fatigueMuscles.map((muscle) => <span key={muscle} data-tone="warning">{coverageChip(muscle, muscleScores)}</span>)}
            </div>
            <TrainingHeatmap scores={muscleScores} compact />
          </div>
          <div>
            <span className="training-label">Muscle focus this week</span>
            <h2>{data.workouts.filter((session) => session.completed).length} local workout logs</h2>
            <MiniBarChart scores={muscleScores} />
          </div>
        </div>
      </DashboardDisclosure>

      <DashboardDisclosure eyebrow="Coach details" title="Why, warnings, recovery" summary={recoverySummary}>
        <div className="training-disclosure-grid training-disclosure-grid--split">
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
        </div>
        <div className="training-recovery-grid">
          <RecoveryItem icon={Flame} title="Sauna" body={decision.recoveryGuidance[0] ?? "Keep heat conservative."} stat={`${weeklyRecovery.saunaSessions} this week`} />
          <RecoveryItem icon={Snowflake} title="Cold" body={decision.recoveryGuidance[1] ?? "Short exposure is enough."} stat={`${weeklyRecovery.coldSessions} this week`} />
          <RecoveryItem icon={HeartPulse} title="Hydrate" body={decision.recoveryGuidance[2] ?? "Hydrate and stop if symptoms show up."} stat={`${weeklyCardio.totalMinutes} cardio min`} />
        </div>
        <details className="training-inner-disclosure training-note-disclosure">
          <summary><span>Coach note</span><small>Optional local memory</small></summary>
          <div className="training-note-panel">
            <div className="training-section-heading">
              <div>
                <span className="training-label">Coach note</span>
                <h2>What should carry forward?</h2>
              </div>
              <button type="button" className="training-ghost-button" onClick={saveNote}>
                <Save size={17} />
                Save note
              </button>
            </div>
            <textarea
              value={noteBody}
              onChange={(event) => setNoteBody(event.target.value)}
              placeholder="Anything the coach should remember."
              aria-label="Editable local coach note"
            />
          </div>
        </details>
      </DashboardDisclosure>

      {quickLog}
    </section>
  );
}

function DashboardTodayLog({
  loggedTodayCount,
  todayLogSummary,
  sameDayWorkouts,
  sameDayCardio,
  sameDayRecovery,
  addonOption,
  recoveryOption,
  onAcceptOption
}: {
  loggedTodayCount: number;
  todayLogSummary: string;
  sameDayWorkouts: TrainingBackup["workouts"];
  sameDayCardio: TrainingBackup["cardio"];
  sameDayRecovery: TrainingBackup["recovery"];
  addonOption?: AdaptivePlanOption;
  recoveryOption?: AdaptivePlanOption;
  onAcceptOption: (option: AdaptivePlanOption) => void;
}) {
  const [open, setOpen] = useState(false);

  return (
    <details className="training-panel training-disclosure-panel training-today-done" data-testid="completed-today" open={open} onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary>
        <div>
          <span className="training-label">Today so far</span>
          <h2>{loggedTodayCount ? `${loggedTodayCount} session${loggedTodayCount === 1 ? "" : "s"} done today` : "Nothing logged yet"}</h2>
          <p>{todayLogSummary}</p>
        </div>
      </summary>
      <div className="training-disclosure-panel__body">
        <div className="training-chip-row">
          {sameDayWorkouts.map((session) => <span key={session.id}>{session.sessionSlot ?? "today"} · {session.sessionType} · {session.durationMin ?? "?"} min</span>)}
          {sameDayCardio.map((session) => <span key={session.id}>{session.sessionSlot ?? "today"} · {session.type} · {session.durationMin} min</span>)}
          {sameDayRecovery.map((session) => <span key={session.id}>{session.sessionSlot ?? "today"} · recovery</span>)}
          {loggedTodayCount === 0 ? <span>First session today</span> : null}
        </div>
        {addonOption || recoveryOption ? (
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
        ) : null}
      </div>
    </details>
  );
}

function DashboardDisclosure({
  eyebrow,
  title,
  summary,
  children
}: {
  eyebrow: string;
  title: string;
  summary: string;
  children: ReactNode;
}) {
  return (
    <details className="training-panel training-disclosure-panel">
      <summary>
        <div>
          <span className="training-label">{eyebrow}</span>
          <h2>{title}</h2>
          <p>{summary}</p>
        </div>
      </summary>
      <div className="training-disclosure-panel__body">
        {children}
      </div>
    </details>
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
      <input data-testid={testId} type="range" min="1" max="5" aria-label={`${label} readiness score`} value={value} onChange={(event) => onChange(checkInValue(event.target.value))} />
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

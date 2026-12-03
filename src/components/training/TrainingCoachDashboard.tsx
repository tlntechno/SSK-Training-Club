"use client";

import { entryExercise } from "@/features/training/exerciseGrips";
import { reportAiReaction } from "./aiReactions";

import { SavedWorkoutsRow } from "./SavedWorkoutsRow";
import "./today-polish.css";
import type { CustomWorkoutDraft } from "@/features/training/customWorkout";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import Image from "next/image";
import { WorkoutCheckIn, illnessLabels } from "./WorkoutCheckIn";
import { readCheckInDraft } from "./checkInDraft";
import { Activity, AlertTriangle, ArrowLeft, ArrowUpRight, CheckCircle2, ChevronRight, ClipboardCheck, Dumbbell, Flame, Hammer, HeartPulse, Play, Save, Sparkles, Zap } from "lucide-react";
import { AiWorkoutStudio } from "./AiWorkoutStudio";
import { CoachHeadsUp } from "./CoachHeadsUp";
import { AiWorkoutPreparation } from "./AiWorkoutPreparation";
import "./today-hero.css";
import { buildAiThinkingLines } from "./aiThinking";
import { useEffortLanguage } from "./effortLanguage";
import { formatAmrapResult } from "@/features/training/customWorkout";
import { exerciseById } from "@/features/training/seed";
import { formatCardioType, muscleLabels } from "@/features/training/types";
import { formatCardioMeasurements } from "@/features/training/cardio";
import { isReadinessCheckInFresh, localDateKey } from "@/features/training/readinessFreshness";
import type {
  AdaptivePlanOption,
  CoachDraftResponse,
  CoachDecision,
  CoachNote,
  CoachProviderConfig,
  ReadinessCheckIn,
  TrainingBackup,
  WorkoutSession,
  WorkoutPlan
} from "@/features/training/types";
import type { AiProgressState } from "./trainingUiTypes";
import { getEffortIntentOption } from "@/features/training/effortIntent";
import { amrapHistory, pickAmrap } from "@/features/training/amrapPlan";
import type { SessionTypePreview } from "./SessionTypePicker";

const RATING_WORDS = ["", "Breezy", "Comfy", "Just right", "Tough", "Brutal"];

/** What the check-in's session cards show (2026-12-03), from today's rules: no AI call, nothing saved. */
function buildSessionTypePreview({ data, decision, recommended, prebuiltDraft, readiness }: {
  data: TrainingBackup;
  decision: CoachDecision;
  recommended: CoachDecision["options"][number];
  prebuiltDraft: WorkoutSession | null;
  readiness: ReadinessCheckIn;
}): SessionTypePreview {
  const lifts = prebuiltDraft && prebuiltDraft.sessionType !== "cardio" && !prebuiltDraft.format
    ? prebuiltDraft.exercises.map((entry) => exerciseById.get(entry.exerciseId)).filter((exercise) => exercise && exercise.category !== "cardio").slice(0, 3).map((exercise) => exercise!.name)
    : [];
  const protectedNames = decision.fatigueMuscles.slice(0, 3).map((muscle) => muscleLabels[muscle].toLowerCase());
  const last = amrapHistory(data.workouts)[0];
  const lastFormat = last?.workout.format?.kind === "amrap" ? last.workout.format : undefined;
  const suggestion = pickAmrap({ workouts: data.workouts, mode: readiness.sessionDetails?.amrapMode, minutes: readiness.sessionDetails?.amrapMinutes, protectedMuscles: decision.fatigueMuscles, painAreas: readiness.painAreas, illness: Boolean(readiness.illnessLevel && readiness.illnessLevel >= 1) });
  const cardioTypes = (["running", "crosstrainer", "walking", "cycling"] as const).filter((type) => data.profile.cardioPreferences.includes(type));
  return {
    coachLean: `Today: ${recommended.title.replace(/^Do planned /, "")} · ~${recommended.estimatedDurationMin} min`,
    liftSummary: lifts.length ? `${lifts.join(", ")}${protectedNames.length ? `. Easy on ${protectedNames.join(", ")} (trained recently).` : "."}` : protectedNames.length ? `Routed around ${protectedNames.join(", ")} (trained recently).` : undefined,
    amrap: {
      last: last && lastFormat ? `${(last.workout.title ?? "AMRAP").replace(/ · part \d+$/, "")} · ${lastFormat.durationMin} min${typeof last.rounds === "number" ? ` · ${last.rounds} rounds` : ""}${last.difficulty ? `, rated ${RATING_WORDS[last.difficulty]}` : ""}` : undefined,
      lastMinutes: lastFormat?.durationMin,
      suggestion: suggestion?.title,
      reason: suggestion?.reason
    },
    cardioTypes: cardioTypes.length ? [...cardioTypes] : ["running", "crosstrainer", "walking"],
    intervalsBlocked: decision.options.find((option) => option.id === "planned")?.avoidToday?.includes("Hard cardio") ? "Hard cardio is already covered this week, so keep it easy today." : undefined
  };
}

interface TrainingCoachDashboardProps {
  data: TrainingBackup;
  currentDate: Date;
  plan: WorkoutPlan;
  decision: CoachDecision;
  recommendedDraft: WorkoutSession | null;
  prebuiltDraft: WorkoutSession | null;
  alternativeDrafts: Partial<Record<AdaptivePlanOption["id"], WorkoutSession>>;
  providerConfig: CoachProviderConfig;
  aiCoachResponse: CoachDraftResponse | null;
  aiCoachBusy: boolean;
  aiCoachNotice: string | null;
  aiCoachProgress: AiProgressState | null;
  readinessCheckIn: ReadinessCheckIn;
  coachNote: CoachNote;
  planOpen: boolean;
  /** Open the check-in right away (asked for from the Workout picker). */
  openCheckIn?: boolean;
  /** The model "Best quality" uses; undefined when the plan only has the quick one. */
  /** Which choice is shown as picked before the user picks: the one matching the model in Settings. */
  onCheckInClosed?: () => void;
  onPlanOpen: (open: boolean) => void;
  activeWorkoutTitle?: string;
  onContinueWorkout: () => void;
  onSaveReadiness: (checkIn: ReadinessCheckIn) => void;
  onSaveCoachNote: (note: CoachNote) => void;
  onAcceptOption: (option: AdaptivePlanOption, checkIn?: ReadinessCheckIn) => void;
  onAcceptRulesOption: (option: AdaptivePlanOption, checkIn?: ReadinessCheckIn) => void;
  onRefineWithAi: (checkIn?: ReadinessCheckIn, instructions?: string) => void;
  onCancelAi: () => void;
  onConfigureAi: () => void;
  /** Open the workout builder (sets & reps or AMRAP). */
  onBuildWorkout?: () => void;
  /** Start a workout saved in the builder. */
  onStartSavedWorkout?: (draft: CustomWorkoutDraft) => void;
  coachChat?: ReactNode;
  momentumPanel: ReactNode;
  quickLog: ReactNode;
  /** "Coach is learning you" until the coach is calibrated, and the finish-setup prompt. */
  learningPanel?: ReactNode;
}

const optionIcons: Record<AdaptivePlanOption["id"], typeof Dumbbell> = {
  planned: Dumbbell,
  easier: Zap,
  addon: Flame,
  recovery: Activity
};

export function TrainingCoachDashboard({
  data,
  currentDate,
  decision,
  recommendedDraft,
  prebuiltDraft,
  alternativeDrafts,
  providerConfig,
  aiCoachResponse,
  aiCoachBusy,
  aiCoachNotice,
  aiCoachProgress,
  readinessCheckIn,
  coachNote,
  planOpen,
  openCheckIn = false,
  onCheckInClosed,
  onPlanOpen,
  activeWorkoutTitle,
  onContinueWorkout,
  onSaveReadiness,
  onSaveCoachNote,
  onAcceptOption,
  onAcceptRulesOption,
  onRefineWithAi,
  onCancelAi,
  onConfigureAi,
  onBuildWorkout,
  onStartSavedWorkout,
  coachChat,
  momentumPanel,
  quickLog,
  learningPanel
}: TrainingCoachDashboardProps) {
  // An unsaved check-in draft from today (for example after a reload) reopens the dialog until it is saved or closed.
  // The hero photo runs up behind the header: pull it up by exactly the space above the dashboard (header, time
  // row and safe area differ by screen), so the picture always starts at the top edge.
  // A callback ref: the hero is only rendered in some states, so measuring starts whenever it appears.
  const heroCleanup = useRef<(() => void) | null>(null);
  const heroRef = useCallback((hero: HTMLElement | null) => {
    heroCleanup.current?.();
    heroCleanup.current = null;
    if (!hero) return;
    const update = () => {
      const dashboard = hero.parentElement;
      if (!dashboard) return;
      const next = `${Math.max(0, Math.round(dashboard.getBoundingClientRect().top + window.scrollY))}px`;
      if (hero.style.getPropertyValue("--hero-pull") !== next) hero.style.setProperty("--hero-pull", next);
    };
    update();
    const observer = typeof ResizeObserver === "undefined" ? undefined : new ResizeObserver(update);
    observer?.observe(document.body);
    window.addEventListener("resize", update);
    heroCleanup.current = () => { observer?.disconnect(); window.removeEventListener("resize", update); };
  }, []);
  const [checkInOpen, setCheckInOpen] = useState(() => openCheckIn || Boolean(readCheckInDraft(localDateKey(currentDate))));
  const [noteBody, setNoteBody] = useState(coachNote.body);
  const effortLanguage = useEffortLanguage();
  // AI preparation lives here (the plan studio remounts when a plan arrives): working while busy, then a short
  // "done" moment for a usable plan, then the plan card is revealed.
  // A plan that can be started as is gets the "done" moment and the full-screen review; review-only or
  // override drafts, fallbacks and cancels just close.
  const aiPlanReady = aiCoachResponse?.source === "ai" && Boolean(aiCoachResponse.workoutDraft) && !aiCoachResponse.previewOnly && aiCoachResponse.requiresUserOverride !== true;
  const [prepPhase, setPrepPhase] = useState<"idle" | "working" | "done" | "review">(aiCoachBusy ? "working" : "idle");
  const [prepRun, setPrepRun] = useState(0);
  const [seenBusy, setSeenBusy] = useState(aiCoachBusy);
  const [revealTick, setRevealTick] = useState(0);
  const [studioChoice, setStudioChoice] = useState({ tick: 0, index: 0 });
  if (seenBusy !== aiCoachBusy) {
    setSeenBusy(aiCoachBusy);
    if (aiCoachBusy) setPrepRun((value) => value + 1);
    setPrepPhase(aiCoachBusy ? "working" : aiPlanReady ? "done" : "idle");
  }
  useEffect(() => {
    if (prepPhase !== "done") return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const timer = window.setTimeout(() => setPrepPhase("review"), reduced ? 500 : 1500);
    return () => window.clearTimeout(timer);
  }, [prepPhase]);
  const closeReview = () => { setPrepPhase("idle"); setRevealTick((value) => value + 1); };
  const recommended = decision.options.find((option) => option.id === decision.recommendedOptionId) ?? decision.options[0];
  const trainingContext = decision.trainingContext;
  const draftExercises = recommendedDraft?.exercises
    .map((entry) => ({ entry, exercise: exerciseById.get(entry.exerciseId) }))
    .filter((item): item is { entry: WorkoutSession["exercises"][number]; exercise: NonNullable<ReturnType<typeof exerciseById.get>> } => Boolean(item.exercise)) ?? [];
  const targetMuscles = Array.from(new Set(draftExercises.flatMap(({ entry, exercise }) => entryExercise(entry, exercise).primaryMuscles))).slice(0, 5);
  const protectedMuscles = decision.fatigueMuscles.slice(0, 5);
  const aiEnabled = providerConfig.mode !== "rulesOnly";
  const sessionPreview = buildSessionTypePreview({ data, decision, recommended, prebuiltDraft, readiness: readinessCheckIn });
  const currentDateKey = localDateKey(currentDate);
  const hasFreshCheckIn = isReadinessCheckInFresh({ readiness: data.readiness, workouts: data.workouts, now: currentDate });
  const sameDayWorkouts = data.workouts.filter((workout) => workout.completed && !workout.continuesWorkoutId && localDateKey(workout.completedAt ?? workout.date) === currentDateKey);
  const sameDayCardio = data.cardio.filter((session) => localDateKey(session.date) === currentDateKey);
  const sameDayRecovery = data.recovery.filter((session) => localDateKey(session.date) === currentDateKey);
  const secondaryOptions = decision.options.filter((option) => option.id !== recommended.id);
  const loggedTodayCount = sameDayWorkouts.length + sameDayCardio.length + sameDayRecovery.length;
  const readinessHeading = hasFreshCheckIn
    ? `${decision.readiness.value}/100 · ${decision.readiness.label === "Ready" ? "Ready to train" : `${decision.readiness.label} day`}`
    : "Start check-in";
  const readinessSummary = hasFreshCheckIn
    ? `${readinessCheckIn.sessionSlot ?? "session"} · energy ${readinessCheckIn.energy ?? 3}/5 · ${readinessCheckIn.timeAvailableMin ?? recommended.estimatedDurationMin} min${readinessCheckIn.effortIntent ? ` · ${getEffortIntentOption(readinessCheckIn.effortIntent).label.toLowerCase()} intensity` : ""}${readinessCheckIn.illnessLevel ? ` · ${illnessLabels[readinessCheckIn.illnessLevel]}` : ""}`
    : "Update how you feel before choosing today’s plan.";
  const aiPlanOverrideRequired = aiCoachResponse?.source === "ai" && Boolean(aiCoachResponse.workoutDraft) && aiCoachResponse.requiresUserOverride === true;
  const aiPlanFallback = aiCoachResponse?.source === "rules" && aiCoachResponse.fallback === true;
  const showPrebuiltFallback = aiPlanReady || aiPlanOverrideRequired;
  const secondaryStartCount = (showPrebuiltFallback ? 1 : 0) + secondaryOptions.length;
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
    targetMuscles.length > 0 ? `focus ${targetMuscles.map((muscle) => muscleLabels[muscle]).join(", ")}` : "current cycle",
    protectedMuscles.length > 0 ? `protect ${protectedMuscles.map((muscle) => muscleLabels[muscle]).join(", ")}` : "no protected muscles"
  ].filter(Boolean);

  const saveCheckIn = (checkIn: ReadinessCheckIn, generate: boolean) => {
    const saved = { ...checkIn, date: currentDate.toISOString() };
    setCheckInOpen(false);
    onCheckInClosed?.();
    onPlanOpen(true);
    onSaveReadiness(saved);
    if (generate) onRefineWithAi(saved);
  };

  const checkInForAction = () => readinessCheckIn;
  const recentWorkouts = data.workouts.filter((workout) => workout.completed && !workout.continuesWorkoutId && currentDate.getTime() - new Date(workout.completedAt ?? workout.date).getTime() < 7 * 86400000);
  const showPlan = planOpen && hasFreshCheckIn;
  const saveNote = () => {
    onSaveCoachNote({
      ...coachNote,
      body: noteBody,
      updatedAt: currentDate.toISOString()
    });
  };

  return (
    <section className="training-screen training-dashboard training-coach-dashboard" data-testid="adaptive-coach">
      {!showPlan ? (
        // Today: one full-bleed section with the gym behind it. One primary action, clear secondary actions.
        <section ref={heroRef} className="training-today-hero" aria-label="Today's training">
          <Image src="/images/hero-gym.png" alt="" fill sizes="100vw" priority className="training-today-hero__bg" />
          <div className="training-today-hero__content">
            <span className="training-label">{currentDate.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" })}</span>
            <h1>{activeWorkoutTitle ? <>Pick up where<br />you left off.</> : sameDayWorkouts.length ? <>You showed up.<br /><span>Go again?</span></> : <>Your training.<br /><span>Your pace.</span></>}</h1>
            <p>{activeWorkoutTitle ?? (hasFreshCheckIn ? "Your plan is ready. Review it or start right away." : "Check in. Get a plan built around how you feel today.")}</p>
            <div className="training-today-hero__stats">
              <span><strong>{recentWorkouts.length}</strong>sessions this week</span>
              <span><strong>{readinessCheckIn.timeAvailableMin ?? 60}</strong>min for you</span>
              {hasFreshCheckIn ? <span><strong>{decision.readiness.value}</strong>readiness</span> : null}
            </div>
            <button type="button" className="training-start-workout" data-testid="start-workout-journey" onClick={(event) => { event.currentTarget.focus(); if (activeWorkoutTitle) onContinueWorkout(); else setCheckInOpen(true); }}>
              <Play size={20} fill="currentColor" /><span>{activeWorkoutTitle ? "Continue workout" : sameDayWorkouts.length ? "Plan another session" : "Start workout"}</span><ArrowUpRight size={22} />
            </button>
            <div className="training-today-hero__secondary">
              {hasFreshCheckIn ? <button type="button" onClick={() => onPlanOpen(true)}><Sparkles size={17} />Review today&apos;s plan</button> : null}
              <button type="button" onClick={() => setCheckInOpen(true)}><ClipboardCheck size={17} />{hasFreshCheckIn ? "Update check-in" : "Check in"}</button>
            </div>
            {onBuildWorkout ? <button type="button" className="training-today-hero__build" data-testid="build-workout" onClick={onBuildWorkout}><Hammer size={16} />Build your own workout<span aria-hidden="true">→</span></button> : null}
          </div>
        </section>
      ) : (
        <header className="training-plan-heading">
          <button type="button" className="training-round-action" aria-label="Back to Today" title="Back to Today" onClick={() => onPlanOpen(false)}><ArrowLeft size={21} /></button>
          <div><span className="training-label">Made for today</span><h1>Your next session.</h1></div>
        </header>
      )}

      {hasFreshCheckIn && showPlan ? <button type="button" className="training-checkin-summary" data-testid="edit-check-in" onClick={() => setCheckInOpen(true)}>
        <span className="training-checkin-summary__score">{decision.readiness.value}<small>/100</small></span>
        <span><strong>{readinessHeading}</strong><small>{readinessSummary}</small></span><ChevronRight size={19} />
      </button> : null}
      {prepPhase !== "idle" ? <AiWorkoutPreparation
        key={prepRun}
        phase={prepPhase}
        progress={aiCoachProgress}
        thinking={buildAiThinkingLines({ checkIn: readinessCheckIn, decision, workouts: data.workouts, effortLanguage, now: currentDate })}
        review={aiPlanReady && aiCoachResponse?.workoutDraft ? {
          workout: aiCoachResponse.workoutDraft,
          summary: aiCoachResponse.proposal?.summary,
          repairs: aiCoachResponse.repairs,
          effortIntent: readinessCheckIn.effortIntent,
          onStart: () => { setPrepPhase("idle"); onAcceptOption(recommended, readinessCheckIn); },
          onPickPrebuilt: () => { setPrepPhase("idle"); setStudioChoice((current) => ({ tick: current.tick + 1, index: 1 })); },
          onRegenerate: () => onRefineWithAi(readinessCheckIn),
          onAdjust: (effortIntent, instructions) => {
            const saved = { ...readinessCheckIn, effortIntent, date: currentDate.toISOString() };
            onSaveReadiness(saved);
            onRefineWithAi(saved, instructions);
          },
          onClose: closeReview,
          onBuild: onBuildWorkout ? () => { setPrepPhase("idle"); onBuildWorkout(); } : undefined
        } : undefined}
        onCancel={onCancelAi}
      /> : null}
      {checkInOpen ? <WorkoutCheckIn initial={readinessCheckIn} dayKey={currentDateKey} aiEnabled={aiEnabled} sessionPreview={sessionPreview} onClose={() => { setCheckInOpen(false); onCheckInClosed?.(); }} onSave={saveCheckIn} /> : null}

      <section className="training-recommendation-panel training-recommendation-panel--workflow" data-plan-state={hasFreshCheckIn ? "ready" : "waiting"} hidden={!showPlan}>
        <div className="training-recommendation-main">
          {!hasFreshCheckIn ? <><span className="training-label">Today’s plan</span><h2>Check in to build today’s plan</h2></> : null}
          {!hasFreshCheckIn ? <p>Your recent training is ready. Add today’s body signals before starting or generating a plan.</p> : null}
          {showPlan ? (
            <>
              {decision.headsUp ? <CoachHeadsUp headsUp={decision.headsUp} onAnswer={(headsUp) => onSaveReadiness({ ...readinessCheckIn, headsUp, date: currentDate.toISOString() })} /> : null}
              {decision.warnings[0] && !decision.headsUp ? (
                <div className="training-ai-status" data-tone="warning">
                  <AlertTriangle size={16} />
                  <span>{decision.warnings[0]}</span>
                </div>
              ) : null}
              <AiWorkoutStudio
                key={`${aiCoachResponse?.workoutDraft ? `${aiCoachResponse.workoutDraft.id}-${aiCoachResponse.previewOnly ? "blocked" : aiCoachResponse.requiresUserOverride ? "review" : "ready"}` : aiCoachResponse?.rejectedWorkoutPreview ? `preview-${aiCoachResponse.rejectedWorkoutPreview.title}` : "prebuilt"}-${studioChoice.tick}`}
                initialChoice={studioChoice.index}
                response={aiCoachResponse} busy={aiCoachBusy} notice={aiCoachNotice}
                enabled={aiEnabled} recommended={recommended} prebuilt={prebuiltDraft} alternatives={secondaryOptions} alternativeDrafts={alternativeDrafts}
                effortIntent={readinessCheckIn.effortIntent}
                reveal={revealTick}
                onGenerate={() => onRefineWithAi(checkInForAction())}
                onAdjust={(effortIntent, instructions) => {
                  const saved = { ...readinessCheckIn, effortIntent, date: currentDate.toISOString() };
                  onSaveReadiness(saved);
                  onRefineWithAi(saved, instructions);
                }}
                onConfigureAi={onConfigureAi}
                onChoose={(option, source) => { reportAiReaction("plan", source === "ai" ? "ai" : "rules", source === "ai" ? "choseAi" : "choseLocal"); return source === "ai" ? onAcceptOption(option, checkInForAction()) : onAcceptRulesOption(option, checkInForAction()); }}
              />
              {onStartSavedWorkout ? <SavedWorkoutsRow onStart={onStartSavedWorkout} onBuild={onBuildWorkout} /> : null}
            </>
          ) : null}
          {/* What to avoid today is never tucked away. */}
          {showPlan && decision.warnings.length ? <div className="training-plan-warnings training-warning-list" role="note" aria-label="Today's warnings">
            {decision.warnings.map((warning) => <p key={warning}><AlertTriangle size={17} />{warning}</p>)}
          </div> : null}
          {showPlan ? <details className="training-inner-disclosure">
            <summary>
              <span>Why this plan</span>
              <small>Reasons, other options and your coach note</small>
            </summary>
            <div className="training-inner-disclosure__body">
              <div className="training-plan-context" aria-label="Plan inputs">
                {planContext.slice(0, 5).map((item) => <span key={item}>{item}</span>)}
              </div>
              {aiCoachResponse?.source === "ai" || aiPlanFallback ? (
                <div className="training-ai-response" data-override={aiPlanOverrideRequired ? "true" : "false"} data-fallback={aiPlanFallback ? "true" : "false"}>
                  <strong>
                    {aiCoachResponse.previewOnly ? "AI draft · review only" : aiPlanOverrideRequired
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
              <div className="training-plan-sidebar__body">
                  <div className="training-adjustment-list">
                    <span className="training-label">Why</span>
                    {decision.explanation.slice(0, 3).map((item) => <p key={item}><CheckCircle2 size={16} />{item}</p>)}
                    {recommended.actions.slice(0, 3).map((action) => (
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
                  {secondaryStartCount > 0 ? (
                    <details className="training-start-options">
                      <summary>
                        <span>Other starts</span>
                        <small>{secondaryStartCount} option{secondaryStartCount === 1 ? "" : "s"}</small>
                      </summary>
                      <div className="training-start-options__body training-option-list">
                        {showPrebuiltFallback ? (
                          <button type="button" data-testid="use-prebuilt-plan" className="training-plan-option training-plan-option--compact" onClick={() => onAcceptRulesOption(recommended, checkInForAction())}>
                            <Dumbbell size={18} />
                            <span><strong>Use prebuilt plan</strong><small>Original coach recommendation</small></span>
                            <ChevronRight size={16} />
                          </button>
                        ) : null}
                        {secondaryOptions.map((option) => {
                          const Icon = optionIcons[option.id] ?? Dumbbell;
                          return (
                            <button key={option.id} type="button" data-testid={`adaptive-option-${option.id}`} className={`training-plan-option training-plan-option--compact ${option.recommended ? "is-recommended" : ""}`} onClick={() => onAcceptRulesOption(option, checkInForAction())}>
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
                    </details>
                  ) : null}
                </div>
              <details className="training-inner-disclosure training-note-disclosure">
                <summary><span>Coach note</span><small>Optional local memory</small></summary>
                <div className="training-note-panel">
                  <textarea value={noteBody} onChange={(event) => setNoteBody(event.target.value)} placeholder="Anything the coach should remember." aria-label="Editable local coach note" />
                  <button type="button" className="training-ghost-button" onClick={saveNote}><Save size={17} />Save note</button>
                </div>
              </details>
            </div>
          </details> : null}
        </div>
      </section>

      <DashboardTodayLog
        key={loggedTodayCount > 0 ? "today-log-active" : "today-log-empty"}
        loggedTodayCount={loggedTodayCount}
        todayLogSummary={todayLogSummary}
        sameDayCardio={sameDayCardio}
        sameDayRecovery={sameDayRecovery}
        receipt={sameDayWorkouts.length > 0 ? <div className="training-completion-receipt" tabIndex={-1} role="group" aria-label="Workout completed" data-testid="workout-completion-receipt">
          <CheckCircle2 size={22} /><div>{sameDayWorkouts.map((session) => <p key={session.id}><strong>{session.title || session.sessionType.replace(/([a-z])([A-Z])/g, "$1 $2")}</strong><small>{session.format?.result ? `${formatAmrapResult(session.format)} · ` : session.durationMin ? `${session.durationMin} min · ` : ""}Workout and post-session check saved</small></p>)}</div>
        </div> : null}
      />
      {learningPanel}
      <div className="training-home-support">
      {momentumPanel}
      {coachChat}
      {quickLog}
      </div>
    </section>
  );
}

function DashboardTodayLog({
  loggedTodayCount,
  todayLogSummary,
  sameDayCardio,
  sameDayRecovery,
  receipt
}: {
  loggedTodayCount: number;
  todayLogSummary: string;
  sameDayCardio: TrainingBackup["cardio"];
  sameDayRecovery: TrainingBackup["recovery"];
  /** The just-finished workout(s), shown under the heading without opening the panel. */
  receipt?: ReactNode;
}) {
  if (loggedTodayCount === 0) {
    return null;
  }

  // Plain card: what is done today, workouts first (the receipt), then cardio and sauna/cold logs.
  return (
    <section className="training-panel training-today-done" data-testid="completed-today" aria-label="Done today">
      <h2>{loggedTodayCount} session{loggedTodayCount === 1 ? "" : "s"} done today</h2>
      <p>{todayLogSummary}</p>
      {receipt}
      {sameDayCardio.length || sameDayRecovery.length ? <ul className="training-today-done__extra">
        {sameDayCardio.map((session) => <li key={session.id}><HeartPulse size={16} aria-hidden="true" /><span><strong>{formatCardioType(session.type)}</strong><small>{formatCardioMeasurements(session)}</small></span></li>)}
        {sameDayRecovery.map((session) => <li key={session.id}><Flame size={16} aria-hidden="true" /><span><strong>{session.sauna && session.cold ? "Sauna and cold" : session.sauna ? "Sauna" : session.cold ? "Cold exposure" : "Recovery"}</strong><small>recovery logged</small></span></li>)}
      </ul> : null}
    </section>
  );
}

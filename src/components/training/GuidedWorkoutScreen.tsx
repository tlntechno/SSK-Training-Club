"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode, type TouchEvent as ReactTouchEvent } from "react";
import { formatEffortTarget, reserveFromRating, useEffortLanguage } from "./effortLanguage";
import { AlertTriangle, ArrowLeft, Check, Feather, Sparkles, CornerDownRight, Flame, LoaderCircle, ChevronDown, ChevronUp, Gauge, ThumbsDown, ThumbsUp, Brain, CheckCircle2, CircleHelp, Ellipsis, Eye, EyeOff, Plus, RotateCcw, ShieldAlert, Shuffle, Trash2, Unlink } from "lucide-react";
import { buildPlannedWorkoutTiming, buildSetTargetSnapshot, dropSetLoad, buildWorkoutWarmupPlan, estimateWorkoutDuration, getEntryRestRecommendation, logsPerSide, resolveEntryLoadMode, supportsAssistanceLogging, supportsPerHandLogging } from "@/features/training/planner";
import { countsTowardPlannedWork, getPlannedWorkSetCount } from "@/features/training/setSemantics";
import { coachGripOf, describeGrip, entryExercise, entryGrip, gripPicker } from "@/features/training/exerciseGrips";
import { GripControl } from "./GripPicker";
import { exerciseById } from "@/features/training/seed";
import { SessionBriefingCard } from "./SessionBriefingCard";
import { muscleLabels } from "@/features/training/types";
import type { CoachDraftResponse, Exercise, ExerciseEntry, ExercisePreviewResponse, NextSetCoachResponse, SetEntry, SetType, WorkoutSession } from "@/features/training/types";
import { CoachChatPanel } from "./CoachChatPanel";
import { ExercisePreviewPanel } from "./ExercisePreviewPanel";
import { PersonalExerciseEditor } from "./PersonalExerciseEditor";
import type { PersonalExerciseDefinition } from "@/features/training/types";
import { RestIsland } from "./RestIsland";
import { RatingDial } from "./RatingDial";
import { FocusBadge } from "./FocusBadge";
import { EffortFlame } from "./EffortFlame";
import { aimRating, RATING_LABELS, type SetRating } from "@/features/training/aimRating";
import { ratingOutcome, type RatingOutcome } from "@/features/training/ratingOutcome";
import { DecimalInput } from "./DecimalInput";
import { judgeSuggestionOutcome, recordSuggestionVote, type SuggestionVerdict } from "./suggestionCalibration";
import { reportAiReaction } from "./aiReactions";
import { WorkoutAiReviewPanel } from "./WorkoutAiReviewPanel";
import { WorkoutDockPrimary, WorkoutNextActions } from "./WorkoutNextActions";
import { WorkoutClock } from "./WorkoutClock";
import { NextSetSuggestionPanel } from "./NextSetSuggestionPanel";
import { WorkoutWarmupPlanCard } from "./WorkoutWarmupPlanCard";
import type { ActiveRestTimer, AiProgressState, CoachChatMessage, ExercisePickerTab, ExercisePreviewState, NextSetSuggestionState, WorkoutFlowState } from "./trainingUiTypes";
import { clearWorkoutFlow, defaultWorkoutFlow, readWorkoutFlow, writeWorkoutFlow } from "./workoutFlowStorage";
import { createAutoNextSetScheduler, FLOAT_RATING_SEND_MS, prunePendingFeedback, withPendingFeedback, type AutoNextSetLiveContext } from "./autoNextSet";
import { attachKeyboardInset, computeKeyboardInset } from "./keyboardInset";
import { attachRestFloatPlacement, computeRevealScroll } from "./restFloatPlacement";
import { autoDraftKey, resolveOpenSetId, resolveSetLoadBasis, shouldAutoDraftFirstSet } from "./workoutDraftFlow";
import { canSuggestNextSetForEntry, formatCardioSummary, formatSetParts, getEntryLabel, lighterOnPurpose, getEntryLoggedCount, getNextSupersetLeg, getNextWorkoutGroup, getPreferredGroupEntry, getSupersetEntries, getVisibleEntries, getWorkoutGroupProgress, groupWorkoutEntries, newId, selectNumericInput, type WorkoutEntryGroup } from "./workoutUiUtils";
import "./setFeedback.css";
import "./workout-polish.css";
import { validLoggedSet } from "@/features/training/workoutIntegrity";
import { buildSetPrescriptionSnapshot } from "@/features/training/loadPrescription";
import { CardioFields, CardioLogForm } from "./CardioFields";
import { ExerciseFirstRating } from "./ExerciseFirstRating";
import { STARTING_LOAD_NOTE } from "@/features/training/startingLoad";
import { ExercisePreferenceControl } from "./ExercisePreferenceControl";
import { formatCardioTarget, formatExerciseDose, inferCardioType, formatRepRange } from "@/features/training/cardio";
import type { CardioSession, ExercisePreference } from "@/features/training/types";

type SetFeedback = NonNullable<SetEntry["feedback"]>;

// Hints explain each step in plain words (user design feedback 2026-11-17). What's on target depends on the set's aim
// (2026-12-03): Brutal is the aim on a to-failure set, Comfy on prehab; the aimed chip is marked with a ring.
const difficultyOptions = [
  { value: 1, label: "Breezy", hint: "plenty left in the tank" },
  { value: 2, label: "Comfy", hint: "working, still comfortable" },
  { value: 3, label: "Just right", hint: "2-3 reps left" },
  { value: 4, label: "Tough", hint: "1-2 reps left" },
  { value: 5, label: "Brutal", hint: "nothing left" }
] as const;

/** The rating a saved set aimed for, from its own target (or the exercise's). */
function setAim(entry: ExerciseEntry, set: SetEntry) {
  return aimRating(set.suggestedRir ?? entry.targetRir, entry.trainingFocus);
}

function FeedbackChoices<T extends string>({ label, context, value, options, onChange }: {
  label: string;
  context: string;
  value: T | undefined;
  options: readonly { value: T; label: string }[];
  onChange: (value: T | undefined) => void;
}) {
  return (
    <div className="training-set-feedback__choice">
      <span>{label}</span>
      <div className="training-set-feedback__segments" role="group" aria-label={`${context} ${label.toLowerCase()}`}>
        {options.map((option) => (
          <button key={option.value} type="button" aria-label={`${context} ${label.toLowerCase()}: ${option.label}`} aria-pressed={value === option.value} onClick={() => onChange(value === option.value ? undefined : option.value)}>
            {option.label}
          </button>
        ))}
      </div>
    </div>
  );
}

function SetFeedbackFields({ feedback, context, aim, focus, onChange }: {
  feedback: SetFeedback | undefined;
  context: string;
  aim?: SetRating;
  focus?: string;
  onChange: (feedback: SetFeedback | undefined) => void;
}) {
  return (
    <div className="training-set-feedback" role="group" aria-label={`${context} feedback`}>
      <div className="training-set-feedback__heading">
        <span>How hard was it? <small>Optional</small>{aim ? <small className="training-aim-legend" data-aim-focus={focus ?? "other"}><i aria-hidden="true" />we aimed for {RATING_LABELS[aim]}</small> : null}</span>
        {feedback ? <button type="button" className="training-set-feedback__clear" title="Clear feedback" aria-label={`${context} clear feedback`} onClick={() => onChange(undefined)}><RotateCcw size={15} /></button> : null}
      </div>
      <div className="training-set-feedback__segments training-set-feedback__rating" role="group" aria-label={`${context} difficulty`} data-aim-focus={focus ?? "other"}>
        {difficultyOptions.map(({ value, label, hint }) => (
          <button key={value} type="button" data-aim={aim === value ? "true" : undefined} title={`${label}: ${hint}`} aria-label={`${context} difficulty ${value}: ${label}, ${hint}${aim === value ? ", what we aimed for" : ""}`} aria-pressed={feedback?.difficulty === value} onClick={() => onChange(feedback?.difficulty === value ? undefined : { ...feedback, difficulty: value })}>
            <strong>{value}</strong><small>{label}</small>
          </button>
        ))}
      </div>
      {feedback ? (
        <details className="training-set-feedback__details">
          <summary aria-label={`${context} additional feedback details`}><Ellipsis size={16} aria-hidden="true" /> Additional details</summary>
          <div className="training-set-feedback__extras">
            <FeedbackChoices label="Rep quality" context={context} value={feedback.repQuality} options={[{ value: "smooth", label: "Smooth" }, { value: "mixed", label: "Mixed" }, { value: "grindy", label: "Grindy" }]} onChange={(repQuality) => onChange({ ...feedback, repQuality })} />
            <FeedbackChoices label="Capacity" context={context} value={feedback.capacity} options={[{ value: "more", label: "More" }, { value: "same", label: "Same" }, { value: "less", label: "Less" }]} onChange={(capacity) => onChange({ ...feedback, capacity })} />
            <label className="training-set-feedback__choice">
              <span>Preferred focus</span>
              <select aria-label={`${context} preferred focus`} value={feedback.preferredFocus ?? ""} onChange={(event) => onChange({ ...feedback, preferredFocus: (event.target.value || undefined) as SetFeedback["preferredFocus"] })}>
                <option value="">No preference</option>
                <option value="strength">Strength</option>
                <option value="hypertrophy">Hypertrophy</option>
                <option value="prehab">Prehab</option>
                <option value="recovery">Recovery</option>
                {feedback.preferredFocus === "explosive" || feedback.preferredFocus === "endurance" ? <option value={feedback.preferredFocus}>{feedback.preferredFocus === "explosive" ? "Explosive" : "Endurance"}</option> : null}
              </select>
            </label>
          </div>
        </details>
      ) : null}
    </div>
  );
}

function SavedSetFeedback({ setId, context, onExpanded, children }: { setId: string; context: string; onExpanded: (id: string, expanded: boolean) => void; children: ReactNode }) {
  useEffect(() => () => onExpanded(setId, false), [setId, onExpanded]);
  return <details className="training-set-feedback__details training-saved-set-feedback" onToggle={(event) => onExpanded(setId, event.currentTarget.open)}>
    <summary aria-label={`${context} more feedback`}><Ellipsis size={16} aria-hidden="true" /> More feedback</summary>
    {children}
  </details>;
}

type GuidedWorkoutScreenProps = {
  personalExerciseDefinitions?: PersonalExerciseDefinition[];
  onSavePersonalExercise: (id: string, definition: PersonalExerciseDefinition | null) => Promise<void>;
  workout: WorkoutSession;
  exercisePreferences?: Record<string, ExercisePreference>;
  onExercisePreference: (id: string, value: ExercisePreference) => void;
  /** Exercises logged in earlier workouts: moving on from one that isn't here asks how the user liked it. */
  knownExerciseIds?: ReadonlySet<string>;
  onLogCardio: (session: CardioSession) => void;
  activeRestTimer: ActiveRestTimer | null;
  activeRestRemainingSec: number;
  restAlertStatus: string;
  /** The bell in the expanded rest timer turns rest alerts on or off (Grok round 1, 2026-11-19). */
  restAlertsEnabled?: boolean;
  onToggleRestAlerts?: () => void;
  nextSetSuggestions: Record<string, NextSetSuggestionState>;
  workoutAiResponse: CoachDraftResponse | null;
  workoutAiBusy: boolean;
  workoutAiNotice: string | null;
  workoutAiProgress: AiProgressState | null;
  workoutAiCanApply: boolean;
  coachChatMessages: CoachChatMessage[];
  coachChatBusy: boolean;
  coachChatNotice: string | null;
  coachChatProgress: AiProgressState | null;
  onAddSet: (entryId: string, type?: SetType, initial?: Partial<SetEntry>) => string | undefined;
  /** Switch the grip of an exercise that has grips (2026-11-24). */
  onChangeGrip?: (entryId: string, grip: string) => void;
  onDuplicateSet: (entryId: string) => string | undefined;
  onUpdateSet: (entryId: string, setId: string, patch: Partial<SetEntry>, options?: { keepSuggestion?: boolean }) => void;
  onDeleteSet: (entryId: string, setId: string) => void;
  onSetLoadMode: (entryId: string, mode: NonNullable<ExerciseEntry["loadMode"]>) => void;
  onStartRest: (entry: ExerciseEntry, set: SetEntry, setNumber: number) => void;
  /** "rating": automatic after a settled rating; "manual": the Suggest next set button. */
  /** "rating": after a settled rating; "skip": the user skipped rating that set; "manual": Suggest next set. */
  onSuggestNextSet: (entry: ExerciseEntry, trigger?: "rating" | "skip" | "manual") => void;
  onClearNextSet: (entryId: string) => void;
  onApplyNextSet: (entryId: string, suggestion: NextSetCoachResponse) => string | undefined;
  /** Drop the current next-set suggestion for an exercise without applying it. */
  onDismissNextSet?: (entryId: string) => void;
  onPauseRest: () => void;
  onSkipRest: () => void;
  onAddRestTime: (seconds: number) => void;
  onCompleteRest: () => void;
  onSplitSuperset: (entryId: string) => void;
  onOpenReplaceExercise: (entry: ExerciseEntry, sourceExercise: Exercise, initialTab?: ExercisePickerTab) => void;
  onOpenAddExercise: (afterEntryId?: string, sourceExerciseId?: string) => void;
  /** Back to Today without ending the workout; it stays saved and resumes from "Continue workout". */
  onLeaveWorkout?: () => void;
  onRefineWorkoutWithAi: () => void;
  onAskCoachChat: (question: string, activeWorkout?: WorkoutSession, activeExerciseId?: string) => void;
  onApplyWorkoutAi: () => void;
  onCancelWorkoutAi: () => void;
  onCancelCoachChat: () => void;
  onSkip: (entryId: string) => void;
  onFinish: (postSession?: WorkoutSession["postSession"], startedAt?: string) => void;
  onReset: () => void;
};

export function GuidedWorkoutScreen({
  workout,
  personalExerciseDefinitions,
  onSavePersonalExercise,
  exercisePreferences,
  onExercisePreference,
  knownExerciseIds,
  onLogCardio,
  activeRestTimer,
  activeRestRemainingSec,
  restAlertStatus,
  restAlertsEnabled,
  onToggleRestAlerts,
  nextSetSuggestions,
  workoutAiResponse,
  workoutAiBusy,
  workoutAiNotice,
  workoutAiProgress,
  workoutAiCanApply,
  coachChatMessages,
  coachChatBusy,
  coachChatNotice,
  coachChatProgress,
  onAddSet,
  onChangeGrip,
  onDuplicateSet,
  onUpdateSet,
  onDeleteSet,
  onSetLoadMode,
  onStartRest,
  onSuggestNextSet,
  onClearNextSet,
  onApplyNextSet,
  onDismissNextSet,
  onPauseRest,
  onSkipRest,
  onAddRestTime,
  onCompleteRest,
  onSplitSuperset,
  onOpenReplaceExercise,
  onOpenAddExercise,
  onLeaveWorkout,
  onRefineWorkoutWithAi,
  onAskCoachChat,
  onApplyWorkoutAi,
  onCancelWorkoutAi,
  onCancelCoachChat,
  onSkip,
  onFinish,
  onReset
}: GuidedWorkoutScreenProps) {
  const [postRpe, setPostRpe] = useState<NonNullable<WorkoutSession["postSession"]>["sessionRpe"]>(7);
  const [postPain, setPostPain] = useState(false);
  const [energyAfter, setEnergyAfter] = useState<NonNullable<WorkoutSession["postSession"]>["energyAfter"]>(3);
  const [saunaColdPlanned, setSaunaColdPlanned] = useState(false);
  const [flow, setFlow] = useState<WorkoutFlowState>(() => readWorkoutFlow(workout.id));
  const [previewStates, setPreviewStates] = useState<Record<string, ExercisePreviewState>>({});
  const [timelineStuck, setTimelineStuck] = useState(false);
  const [inlineFeedbackIds, setInlineFeedbackIds] = useState<Set<string>>(() => new Set());
  const onInlineFeedbackExpanded = useCallback((id: string, expanded: boolean) => {
    setInlineFeedbackIds((current) => {
      if (current.has(id) === expanded) return current;
      const next = new Set(current);
      if (expanded) next.add(id); else next.delete(id);
      return next;
    });
  }, []);
  const [savedFeedback, setSavedFeedback] = useState("");
  useEffect(() => { if (!savedFeedback) return; const timer = window.setTimeout(() => setSavedFeedback(""), 2200); return () => window.clearTimeout(timer); }, [savedFeedback]);
  const previewRequestTokens = useRef<Record<string, string>>({});
  const timelineSentinelRef = useRef<HTMLDivElement | null>(null);
  const timelineRef = useRef<HTMLElement | null>(null);
  const activeHeadingRef = useRef<HTMLHeadingElement | null>(null);
  const swipeStartRef = useRef<{ x: number; y: number } | null>(null);
  const autoDraftAttemptedRef = useRef<Set<string>>(new Set());
  const visibleEntries = getVisibleEntries(workout);
  const flowUnits = groupWorkoutEntries(visibleEntries);
  const activeUnit = flowUnits.find((unit) => unit.entries.some((entry) => entry.id === flow.activeEntryId)) ?? flowUnits[0];
  const activeEntry = getPreferredGroupEntry(activeUnit, flow.activeEntryId);
  const activeExercise = activeEntry ? exerciseById.get(activeEntry.exerciseId) : undefined;
  const personalDefinition = personalExerciseDefinitions?.find((definition) => definition.id === activeExercise?.id);
  // A stored open-set id can outlive its set (exercise swapped, AI edits, reload). Only a set that exists in the
  // active exercise counts as open; otherwise Set 1 drafting and the action dock would be blocked by a ghost.
  const openSetId = resolveOpenSetId(activeEntry, flow.expandedSetId);
  // After-set feedback belongs to the exercise (or superset) on screen, never to the previous exercise.
  const feedbackEntry = activeUnit?.entries.some((entry) => entry.id === flow.feedbackTarget?.entryId)
    ? workout.exercises.find((entry) => entry.id === flow.feedbackTarget?.entryId)
    : undefined;
  const feedbackSet = feedbackEntry?.sets.find((set) => set.id === flow.feedbackTarget?.setId && set.completedAt);
  const feedbackNumber = feedbackEntry && feedbackSet ? feedbackEntry.sets.slice(0, feedbackEntry.sets.indexOf(feedbackSet) + 1).filter((set) => feedbackSet.type === "warmup" ? set.type === "warmup" : countsTowardPlannedWork(set)).length : 0;
  const inlineFeedbackVisible = activeEntry?.sets.some((set) => inlineFeedbackIds.has(set.id));
  const effortLanguage = useEffortLanguage();
  const [ratingSend, setRatingSend] = useState<{ setId: string; startedAt: number } | null>(null);
  const ratingSendSeq = useRef(0);
  // Thumbs feedback on a suggestion after Apply or Skip (see vote()).
  const [survey, setSurvey] = useState<{ entryId: string; exerciseId: string; setId?: string; action: "applied" | "skipped"; step: "ask" | "direction" | "thanks" | "noted"; verdict?: SuggestionVerdict; fromDial?: boolean } | null>(null);
  // The rating pane's answer after a set (2026-12-03): what the rating does to the next suggestion.
  const [dial, setDial] = useState<({ entryId: string; exerciseId: string; setId: string; seq: number } & RatingOutcome) | null>(null);
  const dialSeq = useRef(0);
  const judgedSetsRef = useRef<Set<string>>(new Set());
  // The next-set suggestion lives in the floating panel, bound to the latest saved set it was built from (a newer
  // save clears it, so a stale suggestion never moves to another set). It replaces that exercise's rating.
  const activeSuggestion = activeEntry ? nextSetSuggestions[activeEntry.id] : undefined;
  const latestSavedSetId = activeEntry ? [...activeEntry.sets].reverse().find((set) => set.completedAt && set.type !== "warmup")?.id : undefined;
  const floatSuggestion = activeEntry && activeSuggestion && flow.phase === "exercise" && exerciseById.get(activeEntry.exerciseId)?.category !== "cardio" && activeSuggestion.setId === latestSavedSetId && canSuggestNextSetForEntry(workout, activeEntry)
    ? { entry: activeEntry, state: activeSuggestion }
    : null;
  // Rating of the last saved set lives in the floating panel with the rest timer. It stays while resting (the
  // rating can still change) or until the set is rated, and is gone once the user skips rating explicitly or the
  // suggestion it asked for is shown.
  // Adding the next set keeps the rating available; applying a suggestion closes it (applyNextSet marks it done).
  // A rating tapped in the float stays visible while it waits to be sent, so Undo is reachable.
  const ratingSending = Boolean(feedbackSet && ratingSend?.setId === feedbackSet.id);
  // A rated warm-up or last planned set sends nothing to the coach, so its rating closes right away instead of covering
  // Save set for the whole rest (design feedback 2026-11-20).
  const feedbackWork = feedbackEntry?.sets.filter((set) => set.completedAt && countsTowardPlannedWork(set)) ?? [];
  const ratingIsFinal = Boolean(feedbackSet?.feedback) && (feedbackSet?.type === "warmup" || (feedbackEntry !== undefined && feedbackWork.length >= feedbackEntry.plannedSets && feedbackWork.at(-1)?.id === feedbackSet?.id));
  const floatRating = feedbackEntry && feedbackSet && floatSuggestion?.entry.id !== feedbackEntry.id && !inlineFeedbackVisible && flow.feedbackSkippedSetId !== feedbackSet.id && exerciseById.get(feedbackEntry.exerciseId)?.category !== "cardio" && ((Boolean(activeRestTimer) && !ratingIsFinal) || !feedbackSet.feedback || ratingSending)
    ? { entry: feedbackEntry, set: feedbackSet, context: `${getEntryLabel(feedbackEntry)} ${feedbackSet.type === "warmup" ? "warmup" : "set"} ${feedbackNumber}` }
    : null;
  const floatAim = floatRating && floatRating.set.type !== "warmup" ? setAim(floatRating.entry, floatRating.set) : undefined;
  const activePreviewState = activeExercise ? previewStates[activeExercise.id] : undefined;
  const activeIsCardio = activeExercise?.category === "cardio";
  const activeRest = activeExercise && activeEntry ? getEntryRestRecommendation(activeEntry, activeExercise, activeEntry.plannedSetTypes?.[getPlannedWorkSetCount(activeEntry)] ?? "working") : undefined;
  const activeUnitIndex = activeUnit ? flowUnits.findIndex((unit) => unit.id === activeUnit.id) : -1;
  const activeGroup = activeUnit?.type === "superset" ? activeUnit.entries : [];
  const nextSupersetLeg = activeEntry ? getNextSupersetLeg(workout, activeEntry) : undefined;
  const nextVisibleEntry = getPreferredGroupEntry(getNextWorkoutGroup(flowUnits, activeEntry?.id));
  const allWorkDone = visibleEntries.every((entry) => getEntryLoggedCount(entry) >= entry.plannedSets);
  const firstFlowEntryId = flowUnits[0]?.entries[0]?.id;
  const warmupPlan = useMemo(() => buildWorkoutWarmupPlan(workout), [workout]);
  const timing = useMemo(() => buildPlannedWorkoutTiming(workout), [workout]);
  const workoutConstraint = workout.notes?.match(/(?:Re-entry rules active|Falling performance trend):[^.]+\./i)?.[0];

  useEffect(() => {
    writeWorkoutFlow(flow);
  }, [flow]);

  useEffect(() => {
    const sentinel = timelineSentinelRef.current;
    if (!sentinel || typeof IntersectionObserver === "undefined") {
      return;
    }
    const observer = new IntersectionObserver(([entry]) => setTimelineStuck(!entry.isIntersecting), { threshold: 1 });
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [flow.phase]);

  useEffect(() => {
    // Center the active exercise in the strip (horizontal only, so the page itself never jumps).
    const timeline = timelineRef.current;
    const activeButton = timeline?.querySelector<HTMLElement>("button.is-active");
    if (!timeline || !activeButton || timeline.scrollWidth <= timeline.clientWidth) return;
    const left = activeButton.offsetLeft - (timeline.clientWidth - activeButton.offsetWidth) / 2;
    timeline.scrollTo({ left: Math.max(0, left), behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
  }, [flow.activeEntryId, timelineStuck]);

  useEffect(() => {
    if (flow.phase !== "exercise") return;
    const frame = requestAnimationFrame(() => {
      activeHeadingRef.current?.focus({ preventScroll: true });
      activeHeadingRef.current?.scrollIntoView({ block: "start", behavior: "instant" });
    });
    return () => cancelAnimationFrame(frame);
  }, [flow.phase, activeEntry?.id]);

  const liveRef = useRef<AutoNextSetLiveContext & { request: (entry: ExerciseEntry, trigger?: "rating" | "skip" | "manual") => void }>({ workout, activeEntryId: activeEntry?.id, hasSuggestion: (entryId) => Boolean(nextSetSuggestions[entryId]), request: onSuggestNextSet });
  // Ratings tapped but not yet committed: a Suggest tap in the same event turn must see them.
  const pendingFeedbackRef = useRef(new Map<string, SetFeedback | undefined>());
  useEffect(() => {
    prunePendingFeedback(workout, pendingFeedbackRef.current);
    liveRef.current = { workout, activeEntryId: flow.phase === "exercise" ? activeEntry?.id : undefined, hasSuggestion: (entryId) => Boolean(nextSetSuggestions[entryId]), request: onSuggestNextSet };
  });
  const [autoNextSet] = useState(() => createAutoNextSetScheduler({
    timers: { setTimeout: (callback, ms) => window.setTimeout(callback, ms), clearTimeout: (handle) => window.clearTimeout(handle as number) },
    getLive: () => liveRef.current,
    request: (entry) => liveRef.current.request(entry, "rating")
  }));
  useEffect(() => () => autoNextSet.cancel(), [autoNextSet]);
  useEffect(() => { autoNextSet.cancel(); }, [autoNextSet, workout.id, activeEntry?.id, flow.phase]);

  /**
   * The last planned set of an exercise: its rating is saved but not sent to the next-set coach (there is no next
   * set unless the user presses Add set, which asks for the suggestion then).
   */
  const isFinalPlannedSet = (entry: ExerciseEntry, set: SetEntry) => {
    const live = liveRef.current.workout.exercises.find((item) => item.id === entry.id) ?? entry;
    const work = live.sets.filter((item) => item.completedAt && countsTowardPlannedWork(item));
    // Add set opened another set after it: the user wants one more, so the rating goes to the coach after all.
    const extraOpened = live.sets.slice(live.sets.findIndex((item) => item.id === set.id) + 1).some((item) => !item.completedAt);
    return work.length >= live.plannedSets && work.at(-1)?.id === set.id && !extraOpened;
  };

  /** Saves a rating on a saved set; the next-set suggestion follows automatically once the rating settles. */
  const rateSavedSet = (entry: ExerciseEntry, set: SetEntry, feedback: SetFeedback | undefined) => {
    pendingFeedbackRef.current.set(set.id, feedback);
    // A set made from a suggestion tells the coach how good that suggestion was: clear misses are noted on their
    // own, and only an unclear one asks what was off (instead of a survey after every suggestion). The verdict is
    // stored on the set (synced), where the coach's learning reads it.
    const judge = Boolean(feedback && set.completedAt && set.suggestionFrom && !judgedSetsRef.current.has(set.id));
    const outcome = judge && feedback && set.suggestionFrom ? judgeSuggestionOutcome({ suggestedWeightKg: set.suggestedWeightKg, suggestedReps: set.suggestedReps, weightKg: set.weightKg, reps: set.reps, difficulty: feedback.difficulty, direction: set.suggestionFrom.direction }) : undefined;
    const suggestionVote = outcome && !("ask" in outcome) ? { suggestionVote: { verdict: outcome.verdict, weight: outcome.weight, source: "outcome" as const, action: "applied" as const, at: new Date().toISOString() } } : {};
    // Rating-only mode has no reps-left field: the rating supplies it so progression still has a reserve to read.
    if (effortLanguage === "ratingOnly" && feedback) {
      const rir = reserveFromRating(feedback.difficulty, set.suggestedRir ?? entry.targetRir ?? 2, entry.trainingFocus);
      onUpdateSet(entry.id, set.id, { feedback, rir, rpe: Math.max(1, Math.min(10, 10 - rir)), ...suggestionVote });
    } else onUpdateSet(entry.id, set.id, { feedback, ...suggestionVote });
    // The pane answers back for work sets (not when the load changed so much that we ask what was off instead).
    const exerciseInfo = exerciseById.get(entry.exerciseId);
    if (feedback && set.completedAt && set.type !== "warmup" && exerciseInfo?.category !== "cardio" && !(outcome && "ask" in outcome)) {
      dialSeq.current += 1;
      setDial({ entryId: entry.id, exerciseId: entry.exerciseId, setId: set.id, seq: dialSeq.current, ...ratingOutcome(entry, set, feedback.difficulty, exerciseInfo?.mainLift) });
    } else if (!feedback) setDial(null);
    if (judge) {
      judgedSetsRef.current.add(set.id);
      // A load changed by 10% or more from the suggestion counts as "adjusted" in the AI-quality stats (2026-11-25).
      if (typeof set.suggestedWeightKg === "number" && set.suggestedWeightKg > 0 && typeof set.weightKg === "number" && Math.abs(set.weightKg - set.suggestedWeightKg) / set.suggestedWeightKg >= 0.1) reportAiReaction("nextSet", suggestionSourceRef.current.get(entry.id) ?? "rules", "adjusted");
      if (outcome && "ask" in outcome) setSurvey({ entryId: entry.id, exerciseId: entry.exerciseId, setId: set.id, action: "applied", step: "direction" });
      else if (outcome) {
        reportAiReaction("nextSet", suggestionSourceRef.current.get(entry.id) ?? "rules", outcome.verdict);
      }
    }
    if (feedback && set.completedAt && set.type !== "warmup" && exerciseById.get(entry.exerciseId)?.category !== "cardio" && !isFinalPlannedSet(entry, set)) autoNextSet.schedule({ workoutId: workout.id, entryId: entry.id, setId: set.id });
    else autoNextSet.cancel();
  };

  /** Float rating: a 5 s visible countdown with Undo before the rating goes to the next-set coach. */
  const rateFromFloat = (entry: ExerciseEntry, set: SetEntry, feedback: SetFeedback | undefined) => {
    rateSavedSet(entry, set, feedback);
    if (!feedback || set.type === "warmup" || isFinalPlannedSet(entry, set)) { setRatingSend(null); return; }
    autoNextSet.schedule({ workoutId: workout.id, entryId: entry.id, setId: set.id }, FLOAT_RATING_SEND_MS);
    ratingSendSeq.current += 1;
    setRatingSend({ setId: set.id, startedAt: ratingSendSeq.current });
  };
  const undoFloatRating = (entry: ExerciseEntry, set: SetEntry) => {
    autoNextSet.cancel();
    setRatingSend(null);
    rateSavedSet(entry, set, undefined);
  };
  useEffect(() => {
    if (!ratingSend) return;
    const timer = window.setTimeout(() => setRatingSend(null), FLOAT_RATING_SEND_MS);
    return () => window.clearTimeout(timer);
  }, [ratingSend]);

  /** Separate from skipping the rest timer: no rating for this set, ask for the next-set suggestion right away. */
  const skipRating = (entry: ExerciseEntry, set: SetEntry) => {
    autoNextSet.cancel();
    updateFlow({ feedbackSkippedSetId: set.id });
    if (set.type === "warmup" || isFinalPlannedSet(entry, set)) return;
    const liveEntry = liveRef.current.workout.exercises.find((item) => item.id === entry.id) ?? entry;
    onSuggestNextSet(withPendingFeedback(liveEntry, pendingFeedbackRef.current), "skip");
  };

  const screenRef = useRef<HTMLElement | null>(null);
  const restFloatRef = useRef<HTMLDivElement | null>(null);
  // The next-step dock always floats on an exercise (no set open), with or without timer, rating or suggestion,
  // so skipping the rating or the rest never drops it back into the page.
  const dockInFloat = flow.phase === "exercise" && Boolean(activeEntry) && !openSetId;
  const surveyVisible = Boolean(survey && survey.entryId === activeEntry?.id && flow.phase === "exercise");
  const dialVisible = Boolean(dial && !surveyVisible && dial.entryId === activeEntry?.id && flow.phase === "exercise");
  const restFloatVisible = (Boolean(floatRating) || Boolean(floatSuggestion) || dockInFloat || surveyVisible || dialVisible) && flow.phase !== "idle";
  useEffect(() => {
    // Reserve exactly the floating timer's height (collapsed or expanded) so Save/Apply are never covered.
    const screen = screenRef.current;
    const float = restFloatRef.current;
    if (!screen) return;
    if (!restFloatVisible || !float) { screen.style.removeProperty("--rest-float-height"); return; }
    const sync = () => screen.style.setProperty("--rest-float-height", `${Math.ceil(float.getBoundingClientRect().height)}px`);
    sync();
    const detachPlacement = attachRestFloatPlacement(float, {
      win: window,
      measureNav: () => {
        const rect = document.querySelector<HTMLElement>(".training-navigation__main")?.getBoundingClientRect();
        return rect && rect.height > 0 ? { top: rect.top, bottom: rect.bottom } : null;
      },
      keyboardInset: () => computeKeyboardInset({ layoutHeight: window.innerHeight, visualHeight: window.visualViewport?.height ?? window.innerHeight, visualOffsetTop: window.visualViewport?.offsetTop ?? 0 })
    });
    if (typeof ResizeObserver === "undefined") return detachPlacement;
    const observer = new ResizeObserver(sync);
    observer.observe(float);
    return () => { observer.disconnect(); detachPlacement(); };
  }, [restFloatVisible]);

  // Set by explicit actions that open a set editor (Edit, Set N, Add set, Duplicate, Apply), not by the automatic
  // Set 1 draft on entering an exercise, which keeps the focused exercise heading in place.
  const revealOpenSetRef = useRef(false);
  useEffect(() => {
    // An opened set editor can put Save under the bottom nav or the floating timer; bring it into the tappable area.
    if (!openSetId) return;
    const explicit = revealOpenSetRef.current;
    revealOpenSetRef.current = false;
    const frame = requestAnimationFrame(() => {
      const composer = document.querySelector<HTMLElement>(".training-set-composer");
      const save = composer?.querySelector<HTMLElement>(".training-set-rest-button");
      if (!composer || !save) return;
      const nav = document.querySelector<HTMLElement>(".training-navigation__main")?.getBoundingClientRect();
      const float = restFloatRef.current?.getBoundingClientRect();
      const overlayTops = [nav && nav.height > 0 && nav.top > window.innerHeight / 2 ? nav.top : Infinity, float ? float.top : Infinity];
      const delta = computeRevealScroll({ target: save.getBoundingClientRect(), viewportHeight: window.innerHeight, overlayTops, keepTop: composer.getBoundingClientRect().top, allowBelowFold: explicit });
      if (delta > 0) window.scrollBy({ top: delta, behavior: "instant" });
    });
    return () => cancelAnimationFrame(frame);
  }, [openSetId]);

  useEffect(() => attachKeyboardInset(screenRef.current?.closest<HTMLElement>(".training-app"), window), []);

  // Docs-style save indicator: each workout change is persisted locally right away; show it briefly.
  const [indicatedWorkout, setIndicatedWorkout] = useState(workout);
  const [saveState, setSaveState] = useState<"saving" | "saved">("saved");
  if (indicatedWorkout !== workout) {
    setIndicatedWorkout(workout);
    setSaveState("saving");
  }
  // Deliberately unhurried, then "Saved" stays put.
  useEffect(() => {
    if (saveState !== "saving") return;
    const timer = window.setTimeout(() => setSaveState("saved"), 1400);
    return () => window.clearTimeout(timer);
  }, [saveState, indicatedWorkout]);

  // In an active workout the app tab bar steps aside (native-style focus mode); "Today" in the header backs out.
  const inWorkout = flow.phase === "warmup" || flow.phase === "exercise" || flow.phase === "postSession";
  useEffect(() => {
    const app = screenRef.current?.closest<HTMLElement>(".training-app");
    if (!app || !inWorkout) return;
    app.dataset.workoutActive = "true";
    return () => { delete app.dataset.workoutActive; };
  }, [inWorkout]);

  const totalLoggedSets = workout.exercises.reduce((total, entry) => total + entry.sets.filter(validLoggedSet).length, 0);

  const updateFlow = (patch: Partial<WorkoutFlowState>) => {
    setFlow((current) => ({
      ...current,
      ...patch,
      workoutSessionId: workout.id,
      lastUpdatedAt: new Date().toISOString()
    }));
  };

  const addEditableSet = (entry: ExerciseEntry, initial?: Partial<SetEntry>) => {
    autoDraftAttemptedRef.current.add(autoDraftKey(entry));
    const exercise = exerciseById.get(entry.exerciseId);
    const cardioDefaults =
      exercise?.category === "cardio"
        ? {
            durationMin: initial?.durationMin,
            reps: initial?.reps ?? initial?.durationMin ?? 0,
            cardioType: inferCardioType(exercise),
            intensity: entry.cardioTarget?.intensity ?? "easy" as const,
            effort: initial?.effort ?? Math.round(entry.targetRpe ?? 5),
            rpe: initial?.rpe ?? Math.round(entry.targetRpe ?? 5),
            rir: undefined,
            weightKg: undefined
          }
        : {};
    return onAddSet(entry.id, initial?.type ?? (entry.supersetGroupId ? "superset" : "working"), { ...cardioDefaults, ...initial });
  };

  const startEditableSet = (entry: ExerciseEntry, initial?: Partial<SetEntry>) => {
    const setId = addEditableSet(entry, initial);
    if (setId) {
      revealOpenSetRef.current = true;
      updateFlow({ phase: "exercise", activeEntryId: entry.id, expandedSetId: setId });
    }
  };

  /** Set N / Add set: open the next set, and when the last saved set is rated, ask for its suggestion too. */
  const startUserSet = (entry: ExerciseEntry) => {
    startEditableSet(entry);
    if (exerciseById.get(entry.exerciseId)?.category === "cardio") return;
    const liveEntry = withPendingFeedback(liveRef.current.workout.exercises.find((item) => item.id === entry.id) ?? entry, pendingFeedbackRef.current);
    const latest = [...liveEntry.sets].reverse().find((set) => set.completedAt && set.type !== "warmup");
    if (latest?.feedback) autoNextSet.schedule({ workoutId: workout.id, entryId: entry.id, setId: latest.id });
  };

  const startWorkout = () => {
    // Part 2 of a session that just ended (2026-12-02): already warm, so straight to the first exercise.
    const warm = Boolean(workout.continuesWorkoutId);
    updateFlow({
      phase: warm ? "exercise" : "warmup",
      activeEntryId: firstFlowEntryId,
      expandedSetId: null,
      startedAt: new Date().toISOString(),
      warmupDone: warm
    });
  };

  const completeWarmup = () => {
    const firstEntry = workout.exercises.find((entry) => entry.id === firstFlowEntryId);
    const setId = firstEntry && firstEntry.sets.length === 0 ? addEditableSet(firstEntry) : undefined;
    updateFlow({
      phase: "exercise",
      activeEntryId: firstFlowEntryId,
      expandedSetId: setId ?? null,
      warmupDone: true
    });
  };

  const startEntry = (entryId: string) => {
    const entry = workout.exercises.find((item) => item.id === entryId);
    // An unsaved draft left on this exercise reopens; an untouched exercise gets its first draft.
    const existingDraft = entry?.sets.find((set) => !set.completedAt);
    const setId = existingDraft?.id ?? (entry && entry.sets.length === 0 ? addEditableSet(entry) : undefined);
    updateFlow({
      phase: "exercise",
      activeEntryId: entryId,
      expandedSetId: setId ?? null
    });
  };

  const startFlowUnit = (unit: WorkoutEntryGroup) => {
    const entry = getPreferredGroupEntry(unit, flow.activeEntryId);
    if (entry) {
      startEntry(entry.id);
    }
  };

  useEffect(() => {
    if (!activeEntry || !shouldAutoDraftFirstSet({ phase: flow.phase, openSetId, entry: activeEntry, attempted: autoDraftAttemptedRef.current })) {
      return;
    }
    const timer = window.setTimeout(() => {
      const setId = addEditableSet(activeEntry);
      if (setId) {
        updateFlow({ activeEntryId: activeEntry.id, expandedSetId: setId });
      }
    }, 0);
    return () => window.clearTimeout(timer);
  // Only the active exercise transition should trigger an automatic first draft.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeEntry?.id, activeEntry?.exerciseId, activeEntry?.sets.length, openSetId, flow.phase]);

  const handleSwipeStart = (event: ReactTouchEvent<HTMLDivElement>) => {
    const target = event.target as HTMLElement;
    if (openSetId || target.closest("button, input, select, textarea, summary, details, a, [role='dialog'], .training-flow-timeline")) {
      swipeStartRef.current = null;
      return;
    }
    const touch = event.touches[0];
    swipeStartRef.current = touch ? { x: touch.clientX, y: touch.clientY } : null;
  };

  const handleSwipeEnd = (event: ReactTouchEvent<HTMLDivElement>) => {
    const start = swipeStartRef.current;
    const touch = event.changedTouches[0];
    swipeStartRef.current = null;
    if (!start || !touch || activeUnitIndex < 0) {
      return;
    }
    const deltaX = touch.clientX - start.x;
    const deltaY = touch.clientY - start.y;
    if (Math.abs(deltaX) < 56 || Math.abs(deltaX) < Math.abs(deltaY) * 1.25) {
      return;
    }
    const nextUnit = flowUnits[activeUnitIndex + (deltaX < 0 ? 1 : -1)];
    if (nextUnit) {
      startFlowUnit(nextUnit);
    }
  };

  const duplicateLastSet = (entry: ExerciseEntry) => {
    const setId = onDuplicateSet(entry.id);
    if (setId) {
      revealOpenSetRef.current = true;
      updateFlow({ phase: "exercise", activeEntryId: entry.id, expandedSetId: setId });
    }
  };

  const saveSet = (entry: ExerciseEntry, set: SetEntry, setNumber: number) => {
    autoNextSet.cancel();
    const completedAt = new Date().toISOString();
    if (!validLoggedSet({ ...set, completedAt })) return;
    setSavedFeedback(`${exerciseById.get(entry.exerciseId)?.category === "cardio" ? "Cardio" : `Set ${setNumber}`} saved`);
    const completedSet = { ...set, completedAt, prescription: set.completedAt ? set.prescription : buildSetPrescriptionSnapshot(entry, workout) };
    const nextEntry = {
      ...entry,
      sets: entry.sets.map((item) => (item.id === set.id ? completedSet : item))
    };
    const isCardioEntry = exerciseById.get(entry.exerciseId)?.category === "cardio";

    onUpdateSet(entry.id, set.id, { completedAt });
    updateFlow({ activeEntryId: entry.id, expandedSetId: null, ...(!isCardioEntry ? { feedbackTarget: { entryId: entry.id, setId: set.id }, feedbackSkippedSetId: undefined } : {}) });

    onStartRest(nextEntry, completedSet, setNumber);
    if (isCardioEntry) onClearNextSet(entry.id);
  };

  const editSet = (entryId: string, setId: string) => {
    autoNextSet.cancel();
    revealOpenSetRef.current = true;
    updateFlow({ phase: "exercise", activeEntryId: entryId, expandedSetId: setId });
  };

  /** Collapse the set editor without saving: no rest timer, rating or suggestion. Edits typed so far are kept. */
  const closeSet = (entry: ExerciseEntry) => {
    updateFlow({ phase: "exercise", activeEntryId: entry.id, expandedSetId: null });
  };

  const deleteSet = (entry: ExerciseEntry, set: SetEntry) => {
    autoNextSet.cancel();
    onDeleteSet(entry.id, set.id);
    onClearNextSet(entry.id);
    updateFlow({ phase: "exercise", activeEntryId: entry.id, expandedSetId: null });
  };

  // Where the latest applied/skipped suggestion per exercise came from, for the AI-quality stats (2026-11-25).
  const suggestionSourceRef = useRef(new Map<string, "ai" | "rules">());
  const applyNextSet = (entry: ExerciseEntry, suggestion: NextSetCoachResponse) => {
    const ratedSetId = nextSetSuggestions[entry.id]?.setId;
    suggestionSourceRef.current.set(entry.id, suggestion.source === "ai" ? "ai" : "rules");
    reportAiReaction("nextSet", suggestion.source === "ai" ? "ai" : "rules", "applied");
    const setId = onApplyNextSet(entry.id, suggestion);
    if (setId) {
      revealOpenSetRef.current = true;
      // The suggestion is used: the rating it was built from is done.
      updateFlow({ phase: "exercise", activeEntryId: entry.id, expandedSetId: setId, ...(ratedSetId ? { feedbackSkippedSetId: ratedSetId } : {}) });
    }
  };

  /** Skip: drop the suggestion without using it, then ask how it was. */
  const skipNextSet = (entry: ExerciseEntry) => {
    const ratedSetId = nextSetSuggestions[entry.id]?.setId;
    const skippedSource = nextSetSuggestions[entry.id]?.response?.source === "ai" ? "ai" : "rules";
    suggestionSourceRef.current.set(entry.id, skippedSource);
    reportAiReaction("nextSet", skippedSource, "skipped");
    onDismissNextSet?.(entry.id);
    if (ratedSetId) updateFlow({ feedbackSkippedSetId: ratedSetId });
    // Skipping means the suggestion missed: ask straight away what was off.
    setSurvey({ entryId: entry.id, exerciseId: entry.exerciseId, setId: ratedSetId, action: "skipped", step: "direction" });
  };

  // Thumbs feedback on a suggestion after Apply or Skip. Votes calibrate future suggestions (this device).
  const vote = (verdict: SuggestionVerdict) => {
    if (!survey) return;
    // Stored on the rated set (synced, read by the coach's learning); without a set it stays on this device.
    if (survey.setId) onUpdateSet(survey.entryId, survey.setId, { suggestionVote: { verdict, source: "thumbs", action: survey.action, at: new Date().toISOString() } }, { keepSuggestion: true });
    else recordSuggestionVote({ exerciseId: survey.exerciseId, action: survey.action, verdict, source: "thumbs" });
    reportAiReaction("nextSet", suggestionSourceRef.current.get(survey.entryId) ?? "rules", verdict);
    setSurvey({ ...survey, step: "thanks" });
  };
  useEffect(() => {
    if (!dial) return;
    const timer = window.setTimeout(() => setDial((current) => (current?.seq === dial.seq ? null : current)), 4200);
    return () => window.clearTimeout(timer);
  }, [dial]);
  useEffect(() => {
    if (survey?.step !== "thanks" && survey?.step !== "noted") return;
    const timer = window.setTimeout(() => setSurvey(null), survey.step === "noted" ? 3200 : 1600);
    return () => window.clearTimeout(timer);
  }, [survey]);

  const startNextSuperset = (entry: ExerciseEntry) => {
    const next = getNextSupersetLeg(workout, entry);
    if (next && getEntryLoggedCount(next) < next.plannedSets) {
      startEditableSet(next, { type: "superset" });
    }
  };

  const startNextRound = (entry: ExerciseEntry) => {
    const first = getSupersetEntries(workout, entry)[0];
    if (first) {
      startEditableSet(first, { type: "superset" });
    }
  };

  // "How did you like that exercise?" (user request 2026-11-19): once per new exercise, when moving on from it.
  const [firstRating, setFirstRating] = useState<{ exerciseId: string; name: string; then: () => void } | null>(null);
  const askedRatingRef = useRef(new Set<string>());
  const withFirstRating = (then: () => void) => {
    const exercise = activeExercise;
    const entry = activeEntry;
    const preference = exercise ? exercisePreferences?.[exercise.id] : undefined;
    const isNew = Boolean(exercise && entry && knownExerciseIds && !knownExerciseIds.has(exercise.id));
    const didWork = Boolean(entry?.sets.some((set) => set.completedAt && set.type !== "warmup"));
    if (!exercise || !isNew || !didWork || exercise.category === "cardio" || askedRatingRef.current.has(exercise.id) || (preference && preference !== "neutral")) {
      then();
      return;
    }
    askedRatingRef.current.add(exercise.id);
    setFirstRating({ exerciseId: exercise.id, name: exercise.name, then });
  };
  const closeFirstRating = (value?: ExercisePreference) => {
    const pending = firstRating;
    setFirstRating(null);
    if (!pending) return;
    if (value) onExercisePreference(pending.exerciseId, value);
    pending.then();
  };

  const moveToNextEntry = () => {
    if (!activeEntry) {
      return;
    }

    const next = getPreferredGroupEntry(getNextWorkoutGroup(flowUnits, activeEntry.id));
    if (next) {
      startEntry(next.id);
      return;
    }

    updateFlow({ phase: "postSession", expandedSetId: null });
  };

  const loadPreview = async (exercise: Exercise) => {
    const current = previewStates[exercise.id];
    if (current) {
      previewRequestTokens.current[exercise.id] = "";
      setPreviewStates((state) => {
        const next = { ...state };
        delete next[exercise.id];
        return next;
      });
      return;
    }

    const requestToken = newId("preview");
    previewRequestTokens.current[exercise.id] = requestToken;
    setPreviewStates((state) => ({ ...state, [exercise.id]: { busy: true, message: "Loading preview..." } }));

    try {
      const response = await fetch(`/api/training/exercise-preview?exerciseId=${encodeURIComponent(exercise.id)}`);
      const result = (await response.json()) as ExercisePreviewResponse;
      setPreviewStates((state) =>
        previewRequestTokens.current[exercise.id] === requestToken ? { ...state, [exercise.id]: { busy: false, response: result, message: result.message } } : state
      );
    } catch {
      setPreviewStates((state) =>
        previewRequestTokens.current[exercise.id] === requestToken
          ? {
              ...state,
              [exercise.id]: {
                busy: false,
                response: {
                  ok: true,
                  preview: {
                    exerciseId: exercise.id,
                    source: "local",
                    title: exercise.name,
                    instructions: exercise.techniqueCues,
                    attribution: "Local technique cues"
                  },
                  message: "Preview unavailable; showing local cues."
                },
                message: "Preview unavailable; showing local cues."
              }
            }
          : state
      );
    }
  };

  // Reset replaces the whole workout (logged sets, AI plan, suggestions), so it always asks first.
  const [confirmReset, setConfirmReset] = useState(false);
  const resetWorkout = () => {
    clearWorkoutFlow();
    setFlow(defaultWorkoutFlow(workout.id));
    onReset();
  };

  const renderInlineFeedback = (entry: ExerciseEntry, set: SetEntry, label: string) => (
    <SavedSetFeedback setId={set.id} context={`${getEntryLabel(entry)} ${label.toLowerCase()}`} onExpanded={onInlineFeedbackExpanded}>
      <SetFeedbackFields feedback={set.feedback} context={`${getEntryLabel(entry)} ${label.toLowerCase()}`} aim={set.type === "warmup" ? undefined : setAim(entry, set)} focus={entry.trainingFocus} onChange={(feedback) => rateSavedSet(entry, set, feedback)} />
    </SavedSetFeedback>
  );

  /** What an empty kg value means for this set: assistance not entered, load not entered, or real bodyweight. */
  const emptyLoadMeaning = (entry: ExerciseEntry, set: SetEntry, exercise?: Exercise) => {
    const basis = resolveSetLoadBasis(set, { loadMode: resolveEntryLoadMode(entry, exercise), perSide: logsPerSide(exercise) });
    if (basis.loadMode === "assistance") return "assistance" as const;
    const bodyweightOnly = Boolean(exercise?.equipment.length) && exercise!.equipment.every((item) => /bodyweight|bars|bar$|rings|floor|mat|box|bench/i.test(item));
    return bodyweightOnly && typeof entry.recommendedWeightKg !== "number" ? "bodyweight" as const : "load" as const;
  };

  const renderSet = (entry: ExerciseEntry, set: SetEntry, index: number) => {
    const editable = openSetId === set.id;
    const exercise = exerciseById.get(entry.exerciseId);
    const isCardio = exercise?.category === "cardio";
    const precedingSets = entry.sets.slice(0, index);
    const displayNumber = set.type === "warmup"
      ? precedingSets.filter((item) => item.type === "warmup").length + 1
      : precedingSets.filter(countsTowardPlannedWork).length + 1;
    const displayLabel = set.type === "warmup" ? `Warmup ${displayNumber}` : `Set ${displayNumber}`;

    if (!editable) {
      return (
        <div key={set.id} className="training-saved-set"><div className="training-compact-set-row" data-testid={`compact-set-${index + 1}`}>
          <span>{set.completedAt ? isCardio ? "Cardio" : displayLabel : "Draft"}</span>
          {isCardio ? <strong>{formatCardioSummary(set)}</strong> : (() => {
            const parts = formatSetParts(set, emptyLoadMeaning(entry, set, exercise), effortLanguage);
            const rating = set.feedback ? difficultyOptions.find((option) => option.value === set.feedback?.difficulty) : undefined;
            return <div className="training-set-line">
              <strong>{parts.main}</strong>
              {parts.reserve || parts.pain || rating ? <div className="training-set-line__meta">
                {parts.reserve ? <span className="training-set-badge"><Gauge size={12} aria-hidden="true" />{parts.reserve}</span> : null}
                {parts.pain ? <span className="training-set-badge is-pain"><ShieldAlert size={12} aria-hidden="true" />Pain flagged</span> : null}
                {rating ? <span className="training-set-rating" data-level={rating.value} title={`${rating.label}: ${rating.hint}`}>
                  <span className="training-set-rating__bars" aria-hidden="true">{[1, 2, 3, 4, 5].map((bar) => <i key={bar} data-on={bar <= rating.value} />)}</span>
                  <span className="training-sr-only">{rating.value}/5 </span>{rating.label}
                </span> : null}
              </div> : null}
            </div>;
          })()}
          <button type="button" aria-label={`Edit ${isCardio ? `cardio log ${index + 1}` : displayLabel.toLowerCase()} for ${getEntryLabel(entry)}`} onClick={() => editSet(entry.id, set.id)}>
            Edit
          </button>
        </div>{/* Saved-set feedback is edited inside the set (Edit), not under the compact row (user design feedback 2026-11-16). */}</div>
      );
    }

    if (isCardio) {
      const effort = set.effort ?? set.rpe ?? Math.round(entry.targetRpe ?? 5);
      return (
        <div className="training-set-row training-cardio-log-row" key={set.id}>
          <strong>Cardio log {index + 1}</strong>
          <CardioFields fixedType context={`Cardio log ${index + 1}`} value={{ ...set, type: set.cardioType ?? inferCardioType(exercise) ?? "crosstrainer", durationMin: set.durationMin ?? (set.completedAt && !set.distanceMeters ? set.reps : undefined), rpe: effort, intensity: set.intensity ?? (effort >= 8 ? "hard" : effort >= 6 ? "moderate" : "easy"), intervals: set.intervals ?? false }} onChange={(patch) => { const { type, ...fields } = patch; onUpdateSet(entry.id, set.id, { ...fields, ...(type ? { cardioType: type } : {}), ...(fields.rpe !== undefined ? { effort: fields.rpe } : {}), ...(Object.hasOwn(fields, "durationMin") ? { reps: fields.durationMin ?? 0 } : {}) }); }} />
          <button type="button" className="training-set-rest-button" disabled={!((set.durationMin ?? 0) > 0 || (set.distanceMeters ?? 0) > 0)} onClick={() => saveSet(entry, set, index + 1)} aria-label={`Save cardio log ${index + 1}`}><CheckCircle2 size={16} /> Save cardio</button>
        </div>
      );
    }

    const assistanceCapable = supportsAssistanceLogging(exercise);
    const perHandCapable = supportsPerHandLogging(exercise);
    // Saved sets keep their recorded basis; only drafts follow the current exercise setup.
    const { loadMode, perSide } = resolveSetLoadBasis(set, { loadMode: resolveEntryLoadMode(entry, exercise), perSide: logsPerSide(exercise) });
    const sideSuffix = perSide ? " per side" : "";
    const setTypeLabel = set.type === "dropset" ? "Dropset" : set.type === "working" ? "Working" : set.type.charAt(0).toUpperCase() + set.type.slice(1);

    return (
      <div className="training-set-row training-set-composer" key={set.id}>
        <div className="training-set-composer__header">
          <div className="training-set-number" aria-label={displayLabel}>
            <small>{set.type === "warmup" ? "Warmup" : "Set"}</small>
            <strong>{displayNumber}</strong>
          </div>
          <div>
            <strong>{setTypeLabel}</strong>
            {/* An applied coach suggestion replaces the generic target, clearly marked as the coach's. */}
            {set.suggestionFrom && (typeof set.suggestedWeightKg === "number" || typeof set.suggestedReps === "number")
              ? <small className="training-set-coach"><Sparkles size={12} aria-hidden="true" />Coach: {typeof set.suggestedWeightKg === "number" ? `${set.suggestedWeightKg} kg × ` : ""}{set.suggestedReps ?? set.reps} reps{typeof set.suggestedRir === "number" ? ` · ${formatEffortTarget(set.suggestedRir, undefined, effortLanguage, entry.trainingFocus).replace(/^stop with /, "")}` : ""}</small>
              : <small>{formatExerciseDose(entry, exercise)} · {formatEffortTarget(entry.targetRir ?? 2, undefined, effortLanguage, entry.trainingFocus)}</small>}
          </div>
          <details className="training-info-popover">
            <summary aria-label="What the effort target means" title="What the effort target means"><CircleHelp size={18} /></summary>
            {effortLanguage === "technical"
              ? <p><strong>RIR</strong> is how many clean reps you had left. <strong>RPE</strong> is the overall effort from 1-10.</p>
              : <p><strong>Left in the tank</strong> is how many more clean reps you could have done. You can switch wording in Profile.</p>}
          </details>
          <button type="button" className="training-set-composer__close" aria-label={`Close ${displayLabel.toLowerCase()} without saving`} title="Close without saving" onClick={() => closeSet(entry)}><ChevronUp size={18} /></button>
        </div>
        <div className="training-set-composer__inputs">
          <label className="training-set-field training-set-field--load">
            <small>{loadMode === "assistance" ? `Assistance${sideSuffix} · kg` : loadMode === "perHand" ? "Per hand · kg" : perSide ? "Load per side · kg" : "Total load · kg"}</small>
            <DecimalInput
              aria-label={loadMode === "assistance" ? `Set ${index + 1} assistance${sideSuffix} in kg` : loadMode === "perHand" ? `Set ${index + 1} load per hand in kg` : `Set ${index + 1} load${sideSuffix} in kg`}
              value={loadMode === "assistance" ? set.assistanceKg : loadMode === "perHand" ? set.perHandKg : set.weightKg}
              onFocus={selectNumericInput}
              onClick={selectNumericInput}
              onValue={(raw) => {
                const value = raw || undefined;
                const sideMarker = perSide ? { perSide: true } : {};
                // An untouched drop follows the top set at about half the load.
                const dropFollow = set.drop && set.drop.weightKg === set.drop.suggestedWeightKg && loadMode === "load" ? { drop: { ...set.drop, weightKg: dropSetLoad(value), suggestedWeightKg: dropSetLoad(value) } } : {};
                onUpdateSet(
                  entry.id,
                  set.id,
                  loadMode === "assistance"
                    ? { assistanceKg: value, weightKg: undefined, perHandKg: undefined, ...sideMarker }
                    : loadMode === "perHand"
                      ? { perHandKg: value, weightKg: typeof value === "number" ? value * 2 : undefined, assistanceKg: undefined }
                      : { weightKg: value, perHandKg: undefined, assistanceKg: undefined, ...sideMarker, ...dropFollow }
                );
              }}
            />
          </label>
          <label className="training-set-field training-set-field--reps">
            <small>{exercise?.doseUnit === "seconds" ? "Seconds" : exercise?.doseUnit === "meters" ? "Meters" : "Reps"}{sideSuffix}</small>
            <input inputMode="numeric" aria-label={`Set ${index + 1} ${exercise?.doseUnit ?? "reps"}${sideSuffix}`} value={set.reps} onFocus={selectNumericInput} onClick={selectNumericInput} onChange={(event) => onUpdateSet(entry.id, set.id, { reps: Number(event.target.value) || 0 })} />
          </label>
          {effortLanguage === "ratingOnly" ? null : <label className="training-set-field training-set-field--rir">
            <small>{effortLanguage === "technical" ? "RIR" : "In the tank"}</small>
            <input inputMode="numeric" aria-label={`Set ${index + 1} reps in reserve`} value={set.rir ?? ""} onFocus={selectNumericInput} onClick={selectNumericInput} onChange={(event) => { const rir = Number(event.target.value); onUpdateSet(entry.id, set.id, effortLanguage === "technical" ? { rir } : { rir, rpe: Math.max(1, Math.min(10, 10 - rir)) }); }} />
          </label>}
        </div>
        {set.type === "dropset" && set.drop ? (
          <div className="training-drop-row" role="group" aria-label={`Set ${index + 1} drop`}>
            <span className="training-drop-row__label"><CornerDownRight size={16} aria-hidden="true" />Then drop<small>No rest: strip about half the weight and keep going.</small></span>
            <label className="training-set-field">
              <small>Drop · kg</small>
              <DecimalInput aria-label={`Set ${index + 1} drop load in kg`} value={set.drop.weightKg} onFocus={selectNumericInput} onClick={selectNumericInput} onValue={(weightKg) => onUpdateSet(entry.id, set.id, { drop: { ...set.drop!, weightKg: weightKg || undefined } })} />
            </label>
            <label className="training-set-field">
              <small>Drop reps</small>
              <input inputMode="numeric" aria-label={`Set ${index + 1} drop reps`} value={set.drop.reps} onFocus={selectNumericInput} onClick={selectNumericInput} onChange={(event) => onUpdateSet(entry.id, set.id, { drop: { ...set.drop!, reps: Number(event.target.value) || 0 } })} />
            </label>
            <button type="button" className="training-drop-row__skip" onClick={() => onUpdateSet(entry.id, set.id, { type: "working", drop: undefined })}>Skip the drop</button>
          </div>
        ) : null}
        {!set.completedAt && set.type !== "warmup" && !entry.sets.some((item) => item.completedAt) && entry.sets.indexOf(set) === 0 && !isCardio ? (
          <button type="button" className="training-warmup-prompt" onClick={() => onUpdateSet(entry.id, set.id, { ...buildSetTargetSnapshot(entry, "warmup"), type: "warmup", drop: undefined, rpe: 5 })}>
            <Flame size={15} aria-hidden="true" />Warm up first? <strong>Make this a warm-up set</strong>
          </button>
        ) : null}
        {(assistanceCapable || perHandCapable) && !set.completedAt ? (
          <div className="training-load-mode" role="group" aria-label={`Set ${index + 1} load mode`}>
            <button type="button" className={loadMode === "load" ? "is-active" : ""} aria-pressed={loadMode === "load"} onClick={() => {
              onSetLoadMode(entry.id, "load");
              onUpdateSet(entry.id, set.id, { assistanceKg: undefined, perHandKg: undefined, weightKg: set.weightKg ?? entry.recommendedWeightKg });
            }}>Total</button>
            {perHandCapable ? <button type="button" className={loadMode === "perHand" ? "is-active" : ""} aria-pressed={loadMode === "perHand"} onClick={() => {
              const perHandKg = set.perHandKg ?? entry.recommendedPerHandKg ?? (typeof set.weightKg === "number" ? set.weightKg / 2 : typeof entry.recommendedWeightKg === "number" ? entry.recommendedWeightKg / 2 : undefined);
              onSetLoadMode(entry.id, "perHand");
              onUpdateSet(entry.id, set.id, { assistanceKg: undefined, perHandKg, weightKg: typeof perHandKg === "number" ? perHandKg * 2 : undefined });
            }}>Per hand</button> : null}
            {assistanceCapable ? <button type="button" className={loadMode === "assistance" ? "is-active" : ""} aria-pressed={loadMode === "assistance"} onClick={() => {
              onSetLoadMode(entry.id, "assistance");
              onUpdateSet(entry.id, set.id, { weightKg: undefined, perHandKg: undefined, assistanceKg: set.assistanceKg ?? entry.recommendedAssistanceKg });
            }}>Assist</button> : null}
            <small>{loadMode === "assistance" ? "Lower assistance means progress." : loadMode === "perHand" && typeof set.perHandKg === "number" ? `${set.perHandKg * 2} kg combined for progression.` : perSide ? "Per-side load is used for progression." : "Total load is used for progression."}</small>
          </div>
        ) : null}
        {set.completedAt ? renderInlineFeedback(entry, set, displayLabel) : null}
        <button type="button" className={`training-pain-button ${set.pain ? "is-warning" : ""}`} onClick={() => onUpdateSet(entry.id, set.id, { pain: !set.pain })} aria-label={`Set ${index + 1} pain flag`} aria-pressed={set.pain}>
          <ShieldAlert size={17} /><span>{set.pain ? "Pain flagged" : "No pain"}</span>
        </button>
        <details className="training-set-options">
          <summary><Ellipsis size={18} /> Set options</summary>
          <div className="training-set-options__body">
            <label className="training-set-field training-set-field--type">
              <small>Type</small>
              <select value={set.type} onChange={(event) => { const type = event.target.value as SetType; onUpdateSet(entry.id, set.id, { type, drop: type === "dropset" ? set.drop ?? { weightKg: dropSetLoad(set.weightKg), suggestedWeightKg: dropSetLoad(set.weightKg), reps: entry.targetRepRange[1] } : undefined }); }} aria-label={`Set ${index + 1} type`}>
                <option value="warmup">Warmup</option>
                <option value="working">Working</option>
                <option value="backoff">Backoff</option>
                <option value="dropset">Dropset</option>
                <option value="superset">Superset</option>
                <option value="amrap">AMRAP</option>
                <option value="explosive">Explosive</option>
                <option value="prehab">Prehab</option>
              </select>
            </label>
            {effortLanguage === "technical" ? <label className="training-set-field">
              <small>RPE</small>
              <DecimalInput aria-label={`Set ${index + 1} effort RPE`} value={set.rpe} onFocus={selectNumericInput} onClick={selectNumericInput} onValue={(rpe) => onUpdateSet(entry.id, set.id, { rpe: rpe || undefined })} />
            </label> : null}
            <label className="training-set-field training-set-field--notes">
              <small>Note</small>
              <input aria-label={`Set ${index + 1} note`} value={set.notes ?? ""} onChange={(event) => onUpdateSet(entry.id, set.id, { notes: event.target.value || undefined })} placeholder="Optional" />
            </label>
            <button type="button" className="training-danger-button training-delete-set" onClick={() => deleteSet(entry, set)} aria-label={`Delete ${displayLabel.toLowerCase()}`}>
              <Trash2 size={17} />
              Delete set
            </button>
          </div>
        </details>
        <button type="button" className="training-set-rest-button" disabled={!validLoggedSet({ ...set, completedAt: "preview" })} onClick={() => saveSet(entry, set, index + 1)} aria-label={`Save set ${index + 1}`}>
          <CheckCircle2 size={16} />
          Save set
        </button>
      </div>
    );
  };

  const renderPostSession = () => (
    <>
      <section className="training-post-session">
        <div>
          <span className="training-label">Post-session check</span>
          <strong>Save how it landed</strong>
          <p>This helps the next recommendation today.</p>
        </div>
        <label>
          <span>How hard? <strong>{postRpe}/10</strong></span>
          <input aria-label="Post-session effort RPE" type="range" min="1" max="10" value={postRpe} onChange={(event) => setPostRpe(Math.max(1, Math.min(10, Number(event.target.value) || 7)) as NonNullable<WorkoutSession["postSession"]>["sessionRpe"])} />
        </label>
        <label>
          <span>Energy after <strong>{energyAfter}/5</strong></span>
          <input aria-label="Energy after workout" type="range" min="1" max="5" value={energyAfter} onChange={(event) => setEnergyAfter(Math.max(1, Math.min(5, Number(event.target.value) || 3)) as NonNullable<WorkoutSession["postSession"]>["energyAfter"])} />
        </label>
        <button type="button" className={`training-pain-button ${postPain ? "is-warning" : ""}`} aria-pressed={postPain} onClick={() => setPostPain((current) => !current)}>
          <small>Pain</small>
          <span>{postPain ? "Pain" : "No pain"}</span>
        </button>
        {/* Design feedback 2026-11-19: a plain question instead of a "No sauna/cold" toggle. */}
        <div className="training-post-choice" role="radiogroup" aria-label="Sauna or cold after this?">
          <span>Sauna or cold after this?</span>
          <div>
            <button type="button" role="radio" aria-checked={!saunaColdPlanned} onClick={() => setSaunaColdPlanned(false)}>No</button>
            <button type="button" role="radio" aria-checked={saunaColdPlanned} onClick={() => setSaunaColdPlanned(true)}>Yes, planned</button>
          </div>
          <small>Saved with this workout. Log the time under Quick logs on Today when you&apos;re done.</small>
        </div>
      </section>

      {totalLoggedSets === 0 ? <p className="training-empty">No activity saved yet. Log the work you did before finishing.</p> : null}
      <button type="button" className="training-finish-button" disabled={totalLoggedSets === 0} onClick={() => onFinish({ sessionRpe: postRpe, pain: postPain, energyAfter, saunaColdPlanned }, flow.startedAt)}>
        <CheckCircle2 size={19} />
        Finish session
      </button>
    </>
  );

  return (
    <section ref={screenRef} className="training-screen" data-testid="workout-screen" data-workout-phase={flow.phase}>
      <header className="training-workout-heading">
        {inWorkout && onLeaveWorkout ? <div className="training-workout-topbar">
          <button type="button" className="training-workout-leave" data-testid="leave-workout" aria-label="Back to Today. Your workout is saved and you can continue later." title="Back to Today" onClick={onLeaveWorkout}><ArrowLeft size={20} /></button>
          <span className="training-save-indicator" data-state={saveState} role="status" aria-live="polite">{saveState === "saving" ? <><LoaderCircle size={13} className="training-ai-spin" />Saving…</> : <><Check size={13} />Saved</>}</span>
        </div> : null}
        <div>
          <span className="training-label">Today&apos;s workout</span>
          <h2>{workout.title?.trim() || workout.sessionType.replace(/([a-z])([A-Z])/g, "$1 $2")}</h2>
          <p>{workout.sessionType} · {visibleEntries.length} exercise{visibleEntries.length === 1 ? "" : "s"} · estimated {timing.durationMin} min</p>
          {inWorkout && flow.startedAt ? <WorkoutClock workout={workout} startedAt={flow.startedAt} warmupDone={Boolean(flow.warmupDone) || flow.phase !== "warmup"} restRemainingSec={activeRestTimer ? activeRestRemainingSec : 0} /> : null}
          <div className="training-session-progress" aria-label="Workout progress">
            <progress max={Math.max(1, visibleEntries.reduce((total, entry) => total + entry.plannedSets, 0))} value={visibleEntries.reduce((total, entry) => total + Math.min(entry.plannedSets, getEntryLoggedCount(entry)), 0)} />
            <small>{(() => {
              // Warm-ups count separately (Grok round 1: "0 sets logged" right after a saved warm-up looked broken).
              const work = visibleEntries.reduce((total, entry) => total + getEntryLoggedCount(entry), 0);
              const warmups = visibleEntries.reduce((total, entry) => total + entry.sets.filter((set) => set.completedAt && set.type === "warmup").length, 0);
              return `${work} ${work === 1 ? "set" : "sets"} logged${warmups ? ` · ${warmups} warm-up${warmups === 1 ? "" : "s"}` : ""}`;
            })()}</small>
          </div>
          {workoutConstraint ? (
            <p className="training-workout-heading__warning">
              <AlertTriangle size={15} />
              {workoutConstraint}
            </p>
          ) : null}
        </div>
        <details className="training-workout-tools">
          <summary>
            <strong>Tools</strong>
          </summary>
          <div className="training-workout-tools__body">
            <details className="training-workout-cardio"><summary>Log cardio</summary><CardioLogForm context="Workout cardio" onSave={onLogCardio} /></details>
            <button type="button" className="training-ghost-button" data-testid="add-exercise" onClick={() => onOpenAddExercise(activeEntry?.id, activeExercise?.id)}>
              <Plus size={17} />
              Add exercise
            </button>
            <button type="button" className="training-ghost-button" data-testid="workout-ai-check" onClick={onRefineWorkoutWithAi} disabled={workoutAiBusy}>
              <Brain size={17} />
              {workoutAiBusy ? "Checking..." : "Adapt workout"}
            </button>
            {/* Coach chat lives with the other workout tools at the top (user design feedback 2026-11-16). */}
            <CoachChatPanel
              messages={coachChatMessages}
              busy={coachChatBusy}
              notice={coachChatNotice}
              progress={coachChatProgress}
              title="Coach chat"
              subtitle={activeExercise ? `Ask about ${activeExercise.name}, fatigue, technique, or what to log.` : "Ask about this workout, fatigue, technique, or what to log."}
              onAsk={(question) => onAskCoachChat(question, workout, activeExercise?.id)}
              onCancel={onCancelCoachChat}
            />
            {confirmReset ? (
              <div className="training-reset-confirm" role="alertdialog" aria-labelledby="reset-confirm-title" data-testid="reset-confirm">
                <p id="reset-confirm-title"><strong>Start over?</strong> This clears {totalLoggedSets > 0 ? `${totalLoggedSets} logged set${totalLoggedSets === 1 ? "" : "s"}, ` : ""}the AI plan and suggestions, and loads a fresh plan.</p>
                <div>
                  <button type="button" className="training-ghost-button" onClick={() => setConfirmReset(false)}>Keep workout</button>
                  <button type="button" className="training-ghost-button training-reset-confirm__danger" data-testid="confirm-reset" onClick={() => { setConfirmReset(false); resetWorkout(); }}><RotateCcw size={17} />Reset workout</button>
                </div>
              </div>
            ) : (
              <button type="button" className="training-ghost-button" data-testid="reset-workout" onClick={() => setConfirmReset(true)}>
                <RotateCcw size={17} />
                Reset
              </button>
            )}
            <dl className="training-workout-timing" aria-label="Planned time breakdown">
              {[["Warmup", timing.warmupSeconds], ["Sets / cardio", timing.workSeconds], ["Recovery", timing.restSeconds], ["Changeovers", timing.transitionSeconds]].map(([label, seconds]) => <div key={label}><dt>{label}</dt><dd>{Math.floor(Number(seconds) / 60)}m {Math.round(Number(seconds) % 60)}s</dd></div>)}
            </dl>
          </div>
        </details>
      </header>

      <div className="training-flow-shell">
        {/* With a rest timer running, the island itself confirms the save (the toast would sit on top of it). */}
        <div className="training-saved-feedback" role="status" aria-live="polite">{savedFeedback && !activeRestTimer ? <><CheckCircle2 size={17} />{savedFeedback}</> : null}</div>
        <div ref={timelineSentinelRef} className="training-flow-timeline-sentinel" aria-hidden="true" />
        <aside ref={timelineRef} className={`training-flow-timeline ${timelineStuck ? "is-stuck" : ""}`} aria-label="Workout exercise flow">
          {flowUnits.map((unit, index) => {
            const primaryEntry = unit.entries[0];
            const exercise = exerciseById.get(primaryEntry.exerciseId);
            const progress = getWorkoutGroupProgress(unit);
            const active = flow.phase === "exercise" && activeUnit?.id === unit.id;
            const label = unit.type === "superset" ? "Superset" : exercise?.name ?? "Exercise";
            const detail =
              unit.type === "superset"
                ? `${unit.entries.map(getEntryLabel).join(" + ")} · ${progress.logged}/${progress.planned} sets`
                : `${progress.logged}/${primaryEntry.plannedSets} ${exercise?.category === "cardio" ? "logs" : "sets"}`;

            return (
              <button key={unit.id} type="button" className={active ? "is-active" : ""} data-flow-unit-id={unit.id} onClick={() => startFlowUnit(unit)}>
                <span>{index + 1}</span>
                <strong>{label}</strong>
                <small>{detail}</small>
              </button>
            );
          })}
        </aside>

        <div className="training-flow-main" onTouchStart={handleSwipeStart} onTouchEnd={handleSwipeEnd}>
          {(workoutAiBusy || workoutAiNotice || workoutAiResponse) ? (
            <WorkoutAiReviewPanel
              response={workoutAiResponse}
              notice={workoutAiNotice}
              busy={workoutAiBusy}
              progress={workoutAiProgress}
              canApply={workoutAiCanApply}
              onApply={onApplyWorkoutAi}
              onCancel={onCancelWorkoutAi}
            />
          ) : null}

          {flow.phase === "idle" ? (
            <SessionBriefingCard workout={workout} durationMin={estimateWorkoutDuration(workout)} warmup={warmupPlan} effortLanguage={effortLanguage} warning={workoutConstraint} onStart={startWorkout} />
          ) : null}

          {flow.phase === "warmup" ? (
            <WorkoutWarmupPlanCard
              plan={warmupPlan}
              testId="guided-warmup"
              firstExercise={firstFlowEntryId ? getEntryLabel(workout.exercises.find((entry) => entry.id === firstFlowEntryId) ?? workout.exercises[0]) : undefined}
              onDone={completeWarmup}
              onSkip={() => updateFlow({ phase: "exercise", warmupDone: false, activeEntryId: firstFlowEntryId })}
            />
          ) : null}

          {flow.phase === "exercise" && activeEntry && activeExercise ? (
            <article className={`training-exercise-card training-exercise-card--active ${activeEntry.skipped ? "is-skipped" : ""}`} data-testid={`exercise-card-${activeExercise.id}`} data-exercise-id={activeExercise.id}>
              <div className="training-exercise-card__top">
                <div>
                  <span>{activeGroup.length > 1 ? "exercise: superset" : activeExercise.category}</span>
                  <h3 ref={activeHeadingRef} tabIndex={-1}>{activeExercise.name}</h3>
                  <p>
                    {activeGroup.length > 1
                      ? `Part of ${activeGroup.map(getEntryLabel).join(" + ")} · current leg ${activeEntry.plannedSets} ${activeEntry.plannedSets === 1 ? "set" : "sets"} · ${formatRepRange(activeEntry.targetRepRange)} reps`
                      : activeIsCardio
                      ? `${activeEntry.plannedSets} cardio log · ${formatCardioTarget(activeEntry)} · effort ${Math.round(activeEntry.targetRpe ?? 5)}/10`
                      : `${activeEntry.plannedSets} ${activeEntry.plannedSets === 1 ? "set" : "sets"} · ${formatExerciseDose(activeEntry, activeExercise)} · rest ${activeRest?.seconds ?? 90} sec`}
                  </p>
                  <div className="training-focus-row">
                    <FocusBadge entry={activeEntry} />
                    {!activeIsCardio && typeof activeEntry.targetRpe === "number" ? <EffortFlame rpe={activeEntry.targetRpe} /> : null}
                    {(() => { const light = lighterOnPurpose(activeEntry); return light ? <span className="training-light-badge" data-testid="lighter-on-purpose" title={light.reason}><Feather size={13} aria-hidden="true" />{light.label}</span> : null; })()}
                    {activeEntry.supersetGroupId ? <span>paired work</span> : null}
                    {/* How-to preview sits on the card: small, but always one tap away. */}
                    <button type="button" className="training-preview-chip" data-testid={`preview-${activeExercise.id}`} onClick={() => loadPreview(activeExercise)} aria-label={`${activePreviewState ? "Hide" : "Show"} preview for ${activeExercise.name}`} aria-pressed={Boolean(activePreviewState)}>
                      {activePreviewState ? <EyeOff size={14} aria-hidden="true" /> : <Eye size={14} aria-hidden="true" />}
                      <span>{activePreviewState ? "Hide preview" : "Preview"}</span>
                    </button>
                  </div>
                  {/* The grip (2026-11-25): a quiet chip that opens a sheet; the coach picks it, the user can change it. */}
                  {(() => {
                    const current = entryGrip(activeEntry, activeExercise);
                    const coach = coachGripOf(activeEntry, activeExercise);
                    if (!current || !coach) return null;
                    return (
                      <GripControl
                        key={activeEntry.id}
                        exerciseName={activeExercise.name}
                        groups={gripPicker(activeExercise, current, coach)}
                        summary={describeGrip(activeExercise, current)}
                        coachSummary={describeGrip(activeExercise, coach)}
                        isCoachPick={describeGrip(activeExercise, current) === describeGrip(activeExercise, coach)}
                        coachValue={coach}
                        onChange={onChangeGrip ? (grip) => onChangeGrip(activeEntry.id, grip) : undefined}
                      />
                    );
                  })()}
                </div>
              </div>
                <details key={activeEntry.id} className="training-exercise-help"><summary><span>Exercise tools</span><ChevronDown size={20} aria-hidden="true" /></summary><div className="training-exercise-card__tools">
                  <button type="button" className="training-swap-button" data-testid={`machine-taken-${activeExercise.id}`} onClick={() => onOpenReplaceExercise(activeEntry, activeExercise, "similar")} aria-label={`Change ${activeExercise.name}`}>
                    <Shuffle size={18} />
                    <span>Change exercise</span>
                  </button>
                </div><ExercisePreferenceControl exerciseId={activeExercise.id} value={exercisePreferences?.[activeExercise.id]} onChange={onExercisePreference} />
                  <PersonalExerciseEditor key={activeExercise.id} exercise={activeExercise} definition={personalDefinition} onSave={onSavePersonalExercise} />
                  <details className="training-personal-instructions"><summary><span>Technique</span><ChevronDown size={18} aria-hidden="true" /></summary><ul>{activeExercise.techniqueCues.map((cue, index) => <li key={index}>{cue}</li>)}</ul>{activeExercise.guidance ? <><p>{activeExercise.guidance.setup}</p><ol>{activeExercise.guidance.execution.map((step, index) => <li key={index}>{step}</li>)}</ol><p>{activeExercise.guidance.breathing}</p><h4>Common mistakes</h4><ul>{activeExercise.guidance.mistakes.map((step, index) => <li key={index}>{step}</li>)}</ul><h4>Tips</h4><ul>{activeExercise.guidance.tips.map((step, index) => <li key={index}>{step}</li>)}</ul></> : null}{activeExercise.warnings.map((warning, index) => <p key={index}>{warning}</p>)}</details>
                </details>
              {activePreviewState ? <ExercisePreviewPanel state={activePreviewState} fallbackExercise={activeExercise} /> : null}
              {personalDefinition?.loggingNotes ? <p className="training-personal-logging">How I log this: {personalDefinition.loggingNotes}</p> : null}

              {activeGroup.length > 1 ? (
                <div className="training-superset-flow-card" data-testid="superset-group">
                  <div>
                    <div>
                      <span className="training-label">Exercise: superset</span>
                      <strong>{activeGroup.map(getEntryLabel).join(" + ")}</strong>
                    </div>
                    <button type="button" className="training-ghost-button" onClick={() => onSplitSuperset(activeEntry.id)}>
                      <Unlink size={17} />
                      Split exercises
                    </button>
                  </div>
                  <p>{activeEntry.supersetReason ?? "Alternate the pair. Log each exercise separately and rest between legs as needed."}</p>
                  <div className="training-superset-leg-list" aria-label="Superset exercises">
                    {activeGroup.map((entry) => {
                      const legExercise = exerciseById.get(entry.exerciseId);
                      const logged = getEntryLoggedCount(entry);
                      const isCurrent = entry.id === activeEntry.id;

                      return (
                        <button key={entry.id} type="button" className={isCurrent ? "is-active" : ""} onClick={() => startEntry(entry.id)}>
                          <span>{legExercise?.name ?? "Exercise"}</span>
                          <small>
                            {logged}/{entry.plannedSets} {entry.plannedSets === 1 ? "set" : "sets"} · {formatRepRange(entry.targetRepRange)} reps
                          </small>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : null}

              <div className="training-exercise-recommendation training-exercise-recommendation--compact" data-priority={activeEntry.musclePriority ?? "maintenance"}>
                <div>
                  <span>Suggested today</span>
                  <strong>
                    {activeIsCardio
                      ? `${formatCardioTarget(activeEntry)} · effort ${Math.round(activeEntry.targetRpe ?? 5)}/10`
                      : `${resolveEntryLoadMode(activeEntry, activeExercise) === "assistance"
                        ? typeof activeEntry.recommendedAssistanceKg === "number" ? `${activeEntry.recommendedAssistanceKg} kg assist` : "Choose assistance by feel"
                        : activeEntry.recommendedWeightKg
                          ? `${activeEntry.loadSource === "similar" || activeEntry.loadSource === "estimate" ? "~" : ""}${activeEntry.recommendedWeightKg} kg${logsPerSide(activeExercise) ? " per side" : ""}`
                          : "Choose by feel"} · ${formatRepRange(activeEntry.targetRepRange)} reps${logsPerSide(activeExercise) ? " per side" : ""}`}
                  </strong>
                  <small>
                    {entryExercise(activeEntry, activeExercise).primaryMuscles.map((muscle) => muscleLabels[muscle]).slice(0, 3).join(" / ") || "General conditioning"} · {(activeEntry.intensityZone ?? "moderate").replace(/^./, (letter) => letter.toUpperCase())}
                    {activeIsCardio ? "" : ` · ${formatEffortTarget(activeEntry.targetRir ?? 2, activeEntry.targetRpe ?? 8, effortLanguage, activeEntry.trainingFocus)}`}
                  </small>
                  {activeEntry.loadSource === "similar" && activeEntry.loadSourceExerciseId ? <small className="training-load-estimate">First time here: estimated from your {(exerciseById.get(activeEntry.loadSourceExerciseId)?.name ?? "similar lift").toLowerCase()}. Rate set 1 and the coach fine-tunes fast.</small> : null}
                  {activeEntry.loadSource === "estimate" ? <small className="training-load-estimate" data-testid="load-estimate-note">{STARTING_LOAD_NOTE}</small> : null}
                </div>
              </div>

              <div className="training-set-list">
                {activeIsCardio ? <p className="training-rir-help">Log one cardio effort when finished.</p> : null}
                {activeEntry.sets.length === 0 ? <p className="training-empty">{activeIsCardio ? "No cardio logged yet. Add one simple effort log when finished." : "No sets logged yet. Start the first working set from the suggested load, reps, and target RIR."}</p> : null}
                {activeEntry.sets.map((set, index) => renderSet(activeEntry, set, index))}
              </div>

              <WorkoutNextActions
                workout={workout}
                entry={activeEntry}
                nextSupersetLeg={nextSupersetLeg}
                nextVisibleEntry={nextVisibleEntry}
                expandedSetId={openSetId}
                allWorkDone={allWorkDone}
                isCardio={activeIsCardio}
                dockInFloat={dockInFloat}
                supportContent={(
                  <>
                  {workout.purpose === "assessment" && activeEntry.notes ? (
                    <section className="training-assessment-note" data-testid="assessment-note" aria-label="Test instructions">
                      <span className="training-label">Starting point test</span>
                      {activeEntry.notes.split(/(?=How hard:|Avoid:|Log:)/).map((line) => <p key={line}>{line.trim()}</p>)}
                    </section>
                  ) : null}
                  <details className="training-exercise-guidance">
                    <summary>
                      <span>Coach details</span>
                      <small>{activeEntry.musclePriority === "gap" ? "coverage gap" : activeEntry.musclePriority === "protected" ? "protected" : activeEntry.musclePriority === "anchor" ? "anchor" : "why included"}</small>
                    </summary>
                    <div className="training-exercise-guidance__body">
                      {activeRest && !activeIsCardio ? (
                        <div><span>Rest target</span><p>{activeEntry.restReason ?? activeRest.reason}</p></div>
                      ) : null}
                      <div>
                        <span>{activeEntry.musclePriority === "gap" ? "Coverage gap" : activeEntry.musclePriority === "protected" ? "Protected" : activeEntry.musclePriority === "anchor" ? "Anchor" : "Why included"}</span>
                        <p>{activeEntry.whyIncluded}</p>
                        {activeEntry.whyReduced ? <p className="is-warning">{activeEntry.whyReduced}</p> : null}
                      </div>
                      {activeEntry.weightReason || activeEntry.progressionRule ? (
                        <div>
                          <span>Load and progression</span>
                          {activeEntry.weightReason ? <p>{activeEntry.weightReason}</p> : null}
                          {activeEntry.progressionRule ? <p>{activeEntry.progressionRule}</p> : null}
                        </div>
                      ) : null}
                    </div>
                  </details>
                  </>
                )}
                onStartSet={() => startUserSet(activeEntry)}
                onAddExtraSet={() => startUserSet(activeEntry)}
                onDuplicate={() => duplicateLastSet(activeEntry)}
                onRestLast={() => {
                  const set = activeEntry.sets.at(-1);
                  if (set) {
                    onStartRest(activeEntry, set, activeEntry.sets.length);
                  }
                }}
                onStartNextSuperset={() => startNextSuperset(activeEntry)}
                onStartNextRound={() => startNextRound(activeEntry)}
                onMoveNext={() => withFirstRating(moveToNextEntry)}
                onSkip={() => {
                  onSkip(activeEntry.id);
                  moveToNextEntry();
                }}
                onSuggestNext={() => {
                  autoNextSet.cancel();
                  // Latest state, not this render's closure: committed entry plus any rating still pending commit.
                  const liveEntry = liveRef.current.workout.exercises.find((item) => item.id === activeEntry.id) ?? activeEntry;
                  onSuggestNextSet(withPendingFeedback(liveEntry, pendingFeedbackRef.current), "manual");
                }}
                onPostSession={() => withFirstRating(() => updateFlow({ phase: "postSession", expandedSetId: null }))}
                totalLoggedSets={totalLoggedSets}
                onFinishEarly={() => updateFlow({ phase: "postSession", expandedSetId: null })}
                onEndWithoutSaving={() => { resetWorkout(); onLeaveWorkout?.(); }}
              />

              {activeEntry.sets.some((set) => set.type === "dropset") && !activeExercise.suitableForDropsets ? (
                <p className="training-set-warning" data-testid={`dropset-warning-${activeExercise.id}`}>
                  Dropsets are better kept for low-risk accessories. Treat this as optional caution and keep the main lift clean.
                </p>
              ) : null}

            </article>
          ) : null}

          {flow.phase === "postSession" ? renderPostSession() : null}
          {firstRating ? <ExerciseFirstRating exerciseName={firstRating.name} onChoose={(value) => closeFirstRating(value)} onSkip={() => closeFirstRating()} /> : null}
        </div>
      </div>

      {activeRestTimer && flow.phase !== "idle" ? (
        // The rest timer floats at the top as its own glass island (outside the exercise card, so it never remounts
        // when the exercise changes). It stays clear of the top menu/back row and hangs under the exercise strip.
        <RestIsland
          timer={activeRestTimer}
          remainingSec={activeRestRemainingSec}
          alertStatus={restAlertStatus}
          alertsEnabled={restAlertsEnabled}
          onToggleAlerts={onToggleRestAlerts}
          onPause={onPauseRest}
          onSkip={onSkipRest}
          onAddThirty={() => onAddRestTime(30)}
          onDone={onCompleteRest}
          savedNote={savedFeedback || undefined}
        />
      ) : null}

      {restFloatVisible ? (
        // Fixed at the bottom, outside the exercise card: the rating of the last saved set or the next-set suggestion
        // that followed it, plus the next-step dock.
        <div ref={restFloatRef} className="training-rest-float" data-testid="rest-float">
          {floatRating ? (
            <div className="training-float-rating" data-testid="after-set-feedback" data-set-id={floatRating.set.id} role="group" aria-label={`${floatRating.context} difficulty`}>
              <span className="training-float-rating__label">How hard was {floatRating.context.replace(`${getEntryLabel(floatRating.entry)} `, "")}?{floatAim ? <small className="training-aim-legend" data-aim-focus={floatRating.entry.trainingFocus ?? "other"}><i aria-hidden="true" />we aimed for {RATING_LABELS[floatAim]}</small> : <small>Tunes your next set</small>}</span>
              <div className="training-float-rating__choices" data-aim-focus={floatRating.entry.trainingFocus ?? "other"}>
                {difficultyOptions.map(({ value, label, hint }) => (
                  <button key={value} type="button" data-aim={floatAim === value ? "true" : undefined} title={`${label}: ${hint}`} aria-label={`${floatRating.context} difficulty ${value}: ${label}, ${hint}${floatAim === value ? ", what we aimed for" : ""}`} aria-pressed={floatRating.set.feedback?.difficulty === value} onClick={() => rateFromFloat(floatRating.entry, floatRating.set, floatRating.set.feedback?.difficulty === value ? undefined : { ...floatRating.set.feedback, difficulty: value })}>
                    <strong>{value}</strong><small>{label}</small>
                  </button>
                ))}
              </div>
              {ratingSending && ratingSend ? (
                <div className="training-float-rating__sending" role="status" data-testid="rating-sending">
                  <span>Sending your rating to the coach…</span>
                  <button type="button" onClick={() => undoFloatRating(floatRating.entry, floatRating.set)}>Undo</button>
                  <b className="training-float-rating__track" aria-hidden="true"><i key={ratingSend.startedAt} style={{ animationDuration: `${FLOAT_RATING_SEND_MS}ms` }} /></b>
                </div>
              ) : (
                <button type="button" className="training-float-rating__skip" aria-label={`Skip rating for ${floatRating.context}`} onClick={() => skipRating(floatRating.entry, floatRating.set)}>Skip rating</button>
              )}
            </div>
          ) : null}
          {floatSuggestion ? (
            <NextSetSuggestionPanel key={floatSuggestion.state.setId} entry={floatSuggestion.entry} state={floatSuggestion.state} onApply={(suggestion) => applyNextSet(floatSuggestion.entry, suggestion)} onSkip={() => skipNextSet(floatSuggestion.entry)} />
          ) : null}
          {dialVisible && dial ? (
            <RatingDial key={dial.seq} direction={dial.direction} message={dial.message} onNotQuite={() => { setSurvey({ entryId: dial.entryId, exerciseId: dial.exerciseId, setId: dial.setId, action: "applied", step: "direction", fromDial: true }); setDial(null); }} />
          ) : null}
          {surveyVisible && survey ? (
            <div className="training-suggestion-survey" data-testid="suggestion-survey" data-step={survey.step} role="group" aria-label="Feedback on the set suggestion">
              {survey.step === "noted" ? <p className="training-suggestion-survey__thanks" role="status"><Check size={16} />{survey.verdict === "tooLight" ? "Noted: that suggestion was too cautious. Next ones push harder." : "Noted: that suggestion was too much. Next ones ease off."}</p> : survey.step === "thanks" ? <p className="training-suggestion-survey__thanks" role="status"><Check size={16} />Thanks, noted for next time</p> : survey.step === "direction" ? <>
                <span>{survey.action === "skipped" || survey.fromDial ? "What was off?" : "You changed the load a lot. Was the suggestion off?"}</span>
                <div>
                  <button type="button" onClick={() => vote("tooLight")}>Too light</button>
                  <button type="button" onClick={() => vote("tooHeavy")}>Too heavy</button>
                  {survey.action === "applied" ? <button type="button" onClick={() => vote("good")}>It was fine</button> : null}
                  <button type="button" className="is-quiet" onClick={() => setSurvey(null)}>Skip</button>
                </div>
              </> : <>
                <span>Was the suggestion right?</span>
                <div>
                  <button type="button" aria-label="Good suggestion" onClick={() => vote("good")}><ThumbsUp size={18} /></button>
                  <button type="button" aria-label="Not a good suggestion" onClick={() => setSurvey({ ...survey, step: "direction" })}><ThumbsDown size={18} /></button>
                  <button type="button" className="is-quiet" onClick={() => setSurvey(null)}>Skip</button>
                </div>
              </>}
            </div>
          ) : null}
          {dockInFloat && activeEntry ? (
            <div className="training-workout-dock training-float-dock" data-testid="workout-dock">
              <WorkoutDockPrimary
                workout={workout}
                entry={activeEntry}
                nextSupersetLeg={nextSupersetLeg}
                nextVisibleEntry={nextVisibleEntry}
                allWorkDone={allWorkDone}
                isCardio={activeIsCardio}
                onStartSet={() => startUserSet(activeEntry)}
                onAddExtraSet={() => startUserSet(activeEntry)}
                onStartNextSuperset={() => startNextSuperset(activeEntry)}
                onStartNextRound={() => startNextRound(activeEntry)}
                onMoveNext={() => withFirstRating(moveToNextEntry)}
                onPostSession={() => withFirstRating(() => updateFlow({ phase: "postSession", expandedSetId: null }))}
              />
            </div>
          ) : null}
        </div>
      ) : null}

    </section>
  );
}

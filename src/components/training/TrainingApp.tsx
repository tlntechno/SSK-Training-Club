"use client";

import { personalExerciseDefinitionsContent } from "@/features/training/personalExerciseSync";
import { savePersonalExerciseDefinition, savePersonalExerciseSyncRevision } from "@/features/training/storage";
import { mergeTrainingBackups } from "@/features/training/syncMerge";
import { defaultGrip, entryGrip, describeGrip, migrateMergedExercises, gripLoadMode, sameGripProgress, gripHistoryFilter } from "@/features/training/exerciseGrips";
import { buildCompactCandidates, prescribeChosenExercises } from "@/features/training/planner";
import { coachCanPrescribe } from "@/features/training/customWorkout";
import { installGlobalErrorReporting, reportAppError } from "./errorReporter";
import type { PersonalExerciseDefinition } from "@/features/training/types";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  BellRing,
  Check,
  CircleHelp,
  Cloud,
  Copy,
  Download,
  Dumbbell,
  Flame,
  KeyRound,
  LogOut,
  Save,
  Activity,
  MessageCircle,
  Snowflake,
  Sparkles,
  Trash2,
  Upload,
  User,
  WifiOff
} from "lucide-react";
import { AccountAccessPanel } from "./AccountAccessPanel";
import { InstallSparkBanner, InstallSparkSettingRow } from "./InstallSparkCard";
import { UpgradeWelcome, upgradeToWelcome } from "./UpgradeWelcome";
import { CardioBars, MiniBarChart } from "./TrainingCharts";
import { CoachChatPanel } from "./CoachChatPanel";
import { ExercisePickerModal } from "./ExercisePickerModal";
import { GuidedWorkoutScreen } from "./GuidedWorkoutScreen";
import { CardioLogForm } from "./CardioFields";
import { adaptRemainingWorkout, completedWorkoutEntries, hasCompleteWorkoutLog, nextSetContextKey, replaceWorkoutExercise } from "@/features/training/workoutIntegrity";
import { collectCardioSessions, inferCardioType, formatRepRange } from "@/features/training/cardio";
import { LibraryScreen } from "./LibraryScreen";
import { MomentumCelebration, MomentumRewardsView, MomentumTodayPanel } from "./Momentum";
import { TrainingCoachDashboard } from "./TrainingCoachDashboard";
import { readinessRemountKey } from "./checkInDraft";
import { applyLoadSetupToDraftSets } from "./workoutDraftFlow";
import { clearStaleBusySuggestion, dispatchNextSetSuggestion, type NextSetTrigger } from "./nextSetDispatch";
import { TrainingNavigation } from "./TrainingNavigation";
import { SparkLogo } from "./SparkLogo";
import { EffortLanguageSetting } from "./EffortLanguageSetting";
import { DecimalInput } from "./DecimalInput";
import { WorkoutBuilder } from "./WorkoutBuilder";
import { SignInScreen, type SignInProviders } from "./SignInScreen";
import { signIn as accountSignIn } from "next-auth/react";
import { TrainingSetupWizard } from "./TrainingSetupWizard";
import { ProgressBodyCard, ProgressStrengthCard, ProgressWeekCard } from "./ProgressOverview";
import { summarizeBodyTrend, summarizeLiftTrends, summarizeWeek } from "@/features/training/progressSummary";
import { BLOCK_EXPLAINERS, FOCUS_OPTIONS, LOCATION_OPTIONS, SPLIT_OPTIONS, WEIGHT_OPTIONS, applySetupAnswers, limitationLabels, type TrainingSetupAnswers } from "@/features/training/profileSetup";
import { AmrapWorkoutScreen } from "./AmrapWorkoutScreen";
import { amrapElapsedMs, buildCustomWorkout, formatAmrapResult, type CustomWorkoutDraft } from "@/features/training/customWorkout";
import { computeSuggestionBias, readSuggestionVotes } from "./suggestionCalibration";
import { buildProgressionLearning, describeLearnedRate, learnedRateFor } from "@/features/training/progressionLearning";
import { setReactionCalibration, setReactionSignedIn } from "./aiReactions";
import { ContinueSessionDialog } from "./ContinueSessionDialog";
import "./palette.css";
import "./training-premium.css";
// Liquid-glass layer (branch liquid-glass); imported after the workout screen styles so it wins ties.
import "./glass.css";
import "./settings.css";
import "./onboarding.css";
import { TrainingHeatmap } from "./TrainingHeatmap";
import { TrainingPwaRegistrar } from "./TrainingPwaRegistrar";
import type {
  ActiveRestTimer,
  AiProgressState,
  CoachChatMessage,
  ExercisePickerState,
  NextSetSuggestionState
} from "./trainingUiTypes";
import {
  canSuggestNextSetForEntry,
  getOpenDraftAfterLatestSaved,
  getWorkoutLoggedCount,
  newId,
  setIsLogged
} from "./workoutUiUtils";
import { clearStoredWorkoutFlow, clearWorkoutFlow, readWorkoutFlow } from "./workoutFlowStorage";
import { buildAdaptiveCoachDecision, getTodaysCoachNote, getTodaysReadiness, normalizeTrainingBackup } from "@/features/training/adaptiveCoach";
import { COACH_MODELS, getCoachProviderName, getStoredCoachModel, isBackgroundCoachMode } from "@/features/training/coachModels";
import { ACCOUNT_TIERS, CALIBRATION_REWARD_DAYS, CALIBRATION_REWARD_POINTS, type AccountAllowance, type AccountTier, type TierModelMode } from "@/features/training/accountTiers";
import { getCoachCalibration } from "@/features/training/coachCalibration";
import { buildAssessmentWorkout } from "@/features/training/assessment";
import { estimateStartingLoad } from "@/features/training/startingLoad";
import { CoachLearningCard } from "./CoachLearningCard";
import { AssessmentIntroDialog } from "./AssessmentIntro";
import { WorkoutPickerScreen } from "./WorkoutPickerScreen";
import { STALE_WORKOUT_HOURS, StaleWorkoutPrompt } from "./StaleWorkoutPrompt";
import { isReadinessCheckInFresh } from "@/features/training/readinessFreshness";
import type { OnboardingResult } from "./TrainingSetupWizard";
import { CALIBRATION_COMPLETION_ID, awardCalibrationPoints, addMomentumQuest, addMomentumReward, completeMomentumQuest, completionIdForQuest, getMomentumTotals, redeemMomentumReward, undoMomentumQuest } from "@/features/training/gamification";
import { buildSetPrescriptionSnapshot, getExerciseHistorySamples, getLoadAnchor, type LoadAnchor } from "@/features/training/loadPrescription";
import { buildTrainingLedger, ledgerRowFor } from "@/features/training/trainingLedger";
import { validateNextSetCoachResponse } from "@/features/training/aiCoach";
import { buildDeterministicNextSetSuggestion, buildPersonalizedWorkoutDraft, buildSetTargetSnapshot, buildWeeklyPlan, createManualExerciseEntry, dropSetLoad, estimateWorkoutDuration, getDefaultWorkoutEntries, getEntryRestRecommendation, getWorkoutRestAfterSet, logsPerSide, recommendTrainingBlock, resolveEntryLoadMode, suggestRestRecommendation } from "@/features/training/planner";
import { exerciseById, exercises, getBlock, mergeCustomExercises } from "@/features/training/seed";
import { buildRecentMuscleRecovery, scoreMuscleStimulus, summarizeWeeklyCardio } from "@/features/training/scoring";
import { buildTrainingContext } from "@/features/training/trainingContext";
import {
  getCrossedRestAlertCue,
  getInitialRestAlertCue,
  getRestAlertSoundTiming,
  restAlertCues,
  restAlertSoundCues,
  restSoundClockAction,
  type RestAlertCue,
  type RestAlertSoundCue
} from "@/features/training/restAlertCues";
import {
  createFreshTrainingData,
  deleteTrainingDatabase,
  importTrainingBackup,
  loadDemoTrainingData,
  loadTrainingData,
  resetTrainingData,
  saveBodyMetric,
  saveCardio,
  saveCoachNote,
  saveCoachProviderConfig,
  saveCustomExercise,
  saveGamification,
  saveProfile,
  saveReadinessCheckIn,
  saveRecovery,
  saveWorkout
} from "@/features/training/storage";
import { buildCustomExerciseId } from "@/features/training/exerciseLibraryAi";
import { AI_TIMEOUT_DEFAULT_MS, AI_TIMEOUT_MAX_MS, AI_TIMEOUT_MIN_MS, AI_TIMEOUT_TERRA_DEFAULT_MS, formatCardioType, muscleLabels } from "@/features/training/types";
import { getEffortIntentOption } from "@/features/training/effortIntent";
import { entryLogsPerHand, formatCardioSummary } from "./workoutUiUtils";
import type {
  AdaptivePlanOption,
  BodyMetric,
  CardioSession,
  CoachDraftRequest,
  CoachLoadAnchor,
  CoachDraftResponse,
  CoachDecision,
  CoachExerciseCatalogItem,
  CoachChatRequest,
  CoachChatResponse,
  CoachNote,
  CoachProviderConfig,
  Exercise,
  ExerciseEntry,
  LibraryExerciseAiRequest,
  LibraryExerciseAiResponse,
  MuscleGroup,
  MomentumQuestCategory,
  MomentumQuestRepeat,
  MomentumQuestSize,
  NextSetCoachRequest,
  NextSetCoachResponse,
  ReadinessCheckIn,
  RecoverySession,
  SetEntry,
  SetType,
  SessionIntent,
  SessionSlot,
  TrainingBackup,
  TrainingBlockId,
  TrainingContext,
  UserProfile,
  WorkoutSession
} from "@/features/training/types";

type Tab = "dashboard" | "workout" | "library" | "heatmap" | "progress" | "profile";

type CoachRouteResult = {
  ok: boolean;
  configured?: boolean;
  response?: CoachDraftResponse;
  message?: string;
  debug?: {
    code?: string;
    detail?: string;
  };
  requestId?: string;
  modelUsed?: string;
  job?: { id: string; status: "queued" | "in_progress" | "cancelled" };
  error?: { code: string; message: string; requestId?: string };
};

type CoachChatRouteResult = {
  ok: boolean;
  configured?: boolean;
  response?: CoachChatResponse;
  message?: string;
  requestId?: string;
  job?: { id: string; status: "queued" | "in_progress" | "cancelled" };
  error?: { code: string; message: string; requestId?: string };
};

type LibraryExerciseRouteResult = {
  ok: boolean;
  configured?: boolean;
  response?: LibraryExerciseAiResponse;
  message?: string;
};

type TrainingAccountUser = {
  id: string;
  email?: string;
  name?: string;
  owner: boolean;
  /** Only admins set their own daily AI limit; everyone else gets the limit their account has on the server. */
  admin?: boolean;
  ai?: AccountAllowance;
  interest?: { tier: AccountTier; at: string } | null;
  via: "account" | "accessCode";
};
type TrainingAuthState =
  | { status: "checking"; configured?: boolean; message?: string; providers?: SignInProviders }
  | { status: "authenticated"; configured: true; message?: string; user?: TrainingAccountUser; providers?: SignInProviders }
  | { status: "unauthenticated"; configured: true; message?: string; providers?: SignInProviders }
  | { status: "unconfigured"; configured: false; message?: string }
  | { status: "offline"; configured?: boolean; message?: string }
  | { status: "offlineOnly"; configured?: boolean; message?: string };

type TrainingSyncState = {
  status: "idle" | "syncing" | "synced" | "offline" | "error";
  message: string;
  lastSyncedAt?: string;
};

const REST_TIMER_STORAGE_KEY = "ssk-training-active-rest-timer";
const REST_ALERTS_STORAGE_KEY = "ssk-training-rest-alerts-enabled";
const DEVICE_PREFERENCES_STORAGE_KEY = "ssk-training-device-preferences";
const WORKOUT_DRAFT_STORAGE_KEY = "ssk-training-active-workout";
const ACTIVE_TAB_STORAGE_KEY = "ssk-training-active-tab";
const AUTH_MARKER_STORAGE_KEY = "ssk-training-authenticated";
const OFFLINE_MODE_STORAGE_KEY = "ssk-training-offline-mode";
const DEV_TRAINING_TIME_STORAGE_KEY = "ssk-training-dev-now";
const isTrainingDevMode = process.env.NODE_ENV !== "production" || process.env.NEXT_PUBLIC_TRAINING_DEV_TOOLS === "true";

type AiRequestScope = "plan" | "workout" | "chat";
type AiRequestHandle = { controller: AbortController; endpoint: string; payload: Record<string, unknown>; jobId?: string; cancelled?: boolean };
type RestAlertStyle = "tones" | "voice" | "both";

type TrainingDevicePreferences = {
  restAlertsEnabled: boolean;
  alertVolume: number;
  restAlertStyle: RestAlertStyle;
  wakeLockEnabled: boolean;
  portraitLockEnabled: boolean;
};

const defaultDevicePreferences: TrainingDevicePreferences = {
  restAlertsEnabled: false,
  alertVolume: 80,
  restAlertStyle: "both",
  wakeLockEnabled: true,
  portraitLockEnabled: true
};

function effectiveAiTimeoutMs(config: CoachProviderConfig) {
  const configured = config.timeoutMs && config.timeoutMs >= AI_TIMEOUT_MIN_MS ? config.timeoutMs : AI_TIMEOUT_DEFAULT_MS;
  const requested = isBackgroundCoachMode(config.mode) ? Math.max(AI_TIMEOUT_TERRA_DEFAULT_MS, configured) : configured;
  return Math.max(AI_TIMEOUT_MIN_MS, Math.min(AI_TIMEOUT_MAX_MS, requested));
}

function waitForAiPoll(signal: AbortSignal, delayMs = 1500) {
  return new Promise<void>((resolve, reject) => {
    const timer = window.setTimeout(resolve, delayMs);
    signal.addEventListener("abort", () => {
      window.clearTimeout(timer);
      reject(new DOMException("AI request cancelled", "AbortError"));
    }, { once: true });
  });
}

function urlBase64ToUint8Array(value: string) {
  const padding = "=".repeat((4 - value.length % 4) % 4);
  const raw = window.atob((value + padding).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from([...raw].map((character) => character.charCodeAt(0)));
}

async function runAiJob<T extends { ok: boolean; job?: { id: string; status: string } }>(
  endpoint: string,
  payload: Record<string, unknown>,
  handle: AiRequestHandle,
  timeoutMs: number,
  onProgress: (progress: AiProgressState) => void
) {
  const startedAt = Date.now();
  const deadline = startedAt + timeoutMs + 5000;

  while (true) {
    if (Date.now() >= deadline) {
      handle.controller.abort();
      throw new DOMException("AI request timed out", "AbortError");
    }
    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(handle.jobId ? { "x-training-ai-poll": "1" } : {})
      },
      body: JSON.stringify({ ...payload, ...(handle.jobId ? { jobId: handle.jobId } : {}) }),
      signal: handle.controller.signal
    });
    const result = (await response.json()) as T;
    if (response.status !== 202 || !result.job?.id) {
      onProgress({ stage: "validating", elapsedSec: Math.max(0, Math.round((Date.now() - startedAt) / 1000)) });
      return { response, result };
    }
    handle.jobId = result.job.id;
    onProgress({
      stage: result.job.status === "queued" ? "queued" : result.job.status === "retrying" ? "retrying" : "generating",
      elapsedSec: Math.max(0, Math.round((Date.now() - startedAt) / 1000))
    });
    await waitForAiPoll(handle.controller.signal);
  }
}

/** The AI plan format: compact lets the AI decide and the rules dose (2026-12-03 benchmark: 3.7 s and $0.0004 a plan
 * with Luna, every plan usable, vs 44 s and 19% unusable for the full format with Sol). "full" switches it back. */
const COMPACT_PLAN_FORMAT = process.env.NEXT_PUBLIC_COACH_PLAN_FORMAT !== "full";

const localDateKey = (date = new Date()) => date.toISOString().slice(0, 10);

function readStoredDevTrainingTime() {
  if (!isTrainingDevMode || typeof localStorage === "undefined") {
    return null;
  }

  const raw = localStorage.getItem(DEV_TRAINING_TIME_STORAGE_KEY);
  if (!raw) {
    return null;
  }

  const date = new Date(raw);
  return Number.isNaN(date.getTime()) ? null : date;
}

function formatDateTimeLocal(date: Date) {
  const offsetMs = date.getTimezoneOffset() * 60 * 1000;
  return new Date(date.getTime() - offsetMs).toISOString().slice(0, 16);
}

function parseDateTimeLocal(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? new Date() : date;
}

function inferSessionSlot(date = new Date()): SessionSlot {
  const hour = date.getHours();
  if (hour < 11) {
    return "morning";
  }
  if (hour < 14) {
    return "midday";
  }
  if (hour < 18) {
    return "afternoon";
  }
  return "evening";
}

function countSameDaySessions(data: Pick<TrainingBackup, "workouts" | "cardio" | "recovery">, now = new Date()) {
  const key = localDateKey(now);
  return [
    ...data.workouts.filter((session) => session.completed && localDateKey(new Date(session.date)) === key),
    ...data.cardio.filter((session) => localDateKey(new Date(session.date)) === key),
    ...data.recovery.filter((session) => localDateKey(new Date(session.date)) === key)
  ].length;
}

function sessionIntentForOption(option?: AdaptivePlanOption): SessionIntent {
  if (!option) {
    return "strength";
  }

  if (option.id === "recovery") {
    return "recovery";
  }

  if (option.id === "addon") {
    return "mixed";
  }

  return option.sessionType === "cardio" ? "cardio" : option.sessionType === "recovery" ? "recovery" : "strength";
}

function readStoredRestTimer(): ActiveRestTimer | null {
  if (typeof localStorage === "undefined") {
    return null;
  }

  try {
    const raw = localStorage.getItem(REST_TIMER_STORAGE_KEY);
    if (!raw) {
      return null;
    }

    const timer = JSON.parse(raw) as ActiveRestTimer;
    return timer?.exerciseEntryId && timer?.setId ? timer : null;
  } catch {
    return null;
  }
}

function readStoredDevicePreferences(): TrainingDevicePreferences {
  if (typeof localStorage === "undefined") {
    return defaultDevicePreferences;
  }
  try {
    const stored = JSON.parse(localStorage.getItem(DEVICE_PREFERENCES_STORAGE_KEY) ?? "null") as Partial<TrainingDevicePreferences> | null;
    const restAlertStyle = stored?.restAlertStyle === "tones" || stored?.restAlertStyle === "voice" || stored?.restAlertStyle === "both"
      ? stored.restAlertStyle
      : defaultDevicePreferences.restAlertStyle;
    return {
      ...defaultDevicePreferences,
      ...stored,
      restAlertsEnabled: stored?.restAlertsEnabled ?? localStorage.getItem(REST_ALERTS_STORAGE_KEY) === "true",
      alertVolume: Math.max(0, Math.min(100, stored?.alertVolume ?? defaultDevicePreferences.alertVolume)),
      restAlertStyle
    };
  } catch {
    return { ...defaultDevicePreferences, restAlertsEnabled: localStorage.getItem(REST_ALERTS_STORAGE_KEY) === "true" };
  }
}

function readStoredDraftWorkout(now = new Date()): WorkoutSession | null {
  if (typeof localStorage === "undefined") {
    return null;
  }

  try {
    const raw = localStorage.getItem(WORKOUT_DRAFT_STORAGE_KEY);
    if (!raw) {
      return null;
    }

    const workout = JSON.parse(raw) as WorkoutSession;
    if (!workout?.id || workout.completed || !Array.isArray(workout.exercises) || localDateKey(new Date(workout.date)) !== localDateKey(now)) {
      return null;
    }

    return migrateMergedExercises([workout])[0];
  } catch {
    return null;
  }
}

/** The newest workout finished in the last 2 hours today, if any: a new workout may be part 2 of it (2026-12-02). */
function recentFinishedWorkout(workouts: WorkoutSession[], now: Date) {
  const nowMs = now.getTime();
  return [...workouts]
    .filter((workout) => workout.completed && workout.completedAt && localDateKey(new Date(workout.completedAt)) === localDateKey(now))
    // The app clock ticks every so often, so a workout finished seconds ago can look slightly in the future.
    .filter((workout) => { const at = new Date(workout.completedAt!).getTime(); return at - nowMs <= 10 * 60 * 1000 && nowMs - at <= 2 * 60 * 60 * 1000; })
    .sort((a, b) => (b.completedAt ?? "").localeCompare(a.completedAt ?? ""))[0];
}

/** The workout the user picked (Today, the picker, the builder, the test). Other drafts show the picker first. */
const CHOSEN_DRAFT_KEY = "spark-chosen-workout";
function readChosenDraftId() {
  try { return typeof localStorage === "undefined" ? null : localStorage.getItem(CHOSEN_DRAFT_KEY); } catch { return null; }
}

/** When a workout was last touched: the latest logged set, the start, or the last change in the workout screen. */
function workoutLastActivity(workout: WorkoutSession) {
  const flow = readWorkoutFlow(workout.id);
  const times = [
    flow.startedAt, flow.lastUpdatedAt, workout.format?.startedAt,
    ...workout.exercises.flatMap((entry) => entry.sets.map((set) => set.completedAt))
  ].map((value) => (value ? new Date(value).getTime() : NaN)).filter((value) => Number.isFinite(value));
  return times.length ? new Date(Math.max(...times)) : null;
}

/**
 * The tab to reopen after a reload. Reopening on the Workout tab means the user was looking at that workout, so it
 * counts as picked and shows again instead of the workout picker.
 */
function restoreTab(storedDraft: WorkoutSession | null | undefined): Tab {
  const tab = readStoredTab(Boolean(storedDraft));
  if (tab === "workout" && storedDraft) {
    try { localStorage.setItem(CHOSEN_DRAFT_KEY, storedDraft.id); } catch { /* storage unavailable */ }
  }
  return tab;
}

function readStoredTab(hasDraft: boolean): Tab {
  if (typeof localStorage === "undefined") {
    return "dashboard";
  }

  const value = localStorage.getItem(ACTIVE_TAB_STORAGE_KEY) as Tab | null;
  if (!value || !["dashboard", "workout", "library", "heatmap", "progress", "profile"].includes(value)) {
    return "dashboard";
  }

  return value === "workout" && !hasDraft ? "dashboard" : value;
}

function getRestTimerRemaining(timer: ActiveRestTimer, now = Date.now()) {
  if (timer.status === "paused") {
    return Math.max(0, timer.remainingSec ?? timer.durationSec);
  }

  return Math.max(0, timer.durationSec - Math.floor((now - timer.startedAt) / 1000));
}

async function clearTrainingRuntimeState() {
  if (typeof localStorage !== "undefined") {
    localStorage.removeItem(WORKOUT_DRAFT_STORAGE_KEY);
    clearStoredWorkoutFlow();
    localStorage.removeItem(ACTIVE_TAB_STORAGE_KEY);
    localStorage.removeItem(REST_TIMER_STORAGE_KEY);
    // An unfinished first-time setup belongs to the account that started it.
    localStorage.removeItem("spark-setup-draft");
  }

  if (typeof sessionStorage !== "undefined") {
    sessionStorage.removeItem(REST_TIMER_STORAGE_KEY);
  }

  if ("serviceWorker" in navigator) {
    const registrations = await navigator.serviceWorker.getRegistrations();
    await Promise.all(
      registrations.map((registration) => {
        const scopePath = new URL(registration.scope).pathname;
        const workerUrls = [registration.active, registration.installing, registration.waiting]
          .flatMap((worker) => (worker ? [worker.scriptURL] : []));
        const isTrainingWorker = workerUrls.some((url) => url.endsWith("/training-sw.js"));
        return isTrainingWorker || scopePath === "/" || scopePath.startsWith("/training") ? registration.unregister() : false;
      })
    );
  }

  if ("caches" in window) {
    const keys = await caches.keys();
    await Promise.all(keys.filter((key) => key.startsWith("training-companion-")).map((key) => caches.delete(key)));
  }
}

function hasStoredAuthMarker() {
  return typeof localStorage !== "undefined" && localStorage.getItem(AUTH_MARKER_STORAGE_KEY) === "true";
}

function setStoredAuthMarker(value: boolean) {
  if (typeof localStorage === "undefined") {
    return;
  }

  if (value) {
    localStorage.setItem(AUTH_MARKER_STORAGE_KEY, "true");
  } else {
    localStorage.removeItem(AUTH_MARKER_STORAGE_KEY);
  }
}

function hasStoredOfflineMode() {
  if (typeof localStorage === "undefined") {
    return false;
  }

  return localStorage.getItem(OFFLINE_MODE_STORAGE_KEY) === "true";
}

function setStoredOfflineMode(value: boolean) {
  if (typeof localStorage === "undefined") {
    return;
  }

  if (value) {
    localStorage.setItem(OFFLINE_MODE_STORAGE_KEY, "true");
  } else {
    localStorage.removeItem(OFFLINE_MODE_STORAGE_KEY);
  }
}

function hasMeaningfulTrainingData(data: TrainingBackup) {
  return Boolean(
    data.workouts.length ||
    data.cardio.length ||
    data.recovery.length ||
    data.metrics.length ||
    data.readiness.length ||
    data.coachNotes.length ||
    data.customExercises.length ||
    data.personalExerciseDefinitions?.length ||
    data.gamification.completions.length ||
    data.gamification.redemptions.length ||
    data.profile.heightCm ||
    data.profile.weightKg ||
    data.profile.name
  );
}

/** The newest "Delete my data" this device knows about; a copy from before it loses when copies are merged. */
const SYNC_EPOCH_KEY = "spark-sync-epoch";
function readSyncEpoch() {
  try { return localStorage.getItem(SYNC_EPOCH_KEY) ?? ""; } catch { return ""; }
}
function writeSyncEpoch(epoch: string) {
  try { if (epoch) localStorage.setItem(SYNC_EPOCH_KEY, epoch); } catch { /* storage unavailable */ }
}

function toSyncBackup(data: TrainingBackup): TrainingBackup {
  return { ...data, personalExerciseDefinitions: data.personalExerciseDefinitions ?? [], exportedAt: new Date().toISOString(), resetEpoch: readSyncEpoch() || undefined };
}

/** Stores on this device whatever a merge with the server copy added or changed (records are only ever added here). */
async function persistMergedRecords(current: TrainingBackup, merged: TrainingBackup) {
  const changed = <T extends { id: string }>(next: T[] = [], before: T[] = []) => {
    const previous = new Map(before.map((item) => [item.id, JSON.stringify(item)]));
    return next.filter((item) => previous.get(item.id) !== JSON.stringify(item));
  };
  const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
  const writes: Promise<unknown>[] = [
    ...changed(merged.workouts, current.workouts).map(saveWorkout),
    ...changed(merged.cardio, current.cardio).map(saveCardio),
    ...changed(merged.recovery, current.recovery).map(saveRecovery),
    ...changed(merged.metrics, current.metrics).map(saveBodyMetric),
    ...changed(merged.readiness, current.readiness).map(saveReadinessCheckIn),
    ...changed(merged.coachNotes, current.coachNotes).map(saveCoachNote),
    ...changed(merged.customExercises, current.customExercises).map(saveCustomExercise)
  ];
  if (!same(merged.profile, current.profile)) writes.push(saveProfile(merged.profile));
  if (!same(merged.coachProviderConfig, current.coachProviderConfig)) writes.push(saveCoachProviderConfig(merged.coachProviderConfig));
  if (!same(merged.gamification, current.gamification)) writes.push(saveGamification(merged.gamification));
  if (personalExerciseDefinitionsContent(merged.personalExerciseDefinitions) !== personalExerciseDefinitionsContent(current.personalExerciseDefinitions)) {
    const kept = new Set((merged.personalExerciseDefinitions ?? []).map((item) => item.id));
    for (const definition of changed(merged.personalExerciseDefinitions, current.personalExerciseDefinitions)) writes.push(savePersonalExerciseDefinition(definition, definition.id));
    for (const definition of current.personalExerciseDefinitions ?? []) if (!kept.has(definition.id)) writes.push(savePersonalExerciseDefinition(null, definition.id));
  }
  if ((merged.personalExerciseDefinitionsRevision ?? null) !== (current.personalExerciseDefinitionsRevision ?? null)) writes.push(savePersonalExerciseSyncRevision(merged.personalExerciseDefinitionsRevision ?? null));
  await Promise.all(writes);
}

function activateCustomExerciseLibrary(data: TrainingBackup): TrainingBackup {
  mergeCustomExercises(data.customExercises, data.personalExerciseDefinitions);
  return data;
}

function syncContentHash(data: TrainingBackup) {
  return JSON.stringify({
    version: data.version,
    profile: data.profile,
    workouts: data.workouts,
    cardio: data.cardio,
    recovery: data.recovery,
    metrics: data.metrics,
    readiness: data.readiness,
    coachNotes: data.coachNotes,
    coachProviderConfig: data.coachProviderConfig,
    customExercises: data.customExercises,
    gamification: data.gamification,
    personalExerciseDefinitions: personalExerciseDefinitionsContent(data.personalExerciseDefinitions)
  });
}

function readinessPlanKey(checkIn: ReadinessCheckIn) {
  return JSON.stringify(Object.fromEntries(Object.entries(checkIn).filter(([key]) => key !== "id" && key !== "date").sort(([a], [b]) => a.localeCompare(b))));
}

function shouldShowTopNotice(message: string) {
  return /offline|failed|unavailable|IndexedDB|kept in memory|not configured|sign in to sync|reset failed/i.test(message);
}

/** The daily AI limit set by the account (non-admins), or null when the user sets their own (admins, access code). */
function accountAiLimit(authState: TrainingAuthState) {
  if (authState.status !== "authenticated" || authState.user?.admin !== false) return null;
  return authState.user.ai?.limit ?? 3;
}

/** Models a non-admin's plan includes; admins and access-code sign-ins can pick any model. */
function planModelAllowed(authState: TrainingAuthState, mode: string) {
  if (authState.status !== "authenticated" || authState.user?.admin !== false || !authState.user.ai?.limits) return true;
  return (authState.user.ai.limits[mode as TierModelMode] ?? 0) > 0;
}

/**
 * The model a "Best quality" plan uses (2026-11-20: the AI can be slow, so the check-in offers Fast or Best quality):
 * the one chosen in Settings, or Sol when that is the quick Luna (Astra only when chosen on purpose, it costs more).
 * Undefined when the plan only includes Luna, so there is nothing to choose.
 */
function qualityCoachMode(config: CoachProviderConfig, authState: TrainingAuthState): CoachProviderConfig["mode"] | undefined {
  if (config.mode === "rulesOnly") return undefined;
  const allowed = COACH_MODELS.filter((model) => planModelAllowed(authState, model.mode)).map((model) => model.mode as CoachProviderConfig["mode"]);
  if (config.mode !== "aiAssistCheap" && allowed.includes(config.mode)) return config.mode;
  return (["aiAssistSol", "aiAssistQuality"] as const).find((mode) => allowed.includes(mode));
}

function effectiveAiDailyLimit(config: CoachProviderConfig, authState: TrainingAuthState) {
  return Math.max(1, accountAiLimit(authState) ?? config.dailyRequestLimit ?? 3);
}

async function fetchTrainingAuthStatus(): Promise<TrainingAuthState> {
  const response = await fetch("/api/training/auth/status", { cache: "no-store" });
  const body = (await response.json()) as { configured?: boolean; authenticated?: boolean; message?: string; user?: TrainingAccountUser | null; providers?: SignInProviders };
  const providers = body.providers ?? { google: false, email: false, accessCode: true };

  setReactionSignedIn(Boolean(body.authenticated && body.configured));
  if (body.authenticated && body.configured) {
    setStoredAuthMarker(true);
    return { status: "authenticated", configured: true, user: body.user ?? undefined, providers };
  }

  if (body.configured === false) {
    return { status: "unconfigured", configured: false, message: body.message ?? "Training auth is not configured on this server." };
  }

  return { status: "unauthenticated", configured: true, message: body.message, providers };
}

/** Which account this device's local training log belongs to ("owner" for the app owner). */
const ACCOUNT_KEY_STORAGE = "ssk-training-account";
const accountKeyFor = (user: TrainingAccountUser) => (user.owner ? "owner" : user.id);
function readStoredAccountKey() {
  try { return localStorage.getItem(ACCOUNT_KEY_STORAGE); } catch { return null; }
}
function writeStoredAccountKey(key: string) {
  try { localStorage.setItem(ACCOUNT_KEY_STORAGE, key); } catch { /* storage unavailable */ }
}

async function loginTraining(code: string) {
  const response = await fetch("/api/training/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ code })
  });
  const body = (await response.json()) as { ok?: boolean; authenticated?: boolean; configured?: boolean; message?: string };

  if (!response.ok || !body.authenticated) {
    throw new Error(body.message ?? "Sign-in failed.");
  }

  setStoredAuthMarker(true);
}

async function logoutTraining() {
  await fetch("/api/training/auth/logout", { method: "POST" });
  setStoredAuthMarker(false);
}

async function fetchServerTrainingBackup() {
  const response = await fetch("/api/training/sync", { cache: "no-store" });
  const body = (await response.json()) as { ok?: boolean; record?: { updatedAt: string; backup: TrainingBackup } | null; message?: string };

  if (!response.ok || !body.ok) {
    throw new Error(body.message ?? "Server sync pull failed.");
  }

  if (!body.record) {
    return null;
  }

  return {
    ...body.record,
    backup: normalizeTrainingBackup(body.record.backup)
  };
}

async function pushServerTrainingBackup(data: TrainingBackup, keepalive = false, merge = true) {
  // Devices merge into the account's copy; only "Delete my data" replaces it.
  const body = JSON.stringify({ backup: toSyncBackup(data), merge });
  const response = await fetch("/api/training/sync", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body,
    // Leaving the app: keepalive lets the request finish after the page is gone (browsers cap it near 64 KB).
    keepalive: keepalive && body.length < 60000
  });
  const result = (await response.json()) as { ok?: boolean; record?: { updatedAt: string; backup: TrainingBackup }; message?: string };

  if (!response.ok || !result.ok || !result.record) {
    throw new Error(result.message ?? "Server sync push failed.");
  }

  return result.record;
}

export function TrainingApp() {
  const [data, setData] = useState<TrainingBackup | null>(null);
  // The latest data for sync callbacks that finish after later renders.
  const dataRef = useRef<TrainingBackup | null>(null);
  useEffect(() => { dataRef.current = data; }, [data]);
  // Errors go to the owner's admin console (2026-11-20).
  useEffect(() => installGlobalErrorReporting(), []);
  const [chosenDraftId, setChosenDraftId] = useState<string | null>(() => readChosenDraftId());
  const [authState, setAuthState] = useState<TrainingAuthState>({ status: "checking" });
  // Shared devices: a different account must choose what happens to the training log already on this device
  // before anything syncs (it could be someone else's).
  const [accountCheck, setAccountCheck] = useState<"pending" | "ok" | { other: string }>("pending");
  const [pendingContinue, setPendingContinue] = useState<{ draft: CustomWorkoutDraft; recent: WorkoutSession } | null>(null);
  const [syncState, setSyncState] = useState<TrainingSyncState>({ status: "idle", message: "Local first. Sign in to sync." });
  // A failed sync goes to the owner's admin console too (2026-11-20).
  useEffect(() => { if (syncState.status === "error") reportAppError("sync", syncState.message); }, [syncState.status, syncState.message]);
  const syncReadyRef = useRef(false);
  const lastSyncHashRef = useRef("");
  const personalExerciseSyncRevisionRef = useRef<string | null>(null);
  const syncResetInProgressRef = useRef(false);
  const syncGenerationRef = useRef(0);
  const syncWritesRef = useRef(new Set<Promise<unknown>>());
  const personalCommitRef = useRef(0);
  const personalPublishedRef = useRef(0);
  const importCommitRef = useRef(0);
  const importPublishedRef = useRef(0);
  const [activeTab, setActiveTab] = useState<Tab>("dashboard");
  const [dashboardPlanOpen, setDashboardPlanOpen] = useState(false);
  const completionFocusPending = useRef(false);
  const [configureAi, setConfigureAi] = useState(false);
  // The Profile tab survives a profile save (the screen remounts on save).
  const [profileStep, setProfileStep] = useState<ProfileStep | null>(null);
  const [activeBlockId, setActiveBlockId] = useState<TrainingBlockId>("cutRecomp");
  const [draftWorkout, setDraftWorkout] = useState<WorkoutSession>(() => createDraftWorkout("cutRecomp"));
  const [activeRestTimer, setActiveRestTimer] = useState<ActiveRestTimer | null>(() => readStoredRestTimer());
  const [restClockNow, setRestClockNow] = useState(() => Date.now());
  const [devicePreferences, setDevicePreferences] = useState<TrainingDevicePreferences>(() => readStoredDevicePreferences());
  const restAlertsEnabled = devicePreferences.restAlertsEnabled;
  const [restAlertStatus, setRestAlertStatus] = useState(() => (readStoredDevicePreferences().restAlertsEnabled ? "Rest alerts enabled." : "Rest alerts off."));
  const devicePreferencesRef = useRef(devicePreferences);
  const restAudioContextRef = useRef<AudioContext | null>(null);
  const restSoundBuffersRef = useRef<Map<RestAlertSoundCue["id"], AudioBuffer>>(new Map());
  const restSoundLoadPromiseRef = useRef<Promise<boolean> | null>(null);
  const restSoundSourcesRef = useRef<Array<{ source: AudioBufferSourceNode; timing: RestAlertSoundCue["timing"] }>>([]);
  const restSoundScheduleVersionRef = useRef(0);
  const restCuesPlayedRef = useRef<Set<string>>(new Set());
  // Where the scheduled rest sounds are anchored: wall clock vs audio clock at scheduling time. If the audio clock stops
  // (iOS suspends audio on interruptions) the sounds would all play late and at once; see checkRestSoundClock.
  const restSoundAnchorRef = useRef<{ wall: number; audio: number } | null>(null);
  const restSoundNeedsRescheduleRef = useRef(false);
  const previousRestRemainingRef = useRef<number | null>(null);
  const restAlertScheduledIdRef = useRef<string | null>(null);
  const wakeLockRef = useRef<{ release: () => Promise<void> } | null>(null);
  const [devTrainingNow, setDevTrainingNow] = useState<Date | null>(() => readStoredDevTrainingTime());
  const [exercisePicker, setExercisePicker] = useState<ExercisePickerState | null>(null);
  const [notice, setNotice] = useState("Loading local training data...");
  const [aiCoachResponse, setAiCoachResponse] = useState<CoachDraftResponse | null>(null);
  const [aiCoachBusy, setAiCoachBusy] = useState(false);
  const [aiCoachNotice, setAiCoachNotice] = useState<string | null>(null);
  const [aiCoachProgress, setAiCoachProgress] = useState<AiProgressState | null>(null);
  // Workout builder sheet: null = closed; initial pre-fills it (e.g. a template).
  const [builderState, setBuilderState] = useState<{ initial?: CustomWorkoutDraft } | null>(null);
  const [workoutAiResponse, setWorkoutAiResponse] = useState<CoachDraftResponse | null>(null);
  const [workoutAiBusy, setWorkoutAiBusy] = useState(false);
  const [workoutAiNotice, setWorkoutAiNotice] = useState<string | null>(null);
  const [workoutAiProgress, setWorkoutAiProgress] = useState<AiProgressState | null>(null);
  const [coachChatMessages, setCoachChatMessages] = useState<CoachChatMessage[]>([]);
  const [coachChatBusy, setCoachChatBusy] = useState(false);
  const [coachChatNotice, setCoachChatNotice] = useState<string | null>(null);
  const [coachChatProgress, setCoachChatProgress] = useState<AiProgressState | null>(null);
  const aiRequestHandlesRef = useRef<Partial<Record<AiRequestScope, AiRequestHandle>>>({});
  const nextSetRequestsRef = useRef(new Map<string, AbortController>());
  const workoutAiContextRef = useRef("");
  const aiPlanReadinessKeyRef = useRef<string | null>(null);
  const [libraryAiResponse, setLibraryAiResponse] = useState<LibraryExerciseAiResponse | null>(null);
  const [libraryAiBusy, setLibraryAiBusy] = useState(false);
  const [libraryAiNotice, setLibraryAiNotice] = useState<string | null>(null);
  const [nextSetSuggestions, setNextSetSuggestions] = useState<Record<string, NextSetSuggestionState>>({});
  const [momentumCelebration, setMomentumCelebration] = useState<{ points: number; title: string; milestone?: string } | null>(null);
  const [wallClock, setWallClock] = useState(() => new Date());
  useEffect(() => {
    const refresh = () => setWallClock(new Date());
    const interval = window.setInterval(refresh, 30000);
    document.addEventListener("visibilitychange", refresh);
    return () => { window.clearInterval(interval); document.removeEventListener("visibilitychange", refresh); };
  }, []);
  const trainingNow = useMemo(() => devTrainingNow ?? wallClock, [devTrainingNow, wallClock]);

  const celebrateMomentum = (before: TrainingBackup["gamification"], after: TrainingBackup["gamification"], points: number, title: string, force = false) => {
    if (points <= 0 || (after.preferences.momentumOff && !force)) return;
    const previousLevel = getMomentumTotals(before).level.name;
    const nextTotals = getMomentumTotals(after);
    const milestone = previousLevel !== nextTotals.level.name ? `${nextTotals.level.name} unlocked` : undefined;
    setMomentumCelebration({ points, title, milestone });
    if (typeof navigator !== "undefined" && "vibrate" in navigator) navigator.vibrate(milestone ? [40, 45, 80] : 35);
    if (after.preferences.celebrationSound && typeof window !== "undefined") {
      try {
        const context = new AudioContext();
        const oscillator = context.createOscillator();
        const gain = context.createGain();
        oscillator.frequency.setValueAtTime(milestone ? 660 : 520, context.currentTime);
        oscillator.frequency.exponentialRampToValueAtTime(milestone ? 1040 : 720, context.currentTime + 0.18);
        gain.gain.setValueAtTime(0.0001, context.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.12, context.currentTime + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + 0.24);
        oscillator.connect(gain).connect(context.destination);
        oscillator.start();
        oscillator.stop(context.currentTime + 0.25);
      } catch {
        // Visual celebration remains available when audio is blocked.
      }
    }
  };

  /**
   * Brings the account's copy into this device: records from other devices are added and stored here. After a push
   * the server copy already holds everything from this device; after a pull, this device pushes only if it has
   * something the server lacks. A reset on another device replaces this device's older copy.
   */
  const adoptServerBackup = async (serverBackup: TrainingBackup, after: "push" | "pull", pushed?: TrainingBackup) => {
    const current = dataRef.current;
    if (!current || syncResetInProgressRef.current) return;
    const localEpoch = readSyncEpoch();
    const serverEpoch = serverBackup.resetEpoch ?? "";
    if (serverEpoch > localEpoch) {
      writeSyncEpoch(serverEpoch);
      await importTrainingBackup(serverBackup);
      const loaded = await loadTrainingData();
      personalExerciseSyncRevisionRef.current = loaded.personalExerciseDefinitionsRevision ?? null;
      activateCustomExerciseLibrary(loaded);
      lastSyncHashRef.current = syncContentHash(loaded);
      setData(loaded);
      return;
    }
    // After a push the server already decided on personal exercises (with its revision check), unless they changed
    // here while the push was on its way.
    const definitionsUnchanged = (base: TrainingBackup) => !pushed || (personalExerciseDefinitionsContent(base.personalExerciseDefinitions) === personalExerciseDefinitionsContent(pushed.personalExerciseDefinitions) && (base.personalExerciseDefinitionsRevision ?? null) === (pushed.personalExerciseDefinitionsRevision ?? null));
    const combine = (base: TrainingBackup) => {
      const merged = mergeTrainingBackups({ ...base, resetEpoch: localEpoch || undefined }, serverBackup);
      return after === "push" && definitionsUnchanged(base)
        ? { ...merged, personalExerciseDefinitions: serverBackup.personalExerciseDefinitions ?? merged.personalExerciseDefinitions, personalExerciseDefinitionsRevision: serverBackup.personalExerciseDefinitionsRevision ?? null }
        : merged;
    };
    const merged = combine(current);
    personalExerciseSyncRevisionRef.current = merged.personalExerciseDefinitionsRevision ?? null;
    const serverHasEverything = after === "push" || syncContentHash(mergeTrainingBackups({ ...serverBackup, resetEpoch: localEpoch || undefined }, current)) === syncContentHash(serverBackup);
    lastSyncHashRef.current = serverHasEverything ? syncContentHash(merged) : "";
    const unchanged = syncContentHash(merged) === syncContentHash(current) && (merged.personalExerciseDefinitionsRevision ?? null) === (current.personalExerciseDefinitionsRevision ?? null);
    if (unchanged) {
      // Nothing new arrived, but an empty hash still has to trigger the push of this device's extras.
      if (!serverHasEverything) setData((latest) => (latest ? { ...latest } : latest));
      return;
    }
    activateCustomExerciseLibrary(merged);
    setData((latest) => (latest ? combine(latest) : latest));
    await persistMergedRecords(current, merged);
  };

  const pushTrainingBackup = async (backup: TrainingBackup, expectedRevision = personalExerciseSyncRevisionRef.current, isReset = false, keepalive = false) => {
    if (syncResetInProgressRef.current && !isReset) throw new Error("A data reset is in progress. Please wait.");
    const generation = syncGenerationRef.current;
    const operation = (async () => {
      const record = await pushServerTrainingBackup({ ...backup, personalExerciseDefinitions: backup.personalExerciseDefinitions ?? [], personalExerciseDefinitionsRevision: expectedRevision }, keepalive, !isReset);
      const revision = record.backup.personalExerciseDefinitionsRevision ?? null;
      // A reset waits for earlier writes and uses their acknowledged revision, without
      // granting that revision to retained pre-reset data or an obsolete render.
      personalExerciseSyncRevisionRef.current = revision;
      // The server merged this device's copy into the account's: take back anything another device added.
      if (!isReset && !keepalive && !syncResetInProgressRef.current && generation === syncGenerationRef.current) await adoptServerBackup(record.backup, "push", backup);
      return record;
    })();
    syncWritesRef.current.add(operation);
    try { return await operation; }
    finally { syncWritesRef.current.delete(operation); }
  };

  const saveMomentumState = async (state: TrainingBackup["gamification"]) => {
    setData((current) => current ? { ...current, gamification: state } : current);
    try {
      await saveGamification(state);
    } catch {
      setNotice("Momentum couldn't be stored on this device. Keep Spark open; it stays until you close the app.");
    }
  };

  useEffect(() => {
    if (!momentumCelebration) return;
    const timeout = window.setTimeout(() => setMomentumCelebration(null), momentumCelebration.milestone ? 3600 : 2200);
    return () => window.clearTimeout(timeout);
  }, [momentumCelebration]);

  const cancelAiRequest = async (scope: AiRequestScope) => {
    const handle = aiRequestHandlesRef.current[scope];
    if (!handle) return;
    handle.cancelled = true;
    handle.controller.abort();
    if (handle.jobId) {
      void fetch(handle.endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-training-ai-poll": "1" },
        body: JSON.stringify({ ...handle.payload, cancelJobId: handle.jobId })
      }).catch(() => undefined);
    }
    delete aiRequestHandlesRef.current[scope];
  };

  const unlockRestAudio = async () => {
    if (typeof window === "undefined") {
      return false;
    }

    try {
      let context = restAudioContextRef.current;
      if (!context || context.state === "closed") {
        context = new AudioContext();
        restAudioContextRef.current = context;
      }
      if (context.state !== "running") {
        await context.resume();
      }
      if (context.state === "running") void loadRestSoundBuffers(context);
      return context.state === "running";
    } catch {
      return false;
    }
  };

  const loadRestSoundBuffers = (context: AudioContext) => {
    if (restSoundBuffersRef.current.size === restAlertSoundCues.length) return Promise.resolve(true);
    if (restSoundLoadPromiseRef.current) return restSoundLoadPromiseRef.current;

    const loadPromise = Promise.all(restAlertSoundCues.map(async (cue) => {
      const response = await fetch(cue.path);
      if (!response.ok) throw new Error(`Could not load ${cue.id}`);
      const buffer = await context.decodeAudioData(await response.arrayBuffer());
      restSoundBuffersRef.current.set(cue.id, buffer);
    }))
      .then(() => true)
      .catch(() => false)
      .finally(() => {
        restSoundLoadPromiseRef.current = null;
      });
    restSoundLoadPromiseRef.current = loadPromise;
    return loadPromise;
  };

  const cancelRestSoundSequence = (preserveCompletion = false) => {
    restSoundScheduleVersionRef.current += 1;
    if (!preserveCompletion) restSoundAnchorRef.current = null;
    restSoundSourcesRef.current = restSoundSourcesRef.current.filter(({ source, timing }) => {
      if (preserveCompletion && timing === "start-at-zero") return true;
      try {
        source.stop();
        source.disconnect();
      } catch {
        // A source that has already ended needs no further cleanup.
      }
      return false;
    });
  };

  const scheduleRestSoundSequence = async (remainingAtCallSec: number) => {
    cancelRestSoundSequence();
    // Waiting for audio to unlock can take until the next tap on iOS: work from the finish time, not a stale number.
    const finishAt = Date.now() + remainingAtCallSec * 1000;
    if (devicePreferencesRef.current.restAlertStyle === "voice") return false;
    const scheduleVersion = restSoundScheduleVersionRef.current;
    const configuredVolume = devicePreferencesRef.current.alertVolume / 100;
    if (configuredVolume <= 0 || document.visibilityState !== "visible" || !await unlockRestAudio()) return false;

    const context = restAudioContextRef.current;
    if (!context || context.state !== "running" || !await loadRestSoundBuffers(context) || scheduleVersion !== restSoundScheduleVersionRef.current) return false;
    const remainingSec = (finishAt - Date.now()) / 1000;
    if (remainingSec <= 0.5) return false;

    for (const cue of restAlertSoundCues) {
      const buffer = restSoundBuffersRef.current.get(cue.id);
      if (!buffer) continue;
      const timing = getRestAlertSoundTiming({ ...cue, durationSec: buffer.duration }, remainingSec);
      if (timing.offsetSec >= buffer.duration) continue;

      const source = context.createBufferSource();
      const gain = context.createGain();
      source.buffer = buffer;
      gain.gain.value = Math.min(1, configuredVolume * (cue.volumeScale ?? 1));
      source.connect(gain).connect(context.destination);
      const tracked = { source, timing: cue.timing };
      restSoundSourcesRef.current.push(tracked);
      source.addEventListener("ended", () => {
        restSoundSourcesRef.current = restSoundSourcesRef.current.filter((item) => item !== tracked);
        source.disconnect();
      }, { once: true });
      source.start(context.currentTime + timing.delaySec, timing.offsetSec);
    }
    restSoundAnchorRef.current = { wall: Date.now(), audio: context.currentTime };
    restSoundNeedsRescheduleRef.current = false;
    return true;
  };

  /**
   * Keeps the rest sounds on time (design feedback 2026-11-19: alerts sometimes stayed silent, then all played at
   * once). Scheduled sounds follow the audio clock, which stops while iOS suspends audio. When the clock has stopped
   * or fallen behind real time, the sequence is cancelled and only what is still ahead is scheduled again; nothing
   * that was missed plays late.
   */
  const checkRestSoundClock = (remainingSec: number) => {
    const context = restAudioContextRef.current;
    const anchor = restSoundAnchorRef.current;
    if (!context || document.visibilityState !== "visible") return;
    const action = restSoundClockAction({
      scheduled: Boolean(anchor),
      audioRunning: context.state === "running",
      lagSec: anchor ? (Date.now() - anchor.wall) / 1000 - (context.currentTime - anchor.audio) : 0,
      remainingSec,
      needsReschedule: restSoundNeedsRescheduleRef.current
    });
    if (action === "keep" || action === "wait") return;
    cancelRestSoundSequence();
    restSoundNeedsRescheduleRef.current = action === "cancel";
    if (action === "reschedule") void scheduleRestSoundSequence(remainingSec);
  };

  const playRestBeep = async (remaining: number) => {
    if (devicePreferencesRef.current.restAlertStyle === "voice") return false;
    const configuredVolume = devicePreferencesRef.current.alertVolume / 100;
    const issuedAt = Date.now();
    if (configuredVolume <= 0 || !await unlockRestAudio()) {
      return false;
    }
    // A beep that waited for audio to come back (until the next tap on iOS) is skipped, never played late.
    if (Date.now() - issuedAt > 500) return false;

    const context = restAudioContextRef.current;
    if (!context || context.state !== "running") return false;
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = "triangle";
    // oscillator.frequency.value = remaining === 1 ? 1180 : remaining === 2 ? 1040 : remaining === 3 ? 900 : 760;
    oscillator.frequency.value = remaining === 1 ? 900 : remaining === 2 ? 900 : remaining === 3 ? 900 : 760;
    const volume = Math.min(1, configuredVolume);
    gain.gain.setValueAtTime(0.001, context.currentTime);
    gain.gain.exponentialRampToValueAtTime(volume, context.currentTime + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, context.currentTime + 0.42);
    oscillator.connect(gain).connect(context.destination);
    oscillator.start();
    oscillator.stop(context.currentTime + 0.44);
    return true;
  };

  const speakRestPhrase = (phrase: string) => {
    if (devicePreferencesRef.current.restAlertStyle === "tones") return false;
    const configuredVolume = devicePreferencesRef.current.alertVolume / 100;
    if (configuredVolume <= 0 || typeof window === "undefined" || !("speechSynthesis" in window) || typeof SpeechSynthesisUtterance === "undefined") {
      return false;
    }

    try {
      window.speechSynthesis.cancel();
      window.speechSynthesis.resume();
      const utterance = new SpeechSynthesisUtterance(phrase);
      utterance.volume = Math.min(1, configuredVolume);
      utterance.rate = phrase.length <= 2 ? 0.92 : 1;
      utterance.pitch = 1;
      window.speechSynthesis.speak(utterance);
      return true;
    } catch {
      return false;
    }
  };

  const playRestAlertCue = async (cue: RestAlertCue) => {
    if (document.visibilityState !== "visible" || !devicePreferencesRef.current.restAlertsEnabled) return;
    speakRestPhrase(cue.phrase);
    await playRestBeep(cue.thresholdSec);
  };

  const requestWorkoutWakeLock = async () => {
    if (!devicePreferencesRef.current.wakeLockEnabled || document.visibilityState !== "visible" || wakeLockRef.current || !("wakeLock" in navigator)) return false;
    try {
      wakeLockRef.current = await navigator.wakeLock.request("screen");
      return true;
    } catch {
      return false;
    }
  };

  const updateDevicePreferences = (patch: Partial<TrainingDevicePreferences>) => {
    setDevicePreferences((current) => {
      const next = { ...current, ...patch };
      devicePreferencesRef.current = next;
      if (typeof localStorage !== "undefined") {
        localStorage.setItem(DEVICE_PREFERENCES_STORAGE_KEY, JSON.stringify(next));
        localStorage.setItem(REST_ALERTS_STORAGE_KEY, next.restAlertsEnabled ? "true" : "false");
      }
      return next;
    });
  };

  const configureRestAlerts = async (enabled = true) => {
    updateDevicePreferences({ restAlertsEnabled: enabled });
    if (!enabled) {
      setRestAlertStatus("Rest alerts off.");
      if (activeRestTimer) void cancelRestNotification(activeRestTimer);
      return;
    }
    const alertStyle = devicePreferencesRef.current.restAlertStyle;
    const audioReady = alertStyle === "voice" || await unlockRestAudio();
    let pushReady = false;
    if (typeof window !== "undefined" && "Notification" in window && "serviceWorker" in navigator && "PushManager" in window) {
      const permission = Notification.permission === "default" ? await Notification.requestPermission() : Notification.permission;
      if (permission === "granted") {
        try {
          const configResponse = await fetch("/api/training/rest-alert", { cache: "no-store" });
          const config = await configResponse.json() as { ok?: boolean; supported?: boolean; publicKey?: string };
          if (configResponse.ok && config.supported && config.publicKey) {
            const registration = await navigator.serviceWorker.ready;
            const subscription = await registration.pushManager.getSubscription() ?? await registration.pushManager.subscribe({
              userVisibleOnly: true,
              applicationServerKey: urlBase64ToUint8Array(config.publicKey)
            });
            const saveResponse = await fetch("/api/training/rest-alert", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ action: "subscribe", subscription: subscription.toJSON() })
            });
            pushReady = saveResponse.ok;
          }
        } catch {
          pushReady = false;
        }
      }
    }

    setRestAlertStatus(
      pushReady
        ? `Rest alerts on: ${alertStyle === "both" ? "voice and tones" : alertStyle} while visible, notification while locked.`
        : audioReady
          ? `${alertStyle === "both" ? "Voice and tones are" : `${alertStyle === "voice" ? "Voice is" : "Tones are"}`} ready. Locked-screen push is unavailable on this device.`
          : "Alerts are saved, but this browser has not unlocked audio or notifications yet."
    );
    if (devicePreferencesRef.current.wakeLockEnabled) void requestWorkoutWakeLock();
  };

  const testRestAlert = async () => {
    const alertStyle = devicePreferencesRef.current.restAlertStyle;
    const audioReady = alertStyle === "voice" || await unlockRestAudio();
    if (!audioReady) {
      setRestAlertStatus("Sound could not start. Check browser audio and silent-mode settings.");
      return;
    }
    const voiceCue = restAlertCues.find((cue) => cue.thresholdSec === 10);
    if (voiceCue) void playRestAlertCue(voiceCue);
    void scheduleRestSoundSequence(10);
    restAlertCues.filter((cue) => cue.kind === "countdown").forEach((cue) => {
      window.setTimeout(() => void playRestAlertCue(cue), (10 - cue.thresholdSec) * 1000);
    });
    setRestAlertStatus(`Testing ${alertStyle === "both" ? "voice and tones" : alertStyle} at ${devicePreferencesRef.current.alertVolume}% volume.`);
  };

  const restAlertId = (timer: ActiveRestTimer) => timer.alertId ?? `${timer.workoutSessionId}-${timer.setId}-${timer.startedAt}`;
  const restCueId = (timer: ActiveRestTimer) => timer.cueId ?? `${timer.workoutSessionId}-${timer.setId}-${timer.startedAt}`;

  const scheduleRestNotification = async (timer: ActiveRestTimer) => {
    if (typeof Notification === "undefined" || Notification.permission !== "granted" || timer.status !== "running") return;
    const alertId = restAlertId(timer);
    if (restAlertScheduledIdRef.current === alertId) return;
    restAlertScheduledIdRef.current = alertId;
    const dueAt = new Date(timer.startedAt + timer.durationSec * 1000).toISOString();
    try {
      const response = await fetch("/api/training/rest-alert", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "schedule",
          id: alertId,
          timerKey: restCueId(timer),
          dueAt,
          title: "Rest complete",
          body: `${timer.exerciseName} set ${timer.setNumber}: start the next set when ready.`,
          visibility: document.visibilityState === "hidden" ? "hidden" : "visible"
        })
      });
      const result = await response.json() as { queued?: boolean };
      if (!response.ok || !result.queued) setRestAlertStatus("Voice, pings, and wake lock are on; server push is unavailable here.");
      if (document.visibilityState === "hidden") await updateRestAlertVisibility(timer, "hidden");
    } catch {
      setRestAlertStatus("Voice, pings, and wake lock are on; locked-screen push could not be scheduled.");
    }
  };

  const cancelRestNotification = async (timer: ActiveRestTimer) => {
    const id = restAlertId(timer);
    const wasScheduled = restAlertScheduledIdRef.current === id;
    if (wasScheduled) restAlertScheduledIdRef.current = null;
    // Nothing to cancel on the server when alerts are off and none was scheduled (Grok round 1).
    if (!devicePreferencesRef.current.restAlertsEnabled && !wasScheduled) return;
    await fetch("/api/training/rest-alert", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "cancel", id, timerKey: restCueId(timer) })
    }).catch(() => undefined);
  };

  const updateRestAlertVisibility = async (timer: ActiveRestTimer, visibility: "hidden" | "visible") => {
    if (!devicePreferencesRef.current.restAlertsEnabled) return;
    await fetch("/api/training/rest-alert", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "visibility", id: restAlertId(timer), visibility })
    }).catch(() => undefined);
  };

  useEffect(() => {
    let mounted = true;

    const offlineOnly = () => {
      setAuthState({ status: "offlineOnly", message: "Offline-only mode. AI and sync are locked." });
      setSyncState({ status: "offline", message: "Offline-only mode. Local data stays on this device." });
    };
    if (hasStoredOfflineMode()) {
      // Offline-only mode, unless the person has since signed in (e.g. through an emailed link).
      fetchTrainingAuthStatus()
        .then((state) => {
          if (!mounted) return;
          if (state.status === "authenticated" && state.user?.via === "account") {
            setStoredOfflineMode(false);
            setAuthState(state);
          } else offlineOnly();
        })
        .catch(() => { if (mounted) offlineOnly(); });
    } else {
      fetchTrainingAuthStatus()
        .then((state) => {
          if (mounted) {
            setAuthState(state);
          }
        })
        .catch(() => {
          if (!mounted) {
            return;
          }

          setAuthState(hasStoredAuthMarker() ? { status: "offline", message: "Offline. Using local training data." } : { status: "unauthenticated", configured: true, message: "Sign in when online to sync and use AI." });
          setSyncState({ status: "offline", message: "Offline. Local data stays available." });
        });
    }

    loadTrainingData()
      .then((loaded) => {
        if (!mounted) {
          return;
        }
        personalExerciseSyncRevisionRef.current = loaded.personalExerciseDefinitionsRevision ?? null;
        activateCustomExerciseLibrary(loaded);
        setData(loaded);
        const recommended = recommendTrainingBlock(loaded.profile, loaded.workouts);
        const currentTrainingNow = readStoredDevTrainingTime() ?? new Date();
        const storedDraft = readStoredDraftWorkout(currentTrainingNow);
        const nextBlockId = storedDraft?.blockId ?? recommended;
        setActiveBlockId(nextBlockId);
        setDraftWorkout(storedDraft ?? createPersonalizedDraftFromData(loaded, nextBlockId, undefined, currentTrainingNow));
        const restoredTab = restoreTab(storedDraft);
        setActiveTab(restoredTab);
        if (restoredTab === "workout" && storedDraft) setChosenDraftId(storedDraft.id);
        setNotice("");
      })
      .catch(() => {
        if (!mounted) {
          return;
        }
        const fallback = createFreshTrainingData();
        activateCustomExerciseLibrary(fallback);
        setData(fallback);
        const recommended = recommendTrainingBlock(fallback.profile, fallback.workouts);
        const currentTrainingNow = readStoredDevTrainingTime() ?? new Date();
        const storedDraft = readStoredDraftWorkout(currentTrainingNow);
        const nextBlockId = storedDraft?.blockId ?? recommended;
        setActiveBlockId(nextBlockId);
        setDraftWorkout(storedDraft ?? createPersonalizedDraftFromData(fallback, nextBlockId, undefined, currentTrainingNow));
        const restoredTab = restoreTab(storedDraft);
        setActiveTab(restoredTab);
        if (restoredTab === "workout" && storedDraft) setChosenDraftId(storedDraft.id);
        setNotice("This browser can't store training data, so nothing is kept after you close Spark. Try another browser or turn off private mode.");
      });

    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    if (data) {
      activateCustomExerciseLibrary(data);
    }
  }, [data]);

  useEffect(() => {
    if (!data || authState.status !== "authenticated") return;
    const user = authState.user;
    const timer = window.setTimeout(() => {
      if (!user) { setAccountCheck("ok"); return; }
      const key = accountKeyFor(user);
      const stored = readStoredAccountKey();
      const hasLocalLog = data.workouts.length > 0 || data.readiness.length > 0;
      if (!stored || stored === key || !hasLocalLog) {
        writeStoredAccountKey(key);
        setAccountCheck("ok");
      } else {
        setAccountCheck({ other: stored });
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, [authState, data]);

  useEffect(() => {
    if (!data || authState.status !== "authenticated" || accountCheck !== "ok" || syncReadyRef.current || syncResetInProgressRef.current) {
      return;
    }

    let cancelled = false;
    const generation = syncGenerationRef.current;
    setSyncState({ status: "syncing", message: "Checking server copy..." });

    fetchServerTrainingBackup()
      .then(async (record) => {
        if (cancelled || syncResetInProgressRef.current || generation !== syncGenerationRef.current) {
          return;
        }

        // Different copies on this device and the server are merged (nothing is dropped), never left waiting.
        if (record?.backup && !hasMeaningfulTrainingData(data)) {
          writeSyncEpoch(record.backup.resetEpoch ?? "");
          await importTrainingBackup(record.backup);
          const loaded = await loadTrainingData();
          if (cancelled || syncResetInProgressRef.current || generation !== syncGenerationRef.current) {
            return;
          }

          personalExerciseSyncRevisionRef.current = loaded.personalExerciseDefinitionsRevision ?? null;
          activateCustomExerciseLibrary(loaded);
          setData(loaded);
          const recommended = recommendTrainingBlock(loaded.profile, loaded.workouts);
          setActiveBlockId(recommended);
          setDraftWorkout(createPersonalizedDraftFromData(loaded, recommended));
          setActiveTab(readStoredTab(Boolean(readStoredDraftWorkout())));
          lastSyncHashRef.current = syncContentHash(loaded);
          setSyncState({ status: "synced", message: "Pulled latest server copy.", lastSyncedAt: record.updatedAt });
        } else {
          const differed = Boolean(record?.backup) && syncContentHash(record!.backup) !== syncContentHash(data);
          const pushed = await pushTrainingBackup(data);
          if (cancelled || syncResetInProgressRef.current || generation !== syncGenerationRef.current) {
            return;
          }

          setSyncState({ status: "synced", message: !record ? "Created server copy." : differed ? "Synced: this device and your account are merged." : "Server copy is up to date.", lastSyncedAt: pushed.updatedAt });
        }
        syncReadyRef.current = true;
      })
      .catch((error: Error) => {
        if (!cancelled && !syncResetInProgressRef.current && generation === syncGenerationRef.current) {
          syncReadyRef.current = false;
          setSyncState({ status: "error", message: error.message || "Server sync failed. Local data is still safe." });
        }
      });

    return () => {
      cancelled = true;
    };
  }, [accountCheck, authState.status, data]);

  useEffect(() => {
    if (!data || authState.status !== "authenticated" || !syncReadyRef.current || syncResetInProgressRef.current) {
      return;
    }

    const generation = syncGenerationRef.current;
    const syncHash = syncContentHash(data);
    if (syncHash === lastSyncHashRef.current) {
      return;
    }

    const timeout = window.setTimeout(() => {
      if (syncResetInProgressRef.current || generation !== syncGenerationRef.current || !syncReadyRef.current) return;
      if (typeof navigator !== "undefined" && !navigator.onLine) {
        setSyncState({ status: "offline", message: "Offline. Changes will sync when you are back online." });
        return;
      }

      setSyncState({ status: "syncing", message: "Syncing server copy..." });
      pushTrainingBackup(data)
        .then((record) => {
          if (syncResetInProgressRef.current || generation !== syncGenerationRef.current) return;
          setSyncState({ status: "synced", message: "Synced to server.", lastSyncedAt: record.updatedAt });
        })
        .catch((error: Error) => {
          if (syncResetInProgressRef.current || generation !== syncGenerationRef.current) return;
          setSyncState({ status: "error", message: error.message || "Server sync failed. Local data is still safe." });
        });
    }, 1400);

    return () => window.clearTimeout(timeout);
  }, [authState.status, data]);

  // Hiding or leaving the app pushes unsynced changes right away instead of waiting for the debounce (Grok round 2:
  // a sauna log was missing when the account was opened in another browser right after).
  const flushSyncRef = useRef<() => void>(() => undefined);
  const pullSyncRef = useRef<() => void>(() => undefined);
  useEffect(() => {
    // Coming back to the app picks up what other devices synced meanwhile (merged, nothing here is dropped).
    pullSyncRef.current = () => {
      if (!dataRef.current || authState.status !== "authenticated" || !syncReadyRef.current || syncResetInProgressRef.current) return;
      if (typeof navigator !== "undefined" && !navigator.onLine) return;
      const generation = syncGenerationRef.current;
      fetchServerTrainingBackup()
        .then(async (record) => {
          if (!record?.backup || generation !== syncGenerationRef.current || syncResetInProgressRef.current) return;
          await adoptServerBackup(record.backup, "pull");
        })
        .catch(() => undefined);
    };
    flushSyncRef.current = () => {
      if (!data || authState.status !== "authenticated" || !syncReadyRef.current || syncResetInProgressRef.current) return;
      if (typeof navigator !== "undefined" && !navigator.onLine) return;
      const hash = syncContentHash(data);
      if (hash === lastSyncHashRef.current) return;
      const generation = syncGenerationRef.current;
      pushTrainingBackup(data, undefined, false, true)
        .then((record) => {
          if (generation !== syncGenerationRef.current) return;
          lastSyncHashRef.current = hash;
          setSyncState({ status: "synced", message: "Synced to server.", lastSyncedAt: record.updatedAt });
        })
        .catch(() => undefined);
    };
  });
  useEffect(() => {
    const flush = () => { if (document.visibilityState === "hidden") flushSyncRef.current(); else pullSyncRef.current(); };
    const leave = () => flushSyncRef.current();
    document.addEventListener("visibilitychange", flush);
    window.addEventListener("pagehide", leave);
    return () => { document.removeEventListener("visibilitychange", flush); window.removeEventListener("pagehide", leave); };
  }, []);

  useEffect(() => {
    if (typeof localStorage === "undefined") {
      return;
    }

    if (activeRestTimer) {
      localStorage.setItem(REST_TIMER_STORAGE_KEY, JSON.stringify(activeRestTimer));
    } else {
      localStorage.removeItem(REST_TIMER_STORAGE_KEY);
    }
  }, [activeRestTimer]);

  useEffect(() => {
    if (!data || typeof localStorage === "undefined") {
      return;
    }

    localStorage.setItem(WORKOUT_DRAFT_STORAGE_KEY, JSON.stringify(draftWorkout));
  }, [data, draftWorkout]);

  useEffect(() => {
    if (!data || typeof localStorage === "undefined") {
      return;
    }

    localStorage.setItem(ACTIVE_TAB_STORAGE_KEY, activeTab);
  }, [activeTab, data]);

  useEffect(() => {
    if (activeTab !== "dashboard" || !completionFocusPending.current) return;
    const receipt = document.querySelector<HTMLElement>('[data-testid="workout-completion-receipt"]');
    if (!receipt) return;
    // Only the finish transition moves focus; later Today updates keep the user's position.
    completionFocusPending.current = false;
    receipt.focus({ preventScroll: true });
    receipt.scrollIntoView({ block: "center", behavior: "instant" });
  }, [activeTab, data]);

  useEffect(() => {
    if (!activeRestTimer || activeRestTimer.status !== "running") {
      previousRestRemainingRef.current = null;
      return;
    }

    previousRestRemainingRef.current = getRestTimerRemaining(activeRestTimer, Date.now());
    const interval = window.setInterval(() => {
      const now = Date.now();
      const remainingExact = Math.max(0, (activeRestTimer.startedAt + activeRestTimer.durationSec * 1000 - now) / 1000);
      const previous = previousRestRemainingRef.current ?? remainingExact;
      setRestClockNow(now);
      if (devicePreferencesRef.current.restAlertsEnabled && document.visibilityState === "visible") {
        const cuePrefix = `${restCueId(activeRestTimer)}-`;
        const playedCueIds = new Set(Array.from(restCuesPlayedRef.current)
          .filter((key) => key.startsWith(cuePrefix))
          .map((key) => key.slice(cuePrefix.length)));
        const cue = getCrossedRestAlertCue(previous, remainingExact, activeRestTimer.durationSec, playedCueIds);
        if (cue) {
          restCuesPlayedRef.current.add(`${cuePrefix}${cue.id}`);
          void playRestAlertCue(cue);
        }
      }
      previousRestRemainingRef.current = remainingExact;
      if (devicePreferencesRef.current.restAlertsEnabled) checkRestSoundClock(remainingExact);
      setActiveRestTimer((current) => {
        if (!current || current.status !== "running") {
          return current;
        }

        return getRestTimerRemaining(current, now) <= 0 ? null : current;
      });
    }, 200);

    return () => window.clearInterval(interval);
    // Cue playback reads the latest device preferences through refs without restarting the timer loop.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeRestTimer]);

  const muscleScores = useMemo(() => (data ? scoreMuscleStimulus(data.workouts, exercises, trainingNow, activeBlockId) : []), [activeBlockId, data, trainingNow]);
  const allCardio = useMemo(() => data ? collectCardioSessions(data.cardio, data.workouts, exercises) : [], [data]);
  const weeklyCardio = useMemo(() => (data ? summarizeWeeklyCardio(allCardio, trainingNow) : null), [data, allCardio, trainingNow]);
  const todaysReadiness = useMemo(() => (data ? getTodaysReadiness(data.readiness, trainingNow, data.profile.preferredSessionMin) : null), [data, trainingNow]);
  const liveContextRef = useRef({ workout: draftWorkout, readiness: todaysReadiness, profile: data?.profile });
  useEffect(() => { liveContextRef.current = { workout: draftWorkout, readiness: todaysReadiness, profile: data?.profile }; }, [draftWorkout, todaysReadiness, data?.profile]);
  useEffect(() => () => { nextSetRequestsRef.current.forEach((controller) => controller.abort()); }, []);
  const recentMuscleRecovery = useMemo(() => (data && todaysReadiness ? buildRecentMuscleRecovery(data.workouts, todaysReadiness, exercises, trainingNow) : null), [data, todaysReadiness, trainingNow]);
  const trainingContext = useMemo(
    () =>
      data && todaysReadiness
        ? buildTrainingContext({
          profile: data.profile,
          activeBlockId,
          workouts: data.workouts,
          cardio: collectCardioSessions(data.cardio, data.workouts, exercises),
          recovery: data.recovery,
          metrics: data.metrics,
          readiness: todaysReadiness,
          muscleScores,
          now: trainingNow
        })
        : null,
    [activeBlockId, data, muscleScores, todaysReadiness, trainingNow]
  );
  const plan = useMemo(() => (data ? buildWeeklyPlan(data.profile, activeBlockId, trainingNow, trainingContext ?? undefined) : null), [activeBlockId, data, trainingContext, trainingNow]);
  const todaysCoachNote = useMemo(() => (data ? getTodaysCoachNote(data.coachNotes, trainingNow) : null), [data, trainingNow]);
  const adaptiveDecision = useMemo(
    () =>
      data && plan && todaysReadiness
        ? buildAdaptiveCoachDecision({
          profile: data.profile,
          activeBlockId,
          plan,
          workouts: data.workouts,
          cardio: collectCardioSessions(data.cardio, data.workouts, exercises),
          recovery: data.recovery,
          metrics: data.metrics,
          readiness: todaysReadiness,
          muscleScores,
          recentMuscleRecovery: recentMuscleRecovery ?? undefined,
          trainingContext: trainingContext ?? undefined,
          now: trainingNow
        })
        : null,
    [activeBlockId, data, muscleScores, plan, recentMuscleRecovery, todaysReadiness, trainingContext, trainingNow]
  );
  const recommendedDraftPreview = useMemo(() => (data ? createPersonalizedDraftFromData(data, activeBlockId, undefined, trainingNow) : null), [activeBlockId, data, trainingNow]);
  const alternativeDraftPreviews = useMemo(() => data && adaptiveDecision ? Object.fromEntries(adaptiveDecision.options.filter((option) => option.id !== adaptiveDecision.recommendedOptionId).map((option) => [option.id, createPersonalizedDraftFromData(data, activeBlockId, option, trainingNow)])) : {}, [activeBlockId, adaptiveDecision, data, trainingNow]);
  const effectiveRecommendedDraft = (aiCoachResponse?.previewOnly ? undefined : aiCoachResponse?.workoutDraft) ?? recommendedDraftPreview;
  const activeRestRemainingSec = activeRestTimer ? getRestTimerRemaining(activeRestTimer, restClockNow) : 0;

  useEffect(() => {
    if (!activeRestTimer) {
      restCuesPlayedRef.current.clear();
      restAlertScheduledIdRef.current = null;
      previousRestRemainingRef.current = null;
      if (typeof window !== "undefined" && "speechSynthesis" in window) window.speechSynthesis.cancel();
      return;
    }

    const cuePrefix = `${restCueId(activeRestTimer)}-`;
    restCuesPlayedRef.current.forEach((key) => {
      if (!key.startsWith(cuePrefix)) {
        restCuesPlayedRef.current.delete(key);
      }
    });
  }, [activeRestTimer]);

  useEffect(() => {
    if (!restAlertsEnabled || activeTab !== "workout" || devicePreferences.restAlertStyle === "voice") return;
    const refreshAudio = () => void unlockRestAudio();
    window.addEventListener("pointerdown", refreshAudio, { capture: true, passive: true });
    window.addEventListener("keydown", refreshAudio, { capture: true });
    return () => {
      window.removeEventListener("pointerdown", refreshAudio, { capture: true });
      window.removeEventListener("keydown", refreshAudio, { capture: true });
    };
    // Audio setup uses the latest preferences and buffers through refs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab, devicePreferences.restAlertStyle, restAlertsEnabled]);

  useEffect(() => {
    if (devicePreferences.restAlertStyle === "tones" && typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
  }, [devicePreferences.restAlertStyle]);

  useEffect(() => {
    if (!devicePreferences.wakeLockEnabled || activeTab !== "workout") {
      void wakeLockRef.current?.release().catch(() => undefined);
      wakeLockRef.current = null;
    }

    if (activeTab === "workout" && devicePreferences.wakeLockEnabled) void requestWorkoutWakeLock();
  }, [activeTab, devicePreferences.wakeLockEnabled]);

  useEffect(() => {
    if (!restAlertsEnabled || !activeRestTimer || activeRestTimer.status !== "running") return;
    restAlertScheduledIdRef.current = null;
    const timeout = window.setTimeout(() => void scheduleRestNotification(activeRestTimer), 0);
    return () => window.clearTimeout(timeout);
    // Schedule changes whenever the due time changes after pause or added rest.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeRestTimer?.alertId, activeRestTimer?.durationSec, activeRestTimer?.startedAt, activeRestTimer?.status, restAlertsEnabled]);

  useEffect(() => {
    if (!restAlertsEnabled || !activeRestTimer || activeRestTimer.status !== "running") return;
    void scheduleRestSoundSequence(getRestTimerRemaining(activeRestTimer, Date.now()));
    return () => {
      const restFinishedNaturally = getRestTimerRemaining(activeRestTimer, Date.now()) <= 0;
      cancelRestSoundSequence(restFinishedNaturally);
    };
    // Sounds are rebuilt from the absolute finish time after pause, resume, added time, or a volume change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeRestTimer?.alertId, activeRestTimer?.durationSec, activeRestTimer?.startedAt, activeRestTimer?.status, devicePreferences.alertVolume, devicePreferences.restAlertStyle, restAlertsEnabled]);

  useEffect(() => {
    if (activeTab !== "workout") return;

    const handleVisibility = () => {
      if (document.visibilityState === "visible") {
        if (activeRestTimer) void updateRestAlertVisibility(activeRestTimer, "visible");
        if (restAlertsEnabled && activeRestTimer?.status === "running") {
          void scheduleRestSoundSequence(getRestTimerRemaining(activeRestTimer, Date.now()));
        }
        if (devicePreferencesRef.current.wakeLockEnabled) void requestWorkoutWakeLock();
      } else {
        cancelRestSoundSequence();
        wakeLockRef.current = null;
        if (activeRestTimer?.status === "running") void updateRestAlertVisibility(activeRestTimer, "hidden");
      }
    };
    document.addEventListener("visibilitychange", handleVisibility);
    const heartbeat = window.setInterval(() => {
      if (document.visibilityState === "visible" && activeRestTimer?.status === "running") {
        void updateRestAlertVisibility(activeRestTimer, "visible");
      }
    }, 15000);
    return () => {
      document.removeEventListener("visibilitychange", handleVisibility);
      window.clearInterval(heartbeat);
    };
    // These helpers intentionally use the current timer snapshot owned by this effect.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeRestTimer, activeTab]);

  useEffect(() => {
    if (!devicePreferences.portraitLockEnabled || activeTab !== "workout") {
      const orientation = screen.orientation as ScreenOrientation & { unlock?: () => void };
      orientation?.unlock?.();
      return;
    }
    const orientation = screen.orientation as ScreenOrientation & { lock?: (orientation: string) => Promise<void> };
    void orientation?.lock?.("portrait-primary").catch(() => undefined);
  }, [activeTab, devicePreferences.portraitLockEnabled]);

  // First login (accounts, user request 2026-11-19): once the account's server copy has been checked, a brand-new
  // account gets the setup flow. Accounts that already have training data never see it.
  const [onboardingOpen, setOnboardingOpen] = useState(false);
  const [assessmentIntroOpen, setAssessmentIntroOpen] = useState(false);
  const [staleDismissedId, setStaleDismissedId] = useState<string | null>(null);
  const [pendingCheckIn, setPendingCheckIn] = useState(false);
  const [welcomedUpgradeId, setWelcomedUpgradeId] = useState<string | null>(null);
  const markWorkoutChosen = (id: string | null) => {
    setChosenDraftId(id);
    try { if (id) localStorage.setItem(CHOSEN_DRAFT_KEY, id); else localStorage.removeItem(CHOSEN_DRAFT_KEY); } catch { /* storage unavailable */ }
  };
  const onboardingShownRef = useRef(false);
  const accountSignedIn = authState.status === "authenticated" && authState.user?.via === "account";
  const syncSettled = accountSignedIn && accountCheck === "ok" && (syncState.status === "synced" || syncState.status === "error");
  useEffect(() => {
    if (!data || !syncSettled || data.profile.setupCompletedAt) return;
    // Deferred a tick, like the account check above, so the state change happens outside the effect body.
    const timer = window.setTimeout(() => {
      if (hasMeaningfulTrainingData(data)) {
        const profile = { ...data.profile, setupCompletedAt: new Date().toISOString() };
        setData((current) => (current ? { ...current, profile } : current));
        void saveProfile(profile).catch(() => undefined);
        return;
      }
      if (onboardingShownRef.current) return;
      onboardingShownRef.current = true;
      setOnboardingOpen(true);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [data, syncSettled]);

  // "Coach is learning you" and its one-time reward: Momentum points, and for accounts on a plan a Premium week.
  const calibration = useMemo(() => (data ? getCoachCalibration(data, exercises, trainingNow) : null), [data, trainingNow]);
  useEffect(() => { setReactionCalibration(calibration?.percent); }, [calibration?.percent]);
  useEffect(() => {
    if (!data || calibration?.level !== "calibrated") return;
    if (data.gamification.completions.some((item) => item.id === CALIBRATION_COMPLETION_ID)) return;
    const result = awardCalibrationPoints(data.gamification, CALIBRATION_REWARD_POINTS, new Date());
    if (!result.awarded) return;
    const timer = window.setTimeout(() => {
      void saveMomentumState(result.state);
      celebrateMomentum(data.gamification, result.state, result.awarded, "Coach calibrated", true);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [calibration?.level, data]);
  const rewardAttemptsRef = useRef(0);
  const rewardInFlightRef = useRef(false);
  useEffect(() => {
    const user = authState.status === "authenticated" ? authState.user : undefined;
    if (calibration?.level !== "calibrated" || !user || user.via !== "account" || user.admin !== false || user.ai?.rewardEarned) return;
    if (syncState.status !== "synced" || rewardInFlightRef.current || rewardAttemptsRef.current >= 3) return;
    rewardInFlightRef.current = true;
    rewardAttemptsRef.current += 1;
    void fetch("/api/training/plan/calibration-reward", { method: "POST" })
      .then(async (response) => {
        const body = (await response.json().catch(() => null)) as { ok?: boolean; granted?: boolean; waiting?: boolean; message?: string } | null;
        // Calibrated, but the Premium week waits for training on a few different days: say so, once a session.
        if (body?.waiting && body.message) { rewardAttemptsRef.current = 3; setNotice(body.message); return; }
        if (!response.ok || !body?.ok) return;
        if (body.granted) setNotice(`Premium coach unlocked for ${CALIBRATION_REWARD_DAYS} days. Enjoy the sharper plans.`);
        setAuthState(await fetchTrainingAuthStatus());
      })
      .catch(() => undefined)
      .finally(() => { rewardInFlightRef.current = false; });
  }, [authState, calibration?.level, syncState]);

  if (!data || !plan || !weeklyCardio || !todaysReadiness || !todaysCoachNote || !adaptiveDecision) {
    return (
      <main id="main-content" tabIndex={-1} className="training-app training-app--loading">
        <TrainingPwaRegistrar />
        <div className="training-loading">
          <h1><SparkLogo /></h1>
          <p>{notice}</p>
        </div>
      </main>
    );
  }

  const signIn = async (code: string) => {
    await loginTraining(code);
    setStoredOfflineMode(false);
    setAuthState({ status: "authenticated", configured: true });
    setSyncState({ status: "syncing", message: "Signing in and checking server copy..." });
    syncReadyRef.current = false;
    setNotice("");
  };

  /** Local development only: this browser's copy is cleared and a brand-new account signs in, then setup starts. */
  const startNewTestAccount = async () => {
    if (activeRestTimer) await cancelRestNotification(activeRestTimer);
    await clearTrainingRuntimeState();
    await deleteTrainingDatabase().catch(() => undefined);
    try { localStorage.removeItem(ACCOUNT_KEY_STORAGE); } catch { /* storage unavailable */ }
    setStoredOfflineMode(false);
    const result = await accountSignIn("dev-account", { redirect: false });
    if (result?.error) {
      setNotice("Couldn't create a test account. Is the dev server running in development mode?");
      return;
    }
    window.location.replace(`/training?fresh=${Date.now()}`);
  };

  const continueOffline = () => {
    setStoredOfflineMode(true);
    setAuthState({ status: "offlineOnly", message: "Offline-only mode. AI and sync are locked." });
    setSyncState({ status: "offline", message: "Offline-only mode. Local data stays on this device." });
    setNotice("Offline-only mode. Sign in from Profile to sync or use AI.");
  };

  const signOut = async () => {
    if (activeRestTimer) await cancelRestNotification(activeRestTimer);
    await logoutTraining();
    setStoredOfflineMode(false);
    syncReadyRef.current = false;
    lastSyncHashRef.current = "";
    setAuthState({ status: "unauthenticated", configured: true, message: "Signed out." });
    setSyncState({ status: "idle", message: "Signed out. Local data remains on this device." });
    setNotice("Signed out. AI and server sync are locked.");
  };

  const syncNow = async () => {
    if (syncResetInProgressRef.current) return;
    const generation = syncGenerationRef.current;
    if (authState.status !== "authenticated") {
      setNotice("Sign in to sync with the server.");
      return;
    }

    setSyncState({ status: "syncing", message: "Syncing server copy..." });
    try {
      // This device and the account's copy are merged both ways; nothing on either side is dropped.
      const record = await pushTrainingBackup(data);
      if (syncResetInProgressRef.current || generation !== syncGenerationRef.current) return;
      syncReadyRef.current = true;
      setSyncState({ status: "synced", message: "Synced to server.", lastSyncedAt: record.updatedAt });
    } catch (error) { if (!syncResetInProgressRef.current && generation === syncGenerationRef.current) setSyncState({ status: "error", message: error instanceof Error ? error.message : "Sync failed. Local history is unchanged." }); }
  };

  const restoreServerCopy = async () => {
    if (syncResetInProgressRef.current) return;
    let generation = syncGenerationRef.current;
    try {
      const remote = await fetchServerTrainingBackup();
      if (syncResetInProgressRef.current || generation !== syncGenerationRef.current) return;
      if (!remote) { setNotice("There is no server history to restore."); return; }
      if (!window.confirm("Replace this device's training log with your account's copy? Anything only on this device is removed.")) return;
      // Replies to pushes sent before this point describe the old log; they must not be merged into the restored one.
      syncGenerationRef.current += 1;
      generation = syncGenerationRef.current;
      if (await importBackup(new File([JSON.stringify(remote.backup)], "server-backup.json", { type: "application/json" }))) {
        writeSyncEpoch(remote.backup.resetEpoch ?? "");
        lastSyncHashRef.current = syncContentHash(remote.backup);
        syncReadyRef.current = true;
        setSyncState({ status: "synced", message: "Server history restored.", lastSyncedAt: remote.updatedAt });
        setNotice("Server history restored.");
      }
    } catch { if (!syncResetInProgressRef.current && generation === syncGenerationRef.current) setSyncState({ status: "error", message: "Could not restore the server copy. Local history is unchanged." }); }
  };

  if (authState.status === "checking") {
    return (
      <main id="main-content" tabIndex={-1} className="training-app training-app--loading">
        <TrainingPwaRegistrar />
        <div className="training-loading">
          <h1><SparkLogo /></h1>
          <p>Checking training access...</p>
        </div>
      </main>
    );
  }

  if (authState.status === "unauthenticated" || authState.status === "unconfigured") {
    return (
      <AuthScreen
        authState={authState}
        syncState={syncState}
        onSignIn={signIn}
        onContinueOffline={continueOffline}
      />
    );
  }

  const awardMomentumQuests = (state: TrainingBackup["gamification"], questIds: string[], date: Date, sourceEntityId?: string) => {
    let next = state;
    let awarded = 0;
    for (const questId of questIds) {
      const result = completeMomentumQuest(next, questId, date, sourceEntityId ? `${questId}:${sourceEntityId}` : undefined);
      next = result.state;
      awarded += result.awarded;
    }
    return { state: next, awarded };
  };

  /** Saves the workout in progress, or `finished` when given (the AMRAP screen hands over its logged workout). */
  const persistWorkout = async (postSession?: WorkoutSession["postSession"], startedAt?: string, finished?: WorkoutSession, at?: Date) => {
    const source = finished ?? draftWorkout;
    // `at`: a workout left open for hours is saved at its last logged set, not at the time it was closed.
    const now = at ?? devTrainingNow ?? new Date();
    const parsedStartedAt = startedAt ? new Date(startedAt) : undefined;
    const elapsedMinutes = parsedStartedAt && !Number.isNaN(parsedStartedAt.getTime()) ? Math.round((now.getTime() - parsedStartedAt.getTime()) / 60000) : undefined;
    // An AMRAP's duration is its working time (pauses excluded), not wall-clock time since the start.
    const amrapMinutes = source.format?.kind === "amrap" ? Math.max(1, Math.round(amrapElapsedMs(source.format, now.getTime()) / 60000)) : undefined;
    const elapsedDurationMin = amrapMinutes ?? (typeof elapsedMinutes === "number" && elapsedMinutes >= 1 && elapsedMinutes <= 240 ? elapsedMinutes : undefined);
    const estimatedDurationMin = source.format?.kind === "amrap" ? source.format.durationMin : estimateWorkoutDuration(source, exercises);
    const entries = completedWorkoutEntries(source);
    if (entries.length === 0) { setNotice(source.format?.kind === "amrap" ? "Log at least one round or some reps before saving the AMRAP." : "Save at least one set or cardio log before finishing. Rest days do not need a workout log."); return; }
    const fullyLogged = hasCompleteWorkoutLog({ ...source, postSession });
    const workout = {
      ...source,
      exercises: entries,
      date: now.toISOString(),
      blockId: activeBlockId,
      completed: true,
      durationMin: elapsedDurationMin ?? estimatedDurationMin,
      estimatedDurationMin,
      startedAt: parsedStartedAt?.toISOString(),
      completedAt: now.toISOString(),
      sessionSlot: source.sessionSlot ?? todaysReadiness.sessionSlot ?? inferSessionSlot(now),
      sessionIntent: source.sessionIntent ?? "strength",
      sameDaySequence: source.sameDaySequence ?? countSameDaySessions(data, now) + 1,
      postSession
    };

    const momentum = awardMomentumQuests(data.gamification, ["momentum-workout", ...(fullyLogged ? ["momentum-workout-log"] : [])], now, workout.id);
    const nextData = { ...data, workouts: [workout, ...data.workouts.filter((item) => item.id !== workout.id)], gamification: momentum.state };
    setData(nextData);
    celebrateMomentum(data.gamification, momentum.state, momentum.awarded, fullyLogged ? "Workout and honest log complete" : "Workout complete");
    setAiCoachResponse(null);
    setAiCoachNotice(null);
    setWorkoutAiResponse(null);
    setWorkoutAiNotice(null);
    if (activeRestTimer) void cancelRestNotification(activeRestTimer);
    setActiveRestTimer(null);
    setNextSetSuggestions({});
    clearWorkoutFlow();
    completionFocusPending.current = true;
    setActiveTab("dashboard");
    setNotice("Workout saved locally.");
    const nextMuscleScores = scoreMuscleStimulus(nextData.workouts, exercises, now, activeBlockId);
    const nextTrainingContext = buildTrainingContext({
      profile: nextData.profile,
      activeBlockId,
      workouts: nextData.workouts,
      cardio: collectCardioSessions(nextData.cardio, nextData.workouts, exercises),
      recovery: nextData.recovery,
      metrics: nextData.metrics,
      readiness: todaysReadiness,
      muscleScores: nextMuscleScores,
      now
    });
    const nextBlockId = recommendTrainingBlock(nextData.profile, nextData.workouts, nextData.profile.bodyCompMode, nextTrainingContext);
    setActiveBlockId(nextBlockId);
    setDraftWorkout(createPersonalizedDraftFromData(nextData, nextBlockId, undefined, now));
    try {
      await saveWorkout(workout);
      await saveGamification(momentum.state);
    } catch {
      setNotice("Workout couldn't be stored on this device. Keep Spark open; it stays until you close the app.");
    }
  };

  const updateDraftEntry = (entryId: string, updater: (entry: ExerciseEntry) => ExerciseEntry) => {
    setDraftWorkout((current) => {
      const exercisesNext = current.exercises.map((entry) => (entry.id === entryId ? updater(entry) : entry));
      const estimatedDurationMin = estimateWorkoutDuration({ ...current, exercises: exercisesNext }, exercises);
      return { ...current, exercises: exercisesNext, durationMin: estimatedDurationMin, estimatedDurationMin };
    });
  };

  const clearNextSetSuggestion = (entryId: string) => {
    nextSetRequestsRef.current.get(entryId)?.abort();
    nextSetRequestsRef.current.delete(entryId);
    setNextSetSuggestions((current) => {
      if (!current[entryId]) {
        return current;
      }

      const next = { ...current };
      delete next[entryId];
      return next;
    });
  };

  const splitSuperset = (entryId: string) => {
    const source = draftWorkout.exercises.find((entry) => entry.id === entryId);
    if (!source?.supersetGroupId) {
      return;
    }
    const groupId = source.supersetGroupId;
    const splitIds = draftWorkout.exercises.filter((entry) => entry.supersetGroupId === groupId).map((entry) => entry.id);
    setDraftWorkout((current) => {
      const exercisesNext = current.exercises.map((entry) => {
        if (entry.supersetGroupId !== groupId) {
          return entry;
        }
        const exercise = exerciseById.get(entry.exerciseId);
        const rest = exercise ? suggestRestRecommendation(exercise, "working", entry.trainingFocus, false) : undefined;
        return {
          ...entry,
          supersetGroupId: undefined,
          supersetRole: undefined,
          supersetReason: undefined,
          supersetRestSeconds: undefined,
          restReason: rest?.reason ?? entry.restReason
        };
      });
      const estimatedDurationMin = estimateWorkoutDuration({ ...current, exercises: exercisesNext }, exercises);
      return { ...current, exercises: exercisesNext, durationMin: estimatedDurationMin, estimatedDurationMin };
    });
    setNextSetSuggestions((current) => {
      const next = { ...current };
      splitIds.forEach((id) => delete next[id]);
      return next;
    });
    setNotice("Superset split into straight sets. Your logged work and active rest were kept.");
  };

  const replaceDraftExercise = (entryId: string, exerciseId: string) => {
    const nextExercise = exerciseById.get(exerciseId);
    if (!nextExercise) {
      return;
    }

    const defaults = createManualExerciseEntry(nextExercise, activeBlockId, "replace");
    const retainedId = newId("completed-exercise");
    setDraftWorkout((current) => {
      const next = replaceWorkoutExercise(current, entryId, defaults, retainedId);
      const durationMin = estimateWorkoutDuration(next, exercises);
      return { ...next, durationMin, estimatedDurationMin: durationMin };
    });
    if (activeRestTimer?.exerciseEntryId === entryId) setActiveRestTimer((timer) => timer ? { ...timer, exerciseEntryId: retainedId } : timer);
    clearNextSetSuggestion(entryId);
    setWorkoutAiResponse(null);
    setWorkoutAiNotice(null);
    setExercisePicker(null);
    setNotice(`${nextExercise.name} swapped into the editable workout.`);
  };

  const addExerciseToDraft = (exerciseId: string, afterEntryId?: string) => {
    const exercise = exerciseById.get(exerciseId);
    if (!exercise) {
      return;
    }

    const newEntry = createManualExerciseEntry(exercise, activeBlockId, "manual");
    setDraftWorkout((current) => {
      const insertAfterIndex = afterEntryId ? current.exercises.findIndex((entry) => entry.id === afterEntryId) : -1;
      const exercisesNext = [...current.exercises];
      exercisesNext.splice(insertAfterIndex >= 0 ? insertAfterIndex + 1 : exercisesNext.length, 0, newEntry);
      return {
        ...current,
        durationMin: estimateWorkoutDuration({ ...current, exercises: exercisesNext }, exercises),
        estimatedDurationMin: estimateWorkoutDuration({ ...current, exercises: exercisesNext }, exercises),
        exercises: exercisesNext
      };
    });
    setWorkoutAiResponse(null);
    setWorkoutAiNotice(null);
    setExercisePicker(null);
    setNotice(`${exercise.name} added to this workout.`);
  };

  const handleExercisePickerSelect = (exerciseId: string) => {
    if (!exercisePicker) {
      return;
    }

    if (exercisePicker.mode === "replace") {
      replaceDraftExercise(exercisePicker.entryId, exerciseId);
      return;
    }

    addExerciseToDraft(exerciseId, exercisePicker.afterEntryId);
  };

  /**
   * Switch an exercise's grip (2026-11-24; 2026-11-25 progress follows width + hands). Sets not logged yet take the new
   * grip. Only the attachment changed (taken at the gym): the load carries over. Otherwise the suggested load comes from
   * the last time with that width + hands; a combination never logged keeps the load and says to start lighter.
   * A new tool also sets how the load is logged (dumbbells per hand).
   */
  const changeGrip = (entryId: string, grip: string) => {
    updateDraftEntry(entryId, (entry) => {
      const exercise = exerciseById.get(entry.exerciseId);
      if (!exercise || !defaultGrip(exercise)) return entry;
      const previous = entryGrip(entry, exercise);
      const loadMode = gripLoadMode(exercise, grip);
      const modeChange = loadMode && loadMode !== gripLoadMode(exercise, previous) ? { loadMode: loadMode === "perHand" ? "perHand" as const : undefined } : {};
      if (sameGripProgress(exercise, previous, grip)) {
        return {
          ...entry,
          grip,
          sets: entry.sets.map((set) => (set.completedAt ? set : { ...set, grip })),
          weightReason: "Same width and hands: the load carries over."
        };
      }
      const latest = getExerciseHistorySamples(data.workouts, entry.exerciseId, 12, gripHistoryFilter(exercise, grip))
        .find((sample) => !sample.set.pain && typeof sample.set.weightKg === "number" && sample.set.weightKg > 0);
      const weightKg = latest?.set.weightKg;
      return {
        ...entry,
        ...modeChange,
        grip,
        sets: entry.sets.map((set) => (set.completedAt ? set : { ...set, grip, ...(typeof weightKg === "number" && set.type !== "warmup" ? { weightKg } : {}) })),
        ...(typeof weightKg === "number"
          ? { recommendedWeightKg: weightKg, loadSource: "history" as const, weightReason: `Last time with this grip: ${weightKg} kg × ${latest?.set.reps}.` }
          : { weightReason: "New grip for you: start a little lighter and adjust after the first set." })
      };
    });
    clearNextSetSuggestion(entryId);
  };

  const addSet = (entryId: string, type: SetType = "working", initial?: Partial<SetEntry>) => {
    // Opening the next set keeps a suggestion built from the saved sets; Apply then fills this set.
    const setId = newId("set");
    updateDraftEntry(entryId, (entry) => {
      const exercise = exerciseById.get(entry.exerciseId);
      if (!exercise) {
        return entry;
      }

      // Planned types describe the work sets. A warm-up only comes from the Warmup button, never from the plan, and
      // never once a work set exists (design feedback 2026-11-19: planned warm-ups kept coming back).
      const plannedWorkCount = entry.sets.filter((set) => set.type !== "warmup").length;
      const plannedWorkTypes = entry.plannedSetTypes?.filter((planned) => planned !== "warmup");
      const plannedType = !initial?.type && type === "working" ? plannedWorkTypes?.[plannedWorkCount] : undefined;
      const resolvedType = initial?.type ?? plannedType ?? type;
      // The user's exercise setup decides what the kg field means (assistance vs load) for new sets.
      const loadMode = resolveEntryLoadMode(entry, exercise);
      const modeEntry = loadMode === (entry.loadMode ?? "load") ? entry : { ...entry, loadMode };
      const base = createSet(modeEntry, exercise, resolvedType, draftWorkout);
      const perSide = exercise.category !== "cardio" && logsPerSide(exercise) ? { perSide: true } : {};
      const grip = entryGrip(entry, exercise);
      return { ...modeEntry, sets: [...entry.sets, { ...base, ...initial, ...perSide, ...(grip ? { grip } : {}), id: setId, type: resolvedType, completedAt: undefined }] };
    });
    return setId;
  };

  const duplicateSet = (entryId: string) => {
    clearNextSetSuggestion(entryId);
    const setId = newId("set");
    updateDraftEntry(entryId, (entry) => {
      const last = entry.sets.at(-1);
      if (!last) {
        const exercise = exerciseById.get(entry.exerciseId);
        return exercise ? { ...entry, sets: [...entry.sets, { ...createSet(entry, exercise, "working", draftWorkout), id: setId }] } : entry;
      }

      return { ...entry, sets: [...entry.sets, { ...last, id: setId, completedAt: undefined, feedback: undefined }] };
    });
    return setId;
  };

  const updateSet = (entryId: string, setId: string, patch: Partial<SetEntry>, options?: { keepSuggestion?: boolean }) => {
    // Typing in the open next set keeps its suggestion (Apply fills that set); saving or editing logged sets does not.
    // A vote on how a suggestion landed is not an edit of the set, so it keeps the suggestion that is showing.
    const target = draftWorkout.exercises.find((entry) => entry.id === entryId)?.sets.find((set) => set.id === setId);
    if (!options?.keepSuggestion && (!target || target.completedAt || patch.completedAt)) clearNextSetSuggestion(entryId);
    updateDraftEntry(entryId, (entry) => ({
      ...entry,
      sets: entry.sets.map((set) => (set.id === setId ? { ...set, ...patch, ...(patch.completedAt && !set.completedAt ? { prescription: buildSetPrescriptionSnapshot(entry, draftWorkout) } : {}) } : set))
    }));
  };

  const requestNextSetSuggestion = async (entry: ExerciseEntry, workoutForSuggestion = draftWorkout, trigger: NextSetTrigger = "manual") => {
    const exercise = exerciseById.get(entry.exerciseId);
    if (!exercise || !data) {
      return;
    }
    if (exercise.category === "cardio" || exercise.category === "recovery") {
      return;
    }
    if (!canSuggestNextSetForEntry(workoutForSuggestion, entry)) {
      clearNextSetSuggestion(entry.id);
      return;
    }

    nextSetRequestsRef.current.get(entry.id)?.abort();
    const contextKey = nextSetContextKey(workoutForSuggestion, entry, [todaysReadiness, data.profile]);
    // Suggestions use the same load meaning as logging (assistance setup inverts progression).
    entry = entry.loadMode === resolveEntryLoadMode(entry, exercise) ? entry : { ...entry, loadMode: resolveEntryLoadMode(entry, exercise) };
    // How the user's past suggestions landed (synced sets plus older device-only votes) scales progression for this
    // exercise; safety limits are untouched.
    const calibrationBias = computeSuggestionBias();
    const learnedRate = learnedRateFor(buildProgressionLearning(data.workouts, readSuggestionVotes()), exercise.id);
    // A new exercise (or a load estimated from a similar lift) is still being dialled in during its first sets.
    const hasOwnHistory = data.workouts.some((session) => session.completed && session.id !== workoutForSuggestion.id && session.exercises.some((item) => item.exerciseId === exercise.id && item.sets.some((set) => set.completedAt && typeof set.weightKg === "number")));
    const workingSetsDone = entry.sets.filter((set) => set.completedAt && set.type !== "warmup").length;
    const exploring = (entry.loadSource === "similar" || !hasOwnHistory) && workingSetsDone <= 2;
    const deterministic = buildDeterministicNextSetSuggestion(exercise, { ...entry, sets: entry.sets.filter(setIsLogged) }, todaysReadiness, { bias: calibrationBias, rate: learnedRate, exploring });
    // The suggestion belongs to the latest saved set it was built from; the panel renders under that set only.
    const basedOnSetId = [...entry.sets].reverse().find((item) => item.completedAt && item.type !== "warmup")?.id;
    const publish = (state: { busy: boolean; response: NextSetCoachResponse; message: string }) => setNextSetSuggestions((current) => ({ ...current, [entry.id]: { contextKey, setId: basedOnSetId, ...state } }));
    const controller = new AbortController();
    nextSetRequestsRef.current.set(entry.id, controller);
    const contextIsCurrent = (allowAborted = false) => {
      const live = liveContextRef.current;
      const currentEntry = live.workout.exercises.find((item) => item.id === entry.id);
      return (allowAborted || !controller.signal.aborted) && nextSetRequestsRef.current.get(entry.id) === controller && Boolean(currentEntry && nextSetContextKey(live.workout, currentEntry, [live.readiness, live.profile]) === contextKey);
    };
    const timeoutMs = Math.max(AI_TIMEOUT_MIN_MS, Math.min(AI_TIMEOUT_MAX_MS, data.coachProviderConfig.timeoutMs ?? AI_TIMEOUT_DEFAULT_MS));
    const timeout = window.setTimeout(() => controller.abort(), timeoutMs);
    const suggestionEntry = entry;
    try {
      const outcome = await dispatchNextSetSuggestion({
        trigger,
        mode: data.coachProviderConfig.mode,
        deterministic,
        timeoutMs,
        dailyLimit: effectiveAiDailyLimit(data.coachProviderConfig, authState),
        readDailyCount: () => readDailyAiRequestCount(trainingNow),
        incrementDailyCount: () => incrementDailyAiRequestCount(trainingNow),
        post: (body, signal) => fetch("/api/training/next-set", { method: "POST", headers: { "Content-Type": "application/json" }, body, signal }),
        signal: controller.signal,
        buildRequest: () => ({ ...buildNextSetCoachRequest(data, todaysReadiness, exercise, suggestionEntry, deterministic), userCalibration: { bias: calibrationBias, rate: learnedRate, note: `${describeLearnedRate(learnedRate)}${exploring ? " Still finding the right load for this exercise: make bigger corrections (10-25%) so it lands within a set or two." : ""}` } }),
        validate: validateNextSetCoachResponse,
        isCurrent: contextIsCurrent,
        publish
      });
      // A stale request must not leave its "Checking..." placeholder behind; a newer request's state is kept.
      const superseded = nextSetRequestsRef.current.has(entry.id) && nextSetRequestsRef.current.get(entry.id) !== controller;
      if (outcome === "stale" && !superseded) setNextSetSuggestions((current) => clearStaleBusySuggestion(current, entry.id, contextKey));
    } finally {
      window.clearTimeout(timeout);
      if (nextSetRequestsRef.current.get(entry.id) === controller) nextSetRequestsRef.current.delete(entry.id);
    }
  };

  const applyNextSetSuggestion = (entryId: string, suggestion: NextSetCoachResponse) => {
    const entry = draftWorkout.exercises.find((item) => item.id === entryId);
    if (!entry || nextSetSuggestions[entryId]?.contextKey !== nextSetContextKey(draftWorkout, entry, [todaysReadiness, data.profile])) {
      clearNextSetSuggestion(entryId); setNotice("Suggestion unavailable: your set or check-in changed. Ask for a fresh suggestion."); return undefined;
    }
    if (suggestion.stopTraining) {
      setNotice(suggestion.reason);
      return undefined;
    }
    // A per-hand exercise keeps logging per hand even when the suggestion only gave the total (2026-11-25).
    const perHandKg = suggestion.recommendedPerHandKg ?? (entryLogsPerHand(entry) && typeof suggestion.recommendedWeightKg === "number" ? suggestion.recommendedWeightKg / 2 : undefined);
    const suggestedValues = {
      weightKg: suggestion.recommendedWeightKg,
      perHandKg,
      assistanceKg: suggestion.recommendedAssistanceKg,
      reps: suggestion.targetReps,
      rir: suggestion.targetRir,
      rpe: suggestion.targetRpe,
      restSeconds: suggestion.restSeconds,
      restReason: suggestion.restReason,
      suggestedWeightKg: suggestion.recommendedWeightKg,
      suggestedPerHandKg: perHandKg,
      suggestedAssistanceKg: suggestion.recommendedAssistanceKg,
      suggestedReps: suggestion.targetReps,
      suggestedRir: suggestion.targetRir,
      suggestedSetType: suggestion.setType,
      // Remembered so the coach can judge its own suggestion once this set is rated.
      suggestionFrom: (() => {
        const previous = [...entry.sets].reverse().find((set) => set.completedAt && set.type !== "warmup")?.weightKg;
        const next = suggestion.recommendedWeightKg;
        const direction: "up" | "down" | "hold" = typeof previous === "number" && typeof next === "number" ? next > previous * 1.01 ? "up" : next < previous * 0.99 ? "down" : "hold" : "hold";
        return { direction, fromWeightKg: previous };
      })()
    };
    // A set the user already opened (Add set / Set N) takes the suggestion instead of a second new set.
    const openDraft = getOpenDraftAfterLatestSaved(entry);
    const setId = openDraft ? (updateSet(entryId, openDraft.id, { ...suggestedValues, type: suggestion.setType }), openDraft.id) : addSet(entryId, suggestion.setType, suggestedValues);
    setNextSetSuggestions((current) => {
      const next = { ...current };
      delete next[entryId];
      return next;
    });
    setNotice("Next set suggestion added as an editable set.");
    return setId;
  };

  const startRest = (entry: ExerciseEntry, set: SetEntry, setNumber: number) => {
    const exercise = exerciseById.get(entry.exerciseId);
    const workoutForSuggestion = {
      ...draftWorkout,
      exercises: draftWorkout.exercises.map((item) => (item.id === entry.id ? entry : item))
    };
    const rest = getWorkoutRestAfterSet(workoutForSuggestion, entry, set, exercises);
    const seconds = rest.seconds;
    if (seconds <= 0) {
      if (activeRestTimer) void cancelRestNotification(activeRestTimer);
      setActiveRestTimer(null);
      clearNextSetSuggestion(entry.id);
      return;
    }
    const startedAt = Date.now();
    const cueId = newId("rest-cue");
    if (restAlertsEnabled) {
      if (devicePreferencesRef.current.restAlertStyle !== "voice") void unlockRestAudio();
      const initialCue = getInitialRestAlertCue(seconds);
      if (initialCue) {
        restCuesPlayedRef.current.add(`${cueId}-${initialCue.id}`);
        void playRestAlertCue(initialCue);
      }
    }
    if (activeRestTimer) void cancelRestNotification(activeRestTimer);
    setActiveRestTimer({
      alertId: newId(`rest-delivery-${cueId}`),
      cueId,
      workoutSessionId: draftWorkout.id,
      exerciseEntryId: entry.id,
      exerciseName: exercise?.name ?? "Exercise",
      setId: set.id,
      setNumber,
      durationSec: seconds,
      reason: rest.reason,
      startedAt,
      status: "running"
    });
    // Saving (or restarting rest) shows no suggestion at all, not even the local one: it appears only after the
    // user rates the set (debounced), skips the rating explicitly, or taps Suggest next set. Clearing also aborts
    // any request still in flight for the previous set, so nothing can land on the wrong set.
    clearNextSetSuggestion(entry.id);
  };

  const pauseRestTimer = () => {
    if (activeRestTimer) void cancelRestNotification(activeRestTimer);
    setActiveRestTimer((current) => {
      if (!current) {
        return current;
      }

      if (current.status === "paused") {
        const remaining = current.remainingSec ?? current.durationSec;
        const cueId = restCueId(current);
        return {
          ...current,
          alertId: newId(`rest-delivery-${cueId}`),
          cueId,
          startedAt: Date.now() - (current.durationSec - remaining) * 1000,
          pausedAt: undefined,
          remainingSec: undefined,
          status: "running"
        };
      }

      return {
        ...current,
        pausedAt: Date.now(),
        remainingSec: getRestTimerRemaining(current),
        status: "paused"
      };
    });
  };

  const addRestTime = (seconds: number) => {
    if (activeRestTimer) void cancelRestNotification(activeRestTimer);
    setActiveRestTimer((current) => {
      if (!current) {
        return current;
      }

      return {
        ...current,
        alertId: newId(`rest-delivery-${restCueId(current)}`),
        durationSec: current.durationSec + seconds,
        remainingSec: current.status === "paused" ? (current.remainingSec ?? current.durationSec) + seconds : current.remainingSec
      };
    });
  };

  const clearActiveRest = () => {
    if (activeRestTimer) void cancelRestNotification(activeRestTimer);
    setActiveRestTimer(null);
  };

  const deleteSet = (entryId: string, setId: string) => {
    if (activeRestTimer?.setId === setId) {
      clearActiveRest();
    }
    updateDraftEntry(entryId, (entry) => ({ ...entry, sets: entry.sets.filter((set) => set.id !== setId) }));
    clearNextSetSuggestion(entryId);
  };

  const saveQuickCardio = async (session: CardioSession) => {
    const sessionDate = trainingNow;
    const saved = {
      ...session,
      date: sessionDate.toISOString(),
      sessionSlot: session.sessionSlot ?? todaysReadiness.sessionSlot ?? inferSessionSlot(sessionDate),
      sessionIntent: session.sessionIntent ?? "cardio",
      sameDaySequence: session.sameDaySequence ?? countSameDaySessions(data, sessionDate) + 1
    };
    const momentum = awardMomentumQuests(data.gamification, ["momentum-cardio"], sessionDate, saved.id);
    setData((current) => (current ? { ...current, cardio: [saved, ...current.cardio], gamification: momentum.state } : current));
    celebrateMomentum(data.gamification, momentum.state, momentum.awarded, session.type === "walking" && sessionDate.getHours() < 12 ? "Morning walk complete" : "Cardio complete");
    setAiCoachResponse(null);
    setAiCoachNotice(null);
    setWorkoutAiResponse(null);
    setWorkoutAiNotice(null);
    setNotice("Cardio logged locally.");
    try {
      await saveCardio(saved);
      await saveGamification(momentum.state);
    } catch {
      setNotice("Your cardio log couldn't be stored on this device. Keep Spark open; it stays until you close the app.");
    }
  };

  const saveQuickRecovery = async (session: RecoverySession) => {
    const sessionDate = trainingNow;
    const saved = {
      ...session,
      date: sessionDate.toISOString(),
      sessionSlot: session.sessionSlot ?? todaysReadiness.sessionSlot ?? inferSessionSlot(sessionDate),
      sessionIntent: session.sessionIntent ?? (session.sauna ? "sauna" : session.cold ? "recovery" : "mobility"),
      sameDaySequence: session.sameDaySequence ?? countSameDaySessions(data, sessionDate) + 1
    };
    const momentum = awardMomentumQuests(data.gamification, ["momentum-recovery"], sessionDate, saved.id);
    setData((current) => (current ? { ...current, recovery: [saved, ...current.recovery], gamification: momentum.state } : current));
    celebrateMomentum(data.gamification, momentum.state, momentum.awarded, "Recovery logged");
    setAiCoachResponse(null);
    setAiCoachNotice(null);
    setWorkoutAiResponse(null);
    setWorkoutAiNotice(null);
    setNotice("Recovery logged locally.");
    try {
      await saveRecovery(saved);
      await saveGamification(momentum.state);
    } catch {
      setNotice("Your recovery log couldn't be stored on this device. Keep Spark open; it stays until you close the app.");
    }
  };

  const saveQuickMetric = async (metric: BodyMetric) => {
    const saved = { ...metric, date: trainingNow.toISOString() };
    setData((current) => (current ? { ...current, metrics: [...current.metrics, saved] } : current));
    setAiCoachResponse(null);
    setAiCoachNotice(null);
    setWorkoutAiResponse(null);
    setWorkoutAiNotice(null);
    setNotice("Metric logged locally.");
    try {
      await saveBodyMetric(saved);
    } catch {
      setNotice("Your body measurement couldn't be stored on this device. Keep Spark open; it stays until you close the app.");
    }
  };

  const persistProfile = async (profile: UserProfile) => {
    nextSetRequestsRef.current.forEach((controller) => controller.abort());
    nextSetRequestsRef.current.clear();
    setNextSetSuggestions({});
    setData((current) => (current ? { ...current, profile } : current));
    setAiCoachResponse(null);
    setAiCoachNotice(null);
    setWorkoutAiResponse(null);
    setWorkoutAiNotice(null);
    setNotice("Profile saved locally.");
    try {
      await saveProfile(profile);
    } catch {
      setNotice("Profile couldn't be stored on this device. Keep Spark open; it stays until you close the app.");
    }
  };

  // Training setup wizard: saves the answers and, when the user chose to switch block, moves to it right away
  // (today's plan is rebuilt only if no set has been logged yet).
  const saveTrainingSetup = async (answers: TrainingSetupAnswers) => {
    if (!data) return;
    const now = devTrainingNow ?? new Date();
    const profile = applySetupAnswers(data.profile, answers, now);
    await persistProfile(profile);
    const switching = answers.switchToBlock && answers.switchToBlock !== activeBlockId ? answers.switchToBlock : null;
    const untouched = !draftWorkout || (!draftWorkout.format?.startedAt && !draftWorkout.builtBy && draftWorkout.exercises.every((entry) => entry.sets.length === 0));
    if (switching) setActiveBlockId(switching);
    if (untouched) setDraftWorkout(createPersonalizedDraftFromData({ ...data, profile }, switching ?? activeBlockId, undefined, now));
    setNotice(switching ? `Setup saved. You're now in ${BLOCK_EXPLAINERS[switching].name}.` : "Setup saved. Your coach plans with your new answers.");
  };

  /** The starting point test: a fixed full-body session that measures strength per pattern and fitness. */
  const startAssessmentWorkout = (profile: UserProfile = data.profile, minutes?: number) => {
    // Choosing the test after skipping it puts the test back on the path to 100%.
    if (profile.calibrationMode === "ownTraining") void persistProfile({ ...profile, calibrationMode: "assessment", updatedAt: new Date().toISOString() });
    // Continues where the test left off (design feedback 2026-11-19): only the movements still unknown, and the
    // cardio test only if fitness isn't measured yet. `minutes` is what the user has today.
    const workout = buildAssessmentWorkout(profile, exercises, {
      blockId: activeBlockId,
      now: trainingNow,
      newId,
      minutes,
      patterns: calibration?.assessmentStarted ? calibration.testPatternsLeft : undefined,
      cardioNeeded: !calibration?.fitnessDone
    });
    setDraftWorkout({ ...workout, sessionSlot: todaysReadiness.sessionSlot ?? inferSessionSlot(trainingNow) });
    markWorkoutChosen(workout.id);
    if (activeRestTimer) void cancelRestNotification(activeRestTimer);
    setActiveRestTimer(null);
    setWorkoutAiResponse(null);
    setWorkoutAiNotice(null);
    setNextSetSuggestions({});
    clearWorkoutFlow();
    setActiveTab("workout");
    window.scrollTo({ top: 0, behavior: "instant" });
    setNotice("Starting point test is ready. Ramp up each lift, then one set stopping with 2 reps left.");
  };

  /** First-login setup finished: profile, body weight, Momentum choices, then the test now or later. */
  const finishOnboarding = async (answers: TrainingSetupAnswers, result: OnboardingResult) => {
    const now = devTrainingNow ?? new Date();
    const profile: UserProfile = {
      ...applySetupAnswers(data.profile, answers, now),
      name: result.basics.name.trim() || data.profile.name,
      heightCm: result.basics.heightCm,
      weightKg: result.basics.weightKg,
      ...(result.basics.ageRange ? { ageRange: result.basics.ageRange } : {}),
      ...(result.basics.experience ? { experience: result.basics.experience } : {}),
      setupCompletedAt: now.toISOString(),
      calibrationMode: result.ownTraining ? "ownTraining" : "assessment"
    };
    setOnboardingOpen(false);
    await persistProfile(profile);
    await saveMomentumState(result.gamification);
    await saveQuickMetric({ id: newId("metric"), date: now.toISOString(), weightKg: result.basics.weightKg });
    const switching = answers.switchToBlock && answers.switchToBlock !== activeBlockId ? answers.switchToBlock : null;
    if (switching) setActiveBlockId(switching);
    if (result.startAssessment) {
      startAssessmentWorkout(profile, result.assessmentMinutes);
    } else {
      setDraftWorkout(createPersonalizedDraftFromData({ ...data, profile }, switching ?? activeBlockId, undefined, now));
      setNotice(result.ownTraining
        ? "You're set up. Train as usual and log your sets; the coach learns from them."
        : "You're set up. Do the starting point test next time you train, or start it from Today.");
    }
  };

  const persistReadiness = async (checkIn: ReadinessCheckIn) => {
    nextSetRequestsRef.current.forEach((controller) => controller.abort());
    nextSetRequestsRef.current.clear();
    setNextSetSuggestions({});
    const checkInNow = devTrainingNow ?? new Date();
    const saved = { ...checkIn, id: newId("readiness"), date: checkInNow.toISOString(), sessionSlot: checkIn.sessionSlot ?? inferSessionSlot(checkInNow) };
    const momentum = awardMomentumQuests(data.gamification, ["momentum-check-in"], trainingNow, saved.id);
    setData((current) =>
      current
        ? {
          ...current,
          readiness: [saved, ...current.readiness].sort((a, b) => b.date.localeCompare(a.date)),
          gamification: momentum.state
        }
        : current
    );
    celebrateMomentum(data.gamification, momentum.state, momentum.awarded, "Check-in complete");
    setAiCoachResponse(null);
    setAiCoachNotice(null);
    setWorkoutAiResponse(null);
    setWorkoutAiNotice(null);
    setNotice("Readiness check-in saved locally.");
    try {
      await saveReadinessCheckIn(saved);
      await saveGamification(momentum.state);
    } catch {
      setNotice("Your check-in couldn't be stored on this device. Keep Spark open; it stays until you close the app.");
    }
  };

  const persistCoachNote = async (note: CoachNote) => {
    const key = localDateKey(trainingNow);
    const saved = { ...note, id: `coach-note-${key}`, date: trainingNow.toISOString(), updatedAt: trainingNow.toISOString() };
    setData((current) =>
      current
        ? {
          ...current,
          coachNotes: [saved, ...current.coachNotes.filter((item) => item.id !== saved.id && localDateKey(new Date(item.date)) !== key)]
        }
        : current
    );
    setNotice("Coach note saved locally.");
    try {
      await saveCoachNote(saved);
    } catch {
      setNotice("Coach note couldn't be stored on this device. Keep Spark open; it stays until you close the app.");
    }
  };

  const persistCoachProvider = async (config: CoachProviderConfig) => {
    const saved = normalizeCoachProviderConfig(config);
    setData((current) => (current ? { ...current, coachProviderConfig: saved } : current));
    setAiCoachResponse(null);
    setAiCoachNotice(null);
    setWorkoutAiResponse(null);
    setWorkoutAiNotice(null);
    setNotice(saved.mode === "rulesOnly" ? "AI coach off. Spark plans with its built-in coaching rules." : `Your AI coach is on, running on ${COACH_MODELS.find((model) => model.mode === saved.mode)?.label ?? "AI"}.`);
    try {
      await saveCoachProviderConfig(saved);
    } catch {
      setNotice("Your AI coach setting couldn't be stored on this device. Keep Spark open; it stays until you close the app.");
    }
  };

  const acceptAdaptiveOption = (option: AdaptivePlanOption, source: "ai-if-ready" | "rules" = "ai-if-ready", readinessOverride?: ReadinessCheckIn) => {
    if (source === "ai-if-ready" && option.id === adaptiveDecision.recommendedOptionId && aiCoachResponse?.previewOnly) {
      setAiCoachNotice(aiCoachResponse.message ?? "This AI draft is for review only. Choose a safer workout or regenerate.");
      return;
    }
    const draftData = readinessOverride
      ? { ...data, readiness: [{ ...readinessOverride, date: trainingNow.toISOString() }, ...data.readiness] }
      : data;
    const aiDraft = source === "ai-if-ready" && option.id === adaptiveDecision.recommendedOptionId ? aiCoachResponse?.workoutDraft : undefined;
    if (aiDraft && aiPlanReadinessKeyRef.current !== readinessPlanKey(readinessOverride ?? todaysReadiness)) {
      setAiCoachResponse(null);
      setAiCoachNotice("Your check-in changed. Generate a fresh AI plan or choose the updated prebuilt workout.");
      return;
    }
    const aiDraftSourceCopy = aiCoachResponse?.requiresUserOverride ? " from the AI override draft you chose manually" : " from the AI plan";
    const chosen = aiDraft ? createAcceptedAiWorkout(aiDraft, activeBlockId, draftData, option, adaptiveDecision.id, trainingNow) : createPersonalizedDraftFromData(draftData, activeBlockId, option, trainingNow);
    setDraftWorkout(chosen);
    markWorkoutChosen(chosen.id);
    if (activeRestTimer) void cancelRestNotification(activeRestTimer);
    setActiveRestTimer(null);
    setWorkoutAiResponse(null);
    setWorkoutAiNotice(null);
    setNextSetSuggestions({});
    clearWorkoutFlow();
    setActiveTab("workout");
    const loadedTitle = aiDraft?.title?.trim() || option.title;
    setNotice(`${loadedTitle} loaded as an editable workout${aiDraft ? aiDraftSourceCopy : " from the prebuilt plan"}.`);
  };

  /** Workout builder: load the built workout (sets & reps or AMRAP) and open it. Replaces the current draft. */
  /**
   * Start a built workout. Shortly after finishing another one today (within 2 hours), ask first whether this is part 2
   * of that session or a new session (2026-12-02).
   */
  const startCustomWorkout = (draft: CustomWorkoutDraft) => {
    const recent = recentFinishedWorkout(data.workouts, trainingNow);
    if (recent) {
      setPendingContinue({ draft, recent });
      return;
    }
    startCustomWorkoutNow(draft);
  };

  const startCustomWorkoutNow = (draft: CustomWorkoutDraft, continues?: WorkoutSession) => {
    const builtNew = buildCustomWorkout(draft, { blockId: activeBlockId, now: trainingNow, newId });
    const rootId = continues ? continues.continuesWorkoutId ?? continues.id : undefined;
    const rootTitle = continues ? (data.workouts.find((item) => item.id === rootId)?.title ?? continues.title ?? "Today's workout").replace(/ · part \d+$/, "") : undefined;
    const built = continues && rootId ? { ...builtNew, continuesWorkoutId: rootId, title: `${rootTitle} · part ${1 + data.workouts.filter((item) => item.id === rootId || item.continuesWorkoutId === rootId).length}` } : builtNew;
    // Exercises handed to the coach get today's sets, reps, weight and rest from the coach's own rules (2026-11-24).
    // The built workout keeps the builder's order (rows for unknown exercises are dropped), so rows and entries line up.
    const rows = draft.items.filter((item) => exerciseById.has(item.exerciseId));
    const coachRows = rows.map((item) => Boolean(item.coach && coachCanPrescribe(item, draft.kind)));
    const coachIds = rows.filter((_, index) => coachRows[index]).map((item) => item.exerciseId);
    const prescribed = coachIds.length ? prescribeChosenExercises(personalizedDraftInput(data, activeBlockId, undefined, trainingNow).input, coachIds) : [];
    const workout = prescribed.length ? (() => {
      let next = 0;
      const exercisesNext = built.exercises.map((entry, index) => {
        if (!coachRows[index] || !prescribed[next]) return entry;
        const item = prescribed[next];
        next += 1;
        return { ...item, id: entry.id, whyIncluded: "You picked this; the coach set sets, reps, weight and rest for today." };
      });
      const estimatedDurationMin = estimateWorkoutDuration({ ...built, exercises: exercisesNext }, exercises);
      return { ...built, exercises: exercisesNext, estimatedDurationMin, durationMin: estimatedDurationMin };
    })() : built;
    setDraftWorkout({ ...workout, sessionSlot: continues?.sessionSlot ?? todaysReadiness.sessionSlot ?? inferSessionSlot(trainingNow) });
    markWorkoutChosen(workout.id);
    if (activeRestTimer) void cancelRestNotification(activeRestTimer);
    setActiveRestTimer(null);
    setWorkoutAiResponse(null);
    setWorkoutAiNotice(null);
    setNextSetSuggestions({});
    clearWorkoutFlow();
    setBuilderState(null);
    setActiveTab("workout");
    window.scrollTo({ top: 0, behavior: "instant" });
    setNotice(`${workout.title ?? "Your workout"} is ready.`);
  };

  const resetDraftToPlan = () => {
    clearWorkoutFlow();
    setDraftWorkout(createPersonalizedDraftFromData(data, activeBlockId));
    setWorkoutAiResponse(null);
    setWorkoutAiNotice(null);
    setNextSetSuggestions({});
    setExercisePicker(null);
  };

  const refineRecommendedDraftWithAi = async (readinessOverride?: ReadinessCheckIn, userInstructions?: string) => {
    const requestData = readinessOverride
      ? { ...data, readiness: [{ ...readinessOverride, date: trainingNow.toISOString() }, ...data.readiness] }
      : data;
    const requestReadiness = readinessOverride ?? todaysReadiness;
    const deterministicDraft = createPersonalizedDraftFromData(requestData, activeBlockId, undefined, trainingNow);
    if (!deterministicDraft) {
      setAiCoachNotice("No workout plan is ready yet.");
      reportAppError("ai", "AI plan not started: no local plan to build on");
      return;
    }

    if (data.coachProviderConfig.mode === "rulesOnly") {
      setAiCoachNotice("Switch the coach provider in Profile to enable AI assist.");
      return;
    }

    const dailyLimit = effectiveAiDailyLimit(data.coachProviderConfig, authState);
    const todayAiRequests = readDailyAiRequestCount(trainingNow);
    if (todayAiRequests >= dailyLimit) {
      setAiCoachNotice(`Daily AI draft limit reached (${dailyLimit}).`);
      reportAppError("ai", "AI plan not started: this device's daily AI limit is used up", `${todayAiRequests} of ${dailyLimit} today`);
      return;
    }

    const requestPayload = buildCoachDraftRequest(requestData, requestReadiness, adaptiveDecision, deterministicDraft, trainingNow);
    if (COMPACT_PLAN_FORMAT) {
      // Compact plan format (2026-12-03): the AI picks from these and the rules' own dosing is looked up on the server.
      requestPayload.planFormat = "compact";
      requestPayload.compactCandidates = buildCompactCandidates(personalizedDraftInput(requestData, activeBlockId, undefined, trainingNow).input, deterministicDraft);
    }
    const effortGuidance = requestReadiness.effortIntent ? getEffortIntentOption(requestReadiness.effortIntent).guidance : "";
    const customInstructions = userInstructions?.trim() ? `User adjustments for this plan: "${userInstructions.trim().slice(0, 600)}". Apply them where planningLimits allow; explain any part that safety limits block.` : "";
    if (effortGuidance || customInstructions) requestPayload.userRequest = [requestPayload.userRequest, effortGuidance, customInstructions].filter(Boolean).join(" ");
    if (aiCoachResponse?.rejectedDraftIssue) {
      requestPayload.userRequest = `${requestPayload.userRequest ?? ""} The previous draft needed revision because of ${aiCoachResponse.rejectedDraftIssue}. Correct that issue using planningLimits; return a complete safe workout rather than repeating the same conflict.`;
    }
    aiPlanReadinessKeyRef.current = readinessPlanKey(requestReadiness);
    const controller = new AbortController();
    // Fast uses Luna; Best quality uses the better model (see qualityCoachMode).
    const qualityMode = qualityCoachMode(data.coachProviderConfig, authState);
    // No choice made: the model in Settings, as before.
    const planMode = !qualityMode || !requestReadiness.aiSpeed ? data.coachProviderConfig.mode : requestReadiness.aiSpeed === "quality" ? qualityMode : "aiAssistCheap";
    const timeoutMs = effectiveAiTimeoutMs({ ...data.coachProviderConfig, mode: planMode });
    const payload = { mode: planMode, timeoutMs, request: requestPayload };
    const handle: AiRequestHandle = { controller, endpoint: "/api/training/coach", payload };
    aiRequestHandlesRef.current.plan = handle;

    setAiCoachBusy(true);
    setAiCoachResponse(null);
    setAiCoachNotice(null);
    setAiCoachProgress({ stage: "queued", elapsedSec: 0 });
    setNotice("AI is building a tailored workout from your check-in and recent training...");

    try {
      const { response, result } = await runAiJob<CoachRouteResult>(handle.endpoint, payload, handle, timeoutMs, setAiCoachProgress);

      if (!response.ok || !result.ok || !result.response) {
        throw new Error(result.error?.message ?? result.message ?? "AI assist request failed.");
      }

      if (result.configured) {
        incrementDailyAiRequestCount(trainingNow);
      }

      setAiCoachResponse(result.response);

      if (result.response.source === "ai") {
        const draftMessage = result.response.previewOnly ? result.response.message ?? "AI draft is shown for review only. Generate a safer revision."
          : result.response.workoutDraft
          ? result.response.requiresUserOverride
            ? result.response.message ?? "AI draft failed local coach checks. Review it carefully before choosing it anyway."
            : ""
          : result.response.message ?? "AI returned guidance only, so the prebuilt plan stayed active.";
        // A ready plan speaks for itself (the AI review screen shows it); only caveats get a notice.
        setAiCoachNotice(draftMessage || null);
        setNotice(result.response.previewOnly ? "AI draft is visible for review; safety limits prevent starting it." : result.response.workoutDraft ? (result.response.requiresUserOverride ? "AI draft is available as a manual override." : "AI tailored workout is ready to review.") : "Prebuilt workout stayed active.");
      } else if (result.configured === false) {
        setAiCoachNotice("AI is not configured yet, so the prebuilt plan stayed active.");
        setNotice("AI assist needs the server key before it can run.");
      } else {
        const fallbackMessage = result.error?.message ?? result.debug?.detail ?? result.response.message ?? "Local workout plan stayed active.";
        reportAppError("ai", `AI plan fell back to the prebuilt plan: ${fallbackMessage}`, JSON.stringify({ mode: planMode, code: result.debug?.code ?? result.error?.code, requestId: result.requestId }));
        setAiCoachNotice(fallbackMessage);
        setNotice(fallbackMessage);
      }
    } catch (error) {
      const cancelled = handle.cancelled === true;
      const message = error instanceof DOMException && error.name === "AbortError"
        ? cancelled ? "AI generation cancelled; the prebuilt plan stayed active." : `AI request timed out after ${Math.round(timeoutMs / 1000)} seconds; using the prebuilt plan.`
        : error instanceof Error ? `${error.message} The prebuilt plan stayed active.` : "AI request failed; the prebuilt plan stayed active.";
      if (!cancelled) reportAppError("ai", `AI plan failed: ${message}`, JSON.stringify({ mode: planMode, timeoutMs, stack: error instanceof Error ? error.stack : undefined }));
      setAiCoachResponse(null);
      setAiCoachNotice(message);
      setNotice(message);
    } finally {
      delete aiRequestHandlesRef.current.plan;
      setAiCoachBusy(false);
      setAiCoachProgress(null);
    }
  };

  const refineActiveWorkoutWithAi = async () => {
    if (data.coachProviderConfig.mode === "rulesOnly") {
      setWorkoutAiNotice("Switch the coach provider in Profile to enable AI assist.");
      return;
    }

    const dailyLimit = effectiveAiDailyLimit(data.coachProviderConfig, authState);
    const todayAiRequests = readDailyAiRequestCount(trainingNow);
    if (todayAiRequests >= dailyLimit) {
      setWorkoutAiNotice(`Daily AI draft limit reached (${dailyLimit}).`);
      return;
    }

    const loggedSetCount = getWorkoutLoggedCount(draftWorkout);
    const contextKey = JSON.stringify([draftWorkout, todaysReadiness, data.profile]);
    const userRequest =
      loggedSetCount > 0
        ? `Review this in-progress workout. ${loggedSetCount} sets are already logged, so do not rely on replacing completed work. Suggest what to add, swap, reduce, or avoid for the remaining session using only the active exercise library.`
        : "Review this editable workout draft. Suggest useful add/change/reduce edits from the active exercise library based on today's check-in, recent training, muscle gaps, soreness, and current cycle. Return a complete workoutDraft if changes are useful.";
    const requestPayload = buildCoachDraftRequest(data, todaysReadiness, adaptiveDecision, draftWorkout, trainingNow, userRequest);
    if (workoutAiResponse?.rejectedDraftIssue) {
      requestPayload.userRequest = `${requestPayload.userRequest ?? ""} Correct the previous draft's ${workoutAiResponse.rejectedDraftIssue} conflict using planningLimits.`;
    }
    const controller = new AbortController();
    const timeoutMs = effectiveAiTimeoutMs(data.coachProviderConfig);
    const payload = { mode: data.coachProviderConfig.mode, timeoutMs, request: requestPayload };
    const handle: AiRequestHandle = { controller, endpoint: "/api/training/coach", payload };
    aiRequestHandlesRef.current.workout = handle;

    setWorkoutAiBusy(true);
    setWorkoutAiNotice(null);
    setWorkoutAiResponse(null);
    setWorkoutAiProgress({ stage: "queued", elapsedSec: 0 });
    setNotice("AI is reviewing this workout against your recent logs and check-in...");

    try {
      const { response, result } = await runAiJob<CoachRouteResult>(handle.endpoint, payload, handle, timeoutMs, setWorkoutAiProgress);

      if (!response.ok || !result.ok || !result.response) {
        throw new Error(result.error?.message ?? result.message ?? "Workout AI request failed.");
      }

      if (result.configured) {
        incrementDailyAiRequestCount(trainingNow);
      }

      const live = liveContextRef.current;
      if (JSON.stringify([live.workout, live.readiness, live.profile]) !== contextKey) { setWorkoutAiNotice("Your workout or check-in changed. Ask AI again for an up-to-date adaptation."); return; }
      workoutAiContextRef.current = contextKey;
      setWorkoutAiResponse(result.response);

      if (result.response.source === "ai") {
        const canApply = Boolean(result.response.workoutDraft && !result.response.previewOnly);
        const message = canApply
          ? result.response.requiresUserOverride
            ? result.response.message ?? "AI workout edits failed local coach checks. Review carefully before applying anyway."
            : "Your adaptation is ready. Review it, then apply to the remaining workout. Saved sets stay unchanged."
          : result.response.message ?? "AI reviewed the workout. Logged sets stay untouched, so use this as guidance.";
        setWorkoutAiNotice(message);
        setNotice(message);
      } else if (result.configured === false) {
        setWorkoutAiNotice("AI is not configured yet, so the workout stayed unchanged.");
        setNotice("AI assist needs the server key before it can run.");
      } else {
        const fallbackMessage = result.error?.message ?? result.debug?.detail ?? result.response.message ?? "Workout stayed unchanged.";
        setWorkoutAiNotice(fallbackMessage);
        setNotice(fallbackMessage);
      }
    } catch (error) {
      const message = error instanceof DOMException && error.name === "AbortError"
        ? handle.cancelled ? "Workout AI cancelled." : `Workout AI timed out after ${Math.round(timeoutMs / 1000)} seconds.`
        : error instanceof Error ? error.message : "Workout AI request failed.";
      if (!handle.cancelled) reportAppError("ai", `Workout AI failed: ${message}`);
      setWorkoutAiResponse(null);
      setWorkoutAiNotice(`${message} Keep the current workout or adjust it manually.`);
      setNotice(`${message} Keep the current workout or adjust it manually.`);
    } finally {
      delete aiRequestHandlesRef.current.workout;
      setWorkoutAiBusy(false);
      setWorkoutAiProgress(null);
    }
  };

  const askCoachChat = async (question: string, activeWorkout?: WorkoutSession, activeExerciseId?: string) => {
    const trimmed = question.trim();
    if (!trimmed) {
      return;
    }

    const userMessage: CoachChatMessage = { id: newId("chat-user"), role: "user", question: trimmed };
    setCoachChatMessages((current) => [...current, userMessage]);
    setCoachChatNotice(null);

    const dailyLimit = effectiveAiDailyLimit(data.coachProviderConfig, authState);
    const todayAiRequests = readDailyAiRequestCount(trainingNow);
    if (data.coachProviderConfig.mode !== "rulesOnly" && todayAiRequests >= dailyLimit) {
      setCoachChatMessages((current) => [
        ...current,
        {
          id: newId("chat-assistant"),
          role: "assistant",
          text: `Daily AI limit reached (${dailyLimit}). Use the prebuilt plan as the safety floor and keep the next set conservative.`
        }
      ]);
      setCoachChatNotice(`Daily AI chat limit reached (${dailyLimit}).`);
      return;
    }

    const workoutContext = activeWorkout ?? recommendedDraftPreview ?? draftWorkout;
    const requestPayload: CoachChatRequest = {
      question: trimmed,
      context: buildCoachDraftRequest(data, todaysReadiness, adaptiveDecision, workoutContext, trainingNow, trimmed),
      activeWorkout: workoutContext,
      activeExerciseId
    };
    const controller = new AbortController();
    const timeoutMs = effectiveAiTimeoutMs(data.coachProviderConfig);
    const payload = { mode: data.coachProviderConfig.mode, timeoutMs, request: requestPayload };
    const handle: AiRequestHandle = { controller, endpoint: "/api/training/coach-chat", payload };
    aiRequestHandlesRef.current.chat = handle;

    setCoachChatBusy(true);
    setCoachChatProgress({ stage: "queued", elapsedSec: 0 });
    setCoachChatNotice(data.coachProviderConfig.mode === "rulesOnly" ? "Coach chat is using local rules." : "Coach chat is checking your plan and logs...");

    try {
      const { response, result } = await runAiJob<CoachChatRouteResult>(handle.endpoint, payload, handle, timeoutMs, setCoachChatProgress);

      if (!response.ok || !result.ok || !result.response) {
        throw new Error(result.error?.message ?? result.message ?? "Coach chat request failed.");
      }

      if (result.configured && data.coachProviderConfig.mode !== "rulesOnly") {
        incrementDailyAiRequestCount(trainingNow);
      }

      setCoachChatMessages((current) => [...current, { id: newId("chat-assistant"), role: "assistant", response: result.response }]);
      setCoachChatNotice(result.error?.message ?? (result.response.source === "ai" ? "Coach chat answered from AI assist." : "Coach chat answered from local rules."));
    } catch (error) {
      const message = error instanceof DOMException && error.name === "AbortError"
        ? handle.cancelled ? "Coach chat cancelled." : `Coach chat timed out after ${Math.round(timeoutMs / 1000)} seconds.`
        : error instanceof Error ? error.message : "Coach chat failed. Use the prebuilt plan as the safety floor.";
      if (!handle.cancelled) reportAppError("ai", `Coach chat failed: ${message}`);
      setCoachChatMessages((current) => [...current, { id: newId("chat-assistant"), role: "assistant", text: message }]);
      setCoachChatNotice(message);
    } finally {
      delete aiRequestHandlesRef.current.chat;
      setCoachChatBusy(false);
      setCoachChatProgress(null);
    }
  };

  const requestLibraryExerciseWithAi = async (prompt: string) => {
    const trimmed = prompt.trim();
    if (!trimmed) {
      setLibraryAiNotice("Describe the exercise you want to add.");
      return;
    }

    if (data.coachProviderConfig.mode === "rulesOnly") {
      setLibraryAiNotice("Switch the coach provider in Profile to enable AI exercise creation.");
      return;
    }

    const dailyLimit = effectiveAiDailyLimit(data.coachProviderConfig, authState);
    const todayAiRequests = readDailyAiRequestCount(trainingNow);
    if (todayAiRequests >= dailyLimit) {
      setLibraryAiNotice(`Daily AI limit reached (${dailyLimit}).`);
      return;
    }

    const controller = new AbortController();
    const timeoutMs = Math.max(AI_TIMEOUT_MIN_MS, Math.min(AI_TIMEOUT_MAX_MS, data.coachProviderConfig.timeoutMs ?? AI_TIMEOUT_DEFAULT_MS));
    const timeout = window.setTimeout(() => controller.abort(), timeoutMs);

    setLibraryAiBusy(true);
    setLibraryAiNotice(null);
    setLibraryAiResponse(null);
    setNotice("AI is drafting a review-only library entry...");

    try {
      const response = await fetch("/api/training/library-exercise", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: data.coachProviderConfig.mode,
          timeoutMs,
          request: buildLibraryExerciseAiRequest(data, trimmed)
        }),
        signal: controller.signal
      });
      const result = (await response.json()) as LibraryExerciseRouteResult;

      if (!response.ok || !result.ok || !result.response) {
        throw new Error(result.message ?? "AI exercise creation failed.");
      }

      if (result.configured) {
        incrementDailyAiRequestCount(trainingNow);
      }

      setLibraryAiResponse(result.response);
      setLibraryAiNotice("Review this draft, then add it to your library if it looks right.");
      setNotice("AI exercise draft is ready to review.");
    } catch (error) {
      const message = error instanceof DOMException && error.name === "AbortError" ? `AI exercise draft timed out after ${timeoutMs} ms.` : error instanceof Error ? error.message : "AI exercise creation unavailable.";
      setLibraryAiResponse(null);
      setLibraryAiNotice(message);
      setNotice(message);
    } finally {
      window.clearTimeout(timeout);
      setLibraryAiBusy(false);
    }
  };

  const persistPersonalExerciseDefinition = async (id: string, definition: PersonalExerciseDefinition | null) => {
    if (syncResetInProgressRef.current) throw new Error("A data reset is in progress. Please wait.");
    const generation = syncGenerationRef.current;
    let committed = 0;
    const saving = savePersonalExerciseDefinition(definition, id).then(() => { committed = ++personalCommitRef.current; });
    syncWritesRef.current.add(saving);
    try { await saving; } finally { syncWritesRef.current.delete(saving); }
    if (syncResetInProgressRef.current || generation !== syncGenerationRef.current) return;
    setData((current) => {
      if (!current) return current;
      const definitions = (current.personalExerciseDefinitions ?? []).filter((item) => item.id !== id);
      if (definition) definitions.push(definition);
      const next = { ...current, personalExerciseDefinitions: definitions };
      activateCustomExerciseLibrary(next);
      return next;
    });
    // Open drafts of this exercise follow the new setup; saved sets keep their recorded values and meaning.
    const previousSetup = data?.personalExerciseDefinitions?.find((item) => item.id === id) ?? {};
    setDraftWorkout((current) => ({ ...current, exercises: current.exercises.map((entry) => entry.exerciseId === id ? applyLoadSetupToDraftSets(entry, definition ?? {}, previousSetup) : entry) }));
    personalPublishedRef.current = Math.max(personalPublishedRef.current, committed);
  };

  const persistCustomExercise = async (exercise: Exercise) => {
    const existingIds = exercises.map((item) => item.id).filter((id) => id !== exercise.id);
    const saved: Exercise = {
      ...exercise,
      id: exercise.id.startsWith("custom-") && !exerciseById.has(exercise.id) ? exercise.id : buildCustomExerciseId(exercise.name, existingIds)
    };
    const nextCustomExercises = [...data.customExercises.filter((item) => item.id !== saved.id), saved].sort((a, b) => a.name.localeCompare(b.name));

    mergeCustomExercises(nextCustomExercises, data.personalExerciseDefinitions);
    setData((current) => (current ? { ...current, customExercises: nextCustomExercises } : current));
    setLibraryAiResponse(null);
    setLibraryAiNotice(`${saved.name} added to your library.`);
    setNotice(`${saved.name} added to your exercise library.`);

    try {
      await saveCustomExercise(saved);
    } catch {
      setLibraryAiNotice(`${saved.name} is in memory, but IndexedDB save failed.`);
      setNotice(`${saved.name} kept in memory, but IndexedDB save failed.`);
    }

    return saved.id;
  };

  const applyWorkoutAiEdits = () => {
    if (workoutAiResponse?.previewOnly) {
      setWorkoutAiNotice(workoutAiResponse.message ?? "This draft is for review only; safety limits prevent applying it.");
      return;
    }
    if (!workoutAiResponse?.workoutDraft) {
      setWorkoutAiNotice("No AI workout edits are ready to apply.");
      return;
    }

    if (workoutAiContextRef.current !== JSON.stringify([draftWorkout, todaysReadiness, data.profile])) {
      setWorkoutAiNotice("Your workout or check-in changed. Ask AI again before applying edits."); return;
    }

    const adapted = adaptRemainingWorkout(draftWorkout, createAcceptedWorkoutAiEdits(workoutAiResponse.workoutDraft, draftWorkout, activeBlockId, data, trainingNow));
    const durationMin = estimateWorkoutDuration(adapted, exercises);
    setDraftWorkout({ ...adapted, durationMin, estimatedDurationMin: durationMin });
    if (activeRestTimer) void cancelRestNotification(activeRestTimer);
    setActiveRestTimer(null);
    setNextSetSuggestions({});
    setWorkoutAiResponse(null);
    setWorkoutAiNotice("Adaptation applied to your remaining workout. Saved sets are unchanged.");
    setNotice("AI workout edits applied.");
  };

  const exportBackup = () => {
    if (syncResetInProgressRef.current) { setNotice("Data is being refreshed. Reload before exporting if the reset could not finish."); return; }
    const backup: TrainingBackup = { ...data, exportedAt: new Date().toISOString() };
    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `training-backup-${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    URL.revokeObjectURL(url);
    setNotice("JSON backup exported.");
  };

  const publishImportedTrainingData = (loaded: TrainingBackup) => {
    personalExerciseSyncRevisionRef.current = loaded.personalExerciseDefinitionsRevision ?? null;
    activateCustomExerciseLibrary(loaded);
    setData(loaded);
    setAiCoachResponse(null);
    setAiCoachNotice(null);
    setWorkoutAiResponse(null);
    setWorkoutAiNotice(null);
    setLibraryAiResponse(null);
    setLibraryAiNotice(null);
    if (activeRestTimer) void cancelRestNotification(activeRestTimer);
    setActiveRestTimer(null);
    setNextSetSuggestions({});
    clearWorkoutFlow();
    const recommended = recommendTrainingBlock(loaded.profile, loaded.workouts);
    setActiveBlockId(recommended);
    setDraftWorkout(createPersonalizedDraftFromData(loaded, recommended, undefined, trainingNow));
  };

  const importBackup = async (file: File) => {
    if (syncResetInProgressRef.current) return false;
    const generation = syncGenerationRef.current;
    try {
    if (file.size > 25 * 1024 * 1024) throw new Error("Backup is too large. Maximum size is 25 MB.");
    const parsed = JSON.parse(await file.text()) as Parameters<typeof normalizeTrainingBackup>[0];
    if (syncResetInProgressRef.current || generation !== syncGenerationRef.current) return false;
    let committed = 0;
    const importing = importTrainingBackup(parsed).then(() => { committed = ++importCommitRef.current; });
    syncWritesRef.current.add(importing);
    try { await importing; } finally { syncWritesRef.current.delete(importing); }
    const loaded = await loadTrainingData();
    if (syncResetInProgressRef.current || generation !== syncGenerationRef.current) return false;
    publishImportedTrainingData(loaded);
    importPublishedRef.current = Math.max(importPublishedRef.current, committed);
    setNotice("Backup imported. Your training history is ready.");
    return true;
    } catch (error) { if (!syncResetInProgressRef.current && generation === syncGenerationRef.current) setNotice(`Backup import failed: ${error instanceof Error ? error.message : "Your data was not changed."}`); }
  };

  const resetLocalData = async () => {
    if (syncResetInProgressRef.current) return;
    const previousReady = syncReadyRef.current;
    syncResetInProgressRef.current = true;
    syncReadyRef.current = false;
    syncGenerationRef.current += 1;
    setNotice("Deleting local training data...");
    const fresh = createFreshTrainingData();
    let serverResetDone = authState.status !== "authenticated";

    try {
      // Old requests must settle before publishing the clear. Scheduled callbacks
      // are fenced by generation, including callbacks that start after this wait.
      await Promise.allSettled([...syncWritesRef.current]);
      if (authState.status === "authenticated") {
        // A new epoch: devices still holding the deleted log drop it instead of merging it back.
        writeSyncEpoch(new Date().toISOString());
        const record = await pushTrainingBackup(fresh, personalExerciseSyncRevisionRef.current, true);
        setSyncState({ status: "synced", message: "Server copy reset.", lastSyncedAt: record.updatedAt });
        serverResetDone = true;
      }
      const cleared = { ...fresh, personalExerciseDefinitionsRevision: authState.status === "authenticated" ? personalExerciseSyncRevisionRef.current : null };
      lastSyncHashRef.current = syncContentHash(cleared);
      personalPublishedRef.current = personalCommitRef.current;
      importPublishedRef.current = importCommitRef.current;
      // A cleared browser starts on Today; otherwise the tab effect writes the old tab back before the reload.
      setActiveTab("dashboard");
      setData(cleared);
      await clearTrainingRuntimeState();
      await deleteTrainingDatabase();
      window.location.replace(`/training?fresh=${Date.now()}`);
    } catch (error) {
      if (!serverResetDone) {
        // Local writes can commit while reset waits, even though their old render
        // is fenced. Publish those completed writes before reopening normal sync.
        try {
          const imported = importCommitRef.current > importPublishedRef.current;
          const personalSaved = personalCommitRef.current > personalPublishedRef.current;
          if (!imported) await savePersonalExerciseSyncRevision(personalExerciseSyncRevisionRef.current);
          if (imported || personalSaved) {
            const loaded = await loadTrainingData();
            if (imported) {
              publishImportedTrainingData(loaded);
            } else {
              setData((current) => {
                const recovered = { ...(current ?? loaded), personalExerciseDefinitions: loaded.personalExerciseDefinitions ?? [], personalExerciseDefinitionsRevision: personalExerciseSyncRevisionRef.current };
                activateCustomExerciseLibrary(recovered);
                return recovered;
              });
            }
            personalPublishedRef.current = personalCommitRef.current;
            importPublishedRef.current = importCommitRef.current;
          } else {
            setData((current) => current ? { ...current, personalExerciseDefinitionsRevision: personalExerciseSyncRevisionRef.current } : current);
          }
        } catch {
          setNotice("Reset was not completed. Saved changes are still stored, but could not be refreshed. Reload before editing, syncing or exporting.");
          return;
        }
        syncResetInProgressRef.current = false;
        syncReadyRef.current = previousReady;
        setNotice(`Reset failed: ${error instanceof Error ? error.message : "Server copy could not be reset."} Existing data and any completed saves have been kept.`);
        return;
      }
      try {
        const resetFresh = await resetTrainingData();
        const cleared = { ...resetFresh, personalExerciseDefinitionsRevision: authState.status === "authenticated" ? personalExerciseSyncRevisionRef.current : null };
        if (authState.status === "authenticated") await savePersonalExerciseSyncRevision(cleared.personalExerciseDefinitionsRevision);
        lastSyncHashRef.current = syncContentHash(cleared);
        syncResetInProgressRef.current = false;
        syncReadyRef.current = authState.status === "authenticated";
        activateCustomExerciseLibrary(cleared);
        setData(cleared);
        setAiCoachResponse(null);
        setAiCoachNotice(null);
        setWorkoutAiResponse(null);
        setWorkoutAiNotice(null);
        setLibraryAiResponse(null);
        setLibraryAiNotice(null);
        if (activeRestTimer) void cancelRestNotification(activeRestTimer);
        setActiveRestTimer(null);
        setNextSetSuggestions({});
        clearWorkoutFlow();
        const recommended = recommendTrainingBlock(cleared.profile, cleared.workouts);
        setActiveBlockId(recommended);
        setDraftWorkout(createPersonalizedDraftFromData(cleared, recommended, undefined, trainingNow));
        setActiveTab("dashboard");
        setNotice("Local training data reset. Reload if cached data appears again.");
      } catch {
        setNotice(authState.status === "authenticated"
          ? "The server copy was reset, but this browser could not be cleared. Close other training tabs and reload; changes will stay unsynced until then."
          : "Could not clear this browser. Close other training tabs and reload. Your existing stored data may still be present.");
      }
    }
  };

  const loadDemoData = async () => {
    const confirmed = window.confirm("Load demo data? This replaces current local training data.");
    if (!confirmed) {
      return;
    }

    try {
      const demo = await loadDemoTrainingData();
      activateCustomExerciseLibrary(demo);
      setData(demo);
      setAiCoachResponse(null);
      setAiCoachNotice(null);
      setWorkoutAiResponse(null);
      setWorkoutAiNotice(null);
      setLibraryAiResponse(null);
      setLibraryAiNotice(null);
      if (activeRestTimer) void cancelRestNotification(activeRestTimer);
      setActiveRestTimer(null);
      setNextSetSuggestions({});
      clearWorkoutFlow();
      const recommended = recommendTrainingBlock(demo.profile, demo.workouts);
      setActiveBlockId(recommended);
      setDraftWorkout(createPersonalizedDraftFromData(demo, recommended, undefined, trainingNow));
      setActiveTab("dashboard");
      setNotice("Demo data loaded for testing.");
    } catch {
      setNotice("Demo data couldn't be loaded on this device.");
    }
  };

  const toggleMomentumQuest = async (questId: string) => {
    const quest = data.gamification.quests.find((item) => item.id === questId);
    if (!quest) return;
    const complete = data.gamification.completions.some((item) => item.id === completionIdForQuest(quest, trainingNow));
    if (complete) {
      await saveMomentumState(undoMomentumQuest(data.gamification, questId, trainingNow));
      return;
    }
    const result = completeMomentumQuest(data.gamification, questId, trainingNow);
    await saveMomentumState(result.state);
    celebrateMomentum(data.gamification, result.state, result.awarded, quest.title);
  };

  const createMomentumQuest = async (input: { title: string; category: MomentumQuestCategory; repeat: MomentumQuestRepeat; size: MomentumQuestSize }) => {
    const next = addMomentumQuest(data.gamification, input, trainingNow);
    await saveMomentumState(next);
    setNotice("Quest added to Momentum.");
  };

  const createMomentumReward = async (input: { title: string; cost: number; repeatable: boolean }) => {
    const next = addMomentumReward(data.gamification, input, trainingNow);
    await saveMomentumState(next);
    setNotice("Reward added to the vault.");
  };

  const redeemReward = async (rewardId: string) => {
    const reward = data.gamification.rewards.find((item) => item.id === rewardId);
    if (!reward || !window.confirm(`Claim ${reward.title} for ${reward.cost} points?`)) return;
    const result = redeemMomentumReward(data.gamification, rewardId, trainingNow);
    if (!result.redeemed) {
      setNotice("Not enough Momentum points for that reward yet.");
      return;
    }
    await saveMomentumState(result.state);
    setMomentumCelebration({ points: 0, title: "You earned this.", milestone: reward.title });
  };

  const setTrainingTimeForDev = (next: Date | null) => {
    if (!isTrainingDevMode) {
      return;
    }

    setDevTrainingNow(next);
    setAiCoachResponse(null);
    setAiCoachNotice(null);
    setWorkoutAiResponse(null);
    setWorkoutAiNotice(null);
    setNextSetSuggestions({});
    if (typeof localStorage !== "undefined") {
      if (next) {
        localStorage.setItem(DEV_TRAINING_TIME_STORAGE_KEY, next.toISOString());
      } else {
        localStorage.removeItem(DEV_TRAINING_TIME_STORAGE_KEY);
      }
    }
    setNotice(next ? `Dev training time set to ${next.toLocaleString()}.` : "Dev training time reset to real time.");
  };

  const shiftTrainingDayForDev = (days: number) => {
    const next = new Date(trainingNow);
    next.setDate(next.getDate() + days);
    setTrainingTimeForDev(next);
  };

  const setTrainingSlotForDev = (hour: number) => {
    const next = new Date(trainingNow);
    next.setHours(hour, hour === 18 ? 30 : 0, 0, 0);
    setTrainingTimeForDev(next);
  };

  const topStatusMessage =
    syncState.status === "error"
      ? syncState.message
      : syncState.status === "offline" && authState.status !== "offline" && authState.status !== "offlineOnly"
        ? syncState.message
        : notice && shouldShowTopNotice(notice)
          ? notice
          : "";

  // Workout tab: a workout nobody picked and nobody started shows the picker; one left alone for hours asks first.
  const draftStarted = getWorkoutLoggedCount(draftWorkout) > 0 || Boolean(readWorkoutFlow(draftWorkout.id).startedAt || draftWorkout.format?.startedAt);
  const showWorkoutPicker = activeTab === "workout" && !draftStarted && draftWorkout.id !== chosenDraftId;
  const draftLastActivity = draftStarted ? workoutLastActivity(draftWorkout) : null;
  const staleWorkout = activeTab === "workout" && draftStarted && staleDismissedId !== draftWorkout.id && draftLastActivity !== null
    && trainingNow.getTime() - draftLastActivity.getTime() > STALE_WORKOUT_HOURS * 3600000;
  const recommendedOption = adaptiveDecision.options.find((option) => option.id === adaptiveDecision.recommendedOptionId) ?? adaptiveDecision.options[0];
  const discardStaleWorkout = () => {
    if (activeRestTimer) void cancelRestNotification(activeRestTimer);
    setActiveRestTimer(null);
    resetDraftToPlan();
    markWorkoutChosen(null);
    setStaleDismissedId(null);
    window.scrollTo({ top: 0, behavior: "instant" });
  };

  return (
    <main id="main-content" tabIndex={-1} className="training-app training-premium training-glass">
      <TrainingPwaRegistrar />
      <TrainingNavigation active={activeTab} onNavigate={(tab) => {
        if (tab === "dashboard") setDashboardPlanOpen(false);
        setActiveTab(tab);
        window.scrollTo({ top: 0, behavior: "instant" });
      }} />
      <div className="training-shell">
        {topStatusMessage ? (
          <div className="training-status" role="status">
            <WifiOff size={16} />
            <span>{topStatusMessage}</span>
          </div>
        ) : null}

        {isTrainingDevMode ? (
          <DevTrainingTimePanel
            value={trainingNow}
            isOverridden={Boolean(devTrainingNow)}
            onChange={setTrainingTimeForDev}
            onShiftDay={shiftTrainingDayForDev}
            onSetSlot={setTrainingSlotForDev}
            onNewTestAccount={process.env.NODE_ENV !== "production" ? () => void startNewTestAccount() : undefined}
          />
        ) : null}

        {activeTab === "dashboard" ? <InstallSparkBanner eligible={data.workouts.some((workout) => workout.completed)} /> : null}
        {activeTab === "dashboard" ? (
          <TrainingCoachDashboard
            key={readinessRemountKey(todaysReadiness)}
            data={data}
            currentDate={trainingNow}
            plan={plan}
            decision={adaptiveDecision}
            recommendedDraft={effectiveRecommendedDraft}
            prebuiltDraft={recommendedDraftPreview}
            alternativeDrafts={alternativeDraftPreviews}
            providerConfig={data.coachProviderConfig}
            onConfigureAi={() => { setConfigureAi(true); setActiveTab("profile"); }}
            aiCoachResponse={aiCoachResponse}
            aiCoachBusy={aiCoachBusy}
            aiCoachNotice={aiCoachNotice}
            aiCoachProgress={aiCoachProgress}
            readinessCheckIn={todaysReadiness}
            coachNote={todaysCoachNote}
            planOpen={dashboardPlanOpen}
            openCheckIn={pendingCheckIn}
            aiSpeedDefault={data.coachProviderConfig.mode === "aiAssistCheap" ? "fast" : "quality"}
            aiQualityModel={(() => { const mode = qualityCoachMode(data.coachProviderConfig, authState); return mode ? COACH_MODELS.find((model) => model.mode === mode)?.label : undefined; })()}
            onCheckInClosed={() => setPendingCheckIn(false)}
            onPlanOpen={setDashboardPlanOpen}
            activeWorkoutTitle={getWorkoutLoggedCount(draftWorkout) > 0 || readWorkoutFlow(draftWorkout.id).startedAt || draftWorkout.format?.startedAt ? draftWorkout.title ?? "Today's workout" : undefined}
            onBuildWorkout={() => setBuilderState({})}
            onStartSavedWorkout={startCustomWorkout}
            onContinueWorkout={() => setActiveTab("workout")}
            onSaveReadiness={(checkIn) => { setDashboardPlanOpen(true); void persistReadiness(checkIn); }}
            onSaveCoachNote={persistCoachNote}
            onAcceptOption={(option, checkIn) => acceptAdaptiveOption(option, "ai-if-ready", checkIn)}
            onAcceptRulesOption={(option, checkIn) => acceptAdaptiveOption(option, "rules", checkIn)}
            onRefineWithAi={refineRecommendedDraftWithAi}
            onCancelAi={() => void cancelAiRequest("plan")}
            coachChat={
              <CoachChatPanel
                messages={coachChatMessages}
                busy={coachChatBusy}
                notice={coachChatNotice}
                progress={coachChatProgress}
                title="Coach chat"
                subtitle="Ask about today's plan, fatigue, technique, or whether to keep going."
                onAsk={(question) => askCoachChat(question, effectiveRecommendedDraft ?? recommendedDraftPreview ?? draftWorkout)}
                onCancel={() => void cancelAiRequest("chat")}
              />
            }
            learningPanel={calibration && (calibration.level === "learning" || !data.profile.setupCompletedAt) && (data.profile.setupCompletedAt || accountSignedIn) ? (
              <CoachLearningCard
                calibration={calibration}
                setupDone={Boolean(data.profile.setupCompletedAt)}
                fullAccess={authState.status !== "authenticated" || authState.user?.admin !== false}
                onFinishSetup={() => setOnboardingOpen(true)}
                onStartTest={() => setAssessmentIntroOpen(true)}
                onSkipTest={() => {
                  void persistProfile({ ...data.profile, calibrationMode: "ownTraining", updatedAt: new Date().toISOString() });
                  setNotice("Test skipped. The coach learns from your normal training; you can still do the test later.");
                }}
                workoutsLeftWithoutTest={getCoachCalibration({ ...data, profile: { ...data.profile, calibrationMode: "ownTraining" } }, exercises, trainingNow).workoutsLeft}
              />
            ) : null}
            momentumPanel={data.gamification.preferences.momentumOff ? null : <MomentumTodayPanel state={data.gamification} now={trainingNow} onToggle={(questId) => void toggleMomentumQuest(questId)} />}
            quickLog={<QuickLogPanel onSaveCardio={saveQuickCardio} onSaveRecovery={saveQuickRecovery} onSaveMetric={saveQuickMetric} />}
          />
        ) : null}

        {showWorkoutPicker ? (
          <WorkoutPickerScreen
            hasFreshCheckIn={isReadinessCheckInFresh({ readiness: data.readiness, workouts: data.workouts, now: trainingNow })}
            aiEnabled={data.coachProviderConfig.mode !== "rulesOnly"}
            recommended={recommendedOption}
            recommendedDraft={recommendedDraftPreview}
            alternatives={adaptiveDecision.options.filter((option) => option.id !== recommendedOption?.id)}
            testAvailable={Boolean(calibration && calibration.level === "learning" && !calibration.ownTraining && (!calibration.assessmentStarted || calibration.testPatternsLeft.length > 0))}
            onPlanWithCoach={() => {
              const fresh = isReadinessCheckInFresh({ readiness: data.readiness, workouts: data.workouts, now: trainingNow });
              if (fresh) setDashboardPlanOpen(true); else setPendingCheckIn(true);
              setActiveTab("dashboard");
              window.scrollTo({ top: 0, behavior: "instant" });
            }}
            onStartOption={(option) => acceptAdaptiveOption(option, "rules")}
            onBuild={() => setBuilderState({})}
            onStartSaved={startCustomWorkout}
            onStartTest={() => setAssessmentIntroOpen(true)}
          />
        ) : staleWorkout && draftLastActivity ? (
          <StaleWorkoutPrompt
            title={draftWorkout.title ?? "Your workout"}
            lastActivity={draftLastActivity}
            now={trainingNow}
            loggedSets={getWorkoutLoggedCount(draftWorkout)}
            onStartFresh={discardStaleWorkout}
            onSaveLogged={() => void persistWorkout(undefined, readWorkoutFlow(draftWorkout.id).startedAt ?? draftWorkout.format?.startedAt, undefined, draftLastActivity)}
            onKeepGoing={() => setStaleDismissedId(draftWorkout.id)}
          />
        ) : activeTab === "workout" && draftWorkout.format?.kind === "amrap" ? (
          <AmrapWorkoutScreen
            key={draftWorkout.id}
            workout={draftWorkout}
            history={data.workouts}
            onUpdateFormat={(format) => setDraftWorkout((current) => (current.format?.kind === "amrap" ? { ...current, format } : current))}
            onLeave={() => { setDashboardPlanOpen(false); setActiveTab("dashboard"); window.scrollTo({ top: 0, behavior: "instant" }); }}
            onSave={(logged) => void persistWorkout(logged.postSession, logged.format?.startedAt, logged)}
            onDiscard={() => { resetDraftToPlan(); setActiveTab("dashboard"); }}
          />
        ) : activeTab === "workout" ? (
          <GuidedWorkoutScreen
            onLeaveWorkout={() => { setDashboardPlanOpen(false); setActiveTab("dashboard"); window.scrollTo({ top: 0, behavior: "instant" }); }}
            personalExerciseDefinitions={data.personalExerciseDefinitions}
            onSavePersonalExercise={persistPersonalExerciseDefinition}
            key={draftWorkout.id}
            workout={draftWorkout}
            knownExerciseIds={new Set(data.workouts.filter((item) => item.completed && item.id !== draftWorkout.id).flatMap((item) => item.exercises.filter((entry) => entry.sets.some((set) => set.completedAt)).map((entry) => entry.exerciseId)))}
            exercisePreferences={data.profile.exercisePreferences}
            onExercisePreference={(id, value) => void persistProfile({ ...data.profile, updatedAt: new Date().toISOString(), exercisePreferences: { ...data.profile.exercisePreferences, [id]: value } })}
            onLogCardio={saveQuickCardio}
            activeRestTimer={activeRestTimer}
            activeRestRemainingSec={activeRestRemainingSec}
            restAlertStatus={restAlertStatus}
            restAlertsEnabled={restAlertsEnabled}
            onToggleRestAlerts={() => void configureRestAlerts(!restAlertsEnabled)}
            nextSetSuggestions={nextSetSuggestions}
            workoutAiResponse={workoutAiResponse}
            workoutAiBusy={workoutAiBusy}
            workoutAiNotice={workoutAiNotice}
            workoutAiProgress={workoutAiProgress}
            workoutAiCanApply={Boolean(workoutAiResponse?.workoutDraft && !workoutAiResponse.previewOnly)}
            coachChatMessages={coachChatMessages}
            coachChatBusy={coachChatBusy}
            coachChatNotice={coachChatNotice}
            coachChatProgress={coachChatProgress}
            onAddSet={addSet}
            onChangeGrip={changeGrip}
            onDuplicateSet={duplicateSet}
            onUpdateSet={updateSet}
            onDeleteSet={deleteSet}
            onSetLoadMode={(entryId, loadMode) => updateDraftEntry(entryId, (entry) => ({ ...entry, loadMode }))}
            onStartRest={startRest}
            onSuggestNextSet={(entry, trigger = "manual") => void requestNextSetSuggestion(entry, draftWorkout, trigger)}
            onClearNextSet={clearNextSetSuggestion}
            onApplyNextSet={applyNextSetSuggestion}
            onDismissNextSet={clearNextSetSuggestion}
            onPauseRest={pauseRestTimer}
            onSkipRest={clearActiveRest}
            onAddRestTime={addRestTime}
            onCompleteRest={clearActiveRest}
            onSplitSuperset={splitSuperset}
            onOpenReplaceExercise={(entry, sourceExercise, initialTab = "similar") => setExercisePicker({ mode: "replace", entryId: entry.id, sourceExerciseId: sourceExercise.id, initialTab })}
            onOpenAddExercise={(afterEntryId, sourceExerciseId) => setExercisePicker({ mode: "add", afterEntryId, sourceExerciseId, initialTab: sourceExerciseId ? "similar" : "all" })}
            onRefineWorkoutWithAi={refineActiveWorkoutWithAi}
            onAskCoachChat={askCoachChat}
            onApplyWorkoutAi={applyWorkoutAiEdits}
            onCancelWorkoutAi={() => void cancelAiRequest("workout")}
            onCancelCoachChat={() => void cancelAiRequest("chat")}
            onSkip={(entryId) => {
              // Finish exercise: with sets saved, the plan shrinks to what was done (open drafts dropped) so it
              // counts as complete; with nothing saved, the exercise is skipped.
              updateDraftEntry(entryId, (entry) => {
                const saved = entry.sets.filter((set) => set.completedAt);
                const work = saved.filter((set) => set.type !== "warmup").length;
                return work > 0 ? { ...entry, sets: saved, plannedSets: work, skipped: false } : { ...entry, skipped: !entry.skipped };
              });
              clearNextSetSuggestion(entryId);
            }}
            onFinish={persistWorkout}
            onReset={resetDraftToPlan}
          />
        ) : null}

        {activeTab === "library" ? (
          <LibraryScreen
            customExerciseCount={data.customExercises.length}
            exercisePreferences={data.profile.exercisePreferences}
            onExercisePreference={(id, value) => void persistProfile({ ...data.profile, updatedAt: new Date().toISOString(), exercisePreferences: { ...data.profile.exercisePreferences, [id]: value } })}
            providerConfig={data.coachProviderConfig}
            aiResponse={libraryAiResponse}
            aiBusy={libraryAiBusy}
            aiNotice={libraryAiNotice}
            onGenerateExercise={requestLibraryExerciseWithAi}
            onSaveExercise={persistCustomExercise}
          />
        ) : null}
        {activeTab === "heatmap" ? <HeatmapScreen scores={muscleScores} /> : null}
        {activeTab === "progress" ? <ProgressScreen data={data} scores={muscleScores} weeklyCardio={weeklyCardio} trainingContext={trainingContext} decision={adaptiveDecision} currentDate={trainingNow} activeBlockId={activeBlockId} onToggleMomentumQuest={(questId) => void toggleMomentumQuest(questId)} onAddMomentumQuest={(input) => void createMomentumQuest(input)} onAddMomentumReward={(input) => void createMomentumReward(input)} onRedeemMomentumReward={(rewardId) => void redeemReward(rewardId)} onUpdateMomentum={(state) => void saveMomentumState(state)} onSaveMetric={(metric) => void saveQuickMetric(metric)} /> : null}
        {activeTab === "profile" ? (
          <ProfileScreen
            key={data.profile.updatedAt}
            configureAi={configureAi}
            initialStep={profileStep}
            onStepChange={setProfileStep}
            profile={data.profile}
            providerConfig={data.coachProviderConfig}
            devicePreferences={devicePreferences}
            restAlertStatus={restAlertStatus}
            onSave={persistProfile}
            onSaveSetup={(answers) => void saveTrainingSetup(answers)}
            onLogWeight={(weightKg) => void saveQuickMetric({ id: newId("metric"), date: new Date().toISOString(), weightKg })}
            activeBlockId={activeBlockId}
            onSaveProvider={persistCoachProvider}
            onUpdateDevicePreferences={updateDevicePreferences}
            onConfigureRestAlerts={(enabled) => void configureRestAlerts(enabled)}
            onTestRestAlert={() => void testRestAlert()}
            onExport={exportBackup}
            onImport={importBackup}
            onResetData={resetLocalData}
            onLoadDemoData={loadDemoData}
            authState={authState}
            syncState={syncState}
            onSignIn={signIn}
            onSignOut={signOut}
            onSyncNow={syncNow}
            onRestoreServer={restoreServerCopy}
            onContinueOffline={continueOffline}
          />
        ) : null}
      </div>

      {exercisePicker ? (
        <ExercisePickerModal
          state={exercisePicker}
          workout={draftWorkout}
          onClose={() => setExercisePicker(null)}
          onSelect={handleExercisePickerSelect}
        />
      ) : null}
      {assessmentIntroOpen && calibration ? (
        <AssessmentIntroDialog
          profile={data.profile}
          patterns={calibration.assessmentStarted ? calibration.testPatternsLeft : undefined}
          cardioNeeded={!calibration.fitnessDone}
          continuing={calibration.assessmentStarted}
          onClose={() => setAssessmentIntroOpen(false)}
          onStart={(minutes) => { setAssessmentIntroOpen(false); startAssessmentWorkout(data.profile, minutes); }}
        />
      ) : null}
      {(() => {
        // An admin upgraded this account: say so once (2026-11-20), never on top of setup or another dialog.
        const grant = authState.status === "authenticated" ? upgradeToWelcome(authState.user?.ai?.grant) : null;
        if (!grant || grant.id === welcomedUpgradeId || onboardingOpen || assessmentIntroOpen || typeof accountCheck === "object" || momentumCelebration || builderState) return null;
        return <UpgradeWelcome grant={grant} onClose={() => setWelcomedUpgradeId(grant.id)} />;
      })()}
      {onboardingOpen && typeof accountCheck !== "object" ? (
        <TrainingSetupWizard
          profile={data.profile}
          activeBlockId={activeBlockId}
          onClose={() => { setOnboardingOpen(false); setNotice("Setup saved for later. Finish it from Today when you're ready."); }}
          onSave={() => undefined}
          onboarding={{ gamification: data.gamification, now: trainingNow, onFinish: (answers, result) => void finishOnboarding(answers, result) }}
        />
      ) : null}
      {typeof accountCheck === "object" && authState.status === "authenticated" ? (
        <AccountSwitchDialog
          email={authState.user?.email}
          onStartFresh={async () => {
            // Only this device's copy is cleared; the account's synced data comes down after the reload.
            if (authState.user) writeStoredAccountKey(accountKeyFor(authState.user));
            await clearTrainingRuntimeState();
            await deleteTrainingDatabase();
            window.location.replace(`/training?fresh=${Date.now()}`);
          }}
          onKeep={() => {
            if (authState.user) writeStoredAccountKey(accountKeyFor(authState.user));
            setAccountCheck("ok");
          }}
          onSignOut={() => { setAccountCheck("pending"); void signOut(); }}
        />
      ) : null}
      {pendingContinue ? (
        <ContinueSessionDialog
          previousTitle={pendingContinue.recent.title ?? "today's workout"}
          onContinue={() => { const { draft, recent } = pendingContinue; setPendingContinue(null); startCustomWorkoutNow(draft, recent); }}
          onNewSession={() => { const { draft } = pendingContinue; setPendingContinue(null); startCustomWorkoutNow(draft); }}
          onCancel={() => setPendingContinue(null)}
        />
      ) : null}
      {builderState ? <WorkoutBuilder
        initial={builderState.initial}
        readiness={todaysReadiness}
        replacingLoggedSets={getWorkoutLoggedCount(draftWorkout)}
        onClose={() => setBuilderState(null)}
        onStart={startCustomWorkout}
      /> : null}
      {momentumCelebration ? <MomentumCelebration {...momentumCelebration} onDismiss={() => setMomentumCelebration(null)} /> : null}
    </main>
  );
}

function DevTrainingTimePanel({
  value,
  isOverridden,
  onChange,
  onShiftDay,
  onSetSlot,
  onNewTestAccount
}: {
  value: Date;
  isOverridden: boolean;
  onChange: (date: Date | null) => void;
  onShiftDay: (days: number) => void;
  onSetSlot: (hour: number) => void;
  /** Local development only: sign in as a brand-new account to try the first-login setup. */
  onNewTestAccount?: () => void;
}) {
  return (
    <details className="training-dev-time" data-testid="dev-training-time">
      <summary>
        <div>
          <span className="training-label">Time</span>
          <strong>{value.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" })} · {value.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" })}</strong>
          <small>{isOverridden ? "Custom plan time" : "Current time"}</small>
        </div>
      </summary>
      <div className="training-dev-time__controls">
        <button type="button" onClick={() => onShiftDay(-1)} aria-label="Previous simulated day">-1d</button>
        <input
          type="datetime-local"
          aria-label="Simulated training date and time"
          value={formatDateTimeLocal(value)}
          onChange={(event) => onChange(parseDateTimeLocal(event.target.value))}
        />
        <button type="button" onClick={() => onShiftDay(1)} aria-label="Next simulated day">+1d</button>
        <button type="button" onClick={() => onSetSlot(8)}>Morning</button>
        <button type="button" onClick={() => onSetSlot(13)}>Midday</button>
        <button type="button" onClick={() => onSetSlot(18)}>Evening</button>
        <button type="button" onClick={() => onChange(null)}>Real time</button>
        {onNewTestAccount ? <button type="button" data-testid="dev-new-account" onClick={onNewTestAccount}>New test account</button> : null}
      </div>
    </details>
  );
}

function HeatmapScreen({ scores }: { scores: ReturnType<typeof scoreMuscleStimulus> }) {
  return (
    <section className="training-screen">
      <div className="training-section-heading">
        <div>
          <span className="training-label">Heatmap</span>
          <h2>Body coverage</h2>
          <p>Tap a muscle to see its stats for the week.</p>
        </div>
      </div>
      <section className="training-panel">
        <TrainingHeatmap scores={scores} />
      </section>
      <section className="training-panel training-heatmap-hard-sets" aria-label="Hard-set list">
        <div className="training-section-heading">
          <div>
            <span className="training-label">This week</span>
            <h2>Hard-set progress</h2>
            <p>{scores.filter((score) => score.hardSets > 0).length} muscles logged</p>
          </div>
        </div>
        <MiniBarChart scores={scores} />
      </section>
    </section>
  );
}

type ProgressView = "overview" | "history" | "rewards";
type ProgressHistoryView = "workouts" | "cardio" | "checkins";
type ProfileStep = "profile" | "training" | "tools";

function formatHistoryDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return value;
  }

  return date.toLocaleString(undefined, { weekday: "short", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
}

function countLoggedSets(workout: WorkoutSession) {
  return workout.exercises.reduce((total, entry) => total + entry.sets.filter((set) => set.reps > 0 || set.durationMin || set.distanceMeters).length, 0);
}

function formatHistorySetSummary(set: SetEntry) {
  const parts: string[] = [set.type];
  if (set.durationMin) {
    parts.push(`${set.durationMin} min`);
  }
  if (set.weightKg !== undefined) {
    parts.push(`${set.weightKg} kg`);
  }
  if (set.reps) {
    parts.push(`${set.reps} reps${set.perSide ? " per side" : ""}`);
  }
  if (set.drop) {
    parts.push(`then ${set.drop.weightKg ?? "?"} kg x ${set.drop.reps}`);
  }
  if (set.rir !== undefined) {
    parts.push(`${set.rir} RIR`);
  }
  if (set.rpe !== undefined) {
    parts.push(`RPE ${set.rpe}`);
  }
  if (set.watts) {
    parts.push(`${set.watts} W`);
  }
  if (set.calories) {
    parts.push(`${set.calories} kcal`);
  }
  if (set.pain) {
    parts.push("pain flagged");
  }
  return parts.join(" · ");
}

function estimateReadinessFromCheckIn(checkIn: ReadinessCheckIn) {
  const positive = (checkIn.sleepQuality - 3) * 7 + ((checkIn.energy ?? 3) - 3) * 6 + (checkIn.motivation - 3) * 6;
  const negative = (checkIn.soreness - 3) * 6 + (checkIn.stress - 3) * 6 + (checkIn.pain ? 20 : 0);
  return Math.max(0, Math.min(100, Math.round(70 + positive - negative)));
}

function cycleLabel(blockId: TrainingBlockId) {
  if (blockId === "cutRecomp") return "Strength Cut/Recomp";
  if (blockId === "strength") return "Strength Intensification";
  if (blockId === "explosive") return "Explosive/Athletic";
  if (blockId === "workCapacity") return "Work Capacity";
  return getBlock(blockId).name;
}

function projectedWeekCopy(dateIso: string, currentDate: Date) {
  const days = Math.max(0, Math.ceil((new Date(dateIso).getTime() - currentDate.getTime()) / (24 * 60 * 60 * 1000)));
  return days <= 7 ? "within a week" : `in about ${Math.ceil(days / 7)} weeks`;
}

function formatSetCount(value: number) {
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}

function coverageChip(muscle: MuscleGroup, scores: ReturnType<typeof scoreMuscleStimulus>) {
  const score = scores.find((item) => item.muscle === muscle);
  const target = score?.targetMin && score.targetMax ? `${score.targetMin}-${score.targetMax}` : "target";
  return `${muscleLabels[muscle]} ${formatSetCount(score?.qualitySets ?? score?.hardSets ?? 0)}/${target}`;
}

function ProgressScreen({
  data,
  scores,
  weeklyCardio,
  trainingContext,
  decision,
  currentDate,
  activeBlockId,
  onToggleMomentumQuest,
  onAddMomentumQuest,
  onAddMomentumReward,
  onRedeemMomentumReward,
  onUpdateMomentum,
  onSaveMetric
}: {
  data: TrainingBackup;
  scores: ReturnType<typeof scoreMuscleStimulus>;
  weeklyCardio: ReturnType<typeof summarizeWeeklyCardio>;
  trainingContext: TrainingContext | null;
  decision: CoachDecision;
  currentDate: Date;
  activeBlockId: TrainingBlockId;
  onToggleMomentumQuest: (questId: string) => void;
  onAddMomentumQuest: (input: { title: string; category: MomentumQuestCategory; repeat: MomentumQuestRepeat; size: MomentumQuestSize }) => void;
  onAddMomentumReward: (input: { title: string; cost: number; repeatable: boolean }) => void;
  onRedeemMomentumReward: (rewardId: string) => void;
  onUpdateMomentum: (state: TrainingBackup["gamification"]) => void;
  onSaveMetric: (metric: BodyMetric) => void;
}) {
  const [view, setView] = useState<ProgressView>("overview");
  const [historyView, setHistoryView] = useState<ProgressHistoryView>("workouts");
  const checkIns = [...data.readiness].sort((a, b) => b.date.localeCompare(a.date));
  const completedWorkouts = [...data.workouts].filter((workout) => workout.completed).sort((a, b) => b.date.localeCompare(a.date));
  // "Part 2" of a session is logged on its own but counts as the same workout (2026-12-02).
  const completedSessionCount = completedWorkouts.filter((workout) => !workout.continuesWorkoutId).length;
  const cycle = trainingContext?.cycle;
  const currentCycleLabel = cycleLabel(activeBlockId);
  const week = summarizeWeek({ workouts: data.workouts, cardio: data.cardio, recovery: data.recovery, catalog: exercises, target: data.profile.weeklyTrainingAvailability, now: currentDate });
  const lifts = summarizeLiftTrends(data.workouts, exercises, currentDate);
  const cardioSessions = collectCardioSessions(data.cardio, data.workouts, exercises);

  return (
    <section className="training-screen training-progress-screen">
      <div className="training-section-heading">
        <div>
          <span className="training-label">Progress</span>
          <h2>How it&rsquo;s going</h2>
          <p>{completedSessionCount} {completedSessionCount === 1 ? "workout" : "workouts"} logged · your week, lifts, body and cycle.</p>
        </div>
      </div>
      <div className="training-progress-menu" aria-label="Progress sections">
        <button type="button" className={view === "overview" ? "is-active" : ""} onClick={() => setView("overview")}>Overview</button>
        <button type="button" className={view === "history" ? "is-active" : ""} onClick={() => setView("history")}>History</button>
        <button type="button" className={view === "rewards" ? "is-active" : ""} onClick={() => setView("rewards")}>Rewards</button>
      </div>

      {view === "overview" ? (
        <div className="training-progress-overview">
          <ProgressWeekCard week={week} />
          <ProgressStrengthCard lifts={lifts} />
          <ProgressBodyCard weight={summarizeBodyTrend(data.metrics, "weightKg")} waist={summarizeBodyTrend(data.metrics, "waistCm")} onSaveMetric={onSaveMetric} />
          {cycle ? <section className="training-panel training-cycle-overview" data-testid="cycle-status">
            <div className="training-cycle-timeline__heading" data-testid="cycle-fit">
              <div>
                <span className="training-label">Current cycle</span>
                <h2>{currentCycleLabel}</h2>
                <p>Session {Math.min(cycle.completedSessions + 1, cycle.targetSessions)} of {cycle.targetSessions} · {cycleLabel(cycle.nextBlockId)} starts {projectedWeekCopy(cycle.projectedCompletionDate, currentDate)}.</p>
              </div>
              <details className="training-info-popover">
                <summary aria-label="How cycle dates are calculated" title="How cycle dates are calculated"><CircleHelp size={18} /></summary>
                <p>Dates use completed sessions from the last 28 days, with weekly availability as fallback. Recovery signals can delay a transition.</p>
              </details>
            </div>
            <div className="training-cycle-milestones" aria-label={`${cycle.completedSessions} of ${cycle.targetSessions} sessions complete`}>
              <article className="is-current" style={{ flexGrow: cycle.targetSessions }}>
                <div className="training-cycle-milestones__bar"><i style={{ width: `${Math.min(100, (cycle.completedSessions / cycle.targetSessions) * 100)}%` }} /></div>
                <span>Now · {cycle.completedSessions}/{cycle.targetSessions}</span>
                <strong>{currentCycleLabel}</strong>
                <small>{cycle.sessionsRemaining} sessions left</small>
              </article>
              {cycle.projectedMilestones.map((milestone, index) => (
                <article key={`${milestone.blockId}-${milestone.projectedStartDate}`} style={{ flexGrow: milestone.targetSessions }}>
                  <div className="training-cycle-milestones__bar" />
                  <span>{index === 0 ? projectedWeekCopy(milestone.projectedStartDate, currentDate) : "Then"}</span>
                  <strong>{cycleLabel(milestone.blockId)}</strong>
                  <small>{milestone.targetSessions} sessions</small>
                </article>
              ))}
            </div>
          </section> : null}
          <section className="training-panel training-progress-insights" aria-label="Muscles this week">
            <div className="training-progress-card-head">
              <div><span className="training-label">Muscles</span><h2>This week&rsquo;s work</h2></div>
              <small>Hard sets per muscle</small>
            </div>
            <div className="training-disclosure-grid training-disclosure-grid--split training-coverage-panels">
              <div>
                <span className="training-label">Needs more</span>
                <h3>{decision.heatmapTargets.length ? "Spend time here" : "No clear gaps"}</h3>
                <div className="training-chip-row">{decision.heatmapTargets.map((muscle) => <span key={muscle}>{coverageChip(muscle, scores)}</span>)}</div>
              </div>
              <div>
                <span className="training-label">Resting today</span>
                <h3>{decision.fatigueMuscles.length ? "Go easy here" : "Nothing flagged"}</h3>
                <div className="training-chip-row">{decision.fatigueMuscles.map((muscle) => <span key={muscle} data-tone="warning">{coverageChip(muscle, scores)}</span>)}</div>
              </div>
            </div>
            <MiniBarChart scores={scores} />
          </section>
        </div>
      ) : null}

      {view === "history" ? (
        <>
          <div className="training-progress-menu training-progress-history-menu" role="group" aria-label="History type">
            <button type="button" className={historyView === "workouts" ? "is-active" : ""} aria-pressed={historyView === "workouts"} onClick={() => setHistoryView("workouts")}>Workouts</button>
            <button type="button" className={historyView === "cardio" ? "is-active" : ""} aria-pressed={historyView === "cardio"} onClick={() => setHistoryView("cardio")}>Cardio</button>
            <button type="button" className={historyView === "checkins" ? "is-active" : ""} aria-pressed={historyView === "checkins"} onClick={() => setHistoryView("checkins")}>Check-ins</button>
          </div>
          {historyView === "workouts" ? <WorkoutHistory workouts={completedWorkouts} /> : null}
          {historyView === "checkins" ? <CheckInHistory checkIns={checkIns} workouts={completedWorkouts} /> : null}
          {historyView === "cardio" ? <section className="training-panel training-history-panel">
            <div className="training-section-heading"><div><span className="training-label">Cardio history</span><h2>{weeklyCardio.totalMinutes} min this week</h2></div></div>
            <CardioBars cardio={cardioSessions} summary={weeklyCardio} />
            {cardioSessions.length === 0 ? <p>No cardio logged yet.</p> : null}
            <div className="training-history-list" aria-label="Cardio history">{cardioSessions.slice(0, 30).map((session) => <article key={session.id} className="training-history-item"><strong>{formatCardioType(session.type)}</strong><p>{session.distanceMeters ? `${session.distanceMeters} m · ` : ""}{session.durationMin > 0 ? `${session.durationMin} min · ` : ""}{session.watts ? `${session.watts} W · ` : ""}{session.intensity} · {formatHistoryDate(session.date)}</p>{session.notes ? <small>{session.notes}</small> : null}</article>)}</div>
          </section> : null}
        </>
      ) : null}

      {view === "rewards" ? <MomentumRewardsView state={data.gamification} now={currentDate} onToggle={onToggleMomentumQuest} onAddQuest={onAddMomentumQuest} onAddReward={onAddMomentumReward} onRedeem={onRedeemMomentumReward} onUpdateState={onUpdateMomentum} /> : null}
    </section>
  );
}

function CheckInHistory({ checkIns, workouts }: { checkIns: ReadinessCheckIn[]; workouts: WorkoutSession[] }) {
  return (
    <section className="training-panel training-history-panel">
      <div className="training-section-heading">
        <div>
          <span className="training-label">Readiness history</span>
          <h2>{checkIns.length} saved check-in{checkIns.length === 1 ? "" : "s"}</h2>
        </div>
      </div>
      {checkIns.length === 0 ? <p>No check-ins saved yet.</p> : null}
      <div className="training-history-list">
        {checkIns.map((checkIn) => {
          const nextWorkout = workouts.find((workout) => new Date(workout.date) >= new Date(checkIn.date));
          return (
            <details key={checkIn.id} className="training-history-item">
              <summary>
                <div>
                  <span className="training-label">{formatHistoryDate(checkIn.date)}</span>
                  <h3>{estimateReadinessFromCheckIn(checkIn)}/100 · {checkIn.sessionSlot ?? "session"} check-in</h3>
                  <p>Sleep {checkIn.sleepQuality}/5 · focus {checkIn.motivation}/5 · {checkIn.timeAvailableMin ?? 60} min{checkIn.pain ? " · pain flagged" : ""}</p>
                </div>
              </summary>
              <div className="training-history-item__body">
                <p>Sleep {checkIn.sleepQuality}/5 · soreness {checkIn.soreness}/5 · focus {checkIn.motivation}/5 · stress {checkIn.stress}/5 · energy {checkIn.energy ?? 3}/5 · {checkIn.timeAvailableMin ?? 60} min</p>
                {checkIn.note ? <p>{checkIn.note}</p> : null}
                <div className="training-chip-row">
                  <span data-tone={checkIn.pain ? "warning" : undefined}>{checkIn.pain ? "pain flagged" : "no pain"}</span>
                  {nextWorkout?.postSession ? <span>after: RPE {nextWorkout.postSession.sessionRpe ?? "?"} · energy {nextWorkout.postSession.energyAfter ?? "?"}/5</span> : null}
                </div>
              </div>
            </details>
          );
        })}
      </div>
    </section>
  );
}

function WorkoutHistory({ workouts }: { workouts: WorkoutSession[] }) {
  return (
    <section className="training-panel training-history-panel">
      <div className="training-section-heading">
        <div>
          <span className="training-label">Workout history</span>
          <h2>{workouts.length} completed workout{workouts.length === 1 ? "" : "s"}</h2>
        </div>
      </div>
      {workouts.length === 0 ? <p>No completed workouts logged yet.</p> : null}
      <div className="training-history-list">
        {workouts.map((workout) => {
          const exerciseNames = workout.exercises.map((entry) => exerciseById.get(entry.exerciseId)?.name ?? entry.exerciseId).slice(0, 5);
          return (
            <details key={workout.id} className="training-history-item">
              <summary>
                <div>
                  <span className="training-label">{formatHistoryDate(workout.date)}</span>
                  <h3>{workout.sessionType} · {workout.durationMin ?? "?"} min</h3>
                  <p>{workout.sessionSlot ?? "session"} · {countLoggedSets(workout)} logged sets · {exerciseNames.slice(0, 3).join(" · ")}</p>
                </div>
              </summary>
              <div className="training-history-item__body">
                <p>{exerciseNames.join(" · ")}</p>
                <div className="training-chip-row">
                  <span>{workout.sessionSlot ?? "session"}</span>
                  <span>{countLoggedSets(workout)} logged sets</span>
                  {workout.format?.kind === "amrap" && workout.format.result ? <span>AMRAP · {formatAmrapResult(workout.format)}</span> : null}
                  {workout.postSession?.sessionRpe ? <span>RPE {workout.postSession.sessionRpe}/10</span> : null}
                  {workout.postSession?.energyAfter ? <span>energy after {workout.postSession.energyAfter}/5</span> : null}
                  {workout.postSession?.pain ? <span data-tone="warning">pain flagged</span> : null}
                </div>
                <details className="training-history-details">
                  <summary>Show exercise details</summary>
                  <div className="training-history-exercise-list">
                    {workout.exercises.map((entry) => {
                      const exercise = exerciseById.get(entry.exerciseId);
                      const loggedSets = entry.sets.filter((set) => set.reps > 0 || set.durationMin || set.distanceMeters);
                      return (
                        <article key={entry.id} className="training-history-exercise">
                          <div>
                            <span className="training-label">{exercise?.movementPattern ?? entry.trainingFocus ?? "exercise"}</span>
                            <h4>{exercise?.name ?? entry.exerciseId}</h4>
                            <p>{entry.plannedSets} planned · {formatRepRange(entry.targetRepRange)} reps{entry.trainingFocus ? ` · ${entry.trainingFocus}` : ""}</p>
                          </div>
                          {entry.whyIncluded || entry.progressionRule ? (
                            <p>{[entry.whyIncluded, entry.progressionRule].filter(Boolean).join(" ")}</p>
                          ) : null}
                          <div className="training-history-set-list">
                            {loggedSets.length > 0 ? (
                              loggedSets.map((set, index) => (
                                <div key={set.id} className="training-history-set-row">
                                  <span>Set {index + 1}</span>
                                  <strong>{exercise?.category === "cardio" ? formatCardioSummary(set) : formatHistorySetSummary(set)}</strong>
                                </div>
                              ))
                            ) : (
                              <p>No logged sets.</p>
                            )}
                          </div>
                        </article>
                      );
                    })}
                  </div>
                  {workout.postSession?.note ? <p>{workout.postSession.note}</p> : null}
                </details>
              </div>
            </details>
          );
        })}
      </div>
    </section>
  );
}

/** A different account signed in on a device that already has a training log: choose before anything syncs. */
function AccountSwitchDialog({ email, onStartFresh, onKeep, onSignOut }: { email?: string; onStartFresh: () => void; onKeep: () => void; onSignOut: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);
  return <dialog ref={dialog} className="training-checkin-dialog training-account-switch" aria-labelledby="account-switch-title" data-testid="account-switch" onCancel={(event) => event.preventDefault()}>
    <h2 id="account-switch-title">This device has another training log</h2>
    <p className="training-checkin-dialog__intro">Someone else used Spark here before{email ? <> you signed in as <strong>{email}</strong></> : null}. Nothing has been synced yet.</p>
    <div className="training-account-switch__actions">
      <button type="button" className="training-primary-button training-primary-button--wide" onClick={onStartFresh}>Start fresh with my account</button>
      <button type="button" className="training-ghost-button training-ghost-button--wide" onClick={onKeep}>It&rsquo;s mine: add it to my account</button>
      <button type="button" className="training-text-action" onClick={onSignOut}>Sign out</button>
    </div>
  </dialog>;
}

function AuthScreen({
  authState,
  syncState,
  onSignIn,
  onContinueOffline
}: {
  authState: TrainingAuthState;
  syncState: TrainingSyncState;
  onSignIn: (code: string) => Promise<void>;
  onContinueOffline: () => void;
}) {
  // Accounts: Google and email links through Auth.js (first sign-in creates the account); the owner's access code
  // stays available when the server has one.
  const providers: SignInProviders = ("providers" in authState && authState.providers) || { google: false, email: false, accessCode: true };
  return (
    <>
      <TrainingPwaRegistrar />
      <SignInScreen
        providers={providers}
        unconfigured={authState.status === "unconfigured"}
        message={authState.message ?? (syncState.status === "idle" ? undefined : syncState.message)}
        onGoogle={() => accountSignIn("google", { redirectTo: "/training" })}
        onEmail={async (email) => {
          const result = await accountSignIn("email", { email, redirect: false, redirectTo: "/training" });
          if (result?.error) throw new Error("The sign-in link could not be sent. Check the address and try again.");
        }}
        onAccessCode={onSignIn}
        onContinueOffline={onContinueOffline}
      />
    </>
  );
}

const BODY_FAT_RANGES = [
  { value: "Under 15%", hint: "Lean, abs visible" },
  { value: "15–20%", hint: "Some definition" },
  { value: "20–25%", hint: "Soft around the middle" },
  { value: "25–30%", hint: "Belly clearly there" },
  { value: "30%+", hint: "Most fat at the belly" },
  { value: "Not sure", hint: "The coach assumes average" }
];

/** Profile → Body: name, height, weight and a body-fat range picked from cards. */
function BodyProfileCard({ draft, saved, onChange, onSave }: { draft: UserProfile; saved: UserProfile; onChange: (profile: UserProfile) => void; onSave: () => void }) {
  const dirty = draft.name !== saved.name || draft.heightCm !== saved.heightCm || draft.weightKg !== saved.weightKg || draft.estimatedBodyFatRange !== saved.estimatedBodyFatRange;
  const known = BODY_FAT_RANGES.some((range) => range.value === draft.estimatedBodyFatRange);
  const ranges = known || !draft.estimatedBodyFatRange ? BODY_FAT_RANGES : [{ value: draft.estimatedBodyFatRange, hint: "Your earlier estimate" }, ...BODY_FAT_RANGES];
  const initial = (draft.name ?? "").trim().charAt(0).toUpperCase();
  return <section className="training-panel training-body-card" data-testid="body-profile">
    <div className="training-body-card__who">
      <span className="training-body-card__avatar" aria-hidden="true">{initial || <User size={26} />}</span>
      <label><span>Your name <small>optional</small></span><input aria-label="Name optional" value={draft.name ?? ""} placeholder="What should the coach call you?" onChange={(event) => onChange({ ...draft, name: event.target.value })} /></label>
    </div>
    <div className="training-body-card__stats">
      <label className="training-body-card__stat"><span>Height</span><div><input aria-label="Height" inputMode="numeric" value={draft.heightCm || ""} placeholder="–" onChange={(event) => onChange({ ...draft, heightCm: Number(event.target.value.replace(/[^0-9]/g, "")) || 0 })} /><small>cm</small></div></label>
      <label className="training-body-card__stat"><span>Body weight</span><div><DecimalInput aria-label="Body weight" value={draft.weightKg || undefined} placeholder="–" onValue={(weightKg) => onChange({ ...draft, weightKg: weightKg || 0 })} /><small>kg</small></div></label>
    </div>
    <p className="training-body-card__note">A new weight is also logged in Progress, so your trend line grows.</p>
    <div className="training-body-card__fat">
      <span>Body fat, roughly</span>
      <p>A best guess is fine. It tunes how the coach balances fat loss and strength.</p>
      <div role="radiogroup" aria-label="Body fat range">
        {ranges.map((range) => <button key={range.value} type="button" role="radio" aria-checked={draft.estimatedBodyFatRange === range.value} onClick={() => onChange({ ...draft, estimatedBodyFatRange: range.value })}><strong>{range.value}</strong><small>{range.hint}</small></button>)}
      </div>
    </div>
    <button type="button" className="training-primary-button training-primary-button--wide training-body-card__save" disabled={!dirty} onClick={onSave}>{dirty ? <><Save size={18} />Save profile</> : <><Check size={18} />Saved</>}</button>
  </section>;
}

/** Profile → Training: the saved setup answers at a glance, and the wizard to change them. */
function TrainingSetupSummary({ profile, onOpen }: { profile: UserProfile; onOpen: () => void }) {
  const focus = (profile.focusAreas ?? []).map((id) => FOCUS_OPTIONS.find((option) => option.id === id)?.title).filter(Boolean).join(", ");
  const rows: [string, string][] = [
    ["Focus", focus || "Not set yet"],
    ["Weight", WEIGHT_OPTIONS.find((option) => option.id === profile.bodyCompMode)?.title ?? profile.bodyCompMode],
    ["Schedule", `${profile.weeklyTrainingAvailability} days a week${profile.preferredSessionMin ? ` · ${profile.preferredSessionMin === 90 ? "90+" : profile.preferredSessionMin} min` : ""}${profile.twoSessionDays ? " · some doubles" : ""}`],
    ["Week", SPLIT_OPTIONS.find((option) => option.id === profile.preferredTrainingSplit)?.title ?? "Let the coach decide"],
    ["Where", LOCATION_OPTIONS.find((option) => option.id === (profile.trainingLocation ?? "fullGym"))?.title ?? "A full gym"],
    ["Go easy on", (profile.limitationAreas ?? []).map((id) => limitationLabels[id]).join(", ") || "Nothing"]
  ];
  return <section className="training-panel training-setup-overview" data-testid="training-setup-overview">
    <div className="training-section-heading">
      <div><span className="training-label">Training setup</span><h2>{profile.focusAreas?.length ? "How you train" : "Tell your coach how you train"}</h2><p>{profile.focusAreas?.length ? "Your answers shape every plan. Update them whenever life changes." : "A few quick questions about your goals, schedule and equipment."}</p></div>
    </div>
    <dl className="training-setup-overview__rows">{rows.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
    <button type="button" className="training-primary-button training-primary-button--wide" data-testid="open-setup-wizard" onClick={onOpen}><Sparkles size={18} />{profile.focusAreas?.length ? "Update my training setup" : "Start the setup"}</button>
  </section>;
}

function ProfileScreen({
  configureAi = false,
  initialStep,
  onStepChange,
  profile,
  providerConfig,
  devicePreferences,
  restAlertStatus,
  authState,
  syncState,
  onSave,
  onSaveSetup,
  onLogWeight,
  activeBlockId,
  onSaveProvider,
  onUpdateDevicePreferences,
  onConfigureRestAlerts,
  onTestRestAlert,
  onExport,
  onImport,
  onResetData,
  onLoadDemoData,
  onSignIn,
  onSignOut,
  onSyncNow,
  onRestoreServer,
  onContinueOffline
}: {
  profile: UserProfile;
  providerConfig: CoachProviderConfig;
  devicePreferences: TrainingDevicePreferences;
  restAlertStatus: string;
  authState: TrainingAuthState;
  syncState: TrainingSyncState;
  onSave: (profile: UserProfile) => void;
  onSaveSetup: (answers: TrainingSetupAnswers) => void;
  onLogWeight: (weightKg: number) => void;
  activeBlockId: TrainingBlockId;
  onSaveProvider: (config: CoachProviderConfig) => void;
  onUpdateDevicePreferences: (patch: Partial<TrainingDevicePreferences>) => void;
  onConfigureRestAlerts: (enabled: boolean) => void;
  onTestRestAlert: () => void;
  onExport: () => void;
  onImport: (file: File) => void;
  onResetData: () => Promise<void>;
  onLoadDemoData: () => Promise<void>;
  configureAi?: boolean;
  initialStep?: ProfileStep | null;
  onStepChange?: (step: ProfileStep) => void;
  onSignIn: (code: string) => Promise<void>;
  onSignOut: () => Promise<void>;
  onSyncNow: () => Promise<void>;
  onRestoreServer: () => Promise<void>;
  onContinueOffline: () => void;
}) {
  const [draft, setDraft] = useState(profile);
  const [providerDraft, setProviderDraft] = useState(providerConfig);
  const aiOn = providerDraft.mode !== "rulesOnly";
  const allowedModels = COACH_MODELS.filter((model) => planModelAllowed(authState, model.mode));
  const firstAllowedMode = (allowedModels[0]?.mode ?? "aiAssistCheap") as CoachProviderConfig["mode"];
  const aiDailyLimit = accountAiLimit(authState) ?? providerDraft.dailyRequestLimit ?? 3;
  const modelLabel = COACH_MODELS.find((model) => model.mode === providerDraft.mode)?.label ?? "AI";
  /** Turning the AI on or off, or picking a model, saves right away. */
  const chooseCoachMode = (mode: CoachProviderConfig["mode"]) => {
    const next: CoachProviderConfig = {
      ...providerDraft,
      mode,
      dailyRequestLimit: mode === "rulesOnly" ? 0 : providerDraft.dailyRequestLimit && providerDraft.dailyRequestLimit > 0 ? providerDraft.dailyRequestLimit : 3,
      timeoutMs: mode === "rulesOnly"
        ? 0
        : isBackgroundCoachMode(mode)
          ? Math.max(providerDraft.timeoutMs ?? 0, AI_TIMEOUT_TERRA_DEFAULT_MS)
          : providerDraft.timeoutMs && providerDraft.timeoutMs >= AI_TIMEOUT_MIN_MS ? providerDraft.timeoutMs : AI_TIMEOUT_DEFAULT_MS
    };
    setProviderDraft(next);
    onSaveProvider(next);
  };
  const [deletePhrase, setDeletePhrase] = useState("");
  const [resetBusy, setResetBusy] = useState(false);
  const [demoBusy, setDemoBusy] = useState(false);
  const [syncBusy, setSyncBusy] = useState(false);
  const [accessCode, setAccessCode] = useState("");
  const [authMessage, setAuthMessage] = useState("");
  const [step, setStepState] = useState<ProfileStep>(configureAi ? "tools" : initialStep ?? "profile");
  const setStep = (next: ProfileStep) => {
    setStepState(next);
    onStepChange?.(next);
  };
  const [setupOpen, setSetupOpen] = useState(false);

  const deleteReady = deletePhrase === "DELETE";

  return (
    <section className="training-screen">
      <div className="training-section-heading">
        <div>
          <span className="training-label">Profile</span>
          <h2>You and your app</h2>
          <p>Your body stats, how you train, and how the app behaves.</p>
        </div>
      </div>
      {authState.status === "authenticated" && authState.user?.ai ? (
        // The plan at a glance (2026-11-20); the full plan card lives in Settings.
        <button type="button" className="training-plan-pill" data-testid="profile-plan-pill" onClick={() => { setStep("tools"); window.setTimeout(() => { const panel = document.querySelector<HTMLDetailsElement>("[data-testid='your-plan']"); if (panel) { panel.open = true; panel.scrollIntoView({ behavior: "smooth", block: "start" }); } }, 60); }}>
          <span className={`training-plan-chip training-plan-chip--${authState.user.ai.tier}`}>{ACCOUNT_TIERS[authState.user.ai.tier].label}</span>
          <span>{authState.user.ai.tier === "free" ? "Everything you need to train is included" : `Thanks for supporting Spark${authState.user.ai.rewardUntil || authState.user.ai.tierUntil ? ` · until ${new Date((authState.user.ai.tierUntil ?? authState.user.ai.rewardUntil)!).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}` : ""}`}</span>
        </button>
      ) : null}

      <div className="training-progress-menu training-profile-steps" aria-label="Profile steps">
        <button type="button" className={step === "profile" ? "is-active" : ""} onClick={() => setStep("profile")}>
          Body
        </button>
        <button type="button" className={step === "training" ? "is-active" : ""} onClick={() => setStep("training")}>
          Training
        </button>
        <button type="button" className={step === "tools" ? "is-active" : ""} onClick={() => setStep("tools")}>
          Settings
        </button>
      </div>

      {step === "profile" ? (
        <div className="training-profile-step">
          <BodyProfileCard draft={draft} saved={profile} onChange={setDraft} onSave={() => { onSave(draft); if (draft.weightKg && draft.weightKg !== profile.weightKg) onLogWeight(draft.weightKg); }} />
        </div>
      ) : null}

      {step === "training" ? (
        <div className="training-profile-step">
          <TrainingSetupSummary profile={profile} onOpen={() => setSetupOpen(true)} />
          {setupOpen ? <TrainingSetupWizard profile={profile} activeBlockId={activeBlockId} onClose={() => setSetupOpen(false)} onSave={(answers) => { setSetupOpen(false); onSaveSetup(answers); }} /> : null}
        </div>
      ) : null}

      {step === "tools" ? (
        <div className="training-profile-step training-profile-step--tools">
          <h3 className="training-settings-group">Workouts</h3>
          <TrainingDisclosure
            eyebrow="Workout device"
            title="Alerts and screen"
            className="training-setting-row"
            icon={<BellRing size={18} />}
            summary={`${devicePreferences.restAlertsEnabled ? `Rest alerts on · ${devicePreferences.restAlertStyle === "both" ? "tones and voice" : devicePreferences.restAlertStyle} · ${devicePreferences.alertVolume}%` : "Rest alerts off"} · ${devicePreferences.wakeLockEnabled ? "screen stays awake" : "screen sleeps normally"}`}
          >
            <div className="training-device-settings">
              <span className="training-settings-subhead">Rest alerts</span>
              <label className="training-device-toggle training-switch-row">
                <span>Rest alerts<small>A cue when your rest is over, even with the phone locked</small></span>
                <input type="checkbox" role="switch" checked={devicePreferences.restAlertsEnabled} onChange={(event) => onConfigureRestAlerts(event.target.checked)} />
              </label>
              <label className="training-device-volume">
                <span>Alert volume <strong>{devicePreferences.alertVolume}%</strong></span>
                <input type="range" min="0" max="100" step="5" value={devicePreferences.alertVolume} onChange={(event) => onUpdateDevicePreferences({ alertVolume: Number(event.target.value) })} />
              </label>
              <div className="training-device-mode">
                <span>Alert style</span>
                <div role="group" aria-label="Alert style">
                  {(["tones", "voice", "both"] as const).map((style) => (
                    <button
                      key={style}
                      type="button"
                      className={devicePreferences.restAlertStyle === style ? "is-active" : ""}
                      aria-pressed={devicePreferences.restAlertStyle === style}
                      onClick={() => onUpdateDevicePreferences({ restAlertStyle: style })}
                    >
                      {style === "tones" ? "Tones" : style === "voice" ? "Voice" : "Both"}
                    </button>
                  ))}
                </div>
                <small>Voice may pause music on iOS. Tones usually mix with it.</small>
              </div>
              <div className="training-device-settings__footer">
                <button type="button" className="training-ghost-button" onClick={onTestRestAlert}>
                  <BellRing size={17} /> Test alerts
                </button>
                <small>{restAlertStatus}</small>
              </div>
              <span className="training-settings-subhead">Screen</span>
              <label className="training-device-toggle training-switch-row">
                <span>Keep screen awake<small>During a workout only</small></span>
                <input type="checkbox" role="switch" checked={devicePreferences.wakeLockEnabled} onChange={(event) => onUpdateDevicePreferences({ wakeLockEnabled: event.target.checked })} />
              </label>
              <label className="training-device-toggle training-switch-row">
                <span>Lock workout to portrait<small>Where the phone allows it</small></span>
                <input type="checkbox" role="switch" checked={devicePreferences.portraitLockEnabled} onChange={(event) => onUpdateDevicePreferences({ portraitLockEnabled: event.target.checked })} />
              </label>
            </div>
          </TrainingDisclosure>
          <TrainingDisclosure eyebrow="Logging" title="Effort wording" className="training-setting-row" icon={<Dumbbell size={18} />} summary="How sets describe effort: plain words or a rating">
            <EffortLanguageSetting />
          </TrainingDisclosure>

          <h3 className="training-settings-group">AI coach</h3>
          <TrainingDisclosure
            eyebrow="AI coach"
            title={aiOn ? "Your AI coach is on" : "Turn on your AI coach"}
            summary={aiOn ? `${modelLabel} · ${aiDailyLimit} AI requests a day` : "Plans built around how you feel, next-set weights, answers mid-workout"}
            className="training-provider-panel training-setting-row"
            icon={<Sparkles size={18} />}
            open={configureAi}
          >
            {/* Design feedback 2026-11-19: simpler, and turning the AI on should feel like a thing. */}
            <section className="training-ai-hero" data-state={aiOn ? "on" : "off"} data-testid="ai-coach-hero">
              <span className="training-ai-hero__glow" aria-hidden="true" />
              <div className="training-ai-hero__head">
                <i aria-hidden="true"><Sparkles size={22} /></i>
                <div>
                  <span className="training-label">{aiOn ? "AI coach · on" : "AI coach · off"}</span>
                  <h4>{aiOn ? "Coaching that thinks with you." : "Train with a coach that thinks."}</h4>
                </div>
              </div>
              {aiOn ? null : <ul className="training-ai-hero__perks">
                <li><Activity size={16} aria-hidden="true" /><span><strong>Today&apos;s plan, built for today</strong>Around your sleep, soreness, time and recent sessions.</span></li>
                <li><Dumbbell size={16} aria-hidden="true" /><span><strong>Your next set, worked out</strong>Weight, reps and rest from how the last set went.</span></li>
                <li><MessageCircle size={16} aria-hidden="true" /><span><strong>Ask anything mid-workout</strong>Swaps, technique, whether to push or back off.</span></li>
              </ul>}
              {aiOn ? (
                <div className="training-ai-hero__on">
                  <span className="training-ai-hero__live"><span aria-hidden="true" /><span>Running on <strong>{modelLabel}</strong></span></span>
                  <button type="button" className="training-ai-hero__off" data-testid="ai-turn-off" onClick={() => chooseCoachMode("rulesOnly")}>Turn off</button>
                </div>
              ) : (
                <button type="button" className="training-primary-button training-primary-button--wide training-ai-hero__cta" data-testid="ai-turn-on" onClick={() => chooseCoachMode(firstAllowedMode)}>
                  <Sparkles size={18} aria-hidden="true" />Turn on AI coach
                </button>
              )}
              {accountAiLimit(authState) === null ? (
                <p className="training-ai-hero__plan">Safety limits stay in charge: pain, fatigue and low readiness always win over the AI.</p>
              ) : (
                <p className="training-ai-hero__plan" data-testid="ai-limit-locked">{ACCOUNT_TIERS[authState.status === "authenticated" ? authState.user?.ai?.tier ?? "free" : "free"].label} plan: {accountAiLimit(authState)} a day. See Your plan for more.</p>
              )}
            </section>

            {aiOn ? (
              <div className="training-ai-models" role="radiogroup" aria-label="AI model">
                {allowedModels.map((model) => (
                  <button key={model.id} type="button" role="radio" aria-checked={providerDraft.mode === model.mode} data-testid={`ai-model-${model.mode}`} onClick={() => chooseCoachMode(model.mode)}>
                    <span><strong>{model.label}</strong><small>{model.description}</small></span>
                    <em>{model.mode === "aiAssistCheap" ? "Fast" : model.mode === "aiAssistSol" ? "Balanced" : "Deepest"}</em>
                  </button>
                ))}
              </div>
            ) : null}

            <details className="training-inner-disclosure training-ai-advanced">
              <summary><span>Advanced</span><small>Time limit and fallback</small></summary>
              <div className="training-form-grid">
                {accountAiLimit(authState) === null ? (
                  <label>
                    Daily AI request limit
                    <input inputMode="numeric" value={providerDraft.dailyRequestLimit ?? 3} onChange={(event) => setProviderDraft({ ...providerDraft, dailyRequestLimit: Number(event.target.value) || 3 })} />
                  </label>
                ) : null}
                <label>
                  AI time limit (seconds)
                  <input type="number" inputMode="numeric" min={AI_TIMEOUT_MIN_MS / 1000} max={AI_TIMEOUT_MAX_MS / 1000} step={5} value={(providerDraft.timeoutMs ?? AI_TIMEOUT_DEFAULT_MS) / 1000} onChange={(event) => setProviderDraft({ ...providerDraft, timeoutMs: Number(event.target.value) * 1000 || AI_TIMEOUT_DEFAULT_MS })} />
                </label>
                <p className="training-ai-advanced__note">If the AI is slow or unavailable, Spark falls back to Luna or its built-in coaching, so you always get a plan.</p>
              </div>
              <div className="training-card-actions training-card-actions--wide">
                <button type="button" onClick={() => onSaveProvider(providerDraft)}>
                  <Save size={17} />
                  Save limits
                </button>
              </div>
            </details>
          </TrainingDisclosure>

          <h3 className="training-settings-group">Account &amp; data</h3>
          <TrainingDisclosure
            eyebrow="Account"
            title="Sign-in and sync"
            className="training-sync-panel training-setting-row"
            icon={<Cloud size={18} />}
            summary={`${authState.status === "authenticated" ? authState.user?.email ? `Signed in as ${authState.user.email}` : "Signed in" : "Local-only"} · ${syncState.message}`}
          >
            {authState.status === "authenticated" ? (
              <div className="training-card-actions training-card-actions--wide">
                <button
                  type="button"
                  onClick={async () => {
                    setSyncBusy(true);
                    try {
                      await onSyncNow();
                    } finally {
                      setSyncBusy(false);
                    }
                  }}
                  disabled={syncBusy}
                >
                  <Cloud size={17} />
                  {syncBusy ? "Syncing..." : "Sync now"}
                </button>
                <button type="button" onClick={() => void onRestoreServer()}><Download size={17} />Use server copy</button>
                <button type="button" className="training-ghost-button" onClick={onSignOut}>
                  <LogOut size={17} />
                  Sign out
                </button>
              </div>
            ) : (
              <div className="training-form-grid">
                <a className="training-primary-button training-primary-button--wide training-account-signin" href="/training/sign-in">Sign in or create an account</a>
                <p className="training-account-signin__hint">Google or an emailed link. Your training syncs between devices and the AI coach is unlocked.</p>
                {"providers" in authState && authState.providers?.accessCode === false ? null : <label>
                  Training access code
                  <input type="password" value={accessCode} onChange={(event) => setAccessCode(event.target.value)} placeholder="Enter private code" />
                </label>}
                <div className="training-card-actions training-card-actions--wide">
                  <button
                    type="button"
                    onClick={async () => {
                      setSyncBusy(true);
                      setAuthMessage("Checking access...");
                      try {
                        await onSignIn(accessCode);
                        setAccessCode("");
                        setAuthMessage("Signed in. Server sync enabled.");
                      } catch (error) {
                        setAuthMessage(error instanceof Error ? error.message : "Sign-in failed.");
                      } finally {
                        setSyncBusy(false);
                      }
                    }}
                    disabled={syncBusy || !accessCode.trim() || authState.status === "unconfigured"}
                  >
                    <KeyRound size={17} />
                    {syncBusy ? "Signing in..." : "Sign in"}
                  </button>
                  <button type="button" className="training-ghost-button" onClick={onContinueOffline}>
                    <WifiOff size={17} />
                    Stay offline
                  </button>
                </div>
                {authState.status === "unconfigured" ? <p>Add `TRAINING_ACCESS_CODE` and `TRAINING_AUTH_SECRET` on the server to enable sync and AI access.</p> : null}
                {authMessage ? <p>{authMessage}</p> : null}
              </div>
            )}
          </TrainingDisclosure>

          <InstallSparkSettingRow />
          {authState.status === "authenticated" ? <AccountAccessPanel interest={authState.user?.interest ?? null} /> : null}

          <TrainingDisclosure
            eyebrow="Your data"
            title="Delete my training data"
            summary={authState.status === "authenticated" ? "Removes it from this device and your account" : "Removes it from this browser"}
            className="training-data-panel training-setting-row"
            icon={<Trash2 size={18} />}
          >
            <p className="training-muted-copy">Workouts, check-ins, Momentum and settings are deleted{authState.status === "authenticated" ? " here and from your account" : " from this browser"}. This can&apos;t be undone.</p>
            {/* Backups, imports and demo data are owner tools in the admin console (2026-11-19); developers keep them here. */}
            {isTrainingDevMode ? (
              <details className="training-inner-disclosure training-dev-data-tools" data-testid="dev-data-tools">
                <summary><span>Developer tools</span><small>Only in development</small></summary>
                <div className="training-card-actions training-card-actions--wide">
                  <button type="button" onClick={onExport}>
                    <Download size={17} />
                    Export JSON
                  </button>
                  <label className="training-file-button">
                    <Upload size={17} />
                    Import JSON
                    <input type="file" accept="application/json" onChange={(event) => event.target.files?.[0] && onImport(event.target.files[0])} />
                  </label>
                  <button
                    type="button"
                    data-testid="load-demo-data"
                    onClick={async () => {
                      setDemoBusy(true);
                      await onLoadDemoData();
                      setDemoBusy(false);
                    }}
                    disabled={demoBusy}
                  >
                    <Copy size={17} />
                    {demoBusy ? "Loading demo..." : "Load demo data"}
                  </button>
                </div>
              </details>
            ) : null}
            <div className="training-reset-box">
              <label>
                Type DELETE to clear this browser
                <input data-testid="delete-training-data-phrase" value={deletePhrase} onChange={(event) => setDeletePhrase(event.target.value)} autoCapitalize="characters" />
              </label>
              <button
                type="button"
                data-testid="delete-training-data"
                className="training-danger-button"
                disabled={!deleteReady || resetBusy}
                onClick={async () => {
                  setResetBusy(true);
                  await onResetData();
                  setResetBusy(false);
                }}
              >
                <Trash2 size={17} />
                {resetBusy ? "Deleting..." : "Delete my data"}
              </button>
            </div>
          </TrainingDisclosure>

          <h3 className="training-settings-group">About</h3>
          <TrainingDisclosure
            eyebrow="Safety"
            title="Medical caution"
            summary="Stop if symptoms or pain change movement"
            className="training-disclaimer training-disclaimer--details training-setting-row"
            icon={<CircleHelp size={18} />}
          >
            <p>
              Not medical advice. Stop exercise, sauna, or cold exposure if you feel dizzy, chest pain, severe pain, or unusual symptoms. Avoid aggressive heat/cold exposure when ill, dehydrated, intoxicated, or faint.
            </p>
          </TrainingDisclosure>
        </div>
      ) : null}
    </section>
  );
}

function QuickLogPanel({
  onSaveCardio,
  onSaveRecovery,
  onSaveMetric
}: {
  onSaveCardio: (session: CardioSession) => void;
  onSaveRecovery: (session: RecoverySession) => void;
  onSaveMetric: (metric: BodyMetric) => void;
}) {
  const [metricWeight, setMetricWeight] = useState(0);
  const [metricWaist, setMetricWaist] = useState(0);

  return (
    <details className="training-panel training-quick-log training-disclosure-panel">
      <summary>
        <div>
          <span className="training-label">Quick logs</span>
          <h2>Cardio, sauna and cold, body metrics</h2>
          <p>Fast manual entries when you need them.</p>
        </div>
      </summary>
      <div className="training-disclosure-panel__body training-quick-log__grid">
        <article>
          <h3>Cardio</h3>
          <CardioLogForm onSave={onSaveCardio} />
        </article>

        <article>
          <h3>Sauna and cold</h3>
          <SaunaColdLogForm onSave={onSaveRecovery} />
        </article>

        <article>
          <h3>Body metric</h3>
          <label className="training-quick-log__field">
            <span className="training-quick-log__field-label">
              Body weight
              <small>kg</small>
            </span>
            <DecimalInput value={metricWeight || undefined} onValue={(weight) => setMetricWeight(weight || 0)} aria-label="Body weight in kilograms" placeholder="e.g. 112" />
          </label>
          <label className="training-quick-log__field">
            <span className="training-quick-log__field-label">
              Waist
              <small>cm</small>
            </span>
            <DecimalInput value={metricWaist || undefined} onValue={(waist) => setMetricWaist(waist || 0)} aria-label="Waist in centimeters" placeholder="e.g. 101" />
          </label>
          <button
            type="button"
            onClick={() =>
              onSaveMetric({
                id: newId("metric"),
                date: new Date().toISOString(),
                weightKg: metricWeight || undefined,
                waistCm: metricWaist || undefined,
                recoveryRating: 4
              })
            }
          >
            <Save size={17} />
            Save metric
          </button>
        </article>
      </div>
    </details>
  );
}

const SAUNA_MINUTES = [10, 15, 20, 30] as const;
const COLD_SECONDS = [30, 60, 120, 180] as const;
const coldLabel = (seconds: number) => (seconds < 60 ? `${seconds} s` : `${seconds / 60} min`);

/**
 * Sauna and cold (design feedback 2026-11-19: the one-tap "80C / 30 min" preset was unclear). Pick what you did and
 * for how long; the button says exactly what gets logged.
 */
function SaunaColdLogForm({ onSave }: { onSave: (session: RecoverySession) => void }) {
  const [sauna, setSauna] = useState(true);
  const [saunaMin, setSaunaMin] = useState<number>(15);
  const [cold, setCold] = useState(false);
  const [coldSec, setColdSec] = useState<number>(60);
  const summary = [sauna ? `${saunaMin} min sauna` : "", cold ? `${coldLabel(coldSec)} cold` : ""].filter(Boolean).join(" + ");
  return (
    <div className="training-sauna-cold" data-testid="sauna-cold-form">
      <div className="training-sauna-cold__row">
        <button type="button" role="switch" aria-checked={sauna} className="training-sauna-cold__toggle" onClick={() => setSauna(!sauna)}><Flame size={16} aria-hidden="true" />Sauna</button>
        {sauna ? <div className="training-sauna-cold__chips" role="radiogroup" aria-label="Sauna minutes">{SAUNA_MINUTES.map((minutes) => <button key={minutes} type="button" role="radio" aria-checked={saunaMin === minutes} onClick={() => setSaunaMin(minutes)}>{minutes} min</button>)}</div> : null}
      </div>
      <div className="training-sauna-cold__row">
        <button type="button" role="switch" aria-checked={cold} className="training-sauna-cold__toggle" onClick={() => setCold(!cold)}><Snowflake size={16} aria-hidden="true" />Cold shower or plunge</button>
        {cold ? <div className="training-sauna-cold__chips" role="radiogroup" aria-label="Cold time">{COLD_SECONDS.map((seconds) => <button key={seconds} type="button" role="radio" aria-checked={coldSec === seconds} onClick={() => setColdSec(seconds)}>{coldLabel(seconds)}</button>)}</div> : null}
      </div>
      <button
        type="button"
        disabled={!sauna && !cold}
        onClick={() => onSave({
          id: newId("recovery"),
          date: new Date().toISOString(),
          ...(sauna ? { sauna: { temperatureC: 80, durationMin: saunaMin, rounds: 1 } } : {}),
          ...(cold ? { cold: { durationSeconds: coldSec, timing: sauna ? "after sauna" as const : "standalone" as const } } : {}),
          subjectiveFeeling: "good",
          hydrationReminderDone: true,
          dizzinessOrHeadache: false,
          sleepImpact: "same"
        })}
      >
        <Save size={17} />
        {summary ? `Log ${summary}` : "Pick sauna or cold"}
      </button>
    </div>
  );
}

function TrainingDisclosure({
  eyebrow,
  title,
  summary,
  className = "",
  open,
  icon,
  children
}: {
  eyebrow: string;
  title: string;
  summary: string;
  className?: string;
  open?: boolean;
  /** Settings rows show a small icon tile before the text. */
  icon?: ReactNode;
  children: ReactNode;
}) {
  return (
    <details open={open || undefined} className={`training-panel training-disclosure-panel ${className}`.trim()}>
      <summary>
        {icon ? <i className="training-setting-icon" aria-hidden="true">{icon}</i> : null}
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

function createDraftWorkout(blockId: TrainingBlockId, now = new Date()): WorkoutSession {
  const workout: WorkoutSession = {
    id: newId("workout"),
    date: now.toISOString(),
    title: "Upper strength",
    sessionType: "upper strength",
    blockId,
    completed: false,
    exercises: getDefaultWorkoutEntries(blockId)
  };
  const estimatedDurationMin = estimateWorkoutDuration(workout, exercises);
  return { ...workout, durationMin: estimatedDurationMin, estimatedDurationMin };
}

function enrichWorkoutForToday(workout: WorkoutSession, data: TrainingBackup, option?: AdaptivePlanOption, parentPlanId?: string, now = new Date()): WorkoutSession {
  const readiness = getTodaysReadiness(data.readiness, now, data.profile.preferredSessionMin);
  return {
    ...workout,
    date: now.toISOString(),
    sessionSlot: readiness.sessionSlot ?? inferSessionSlot(now),
    sessionIntent: sessionIntentForOption(option),
    sameDaySequence: countSameDaySessions(data, now) + 1,
    parentPlanId,
    plannedSessionId: option?.id
  };
}

function createPersonalizedDraftFromData(data: TrainingBackup, blockId: TrainingBlockId, option?: AdaptivePlanOption, now = new Date()): WorkoutSession {
  const { input, selectedOption, decisionId } = personalizedDraftInput(data, blockId, option, now);
  return enrichWorkoutForToday(buildPersonalizedWorkoutDraft(input), data, selectedOption, decisionId, now);
}

/** Everything the coach plans from today (readiness, recent training, context), shared by its plan and the builder. */
function personalizedDraftInput(data: TrainingBackup, blockId: TrainingBlockId, option?: AdaptivePlanOption, now = new Date()) {
  const muscleScores = scoreMuscleStimulus(data.workouts, exercises, now, blockId);
  const readiness = getTodaysReadiness(data.readiness, now, data.profile.preferredSessionMin);
  const recentMuscleRecovery = buildRecentMuscleRecovery(data.workouts, readiness, exercises, now);
  const trainingContext = buildTrainingContext({
    profile: data.profile,
    activeBlockId: blockId,
    workouts: data.workouts,
    cardio: collectCardioSessions(data.cardio, data.workouts, exercises),
    recovery: data.recovery,
    metrics: data.metrics,
    readiness,
    muscleScores,
    now
  });
  const plan = buildWeeklyPlan(data.profile, blockId, now, trainingContext);
  const decision = buildAdaptiveCoachDecision({
    profile: data.profile,
    activeBlockId: blockId,
    plan,
    workouts: data.workouts,
    cardio: collectCardioSessions(data.cardio, data.workouts, exercises),
    recovery: data.recovery,
    metrics: data.metrics,
    readiness,
    muscleScores,
    recentMuscleRecovery,
    trainingContext,
    now
  });
  const selectedOption = option ?? decision.options.find((item) => item.id === decision.recommendedOptionId) ?? decision.options[0];

  const input: Parameters<typeof buildPersonalizedWorkoutDraft>[0] = {
    profile: data.profile,
    blockId,
    option: selectedOption,
    readiness,
    readinessScore: decision.readiness,
    workouts: data.workouts,
    cardio: collectCardioSessions(data.cardio, data.workouts, exercises),
    recovery: data.recovery,
    metrics: data.metrics,
    muscleScores,
    recentMuscleRecovery,
    trainingContext,
    now
  };
  return { input, selectedOption, decisionId: decision.id };
}

function buildCoachExerciseCatalog(activeExercises: Exercise[], profile?: UserProfile): CoachExerciseCatalogItem[] {
  return activeExercises.filter((exercise) => !exercise.legacyOnly && profile?.exercisePreferences?.[exercise.id] !== "avoid").map((exercise) => ({
    id: exercise.id,
    name: exercise.name,
    category: exercise.category,
    movementPattern: exercise.movementPattern,
    primaryMuscles: exercise.primaryMuscles,
    secondaryMuscles: exercise.secondaryMuscles,
    equipment: exercise.equipment,
    riskLevel: exercise.riskLevel,
    mainLift: exercise.mainLift,
    goals: exercise.goals,
    suggestedRepRange: exercise.suggestedRepRange,
    suggestedRestSeconds: exercise.suggestedRestSeconds,
    suitableForDropsets: exercise.suitableForDropsets,
    suitableForSupersets: exercise.suitableForSupersets,
    cardioType: inferCardioType(exercise),
    doseUnit: exercise.doseUnit,
    gentleWhenIll: exercise.gentleWhenIll
  }));
}

function getPreferredEquipmentContext(data: TrainingBackup) {
  const recentEquipment = new Set<string>();
  for (const workout of data.workouts.slice(0, 12)) {
    for (const entry of workout.exercises) {
      const exercise = exerciseById.get(entry.exerciseId);
      exercise?.equipment.forEach((item) => recentEquipment.add(item));
    }
  }

  if (recentEquipment.size === 0) {
    ["barbell", "dumbbells", "cable", "machine", "bodyweight"].forEach((item) => recentEquipment.add(item));
  }

  return Array.from(recentEquipment).slice(0, 16);
}

function buildLibraryExerciseAiRequest(data: TrainingBackup, prompt: string): LibraryExerciseAiRequest {
  return {
    prompt,
    userContext: {
      goals: data.profile.primaryGoals,
      bodyCompMode: data.profile.bodyCompMode,
      injuryNotes: data.profile.injuryNotes || undefined,
      preferredEquipment: getPreferredEquipmentContext(data),
      guidanceStyle: ["short practical cues", "strength and health first", "avoid bodybuilding-first programming", "mobile gym usability"]
    },
    existingExerciseIds: exercises.map((exercise) => exercise.id),
    existingExerciseNames: exercises.map((exercise) => exercise.name),
    availableExerciseCatalog: buildCoachExerciseCatalog(exercises, data.profile)
  };
}

/** Pre-break levels the coach should build back to (2026-11-25): from the whole log, not only the last 14 workouts. */
function toCoachLoadAnchor(anchor: LoadAnchor | undefined): CoachLoadAnchor | undefined {
  if (!anchor) return undefined;
  return { exerciseId: anchor.exerciseId, weightKg: anchor.weightKg, reps: anchor.reps, ...(typeof anchor.rir === "number" ? { rir: anchor.rir } : {}), date: anchor.date, breakDays: anchor.breakDays, sessionsSinceReturn: anchor.sessionsSinceReturn, todayShare: anchor.multiplier };
}

function buildCoachLoadAnchors(data: TrainingBackup, deterministicDraft: WorkoutSession, now: Date): CoachLoadAnchor[] {
  const ids = new Set(deterministicDraft.exercises.map((entry) => entry.exerciseId));
  for (const workout of data.workouts.slice(0, 40)) for (const entry of workout.exercises) ids.add(entry.exerciseId);
  const anchors: CoachLoadAnchor[] = [];
  for (const id of ids) {
    const exercise = exerciseById.get(id);
    const planned = deterministicDraft.exercises.find((entry) => entry.exerciseId === id);
    const anchor = toCoachLoadAnchor(getLoadAnchor(data.workouts, id, planned && exercise ? gripHistoryFilter(exercise, entryGrip(planned, exercise)) : undefined, now));
    if (anchor) anchors.push(anchor);
    if (anchors.length >= 30) break;
  }
  return anchors;
}

function buildCoachDraftRequest(data: TrainingBackup, readiness: ReadinessCheckIn, localDecision: CoachDraftRequest["localDecision"], deterministicDraft: WorkoutSession, now = new Date(), userRequest?: string): CoachDraftRequest {
  const todayKey = localDateKey(now);
  const sameDaySessions = data.workouts.filter((workout) => workout.completed && !workout.continuesWorkoutId && localDateKey(new Date(workout.date)) === todayKey);
  const block = getBlock(deterministicDraft.blockId);
  const recentWorkouts = data.workouts.slice(0, 14);
  const recentCardio = collectCardioSessions(data.cardio, data.workouts, exercises).slice(0, 14);
  const recentRecovery = data.recovery.slice(0, 10);
  const scoredMuscles = scoreMuscleStimulus(data.workouts, exercises, now, deterministicDraft.blockId);
  const hardSetsByMuscle = Object.fromEntries(scoredMuscles.map((score) => [score.muscle, score.hardSets]));
  const qualitySetsByMuscle = Object.fromEntries(scoredMuscles.map((score) => [score.muscle, score.qualitySets ?? score.hardSets]));
  const targetRangeByMuscle = Object.fromEntries(scoredMuscles.map((score) => [score.muscle, [score.targetMin ?? 3, score.targetMax ?? 12]]));
  const recentMuscleRecovery = buildRecentMuscleRecovery(data.workouts, readiness, exercises, now);
  const trainingContext = buildTrainingContext({
    profile: data.profile,
    activeBlockId: deterministicDraft.blockId,
    workouts: data.workouts,
    cardio: collectCardioSessions(data.cardio, data.workouts, exercises),
    recovery: data.recovery,
    metrics: data.metrics,
    readiness,
    muscleScores: scoredMuscles,
    now
  });
  const hardSetsByMovement = recentWorkouts.reduce<Record<string, number>>((totals, workout) => {
    for (const entry of workout.exercises) {
      const exercise = exerciseById.get(entry.exerciseId);
      if (!exercise) {
        continue;
      }

      totals[exercise.movementPattern] = (totals[exercise.movementPattern] ?? 0) + entry.sets.filter((set) => set.type !== "warmup" && set.type !== "prehab" && set.reps > 0).length;
    }
    return totals;
  }, {});
  const currentScore = localDecision.readiness.value;

  return {
    staticUserContext: {
      personalApp: true,
      sex: "male",
      ageBand: "early 30s",
      heightCm: data.profile.heightCm || 198,
      weightKg: data.profile.weightKg || 112,
      bodyFatEstimate: data.profile.estimatedBodyFatRange || "20-30%",
      goals: data.profile.primaryGoals,
      preferences: ["lifting", "running", "crosstrainer", "sauna", "short cold showers", "clear low-friction guidance"],
      guidanceStyle: ["personal PT tone", "short", "practical", "motivating without guilt"]
    },
    profile: data.profile,
    coachingNotes: data.coachNotes.slice(0, 5).map((note) => ({ date: note.date, body: note.body })),
    trainingPhilosophy: [
      "Preserve strength and muscle during the cut.",
      "Avoid excessive fatigue.",
      "Most cardio should be easy or moderate.",
      "Pain means adjust or stop, not push through.",
      "Use logged set difficulty, rep quality, capacity, and preferred focus to personalize the next session; never turn an easy rating into an unsafe load jump.",
      "Vary suitable accessory exercises and session structure around the user's goals and recent exposure, while preserving useful main-lift practice. New exercises start by target reserve, without invented loads."
    ],
    currentCycle: {
      id: block.id,
      name: block.name,
      summary: block.summary,
      guidance: block.guidance,
      sequence: ["Strength Cut/Recomp", "Strength Intensification", "Explosive/Athletic + Work Capacity", "Deload/Recovery"]
    },
    readiness,
    todayState: {
      date: now.toISOString(),
      sessionSlot: readiness.sessionSlot ?? inferSessionSlot(now),
      timeAvailableMin: readiness.timeAvailableMin,
      readinessScore: currentScore,
      pain: readiness.pain,
      note: readiness.note,
      completedSessionsToday: sameDaySessions.length,
      activeSession: deterministicDraft.completed
        ? undefined
        : {
          id: deterministicDraft.id,
          sessionType: deterministicDraft.sessionType,
          sameDaySequence: deterministicDraft.sameDaySequence
        }
    },
    sameDaySessions,
    recentSummary: {
      workouts14Days: recentWorkouts.length,
      completedToday: sameDaySessions.length,
      cardio14Days: recentCardio.length,
      recovery10Days: recentRecovery.length,
      hardSetsByMuscle,
      qualitySetsByMuscle,
      targetRangeByMuscle,
      hardSetsByMovement,
      underTargetMuscles: localDecision.heatmapTargets,
      protectedMuscles: Array.from(new Set([...localDecision.fatigueMuscles, ...recentMuscleRecovery.protectedMuscles])),
      recentMuscleRecovery,
      muscleSoreness: readiness.muscleSoreness,
      hardCardioCount: recentCardio.filter((session) => session.intensity === "hard" || session.intervals || session.rpe >= 8).length,
      trainingContext
    },
    recentWorkouts,
    loadAnchors: buildCoachLoadAnchors(data, deterministicDraft, now),
    trainingLedger: buildTrainingLedger(data.workouts, data.readiness, readSuggestionVotes(), now),
    recentCardio,
    recentRecovery,
    recentMetrics: data.metrics.slice(-8),
    availableExerciseCatalog: buildCoachExerciseCatalog(exercises, data.profile),
    localDecision,
    deterministicDraft,
    userRequest:
      userRequest ??
      (sameDaySessions.length > 0
        ? "I want a useful second session today. Avoid repeating exercises and muscles already hit; offer low-interference strength, carries/core/arms, or conditioning if recovery-only would be too easy."
        : "Generate today's plan.")
  };
}

/**
 * The AI leaves the load empty for exercises with no history; a first-timer then got no weight at all (Grok round 1).
 * Fill those with the same conservative estimate the prebuilt plan uses, marked as an estimate.
 */
function withStartingLoadEstimates(workout: WorkoutSession, data: TrainingBackup): WorkoutSession {
  const logged = new Set(data.workouts.filter((item) => item.completed).flatMap((item) => item.exercises.filter((entry) => entry.sets.some((set) => set.completedAt && set.type !== "warmup")).map((entry) => entry.exerciseId)));
  return {
    ...workout,
    exercises: workout.exercises.map((entry) => {
      if (typeof entry.recommendedWeightKg === "number" || typeof entry.recommendedAssistanceKg === "number" || logged.has(entry.exerciseId)) return entry;
      const exercise = exerciseById.get(entry.exerciseId);
      if (!exercise || entry.loadMode === "perHand" || entry.loadMode === "assistance") return entry;
      const estimate = estimateStartingLoad(exercise, data.profile, { reps: Math.round((entry.targetRepRange[0] + entry.targetRepRange[1]) / 2), rir: entry.targetRir ?? 2, zone: entry.intensityZone });
      return estimate ? { ...entry, recommendedWeightKg: estimate.weightKg, weightReason: estimate.reason, loadSource: "estimate" as const } : entry;
    })
  };
}

function createAcceptedAiWorkout(workout: WorkoutSession, blockId: TrainingBlockId, data: TrainingBackup, option?: AdaptivePlanOption, parentPlanId?: string, now = new Date()): WorkoutSession {
  const accepted = {
    ...workout,
    id: newId("workout"),
    date: now.toISOString(),
    blockId,
    completed: false,
    exercises: workout.exercises.map((entry) => ({
      ...entry,
      id: newId("entry"),
      sets: entry.sets.map((set) => ({ ...set, id: newId("set") }))
    }))
  };

  const enriched = withStartingLoadEstimates(enrichWorkoutForToday(accepted, data, option, parentPlanId, now), data);
  const estimatedDurationMin = estimateWorkoutDuration(enriched, exercises);
  return {
    ...enriched,
    durationMin: estimatedDurationMin,
    estimatedDurationMin,
    timeBudgetMin: workout.timeBudgetMin ?? getTodaysReadiness(data.readiness, now, data.profile.preferredSessionMin).timeAvailableMin,
    timeFitReason: workout.timeFitReason
  };
}

function createAcceptedWorkoutAiEdits(workout: WorkoutSession, currentWorkout: WorkoutSession, blockId: TrainingBlockId, data: TrainingBackup, now = new Date()): WorkoutSession {
  const accepted = createAcceptedAiWorkout(workout, blockId, data, undefined, currentWorkout.parentPlanId, now);

  return {
    ...accepted,
    date: currentWorkout.date,
    sessionSlot: currentWorkout.sessionSlot,
    sessionIntent: currentWorkout.sessionIntent,
    sameDaySequence: currentWorkout.sameDaySequence,
    plannedSessionId: currentWorkout.plannedSessionId,
    parentPlanId: currentWorkout.parentPlanId,
    completed: false,
    exercises: accepted.exercises.map((entry) => ({ ...entry, sets: [] }))
  };
}

function dailyAiRequestStorageKey(now = new Date()) {
  return `training-ai-requests-${localDateKey(now)}`;
}

function readDailyAiRequestCount(now = new Date()) {
  if (typeof window === "undefined") {
    return 0;
  }

  return Number(window.localStorage.getItem(dailyAiRequestStorageKey(now)) ?? 0) || 0;
}

function incrementDailyAiRequestCount(now = new Date()) {
  if (typeof window === "undefined") {
    return;
  }

  window.localStorage.setItem(dailyAiRequestStorageKey(now), String(readDailyAiRequestCount(now) + 1));
}

function normalizeCoachProviderConfig(config: CoachProviderConfig): CoachProviderConfig {
  const mode = config.mode === "providerInterface" ? "rulesOnly" : config.mode;
  const providerName = getCoachProviderName(mode);
  const model = getStoredCoachModel(mode);
  const requestedDailyLimit = config.dailyRequestLimit && config.dailyRequestLimit > 0 ? config.dailyRequestLimit : 3;
  const requestedTimeoutMs = config.timeoutMs && config.timeoutMs >= AI_TIMEOUT_MIN_MS ? config.timeoutMs : AI_TIMEOUT_DEFAULT_MS;

  return {
    ...config,
    id: "coach-provider",
    mode,
    enabled: mode !== "rulesOnly",
    providerName,
    model,
    dailyRequestLimit: mode === "rulesOnly" ? 0 : Math.max(1, Math.min(20, requestedDailyLimit)),
    timeoutMs: mode === "rulesOnly" ? 0 : Math.max(AI_TIMEOUT_MIN_MS, Math.min(AI_TIMEOUT_MAX_MS, requestedTimeoutMs)),
    updatedAt: new Date().toISOString()
  };
}

function buildNextSetCoachRequest(
  data: TrainingBackup,
  readiness: ReadinessCheckIn,
  exercise: Exercise,
  entry: ExerciseEntry,
  deterministic: NextSetCoachResponse
): NextSetCoachRequest {
  return {
    exercise: {
      id: exercise.id,
      name: exercise.name,
      movementPattern: exercise.movementPattern,
      mainLift: exercise.mainLift,
      riskLevel: exercise.riskLevel,
      goals: exercise.goals
    },
    trainingFocus: entry.trainingFocus,
    intensityZone: entry.intensityZone,
    loadMode: entry.loadMode,
    targetRepRange: entry.targetRepRange,
    plannedSets: entry.plannedSets,
    currentSets: entry.sets.filter(setIsLogged),
    // Only sets done with the same grip (2026-11-24); exercises without grips use all their history.
    previousSets: (() => {
      return getExerciseHistorySamples(data.workouts, entry.exerciseId, 12, gripHistoryFilter(exercise, entryGrip(entry, exercise)));
    })(),
    // The coach reads what the grip is ("MAG · Mid"); history above follows the same width + hands.
    ...(entryGrip(entry, exercise) ? { grip: describeGrip(exercise, entryGrip(entry, exercise)!) } : {}),
    ...(() => {
      const loadAnchor = toCoachLoadAnchor(getLoadAnchor(data.workouts, entry.exerciseId, gripHistoryFilter(exercise, entryGrip(entry, exercise))));
      return loadAnchor ? { loadAnchor } : {};
    })(),
    ...(() => {
      const history = ledgerRowFor(data.workouts, entry.exerciseId, entryGrip(entry, exercise));
      return history ? { history } : {};
    })(),
    readiness: {
      sleepQuality: readiness.sleepQuality,
      soreness: readiness.soreness,
      motivation: readiness.motivation,
      stress: readiness.stress,
      pain: readiness.pain,
      energy: readiness.energy,
      timeAvailableMin: readiness.timeAvailableMin,
      muscleSoreness: readiness.muscleSoreness,
      painAreas: readiness.painAreas,
      illnessLevel: readiness.illnessLevel,
      illnessSymptomsSevere: readiness.illnessSymptomsSevere
    },
    deterministic
  };
}

function createSet(entry: ExerciseEntry, exercise: Exercise, type: SetType, workout?: WorkoutSession): SetEntry {
  const target = buildSetTargetSnapshot(entry, type);
  const rest = getEntryRestRecommendation(entry, exercise, type);
  return {
    id: newId("set"),
    type,
    ...target,
    reps: target.reps ?? entry.targetRepRange[1],
    rir: target.rir ?? (type === "warmup" || type === "prehab" ? 4 : entry.targetRir ?? 2),
    rpe: type === "warmup" || type === "prehab" ? 6 : entry.targetRpe ?? 8,
    restSeconds: rest.seconds,
    restReason: entry.restReason ?? rest.reason,
    pain: false,
    prescription: buildSetPrescriptionSnapshot(entry, workout),
    // A drop set: the top set at working load, then straight into the drop at about half.
    ...(type === "dropset" && exercise.category !== "cardio" ? { drop: { weightKg: dropSetLoad(target.weightKg), suggestedWeightKg: dropSetLoad(target.weightKg), reps: Math.max(entry.targetRepRange[0], Math.round(entry.targetRepRange[1] * 0.75)) } } : {}),
    ...(exercise.category === "cardio" ? { cardioType: inferCardioType(exercise), reps: 0, durationMin: undefined, distanceMeters: undefined, watts: undefined, intensity: entry.cardioTarget?.intensity ?? "easy", effort: entry.targetRpe ?? 4 } : {})
  };
}

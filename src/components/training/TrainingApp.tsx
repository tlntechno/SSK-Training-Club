"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Brain,
  CheckCircle2,
  Clock3,
  Cloud,
  Copy,
  Download,
  Dumbbell,
  Eye,
  EyeOff,
  Flame,
  HeartPulse,
  KeyRound,
  Library,
  LogOut,
  MessageCircle,
  Plus,
  PlayCircle,
  RotateCcw,
  Save,
  Send,
  Settings2,
  Shuffle,
  SkipForward,
  TimerReset,
  Trash2,
  Upload,
  UserRound,
  WifiOff,
  Zap
} from "lucide-react";
import { CardioBars, MiniBarChart, TrendCards } from "./TrainingCharts";
import { TrainingCoachDashboard } from "./TrainingCoachDashboard";
import { TrainingHeatmap } from "./TrainingHeatmap";
import { TrainingPwaRegistrar } from "./TrainingPwaRegistrar";
import { buildAdaptiveCoachDecision, getTodaysCoachNote, getTodaysReadiness, normalizeTrainingBackup } from "@/features/training/adaptiveCoach";
import { buildDeterministicNextSetSuggestion, buildPersonalizedWorkoutDraft, buildWeeklyPlan, createManualExerciseEntry, generateWarmupSets, getDefaultWorkoutEntries, recommendProgression, recommendTrainingBlock, suggestRestSeconds } from "@/features/training/planner";
import { exerciseById, exercises, getBlock, mergeCustomExercises } from "@/features/training/seed";
import { buildRecentMuscleRecovery, scoreMuscleStimulus, summarizeRecovery, summarizeWeeklyCardio } from "@/features/training/scoring";
import { suggestSubstitutions } from "@/features/training/substitutions";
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
  saveProfile,
  saveReadinessCheckIn,
  saveRecovery,
  saveWorkout
} from "@/features/training/storage";
import { muscleLabels } from "@/features/training/types";
import { buildCustomExerciseId } from "@/features/training/exerciseLibraryAi";
import type {
  AdaptivePlanOption,
  BodyMetric,
  CardioIntensity,
  CardioSession,
  CoachDraftRequest,
  CoachDraftResponse,
  CoachExerciseCatalogItem,
  CoachChatRequest,
  CoachChatResponse,
  CoachNote,
  CoachProviderConfig,
  CardioType,
  Exercise,
  ExerciseEntry,
  ExercisePreviewResponse,
  LibraryExerciseAiRequest,
  LibraryExerciseAiResponse,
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
  UserProfile,
  WorkoutSession
} from "@/features/training/types";

type Tab = "dashboard" | "workout" | "library" | "heatmap" | "progress" | "profile";

interface ActiveRestTimer {
  workoutSessionId: string;
  exerciseEntryId: string;
  exerciseName: string;
  setId: string;
  setNumber: number;
  durationSec: number;
  startedAt: number;
  pausedAt?: number;
  remainingSec?: number;
  status: "running" | "paused";
}

type CoachRouteResult = {
  ok: boolean;
  configured?: boolean;
  response?: CoachDraftResponse;
  message?: string;
  debug?: {
    code?: string;
    detail?: string;
  };
};

type NextSetRouteResult = {
  ok: boolean;
  configured?: boolean;
  response?: NextSetCoachResponse;
  message?: string;
};

type CoachChatRouteResult = {
  ok: boolean;
  configured?: boolean;
  response?: CoachChatResponse;
  message?: string;
};

type LibraryExerciseRouteResult = {
  ok: boolean;
  configured?: boolean;
  response?: LibraryExerciseAiResponse;
  message?: string;
};

type CoachChatMessage = {
  id: string;
  role: "user" | "assistant";
  question?: string;
  response?: CoachChatResponse;
  text?: string;
};

type TrainingAuthState =
  | { status: "checking"; configured?: boolean; message?: string }
  | { status: "authenticated"; configured: true; message?: string }
  | { status: "unauthenticated"; configured: true; message?: string }
  | { status: "unconfigured"; configured: false; message?: string }
  | { status: "offline"; configured?: boolean; message?: string }
  | { status: "offlineOnly"; configured?: boolean; message?: string };

type TrainingSyncState = {
  status: "idle" | "syncing" | "synced" | "offline" | "error";
  message: string;
  lastSyncedAt?: string;
};

type NextSetSuggestionState = {
  busy: boolean;
  response?: NextSetCoachResponse;
  message?: string;
};

type ExercisePreviewState = {
  busy: boolean;
  response?: ExercisePreviewResponse;
  message?: string;
};

type ExercisePickerTab = "similar" | "all";

type ExercisePickerState =
  | {
      mode: "replace";
      entryId: string;
      sourceExerciseId: string;
      initialTab: ExercisePickerTab;
    }
  | {
      mode: "add";
      afterEntryId?: string;
      sourceExerciseId?: string;
      initialTab: ExercisePickerTab;
    };

type WorkoutFlowPhase = "idle" | "warmup" | "exercise" | "postSession";

type WorkoutFlowState = {
  workoutSessionId: string;
  phase: WorkoutFlowPhase;
  activeEntryId?: string;
  expandedSetId?: string | null;
  startedAt?: string;
  warmupDone?: boolean;
  lastUpdatedAt?: string;
};

const AI_TIMEOUT_DEFAULT_MS = 40000;
const AI_TIMEOUT_MIN_MS = 10000;
const AI_TIMEOUT_MAX_MS = 45000;
const REST_TIMER_STORAGE_KEY = "ssk-training-active-rest-timer";
const WORKOUT_DRAFT_STORAGE_KEY = "ssk-training-active-workout";
const WORKOUT_FLOW_STORAGE_KEY = "ssk-training-workout-flow";
const ACTIVE_TAB_STORAGE_KEY = "ssk-training-active-tab";
const AUTH_MARKER_STORAGE_KEY = "ssk-training-authenticated";
const OFFLINE_MODE_STORAGE_KEY = "ssk-training-offline-mode";
const DEV_TRAINING_TIME_STORAGE_KEY = "ssk-training-dev-now";
const isTrainingDevMode = process.env.NODE_ENV !== "production" || process.env.NEXT_PUBLIC_TRAINING_DEV_TOOLS === "true";

const tabs: { id: Tab; label: string; icon: React.ComponentType<{ size?: number }> }[] = [
  { id: "dashboard", label: "Dashboard", icon: Activity },
  { id: "workout", label: "Workout", icon: Dumbbell },
  { id: "library", label: "Library", icon: Library },
  { id: "heatmap", label: "Heatmap", icon: HeartPulse },
  { id: "progress", label: "Progress", icon: BarChart3 },
  { id: "profile", label: "Profile", icon: UserRound }
];

const newId = (prefix: string) => `${prefix}-${typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : Math.random().toString(36).slice(2)}`;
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

function defaultWorkoutFlow(workoutSessionId: string): WorkoutFlowState {
  return {
    workoutSessionId,
    phase: "idle",
    expandedSetId: null
  };
}

function readWorkoutFlow(workoutSessionId: string): WorkoutFlowState {
  if (typeof window === "undefined") {
    return defaultWorkoutFlow(workoutSessionId);
  }

  try {
    const parsed = JSON.parse(window.localStorage.getItem(WORKOUT_FLOW_STORAGE_KEY) ?? "null") as WorkoutFlowState | null;
    if (parsed?.workoutSessionId === workoutSessionId && parsed.phase) {
      return { ...defaultWorkoutFlow(workoutSessionId), ...parsed };
    }
  } catch {
    // Ignore stale flow state and start clean.
  }

  return defaultWorkoutFlow(workoutSessionId);
}

function writeWorkoutFlow(flow: WorkoutFlowState) {
  if (typeof window === "undefined") {
    return;
  }

  window.localStorage.setItem(WORKOUT_FLOW_STORAGE_KEY, JSON.stringify(flow));
}

function clearWorkoutFlow() {
  if (typeof window === "undefined") {
    return;
  }

  window.localStorage.removeItem(WORKOUT_FLOW_STORAGE_KEY);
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
  if (typeof sessionStorage === "undefined") {
    return null;
  }

  try {
    const raw = sessionStorage.getItem(REST_TIMER_STORAGE_KEY);
    if (!raw) {
      return null;
    }

    const timer = JSON.parse(raw) as ActiveRestTimer;
    return timer?.exerciseEntryId && timer?.setId ? timer : null;
  } catch {
    return null;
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

    return workout;
  } catch {
    return null;
  }
}

function readStoredTab(hasDraft: boolean): Tab {
  if (typeof localStorage === "undefined") {
    return "dashboard";
  }

  const value = localStorage.getItem(ACTIVE_TAB_STORAGE_KEY) as Tab | null;
  if (!value || !tabs.some((tab) => tab.id === value)) {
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

function formatRestTime(seconds: number) {
  const minutes = Math.floor(seconds / 60);
  return `${minutes}:${String(seconds % 60).padStart(2, "0")}`;
}

async function clearTrainingRuntimeState() {
  if (typeof localStorage !== "undefined") {
    localStorage.removeItem(WORKOUT_DRAFT_STORAGE_KEY);
    localStorage.removeItem(WORKOUT_FLOW_STORAGE_KEY);
    localStorage.removeItem(ACTIVE_TAB_STORAGE_KEY);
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
      data.profile.heightCm ||
      data.profile.weightKg ||
      data.profile.name
  );
}

function trainingDataRecordCount(data: TrainingBackup) {
  return data.workouts.length + data.cardio.length + data.recovery.length + data.metrics.length + data.readiness.length + data.coachNotes.length + data.customExercises.length;
}

function toSyncBackup(data: TrainingBackup): TrainingBackup {
  return { ...data, exportedAt: new Date().toISOString() };
}

function activateCustomExerciseLibrary(data: TrainingBackup): TrainingBackup {
  mergeCustomExercises(data.customExercises);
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
    customExercises: data.customExercises
  });
}

function shouldShowTopNotice(message: string) {
  return /offline|failed|unavailable|IndexedDB|kept in memory|not configured|sign in to sync|reset failed/i.test(message);
}

async function fetchTrainingAuthStatus(): Promise<TrainingAuthState> {
  const response = await fetch("/api/training/auth/status", { cache: "no-store" });
  const body = (await response.json()) as { configured?: boolean; authenticated?: boolean; message?: string };

  if (body.authenticated && body.configured) {
    setStoredAuthMarker(true);
    return { status: "authenticated", configured: true };
  }

  if (body.configured === false) {
    return { status: "unconfigured", configured: false, message: body.message ?? "Training auth is not configured on this server." };
  }

  return { status: "unauthenticated", configured: true, message: body.message };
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

  return body.record ?? null;
}

async function pushServerTrainingBackup(data: TrainingBackup) {
  const response = await fetch("/api/training/sync", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ backup: toSyncBackup(data) })
  });
  const body = (await response.json()) as { ok?: boolean; record?: { updatedAt: string; backup: TrainingBackup }; message?: string };

  if (!response.ok || !body.ok || !body.record) {
    throw new Error(body.message ?? "Server sync push failed.");
  }

  return body.record;
}

export function TrainingApp() {
  const [data, setData] = useState<TrainingBackup | null>(null);
  const [authState, setAuthState] = useState<TrainingAuthState>({ status: "checking" });
  const [syncState, setSyncState] = useState<TrainingSyncState>({ status: "idle", message: "Local first. Sign in to sync." });
  const syncReadyRef = useRef(false);
  const lastSyncHashRef = useRef("");
  const [activeTab, setActiveTab] = useState<Tab>("dashboard");
  const [activeBlockId, setActiveBlockId] = useState<TrainingBlockId>("cutRecomp");
  const [draftWorkout, setDraftWorkout] = useState<WorkoutSession>(() => createDraftWorkout("cutRecomp"));
  const [activeRestTimer, setActiveRestTimer] = useState<ActiveRestTimer | null>(() => readStoredRestTimer());
  const [restClockNow, setRestClockNow] = useState(() => Date.now());
  const [devTrainingNow, setDevTrainingNow] = useState<Date | null>(() => readStoredDevTrainingTime());
  const [exercisePicker, setExercisePicker] = useState<ExercisePickerState | null>(null);
  const [notice, setNotice] = useState("Loading local training data...");
  const [aiCoachResponse, setAiCoachResponse] = useState<CoachDraftResponse | null>(null);
  const [aiCoachBusy, setAiCoachBusy] = useState(false);
  const [aiCoachNotice, setAiCoachNotice] = useState<string | null>(null);
  const [workoutAiResponse, setWorkoutAiResponse] = useState<CoachDraftResponse | null>(null);
  const [workoutAiBusy, setWorkoutAiBusy] = useState(false);
  const [workoutAiNotice, setWorkoutAiNotice] = useState<string | null>(null);
  const [coachChatMessages, setCoachChatMessages] = useState<CoachChatMessage[]>([]);
  const [coachChatBusy, setCoachChatBusy] = useState(false);
  const [coachChatNotice, setCoachChatNotice] = useState<string | null>(null);
  const [libraryAiResponse, setLibraryAiResponse] = useState<LibraryExerciseAiResponse | null>(null);
  const [libraryAiBusy, setLibraryAiBusy] = useState(false);
  const [libraryAiNotice, setLibraryAiNotice] = useState<string | null>(null);
  const [nextSetSuggestions, setNextSetSuggestions] = useState<Record<string, NextSetSuggestionState>>({});
  const trainingNow = useMemo(() => devTrainingNow ?? new Date(), [devTrainingNow]);

  useEffect(() => {
    let mounted = true;

    if (hasStoredOfflineMode()) {
      window.setTimeout(() => {
        if (!mounted) {
          return;
        }

        setAuthState({ status: "offlineOnly", message: "Offline-only mode. AI and sync are locked." });
        setSyncState({ status: "offline", message: "Offline-only mode. Local data stays on this device." });
      }, 0);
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
        activateCustomExerciseLibrary(loaded);
        setData(loaded);
        const recommended = recommendTrainingBlock(loaded.profile, loaded.workouts);
        const currentTrainingNow = readStoredDevTrainingTime() ?? new Date();
        const storedDraft = readStoredDraftWorkout(currentTrainingNow);
        const nextBlockId = storedDraft?.blockId ?? recommended;
        setActiveBlockId(nextBlockId);
        setDraftWorkout(storedDraft ?? createPersonalizedDraftFromData(loaded, nextBlockId, undefined, currentTrainingNow));
        setActiveTab(readStoredTab(Boolean(storedDraft)));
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
        setActiveTab(readStoredTab(Boolean(storedDraft)));
        setNotice("IndexedDB unavailable, using in-memory fresh data for this session.");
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
    if (!data || authState.status !== "authenticated" || syncReadyRef.current) {
      return;
    }

    let cancelled = false;
    setSyncState({ status: "syncing", message: "Checking server copy..." });

    fetchServerTrainingBackup()
      .then(async (record) => {
        if (cancelled) {
          return;
        }

        if (record?.backup && (!hasMeaningfulTrainingData(data) || trainingDataRecordCount(record.backup) > trainingDataRecordCount(data))) {
          await importTrainingBackup(record.backup);
          const loaded = await loadTrainingData();
          if (cancelled) {
            return;
          }

          activateCustomExerciseLibrary(loaded);
          setData(loaded);
          const recommended = recommendTrainingBlock(loaded.profile, loaded.workouts);
          setActiveBlockId(recommended);
          setDraftWorkout(createPersonalizedDraftFromData(loaded, recommended));
          setActiveTab(readStoredTab(Boolean(readStoredDraftWorkout())));
          lastSyncHashRef.current = syncContentHash(loaded);
          setSyncState({ status: "synced", message: "Pulled latest server copy.", lastSyncedAt: record.updatedAt });
        } else {
          const pushed = await pushServerTrainingBackup(data);
          if (cancelled) {
            return;
          }

          lastSyncHashRef.current = syncContentHash(data);
          setSyncState({ status: "synced", message: record ? "Server copy is up to date." : "Created server copy.", lastSyncedAt: pushed.updatedAt });
        }
        syncReadyRef.current = true;
      })
      .catch((error: Error) => {
        if (!cancelled) {
          syncReadyRef.current = true;
          setSyncState({ status: "error", message: error.message || "Server sync failed. Local data is still safe." });
        }
      });

    return () => {
      cancelled = true;
    };
  }, [authState.status, data]);

  useEffect(() => {
    if (!data || authState.status !== "authenticated" || !syncReadyRef.current) {
      return;
    }

    const syncHash = syncContentHash(data);
    if (syncHash === lastSyncHashRef.current) {
      return;
    }

    const timeout = window.setTimeout(() => {
      if (typeof navigator !== "undefined" && !navigator.onLine) {
        setSyncState({ status: "offline", message: "Offline. Changes will sync when you are back online." });
        return;
      }

      setSyncState({ status: "syncing", message: "Syncing server copy..." });
      pushServerTrainingBackup(data)
        .then((record) => {
          lastSyncHashRef.current = syncContentHash(data);
          setSyncState({ status: "synced", message: "Synced to server.", lastSyncedAt: record.updatedAt });
        })
        .catch((error: Error) => {
          setSyncState({ status: "error", message: error.message || "Server sync failed. Local data is still safe." });
        });
    }, 1400);

    return () => window.clearTimeout(timeout);
  }, [authState.status, data]);

  useEffect(() => {
    if (typeof sessionStorage === "undefined") {
      return;
    }

    if (activeRestTimer) {
      sessionStorage.setItem(REST_TIMER_STORAGE_KEY, JSON.stringify(activeRestTimer));
    } else {
      sessionStorage.removeItem(REST_TIMER_STORAGE_KEY);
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
    if (!activeRestTimer || activeRestTimer.status !== "running") {
      return;
    }

    const interval = window.setInterval(() => {
      const now = Date.now();
      setRestClockNow(now);
      setActiveRestTimer((current) => {
        if (!current || current.status !== "running") {
          return current;
        }

        return getRestTimerRemaining(current, now) <= 0 ? null : current;
      });
    }, 1000);

    return () => window.clearInterval(interval);
  }, [activeRestTimer]);

  const plan = useMemo(() => (data ? buildWeeklyPlan(data.profile, activeBlockId, trainingNow) : null), [activeBlockId, data, trainingNow]);
  const muscleScores = useMemo(() => (data ? scoreMuscleStimulus(data.workouts, exercises, trainingNow) : []), [data, trainingNow]);
  const weeklyCardio = useMemo(() => (data ? summarizeWeeklyCardio(data.cardio, trainingNow) : null), [data, trainingNow]);
  const weeklyRecovery = useMemo(() => (data ? summarizeRecovery(data.recovery, trainingNow) : null), [data, trainingNow]);
  const todaysReadiness = useMemo(() => (data ? getTodaysReadiness(data.readiness, trainingNow) : null), [data, trainingNow]);
  const recentMuscleRecovery = useMemo(() => (data && todaysReadiness ? buildRecentMuscleRecovery(data.workouts, todaysReadiness, exercises, trainingNow) : null), [data, todaysReadiness, trainingNow]);
  const todaysCoachNote = useMemo(() => (data ? getTodaysCoachNote(data.coachNotes, trainingNow) : null), [data, trainingNow]);
  const adaptiveDecision = useMemo(
    () =>
      data && plan && todaysReadiness
        ? buildAdaptiveCoachDecision({
            profile: data.profile,
            activeBlockId,
            plan,
            workouts: data.workouts,
            cardio: data.cardio,
            recovery: data.recovery,
            metrics: data.metrics,
            readiness: todaysReadiness,
            muscleScores,
            recentMuscleRecovery: recentMuscleRecovery ?? undefined,
            now: trainingNow
          })
        : null,
    [activeBlockId, data, muscleScores, plan, recentMuscleRecovery, todaysReadiness, trainingNow]
  );
  const activeBlock = getBlock(activeBlockId);
  const recommendedDraftPreview = useMemo(() => (data ? createPersonalizedDraftFromData(data, activeBlockId, undefined, trainingNow) : null), [activeBlockId, data, trainingNow]);
  const effectiveRecommendedDraft = aiCoachResponse?.workoutDraft ?? recommendedDraftPreview;
  const activeRestRemainingSec = activeRestTimer ? getRestTimerRemaining(activeRestTimer, restClockNow) : 0;

  if (!data || !plan || !weeklyCardio || !weeklyRecovery || !todaysReadiness || !todaysCoachNote || !adaptiveDecision) {
    return (
      <main id="main-content" className="training-app training-app--loading">
        <TrainingPwaRegistrar />
        <div className="training-loading">
          <Dumbbell size={34} />
          <h1>Training Companion</h1>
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

  const continueOffline = () => {
    setStoredOfflineMode(true);
    setAuthState({ status: "offlineOnly", message: "Offline-only mode. AI and sync are locked." });
    setSyncState({ status: "offline", message: "Offline-only mode. Local data stays on this device." });
    setNotice("Offline-only mode. Sign in from Profile to sync or use AI.");
  };

  const signOut = async () => {
    await logoutTraining();
    setStoredOfflineMode(false);
    syncReadyRef.current = false;
    lastSyncHashRef.current = "";
    setAuthState({ status: "unauthenticated", configured: true, message: "Signed out." });
    setSyncState({ status: "idle", message: "Signed out. Local data remains on this device." });
    setNotice("Signed out. AI and server sync are locked.");
  };

  const syncNow = async () => {
    if (authState.status !== "authenticated") {
      setNotice("Sign in to sync with the server.");
      return;
    }

    setSyncState({ status: "syncing", message: "Syncing server copy..." });
    const record = await pushServerTrainingBackup(data);
    lastSyncHashRef.current = syncContentHash(data);
    setSyncState({ status: "synced", message: "Synced to server.", lastSyncedAt: record.updatedAt });
  };

  if (authState.status === "checking") {
    return (
      <main id="main-content" className="training-app training-app--loading">
        <TrainingPwaRegistrar />
        <div className="training-loading">
          <KeyRound size={34} />
          <h1>Training Companion</h1>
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

  const persistWorkout = async (postSession?: WorkoutSession["postSession"]) => {
    const now = trainingNow;
    const workout = {
      ...draftWorkout,
      date: now.toISOString(),
      blockId: activeBlockId,
      completed: true,
      durationMin: estimateWorkoutDuration(draftWorkout),
      sessionSlot: draftWorkout.sessionSlot ?? todaysReadiness.sessionSlot ?? inferSessionSlot(now),
      sessionIntent: draftWorkout.sessionIntent ?? "strength",
      sameDaySequence: draftWorkout.sameDaySequence ?? countSameDaySessions(data, now) + 1,
      postSession
    };
    const nextData = { ...data, workouts: [workout, ...data.workouts.filter((item) => item.id !== workout.id)] };
    setData(nextData);
    setAiCoachResponse(null);
    setAiCoachNotice(null);
    setWorkoutAiResponse(null);
    setWorkoutAiNotice(null);
    setActiveRestTimer(null);
    setNextSetSuggestions({});
    clearWorkoutFlow();
    setActiveTab("dashboard");
    setNotice("Workout saved locally.");
    const nextBlockId = recommendTrainingBlock(nextData.profile, nextData.workouts);
    setActiveBlockId(nextBlockId);
    setDraftWorkout(createPersonalizedDraftFromData(nextData, nextBlockId, undefined, now));
    try {
      await saveWorkout(workout);
    } catch {
      setNotice("Workout kept in memory, but IndexedDB save failed.");
    }
  };

  const updateDraftEntry = (entryId: string, updater: (entry: ExerciseEntry) => ExerciseEntry) => {
    setDraftWorkout((current) => ({
      ...current,
      exercises: current.exercises.map((entry) => (entry.id === entryId ? updater(entry) : entry))
    }));
  };

  const clearNextSetSuggestion = (entryId: string) => {
    setNextSetSuggestions((current) => {
      if (!current[entryId]) {
        return current;
      }

      const next = { ...current };
      delete next[entryId];
      return next;
    });
  };

  const replaceDraftExercise = (entryId: string, exerciseId: string) => {
    const nextExercise = exerciseById.get(exerciseId);
    if (!nextExercise) {
      return;
    }

    const defaults = createManualExerciseEntry(nextExercise, activeBlockId, "replace");
    updateDraftEntry(entryId, (entry) => ({
      ...entry,
      exerciseId,
      machineTaken: false,
      plannedSets: Math.max(entry.sets.filter(setIsLogged).length, defaults.plannedSets),
      targetRepRange: defaults.targetRepRange,
      recommendedWeightKg: defaults.recommendedWeightKg,
      weightReason: defaults.weightReason,
      targetRir: defaults.targetRir,
      targetRpe: defaults.targetRpe,
      intensityZone: defaults.intensityZone,
      musclePriority: defaults.musclePriority,
      whyIncluded: `Swapped to ${nextExercise.name}. Defaults were recalculated from the active exercise library.`,
      whyReduced: undefined,
      progressionRule: defaults.progressionRule,
      alternativeExerciseIds: defaults.alternativeExerciseIds,
      trainingFocus: defaults.trainingFocus,
      notes: defaults.notes
    }));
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
        durationMin: Math.max(current.durationMin ?? 0, estimateWorkoutDuration({ ...current, exercises: exercisesNext })),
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

  const addSet = (entryId: string, type: SetType = "working", initial?: Partial<SetEntry>) => {
    const setId = newId("set");
    updateDraftEntry(entryId, (entry) => {
      const exercise = exerciseById.get(entry.exerciseId);
      if (!exercise) {
        return entry;
      }

      const base = createSet(entry, exercise, type);
      return { ...entry, sets: [...entry.sets, { ...base, ...initial, id: setId, type, completedAt: undefined }] };
    });
    return setId;
  };

  const duplicateSet = (entryId: string) => {
    const setId = newId("set");
    updateDraftEntry(entryId, (entry) => {
      const last = entry.sets.at(-1);
      if (!last) {
        const exercise = exerciseById.get(entry.exerciseId);
        return exercise ? { ...entry, sets: [...entry.sets, { ...createSet(entry, exercise, "working"), id: setId }] } : entry;
      }

      return { ...entry, sets: [...entry.sets, { ...last, id: setId, completedAt: undefined }] };
    });
    return setId;
  };

  const updateSet = (entryId: string, setId: string, patch: Partial<SetEntry>) => {
    updateDraftEntry(entryId, (entry) => ({
      ...entry,
      sets: entry.sets.map((set) => (set.id === setId ? { ...set, ...patch } : set))
    }));
  };

  const requestNextSetSuggestion = async (entry: ExerciseEntry) => {
    const exercise = exerciseById.get(entry.exerciseId);
    if (!exercise || !data) {
      return;
    }
    if (exercise.category === "cardio" || exercise.category === "recovery") {
      return;
    }
    if (entry.sets.filter(setIsLogged).length >= entry.plannedSets) {
      clearNextSetSuggestion(entry.id);
      return;
    }

    const deterministic = buildDeterministicNextSetSuggestion(exercise, entry);
    setNextSetSuggestions((current) => ({
      ...current,
      [entry.id]: { busy: data.coachProviderConfig.mode !== "rulesOnly", response: deterministic, message: data.coachProviderConfig.mode === "rulesOnly" ? "Rules suggestion ready." : "Checking next set..." }
    }));

    if (data.coachProviderConfig.mode === "rulesOnly") {
      return;
    }

    const dailyLimit = Math.max(1, data.coachProviderConfig.dailyRequestLimit ?? 3);
    if (readDailyAiRequestCount(trainingNow) >= dailyLimit) {
      setNextSetSuggestions((current) => ({
        ...current,
        [entry.id]: { busy: false, response: deterministic, message: `Daily AI limit reached; rules suggestion shown.` }
      }));
      return;
    }

    const controller = new AbortController();
    const timeoutMs = Math.max(AI_TIMEOUT_MIN_MS, Math.min(AI_TIMEOUT_MAX_MS, data.coachProviderConfig.timeoutMs ?? AI_TIMEOUT_DEFAULT_MS));
    const timeout = window.setTimeout(() => controller.abort(), timeoutMs);

    try {
      const response = await fetch("/api/training/next-set", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: data.coachProviderConfig.mode,
          timeoutMs,
          request: buildNextSetCoachRequest(data, todaysReadiness, exercise, entry, deterministic)
        }),
        signal: controller.signal
      });
      const result = (await response.json()) as NextSetRouteResult;

      if (!response.ok || !result.ok || !result.response) {
        throw new Error(result.message ?? "Next-set request failed.");
      }

      if (result.configured) {
        incrementDailyAiRequestCount(trainingNow);
      }

      const nextResponse = result.response;
      setNextSetSuggestions((current) => ({
        ...current,
        [entry.id]: {
          busy: false,
          response: nextResponse,
          message: nextResponse.source === "ai" ? "AI next-set suggestion ready." : "Rules next-set suggestion ready."
        }
      }));
    } catch {
      setNextSetSuggestions((current) => ({
        ...current,
        [entry.id]: { busy: false, response: deterministic, message: "Rules next-set suggestion shown." }
      }));
    } finally {
      window.clearTimeout(timeout);
    }
  };

  const applyNextSetSuggestion = (entryId: string, suggestion: NextSetCoachResponse) => {
    const setId = addSet(entryId, suggestion.setType, {
      weightKg: suggestion.recommendedWeightKg,
      reps: suggestion.targetReps,
      rir: suggestion.targetRir,
      rpe: suggestion.targetRpe,
      restSeconds: suggestion.restSeconds
    });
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
    const seconds = set.restSeconds ?? entry.supersetRestSeconds ?? (exercise ? suggestRestSeconds(exercise, set.type, entry.trainingFocus) : 90);
    setActiveRestTimer({
      workoutSessionId: draftWorkout.id,
      exerciseEntryId: entry.id,
      exerciseName: exercise?.name ?? "Exercise",
      setId: set.id,
      setNumber,
      durationSec: seconds,
      startedAt: Date.now(),
      status: "running"
    });
    if (entry.sets.filter(setIsLogged).length < entry.plannedSets) {
      void requestNextSetSuggestion(entry);
    } else {
      clearNextSetSuggestion(entry.id);
    }
  };

  const pauseRestTimer = () => {
    setActiveRestTimer((current) => {
      if (!current) {
        return current;
      }

      if (current.status === "paused") {
        const remaining = current.remainingSec ?? current.durationSec;
        return {
          ...current,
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
    setActiveRestTimer((current) => {
      if (!current) {
        return current;
      }

      return {
        ...current,
        durationSec: current.durationSec + seconds,
        remainingSec: current.status === "paused" ? (current.remainingSec ?? current.durationSec) + seconds : current.remainingSec
      };
    });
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
    setData((current) => (current ? { ...current, cardio: [saved, ...current.cardio] } : current));
    setAiCoachResponse(null);
    setAiCoachNotice(null);
    setWorkoutAiResponse(null);
    setWorkoutAiNotice(null);
    setNotice("Cardio logged locally.");
    try {
      await saveCardio(saved);
    } catch {
      setNotice("Cardio kept in memory, but IndexedDB save failed.");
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
    setData((current) => (current ? { ...current, recovery: [saved, ...current.recovery] } : current));
    setAiCoachResponse(null);
    setAiCoachNotice(null);
    setWorkoutAiResponse(null);
    setWorkoutAiNotice(null);
    setNotice("Recovery logged locally.");
    try {
      await saveRecovery(saved);
    } catch {
      setNotice("Recovery kept in memory, but IndexedDB save failed.");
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
      setNotice("Metric kept in memory, but IndexedDB save failed.");
    }
  };

  const persistProfile = async (profile: UserProfile) => {
    setData((current) => (current ? { ...current, profile } : current));
    setAiCoachResponse(null);
    setAiCoachNotice(null);
    setWorkoutAiResponse(null);
    setWorkoutAiNotice(null);
    setNotice("Profile saved locally.");
    try {
      await saveProfile(profile);
    } catch {
      setNotice("Profile kept in memory, but IndexedDB save failed.");
    }
  };

  const persistReadiness = async (checkIn: ReadinessCheckIn) => {
    const saved = { ...checkIn, id: newId("readiness"), date: trainingNow.toISOString(), sessionSlot: checkIn.sessionSlot ?? inferSessionSlot(trainingNow) };
    setData((current) =>
      current
        ? {
            ...current,
            readiness: [saved, ...current.readiness].sort((a, b) => b.date.localeCompare(a.date))
          }
        : current
    );
    setAiCoachResponse(null);
    setAiCoachNotice(null);
    setWorkoutAiResponse(null);
    setWorkoutAiNotice(null);
    setNotice("Readiness check-in saved locally.");
    try {
      await saveReadinessCheckIn(saved);
    } catch {
      setNotice("Readiness kept in memory, but IndexedDB save failed.");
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
      setNotice("Coach note kept in memory, but IndexedDB save failed.");
    }
  };

  const persistCoachProvider = async (config: CoachProviderConfig) => {
    const saved = normalizeCoachProviderConfig(config);
    setData((current) => (current ? { ...current, coachProviderConfig: saved } : current));
    setAiCoachResponse(null);
    setAiCoachNotice(null);
    setWorkoutAiResponse(null);
    setWorkoutAiNotice(null);
    setNotice(saved.mode === "rulesOnly" ? "Coach engine set to rules only." : "AI assist preference saved. It only runs through the server.");
    try {
      await saveCoachProviderConfig(saved);
    } catch {
      setNotice("Provider settings kept in memory, but IndexedDB save failed.");
    }
  };

  const acceptAdaptiveOption = (option: AdaptivePlanOption, source: "ai-if-ready" | "rules" = "ai-if-ready") => {
    const aiDraft = source === "ai-if-ready" && option.id === adaptiveDecision.recommendedOptionId ? aiCoachResponse?.workoutDraft : undefined;
    const aiDraftSourceCopy = aiCoachResponse?.requiresUserOverride ? " from the AI override draft you chose manually" : " from the AI plan";
    setDraftWorkout(aiDraft ? createAcceptedAiWorkout(aiDraft, activeBlockId, data, option, adaptiveDecision.id, trainingNow) : createPersonalizedDraftFromData(data, activeBlockId, option, trainingNow));
    setActiveRestTimer(null);
    setWorkoutAiResponse(null);
    setWorkoutAiNotice(null);
    setNextSetSuggestions({});
    clearWorkoutFlow();
    setActiveTab("workout");
    setNotice(`${option.title} loaded as an editable workout${aiDraft ? aiDraftSourceCopy : " from the prebuilt plan"}.`);
  };

  const refineRecommendedDraftWithAi = async () => {
    if (!recommendedDraftPreview) {
      setAiCoachNotice("No workout plan is ready yet.");
      return;
    }

    if (data.coachProviderConfig.mode === "rulesOnly") {
      setAiCoachNotice("Switch the coach provider in Profile to enable AI assist.");
      return;
    }

    const dailyLimit = Math.max(1, data.coachProviderConfig.dailyRequestLimit ?? 3);
    const todayAiRequests = readDailyAiRequestCount(trainingNow);
    if (todayAiRequests >= dailyLimit) {
      setAiCoachNotice(`Daily AI draft limit reached (${dailyLimit}).`);
      return;
    }

    const requestPayload = buildCoachDraftRequest(data, todaysReadiness, adaptiveDecision, recommendedDraftPreview, trainingNow);
    const controller = new AbortController();
    const timeoutMs = Math.max(AI_TIMEOUT_MIN_MS, Math.min(AI_TIMEOUT_MAX_MS, data.coachProviderConfig.timeoutMs ?? AI_TIMEOUT_DEFAULT_MS));
    const timeout = window.setTimeout(() => controller.abort(), timeoutMs);

    setAiCoachBusy(true);
    setAiCoachNotice(null);
    setNotice("AI is building a tailored workout from your check-in and recent training...");

    try {
      const response = await fetch("/api/training/coach", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: data.coachProviderConfig.mode,
          timeoutMs,
          request: requestPayload
        }),
        signal: controller.signal
      });
      const result = (await response.json()) as CoachRouteResult;

      if (!response.ok || !result.ok || !result.response) {
        throw new Error(result.message ?? "AI assist request failed.");
      }

      if (result.configured) {
        incrementDailyAiRequestCount(trainingNow);
      }

      setAiCoachResponse(result.response);

      if (result.response.source === "ai") {
        const draftMessage = result.response.workoutDraft
          ? result.response.requiresUserOverride
            ? result.response.message ?? "AI draft failed local coach checks. Review it carefully before choosing it anyway."
            : "AI plan is ready; review it below, then start."
          : result.response.message ?? "AI returned guidance only, so the prebuilt plan stayed active.";
        setAiCoachNotice(draftMessage);
        setNotice(result.response.workoutDraft ? (result.response.requiresUserOverride ? "AI draft is available as a manual override." : "AI tailored workout is ready to review.") : "Prebuilt workout stayed active.");
      } else if (result.configured === false) {
        setAiCoachNotice("AI is not configured yet, so the prebuilt plan stayed active.");
        setNotice("AI assist needs the server key before it can run.");
      } else {
        const fallbackMessage = result.debug?.detail ?? result.response.message ?? "Local workout plan stayed active.";
        setAiCoachNotice(fallbackMessage);
        setNotice(fallbackMessage);
      }
    } catch (error) {
      const message = error instanceof DOMException && error.name === "AbortError" ? `AI request timed out after ${timeoutMs} ms; using the prebuilt plan.` : "AI unavailable; using the prebuilt plan.";
      setAiCoachResponse(null);
      setAiCoachNotice(message);
      setNotice(message);
    } finally {
      window.clearTimeout(timeout);
      setAiCoachBusy(false);
    }
  };

  const refineActiveWorkoutWithAi = async () => {
    if (data.coachProviderConfig.mode === "rulesOnly") {
      setWorkoutAiNotice("Switch the coach provider in Profile to enable AI assist.");
      return;
    }

    const dailyLimit = Math.max(1, data.coachProviderConfig.dailyRequestLimit ?? 3);
    const todayAiRequests = readDailyAiRequestCount(trainingNow);
    if (todayAiRequests >= dailyLimit) {
      setWorkoutAiNotice(`Daily AI draft limit reached (${dailyLimit}).`);
      return;
    }

    const loggedSetCount = getWorkoutLoggedCount(draftWorkout);
    const userRequest =
      loggedSetCount > 0
        ? `Review this in-progress workout. ${loggedSetCount} sets are already logged, so do not rely on replacing completed work. Suggest what to add, swap, reduce, or avoid for the remaining session using only the active exercise library.`
        : "Review this editable workout draft. Suggest useful add/change/reduce edits from the active exercise library based on today's check-in, recent training, muscle gaps, soreness, and current cycle. Return a complete workoutDraft if changes are useful.";
    const requestPayload = buildCoachDraftRequest(data, todaysReadiness, adaptiveDecision, draftWorkout, trainingNow, userRequest);
    const controller = new AbortController();
    const timeoutMs = Math.max(AI_TIMEOUT_MIN_MS, Math.min(AI_TIMEOUT_MAX_MS, data.coachProviderConfig.timeoutMs ?? AI_TIMEOUT_DEFAULT_MS));
    const timeout = window.setTimeout(() => controller.abort(), timeoutMs);

    setWorkoutAiBusy(true);
    setWorkoutAiNotice(null);
    setWorkoutAiResponse(null);
    setNotice("AI is reviewing this workout against your recent logs and check-in...");

    try {
      const response = await fetch("/api/training/coach", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: data.coachProviderConfig.mode,
          timeoutMs,
          request: requestPayload
        }),
        signal: controller.signal
      });
      const result = (await response.json()) as CoachRouteResult;

      if (!response.ok || !result.ok || !result.response) {
        throw new Error(result.message ?? "Workout AI request failed.");
      }

      if (result.configured) {
        incrementDailyAiRequestCount(trainingNow);
      }

      setWorkoutAiResponse(result.response);

      if (result.response.source === "ai") {
        const canApply = Boolean(result.response.workoutDraft && loggedSetCount === 0);
        const message = canApply
          ? result.response.requiresUserOverride
            ? result.response.message ?? "AI workout edits failed local coach checks. Review carefully before applying anyway."
            : "AI workout edits are ready. Review and apply before you start logging."
          : result.response.message ?? "AI reviewed the workout. Logged sets stay untouched, so use this as guidance.";
        setWorkoutAiNotice(message);
        setNotice(message);
      } else if (result.configured === false) {
        setWorkoutAiNotice("AI is not configured yet, so the workout stayed unchanged.");
        setNotice("AI assist needs the server key before it can run.");
      } else {
        const fallbackMessage = result.debug?.detail ?? result.response.message ?? "Workout stayed unchanged.";
        setWorkoutAiNotice(fallbackMessage);
        setNotice(fallbackMessage);
      }
    } catch (error) {
      const message = error instanceof DOMException && error.name === "AbortError" ? `Workout AI timed out after ${timeoutMs} ms.` : "Workout AI unavailable.";
      setWorkoutAiResponse(null);
      setWorkoutAiNotice(`${message} Keep the current workout or adjust it manually.`);
      setNotice(`${message} Keep the current workout or adjust it manually.`);
    } finally {
      window.clearTimeout(timeout);
      setWorkoutAiBusy(false);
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

    const dailyLimit = Math.max(1, data.coachProviderConfig.dailyRequestLimit ?? 3);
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
    const timeoutMs = Math.max(AI_TIMEOUT_MIN_MS, Math.min(AI_TIMEOUT_MAX_MS, data.coachProviderConfig.timeoutMs ?? AI_TIMEOUT_DEFAULT_MS));
    const timeout = window.setTimeout(() => controller.abort(), timeoutMs);

    setCoachChatBusy(true);
    setCoachChatNotice(data.coachProviderConfig.mode === "rulesOnly" ? "Coach chat is using local rules." : "Coach chat is checking your plan and logs...");

    try {
      const response = await fetch("/api/training/coach-chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: data.coachProviderConfig.mode,
          timeoutMs,
          request: requestPayload
        }),
        signal: controller.signal
      });
      const result = (await response.json()) as CoachChatRouteResult;

      if (!response.ok || !result.ok || !result.response) {
        throw new Error(result.message ?? "Coach chat request failed.");
      }

      if (result.configured && data.coachProviderConfig.mode !== "rulesOnly") {
        incrementDailyAiRequestCount(trainingNow);
      }

      setCoachChatMessages((current) => [...current, { id: newId("chat-assistant"), role: "assistant", response: result.response }]);
      setCoachChatNotice(result.response.source === "ai" ? "Coach chat answered from AI assist." : "Coach chat answered from local rules.");
    } catch (error) {
      const message = error instanceof DOMException && error.name === "AbortError" ? `Coach chat timed out after ${timeoutMs} ms.` : "Coach chat unavailable. Use the prebuilt plan as the safety floor.";
      setCoachChatMessages((current) => [...current, { id: newId("chat-assistant"), role: "assistant", text: message }]);
      setCoachChatNotice(message);
    } finally {
      window.clearTimeout(timeout);
      setCoachChatBusy(false);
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

    const dailyLimit = Math.max(1, data.coachProviderConfig.dailyRequestLimit ?? 3);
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

  const persistCustomExercise = async (exercise: Exercise) => {
    const existingIds = exercises.map((item) => item.id).filter((id) => id !== exercise.id);
    const saved: Exercise = {
      ...exercise,
      id: exercise.id.startsWith("custom-") && !exerciseById.has(exercise.id) ? exercise.id : buildCustomExerciseId(exercise.name, existingIds)
    };
    const nextCustomExercises = [...data.customExercises.filter((item) => item.id !== saved.id), saved].sort((a, b) => a.name.localeCompare(b.name));

    mergeCustomExercises(nextCustomExercises);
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
    if (!workoutAiResponse?.workoutDraft) {
      setWorkoutAiNotice("No AI workout edits are ready to apply.");
      return;
    }

    if (getWorkoutLoggedCount(draftWorkout) > 0) {
      setWorkoutAiNotice("Sets are already logged, so AI edits stay as guidance.");
      return;
    }

    setDraftWorkout(createAcceptedWorkoutAiEdits(workoutAiResponse.workoutDraft, draftWorkout, activeBlockId, data, trainingNow));
    setActiveRestTimer(null);
    setNextSetSuggestions({});
    clearWorkoutFlow();
    setWorkoutAiResponse(null);
    setWorkoutAiNotice("AI workout edits applied. Review the updated draft, then start.");
    setNotice("AI workout edits applied.");
  };

  const exportBackup = () => {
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

  const importBackup = async (file: File) => {
    const parsed = JSON.parse(await file.text()) as Parameters<typeof normalizeTrainingBackup>[0];
    await importTrainingBackup(parsed);
    const loaded = await loadTrainingData();
    activateCustomExerciseLibrary(loaded);
    setData(loaded);
    setAiCoachResponse(null);
    setAiCoachNotice(null);
    setWorkoutAiResponse(null);
    setWorkoutAiNotice(null);
    setLibraryAiResponse(null);
    setLibraryAiNotice(null);
    setActiveRestTimer(null);
    setNextSetSuggestions({});
    clearWorkoutFlow();
    const recommended = recommendTrainingBlock(loaded.profile, loaded.workouts);
    setActiveBlockId(recommended);
    setDraftWorkout(createPersonalizedDraftFromData(loaded, recommended, undefined, trainingNow));
    setNotice("Version-aware backup imported into IndexedDB.");
  };

  const resetLocalData = async () => {
    setNotice("Deleting local training data...");
    const fresh = createFreshTrainingData();

    try {
      await clearTrainingRuntimeState();
      if (authState.status === "authenticated") {
        const record = await pushServerTrainingBackup(fresh);
        lastSyncHashRef.current = syncContentHash(fresh);
        setSyncState({ status: "synced", message: "Server copy reset.", lastSyncedAt: record.updatedAt });
      }
      await deleteTrainingDatabase();
      window.location.replace(`/training?fresh=${Date.now()}`);
    } catch {
      try {
        const resetFresh = await resetTrainingData();
        if (authState.status === "authenticated") {
          const record = await pushServerTrainingBackup(resetFresh);
          lastSyncHashRef.current = syncContentHash(resetFresh);
          setSyncState({ status: "synced", message: "Server copy reset.", lastSyncedAt: record.updatedAt });
        }
        activateCustomExerciseLibrary(resetFresh);
        setData(resetFresh);
        setAiCoachResponse(null);
        setAiCoachNotice(null);
        setWorkoutAiResponse(null);
        setWorkoutAiNotice(null);
        setLibraryAiResponse(null);
        setLibraryAiNotice(null);
        setActiveRestTimer(null);
        setNextSetSuggestions({});
        clearWorkoutFlow();
        const recommended = recommendTrainingBlock(resetFresh.profile, resetFresh.workouts);
        setActiveBlockId(recommended);
        setDraftWorkout(createPersonalizedDraftFromData(resetFresh, recommended, undefined, trainingNow));
        setActiveTab("dashboard");
        setNotice("Local training data reset. Reload if cached data appears again.");
      } catch {
        setNotice("Reset failed. Export your backup, close other training tabs, and try again.");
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
      setActiveRestTimer(null);
      setNextSetSuggestions({});
      clearWorkoutFlow();
      const recommended = recommendTrainingBlock(demo.profile, demo.workouts);
      setActiveBlockId(recommended);
      setDraftWorkout(createPersonalizedDraftFromData(demo, recommended, undefined, trainingNow));
      setActiveTab("dashboard");
      setNotice("Demo data loaded for testing.");
    } catch {
      setNotice("Demo data could not be loaded into IndexedDB.");
    }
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
    syncState.status === "offline" || syncState.status === "error"
      ? syncState.message
      : authState.status === "offline" || authState.status === "offlineOnly"
        ? authState.message ?? syncState.message
        : notice && shouldShowTopNotice(notice)
          ? notice
          : "";

  return (
    <main id="main-content" className="training-app">
      <TrainingPwaRegistrar />
      <div className="training-shell">
        <header className="training-topbar">
          <div>
            <span>Adaptive Coach</span>
            <h1>{plan.days[0]?.type ?? "Today"} · {activeBlock.name}</h1>
            <small className="training-sync-pill" data-status={syncState.status}>
              <Cloud size={14} />
              {authState.status === "authenticated" ? syncState.message : authState.status === "offline" || authState.status === "offlineOnly" ? "Local-only mode" : "Signed out"}
            </small>
          </div>
          <button type="button" className="training-icon-button" onClick={() => setActiveTab("profile")} aria-label="Open settings and profile">
            <Settings2 size={20} />
          </button>
        </header>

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
          />
        ) : null}

        {activeTab === "dashboard" ? (
          <TrainingCoachDashboard
            key={`${todaysReadiness.id}-${todaysReadiness.date}`}
            data={data}
            currentDate={trainingNow}
            plan={plan}
            activeBlockId={activeBlockId}
            decision={adaptiveDecision}
            recommendedDraft={effectiveRecommendedDraft}
            providerConfig={data.coachProviderConfig}
            aiCoachResponse={aiCoachResponse}
            aiCoachBusy={aiCoachBusy}
            aiCoachNotice={aiCoachNotice}
            readinessCheckIn={todaysReadiness}
            coachNote={todaysCoachNote}
            muscleScores={muscleScores}
            weeklyCardio={weeklyCardio}
            weeklyRecovery={weeklyRecovery}
            onSaveReadiness={persistReadiness}
            onSaveCoachNote={persistCoachNote}
            onAcceptOption={acceptAdaptiveOption}
            onAcceptRulesOption={(option) => acceptAdaptiveOption(option, "rules")}
            onRefineWithAi={refineRecommendedDraftWithAi}
            coachChat={
              <CoachChatPanel
                messages={coachChatMessages}
                busy={coachChatBusy}
                notice={coachChatNotice}
                title="Coach chat"
                subtitle="Ask about today's plan, fatigue, technique, or whether to keep going."
                onAsk={(question) => askCoachChat(question, effectiveRecommendedDraft ?? recommendedDraftPreview ?? draftWorkout)}
              />
            }
            quickLog={<QuickLogPanel onSaveCardio={saveQuickCardio} onSaveRecovery={saveQuickRecovery} onSaveMetric={saveQuickMetric} />}
          />
        ) : null}

        {activeTab === "workout" ? (
          <GuidedWorkoutScreen
            key={draftWorkout.id}
            workout={draftWorkout}
            activeRestTimer={activeRestTimer}
            activeRestRemainingSec={activeRestRemainingSec}
            nextSetSuggestions={nextSetSuggestions}
            workoutAiResponse={workoutAiResponse}
            workoutAiBusy={workoutAiBusy}
            workoutAiNotice={workoutAiNotice}
            workoutAiCanApply={Boolean(workoutAiResponse?.workoutDraft && getWorkoutLoggedCount(draftWorkout) === 0)}
            coachChatMessages={coachChatMessages}
            coachChatBusy={coachChatBusy}
            coachChatNotice={coachChatNotice}
            onAddSet={addSet}
            onDuplicateSet={duplicateSet}
            onUpdateSet={updateSet}
            onStartRest={startRest}
            onSuggestNextSet={requestNextSetSuggestion}
            onClearNextSet={clearNextSetSuggestion}
            onApplyNextSet={applyNextSetSuggestion}
            onPauseRest={pauseRestTimer}
            onSkipRest={() => setActiveRestTimer(null)}
            onAddRestTime={addRestTime}
            onCompleteRest={() => setActiveRestTimer(null)}
            onOpenReplaceExercise={(entry, sourceExercise, initialTab = "similar") => setExercisePicker({ mode: "replace", entryId: entry.id, sourceExerciseId: sourceExercise.id, initialTab })}
            onOpenAddExercise={(afterEntryId, sourceExerciseId) => setExercisePicker({ mode: "add", afterEntryId, sourceExerciseId, initialTab: sourceExerciseId ? "similar" : "all" })}
            onRefineWorkoutWithAi={refineActiveWorkoutWithAi}
            onAskCoachChat={askCoachChat}
            onApplyWorkoutAi={applyWorkoutAiEdits}
            onSkip={(entryId) => updateDraftEntry(entryId, (entry) => ({ ...entry, skipped: !entry.skipped }))}
            onFinish={persistWorkout}
            onReset={() => {
              clearWorkoutFlow();
              setDraftWorkout(createPersonalizedDraftFromData(data, activeBlockId));
              setWorkoutAiResponse(null);
              setWorkoutAiNotice(null);
              setNextSetSuggestions({});
              setExercisePicker(null);
            }}
          />
        ) : null}

        {activeTab === "library" ? (
          <LibraryScreen
            customExerciseCount={data.customExercises.length}
            providerConfig={data.coachProviderConfig}
            aiResponse={libraryAiResponse}
            aiBusy={libraryAiBusy}
            aiNotice={libraryAiNotice}
            onGenerateExercise={requestLibraryExerciseWithAi}
            onSaveExercise={persistCustomExercise}
          />
        ) : null}
        {activeTab === "heatmap" ? <HeatmapScreen scores={muscleScores} /> : null}
        {activeTab === "progress" ? <ProgressScreen data={data} scores={muscleScores} /> : null}
        {activeTab === "profile" ? (
          <ProfileScreen
            key={data.profile.updatedAt}
            profile={data.profile}
            providerConfig={data.coachProviderConfig}
            onSave={persistProfile}
            onSaveProvider={persistCoachProvider}
            onExport={exportBackup}
            onImport={importBackup}
            onResetData={resetLocalData}
            onLoadDemoData={loadDemoData}
            authState={authState}
            syncState={syncState}
            onSignIn={signIn}
            onSignOut={signOut}
            onSyncNow={syncNow}
            onContinueOffline={continueOffline}
          />
        ) : null}
      </div>

      <nav className="training-bottom-nav" aria-label="Training app sections">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          return (
            <button key={tab.id} type="button" className={activeTab === tab.id ? "is-active" : ""} onClick={() => setActiveTab(tab.id)}>
              <Icon size={19} />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </nav>
      {activeRestTimer ? (
        <div className="training-rest-mini" data-testid="sticky-rest-timer">
          <span>{activeRestTimer.exerciseName} set {activeRestTimer.setNumber}</span>
          <strong>{formatRestTime(activeRestRemainingSec)}</strong>
          <button type="button" onClick={() => setActiveRestTimer(null)}>Skip</button>
        </div>
      ) : null}
      {exercisePicker ? (
        <ExercisePickerModal
          state={exercisePicker}
          workout={draftWorkout}
          onClose={() => setExercisePicker(null)}
          onSelect={handleExercisePickerSelect}
        />
      ) : null}
    </main>
  );
}

function selectNumericInput(event: React.FocusEvent<HTMLInputElement> | React.MouseEvent<HTMLInputElement>) {
  event.currentTarget.select();
}

function formatTrainingFocus(focus?: ExerciseEntry["trainingFocus"]) {
  if (!focus) {
    return "training";
  }

  return focus === "prehab" ? "prehab" : focus;
}

type WorkoutEntryGroup = { id: string; type: "single" | "superset"; entries: ExerciseEntry[]; reason?: string };

function groupWorkoutEntries(entries: ExerciseEntry[]): WorkoutEntryGroup[] {
  const groups: WorkoutEntryGroup[] = [];
  const seen = new Set<string>();

  for (const entry of entries) {
    if (seen.has(entry.id)) {
      continue;
    }

    if (entry.supersetGroupId) {
      const paired = entries.filter((item) => item.supersetGroupId === entry.supersetGroupId);
      for (const item of paired) {
        seen.add(item.id);
      }
      groups.push({
        id: entry.supersetGroupId,
        type: paired.length > 1 ? "superset" : "single",
        entries: paired,
        reason: paired.find((item) => item.supersetReason)?.supersetReason
      });
      continue;
    }

    seen.add(entry.id);
    groups.push({ id: entry.id, type: "single", entries: [entry] });
  }

  return groups;
}

function getEntryLoggedCount(entry: ExerciseEntry) {
  return entry.sets.filter(setIsLogged).length;
}

function getWorkoutLoggedCount(workout: WorkoutSession) {
  return workout.exercises.reduce((total, entry) => total + getEntryLoggedCount(entry), 0);
}

function getWorkoutGroupProgress(group: WorkoutEntryGroup) {
  return {
    logged: group.entries.reduce((total, entry) => total + getEntryLoggedCount(entry), 0),
    planned: group.entries.reduce((total, entry) => total + entry.plannedSets, 0)
  };
}

function getPreferredGroupEntry(group: WorkoutEntryGroup | undefined, activeEntryId?: string | null) {
  if (!group) {
    return undefined;
  }

  return (
    group.entries.find((entry) => entry.id === activeEntryId) ??
    group.entries.find((entry) => getEntryLoggedCount(entry) < entry.plannedSets) ??
    group.entries[0]
  );
}

function getNextWorkoutGroup(groups: WorkoutEntryGroup[], activeEntryId?: string | null) {
  const index = groups.findIndex((group) => group.entries.some((entry) => entry.id === activeEntryId));
  return index >= 0 ? groups[index + 1] : undefined;
}

function formatSetSummary(set: SetEntry) {
  const load = typeof set.weightKg === "number" ? `${set.weightKg} kg` : "bodyweight";
  const rir = typeof set.rir === "number" ? `${set.rir} RIR` : "RIR not set";
  return `${load} x ${set.reps} · ${rir}${set.pain ? " · pain flagged" : ""}`;
}

function formatCardioSummary(set: SetEntry) {
  const duration = set.durationMin ?? set.reps;
  const effort = set.effort ?? set.rpe ?? 5;
  const details = [`${duration} min`, `effort ${effort}/10`];
  if (set.watts) {
    details.push(`${set.watts} W`);
  }
  if (set.calories) {
    details.push(`${set.calories} kcal`);
  }
  return details.join(" · ");
}

function getEntryLabel(entry: ExerciseEntry) {
  return exerciseById.get(entry.exerciseId)?.name ?? "Exercise";
}

function getVisibleEntries(workout: WorkoutSession) {
  return workout.exercises.filter((entry) => !entry.skipped && exerciseById.has(entry.exerciseId));
}

function getSupersetEntries(workout: WorkoutSession, entry: ExerciseEntry) {
  if (!entry.supersetGroupId) {
    return [];
  }

  return workout.exercises.filter((item) => item.supersetGroupId === entry.supersetGroupId && !item.skipped);
}

function getNextSupersetLeg(workout: WorkoutSession, entry: ExerciseEntry) {
  const group = getSupersetEntries(workout, entry);
  const index = group.findIndex((item) => item.id === entry.id);

  if (index < 0 || index >= group.length - 1) {
    return undefined;
  }

  return group[index + 1];
}

function setIsLogged(set: SetEntry) {
  return Boolean(set.completedAt);
}

function WorkoutScreen({
  workout,
  activeRestTimer,
  activeRestRemainingSec,
  machineTakenEntryId,
  nextSetSuggestions,
  onAddSet,
  onDuplicateSet,
  onUpdateSet,
  onStartRest,
  onSuggestNextSet,
  onApplyNextSet,
  onPauseRest,
  onSkipRest,
  onAddRestTime,
  onCompleteRest,
  onMachineTaken,
  onReplaceExercise,
  onSkip,
  onFinish,
  onReset
}: {
  workout: WorkoutSession;
  activeRestTimer: ActiveRestTimer | null;
  activeRestRemainingSec: number;
  machineTakenEntryId: string | null;
  nextSetSuggestions: Record<string, NextSetSuggestionState>;
  onAddSet: (entryId: string, type?: SetType, initial?: Partial<SetEntry>) => string | undefined;
  onDuplicateSet: (entryId: string) => string | undefined;
  onUpdateSet: (entryId: string, setId: string, patch: Partial<SetEntry>) => void;
  onStartRest: (entry: ExerciseEntry, set: SetEntry, setNumber: number) => void;
  onSuggestNextSet: (entry: ExerciseEntry) => void;
  onApplyNextSet: (entryId: string, suggestion: NextSetCoachResponse) => string | undefined;
  onPauseRest: () => void;
  onSkipRest: () => void;
  onAddRestTime: (seconds: number) => void;
  onCompleteRest: () => void;
  onMachineTaken: (entryId: string) => void;
  onReplaceExercise: (entryId: string, exerciseId: string) => void;
  onSkip: (entryId: string) => void;
  onFinish: (postSession?: WorkoutSession["postSession"]) => void;
  onReset: () => void;
}) {
  const [postRpe, setPostRpe] = useState<NonNullable<WorkoutSession["postSession"]>["sessionRpe"]>(7);
  const [postPain, setPostPain] = useState(false);
  const [energyAfter, setEnergyAfter] = useState<NonNullable<WorkoutSession["postSession"]>["energyAfter"]>(3);
  const [saunaColdPlanned, setSaunaColdPlanned] = useState(false);
  const exerciseGroups = groupWorkoutEntries(workout.exercises);

  return (
    <section className="training-screen" data-testid="workout-screen">
      <div className="training-section-heading">
        <div>
          <span className="training-label">Today&apos;s workout</span>
          <h2>Heavy work first. Log fast, stop with intent.</h2>
          {workout.notes ? <p>{workout.notes}</p> : null}
          <div className="training-meta-row">
            <span>Session {workout.sameDaySequence ?? 1}</span>
            <span>{workout.sessionSlot ?? "today"}</span>
            <span>{workout.sessionIntent ?? "strength"}</span>
          </div>
        </div>
        <button type="button" className="training-ghost-button" onClick={onReset}>
          <RotateCcw size={17} />
          Reset
        </button>
      </div>

      <div className="training-warmup-card">
        <Clock3 size={18} />
        <div>
          <strong>Warmup</strong>
          <p>5-8 min easy cardio, band pull-aparts 2 x 15-20, external rotations 1-2 x 15, then ramp main lift.</p>
        </div>
      </div>

      <div className="training-exercise-stack">
        {exerciseGroups.map((group) => (
          <div key={group.id} className={group.type === "superset" ? "training-superset-group" : "training-single-group"} data-testid={group.type === "superset" ? "superset-group" : undefined}>
            {group.type === "superset" ? (
              <div className="training-superset-heading">
                <div>
                  <span className="training-label">Superset</span>
                  <strong>{group.entries.map((entry) => exerciseById.get(entry.exerciseId)?.name).filter(Boolean).join(" + ")}</strong>
                </div>
                <p>{group.reason ?? "Paired to save time while keeping logging separate."}</p>
              </div>
            ) : null}
            {group.entries.map((entry) => {
          const exercise = exerciseById.get(entry.exerciseId);
          if (!exercise) {
            return null;
          }
          const suggestions = suggestSubstitutions(exercise, exercises, { fatigued: entry.sets.length >= entry.plannedSets, goal: "strength" });
          const latestLoggedWeight = [...entry.sets].reverse().find((set) => typeof set.weightKg === "number")?.weightKg;
          const warmupBaseWeight = latestLoggedWeight ?? entry.recommendedWeightKg ?? 0;
          const warmups = generateWarmupSets(warmupBaseWeight);
          const targetMuscles = exercise.primaryMuscles.map((muscle) => muscleLabels[muscle]).slice(0, 3).join(" / ");
          const nextSetState = nextSetSuggestions[entry.id];
          const nextSet = nextSetState?.response;

          return (
            <article key={entry.id} className={`training-exercise-card ${entry.skipped ? "is-skipped" : ""}`} data-testid={`exercise-card-${exercise.id}`} data-exercise-id={exercise.id}>
              <div className="training-exercise-card__top">
                <div>
                  <span>{exercise.category}</span>
                  <h3>{exercise.name}</h3>
                  <p>
                    {entry.plannedSets} sets · {entry.targetRepRange[0]}-{entry.targetRepRange[1]} reps · rest {entry.supersetRestSeconds ?? suggestRestSeconds(exercise, "working", entry.trainingFocus)} sec
                  </p>
                  <div className="training-focus-row">
                    <span>{formatTrainingFocus(entry.trainingFocus)}</span>
                    {entry.supersetGroupId ? <span>paired work</span> : null}
                  </div>
                </div>
                <button type="button" className="training-swap-button" data-testid={`machine-taken-${exercise.id}`} onClick={() => onMachineTaken(entry.id)} aria-label={`Machine taken: show substitutions for ${exercise.name}`}>
                  <Shuffle size={18} />
                  <span>Machine taken</span>
                </button>
              </div>

              <div className="training-exercise-recommendation" data-priority={entry.musclePriority ?? "maintenance"}>
                <div>
                  <span>Suggested today</span>
                  <strong>{entry.recommendedWeightKg ? `${entry.recommendedWeightKg} kg` : "Choose by feel"} · {entry.targetRepRange[0]}-{entry.targetRepRange[1]} reps</strong>
                  <small>{targetMuscles || "General conditioning"} · {entry.intensityZone ?? "moderate"} · target {entry.targetRir ?? 2} RIR / RPE {entry.targetRpe ?? 8}</small>
                </div>
                <div>
                  <span>{entry.musclePriority === "gap" ? "Coverage gap" : entry.musclePriority === "protected" ? "Protected" : entry.musclePriority === "anchor" ? "Anchor" : "Why included"}</span>
                  <p>{entry.whyIncluded}</p>
                  {entry.whyReduced ? <p className="is-warning">{entry.whyReduced}</p> : null}
                </div>
              </div>

              {entry.weightReason || entry.progressionRule ? (
                <div className="training-coach-rule">
                  {entry.weightReason ? <p>{entry.weightReason}</p> : null}
                  {entry.progressionRule ? <p>{entry.progressionRule}</p> : null}
                </div>
              ) : null}

              <div className="training-warmup-mini" aria-label={`${exercise.name} suggested warmups`}>
                <strong>Log warmups</strong>
                {warmups.slice(1).map((warmup) => (
                  <button
                    key={warmup.label}
                    type="button"
                    data-testid={`add-warmup-${exercise.id}-${warmup.label.replace(/[^a-z0-9]/gi, "").toLowerCase()}`}
                    onClick={() => onAddSet(entry.id, "warmup", { weightKg: warmup.weightKg, reps: warmup.reps, rir: 5 })}
                    aria-label={`Add ${exercise.name} warmup at ${warmup.weightKg} kg for ${warmup.reps} reps`}
                  >
                    {warmup.label}: {warmup.weightKg} kg x {warmup.reps}
                  </button>
                ))}
              </div>

              <div className="training-set-list">
                <p className="training-rir-help">RIR = reps left in reserve.</p>
                {entry.sets.length === 0 ? <p className="training-empty">No sets logged yet. Tap Set and it starts from the suggested load, reps, and target RIR.</p> : null}
                {entry.sets.map((set, index) => (
                  <div className="training-set-row" key={set.id}>
                    <div className="training-set-number" aria-label={`Set ${index + 1}`}>
                      <small>Set</small>
                      <strong>{index + 1}</strong>
                    </div>
                    <label className="training-set-field training-set-field--type">
                      <small>Type</small>
                      <select value={set.type} onChange={(event) => onUpdateSet(entry.id, set.id, { type: event.target.value as SetType })} aria-label={`Set ${index + 1} type`}>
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
                    <label className="training-set-field training-set-field--load">
                      <small>Load · kg</small>
                      <span className="training-unit-input">
                        <input inputMode="decimal" aria-label={`Set ${index + 1} load in kg`} value={set.weightKg ?? ""} onFocus={selectNumericInput} onClick={selectNumericInput} onChange={(event) => onUpdateSet(entry.id, set.id, { weightKg: Number(event.target.value) || undefined })} />
                      </span>
                    </label>
                    <label className="training-set-field training-set-field--reps">
                      <small>Reps</small>
                      <input inputMode="numeric" aria-label={`Set ${index + 1} reps`} value={set.reps} onFocus={selectNumericInput} onClick={selectNumericInput} onChange={(event) => onUpdateSet(entry.id, set.id, { reps: Number(event.target.value) || 0 })} />
                    </label>
                    <label className="training-set-field training-set-field--rir">
                      <small>RIR</small>
                      <input inputMode="numeric" aria-label={`Set ${index + 1} reps in reserve`} value={set.rir ?? ""} onFocus={selectNumericInput} onClick={selectNumericInput} onChange={(event) => onUpdateSet(entry.id, set.id, { rir: Number(event.target.value) })} />
                    </label>
                    <button type="button" className={`training-pain-button ${set.pain ? "is-warning" : ""}`} onClick={() => onUpdateSet(entry.id, set.id, { pain: !set.pain })} aria-label={`Set ${index + 1} pain flag`} aria-pressed={set.pain}>
                      <small>Pain</small>
                      <span>{set.pain ? "Pain" : "No pain"}</span>
                    </button>
                    <button type="button" className="training-set-rest-button" onClick={() => onStartRest(entry, set, index + 1)} aria-label={`Rest set ${index + 1}`}>
                      <TimerReset size={16} />
                      Rest set {index + 1}
                    </button>
                  </div>
                ))}
              </div>

              {activeRestTimer?.exerciseEntryId === entry.id ? (
                <RestTimer
                  timer={activeRestTimer}
                  remainingSec={activeRestRemainingSec}
                  onPause={onPauseRest}
                  onSkip={onSkipRest}
                  onAddThirty={() => onAddRestTime(30)}
                  onDone={onCompleteRest}
                />
              ) : null}

              <div className="training-card-actions">
                <button type="button" data-testid={`add-set-${exercise.id}`} onClick={() => onAddSet(entry.id)}>
                  <Plus size={17} />
                  Set
                </button>
                <button type="button" data-testid={`duplicate-set-${exercise.id}`} onClick={() => onDuplicateSet(entry.id)}>
                  <Copy size={17} />
                  Duplicate
                </button>
                <button type="button" data-testid={`start-rest-${exercise.id}`} onClick={() => {
                  const set = entry.sets.at(-1);
                  if (set) {
                    onStartRest(entry, set, entry.sets.length);
                  }
                }} disabled={entry.sets.length === 0}>
                  <TimerReset size={17} />
                  Rest last set
                </button>
                <button type="button" onClick={() => onSkip(entry.id)}>
                  <SkipForward size={17} />
                  {entry.skipped ? "Unskip" : "Skip"}
                </button>
                <button type="button" data-testid={`suggest-next-set-${exercise.id}`} onClick={() => onSuggestNextSet(entry)}>
                  <Zap size={17} />
                  Suggest next set
                </button>
              </div>

              {nextSetState ? (
                <div className="training-next-set-panel" data-testid={`next-set-suggestion-${exercise.id}`} data-source={nextSet?.source ?? "rules"}>
                  <div>
                    <span className="training-label">Next set suggestion</span>
                    <strong>
                      {nextSetState.busy ? "Checking..." : `${nextSet?.recommendedWeightKg ? `${nextSet.recommendedWeightKg} kg · ` : ""}${nextSet?.targetReps ?? entry.targetRepRange[1]} reps · ${nextSet?.targetRir ?? entry.targetRir ?? 2} RIR`}
                    </strong>
                    {nextSet?.reason ? <p>{nextSet.reason}</p> : null}
                    {nextSet?.caution ? <p className="is-warning">{nextSet.caution}</p> : null}
                  </div>
                  {nextSet ? (
                    <button type="button" onClick={() => onApplyNextSet(entry.id, nextSet)}>
                      Apply
                    </button>
                  ) : null}
                </div>
              ) : null}

              {machineTakenEntryId === entry.id ? (
                <div className="training-substitution-panel" data-testid={`substitution-panel-${exercise.id}`}>
                  <strong>Machine taken</strong>
                  {suggestions.slice(0, 4).map((suggestion) => (
                    <button key={suggestion.exercise.id} type="button" data-testid={`substitute-${exercise.id}-${suggestion.exercise.id}`} onClick={() => onReplaceExercise(entry.id, suggestion.exercise.id)}>
                      <span>{suggestion.exercise.name}</span>
                      <small>{suggestion.reason} Use {suggestion.adjustedRepRange[0]}-{suggestion.adjustedRepRange[1]} reps.</small>
                    </button>
                  ))}
                </div>
              ) : null}

              {entry.sets.some((set) => set.type === "dropset") && !exercise.suitableForDropsets ? (
                <p className="training-set-warning" data-testid={`dropset-warning-${exercise.id}`}>
                  Dropsets are better kept for low-risk accessories. Treat this as optional caution and keep the main lift clean.
                </p>
              ) : null}

              {entry.sets.length > 0 ? <p className="training-progression">{recommendProgression(exercise, entry)}</p> : null}
            </article>
          );
            })}
          </div>
        ))}
      </div>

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
        <button type="button" className={`training-pain-button ${saunaColdPlanned ? "is-active" : ""}`} aria-pressed={saunaColdPlanned} onClick={() => setSaunaColdPlanned((current) => !current)}>
          <small>Recovery</small>
          <span>{saunaColdPlanned ? "Sauna/cold planned" : "No sauna/cold"}</span>
        </button>
      </section>

      <button type="button" className="training-finish-button" onClick={() => onFinish({ sessionRpe: postRpe, pain: postPain, energyAfter, saunaColdPlanned })}>
        <CheckCircle2 size={19} />
        Finish session
      </button>
    </section>
  );
}

void WorkoutScreen;

function DevTrainingTimePanel({
  value,
  isOverridden,
  onChange,
  onShiftDay,
  onSetSlot
}: {
  value: Date;
  isOverridden: boolean;
  onChange: (date: Date | null) => void;
  onShiftDay: (days: number) => void;
  onSetSlot: (hour: number) => void;
}) {
  return (
    <section className="training-dev-time" data-testid="dev-training-time">
      <div>
        <span className="training-label">Dev week simulator</span>
        <strong>{value.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" })} · {value.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" })}</strong>
        <small>{isOverridden ? "Training saves use this simulated time." : "Using real time."}</small>
      </div>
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
      </div>
    </section>
  );
}

type GuidedWorkoutScreenProps = {
  workout: WorkoutSession;
  activeRestTimer: ActiveRestTimer | null;
  activeRestRemainingSec: number;
  nextSetSuggestions: Record<string, NextSetSuggestionState>;
  workoutAiResponse: CoachDraftResponse | null;
  workoutAiBusy: boolean;
  workoutAiNotice: string | null;
  workoutAiCanApply: boolean;
  coachChatMessages: CoachChatMessage[];
  coachChatBusy: boolean;
  coachChatNotice: string | null;
  onAddSet: (entryId: string, type?: SetType, initial?: Partial<SetEntry>) => string | undefined;
  onDuplicateSet: (entryId: string) => string | undefined;
  onUpdateSet: (entryId: string, setId: string, patch: Partial<SetEntry>) => void;
  onStartRest: (entry: ExerciseEntry, set: SetEntry, setNumber: number) => void;
  onSuggestNextSet: (entry: ExerciseEntry) => void;
  onClearNextSet: (entryId: string) => void;
  onApplyNextSet: (entryId: string, suggestion: NextSetCoachResponse) => string | undefined;
  onPauseRest: () => void;
  onSkipRest: () => void;
  onAddRestTime: (seconds: number) => void;
  onCompleteRest: () => void;
  onOpenReplaceExercise: (entry: ExerciseEntry, sourceExercise: Exercise, initialTab?: ExercisePickerTab) => void;
  onOpenAddExercise: (afterEntryId?: string, sourceExerciseId?: string) => void;
  onRefineWorkoutWithAi: () => void;
  onAskCoachChat: (question: string, activeWorkout?: WorkoutSession, activeExerciseId?: string) => void;
  onApplyWorkoutAi: () => void;
  onSkip: (entryId: string) => void;
  onFinish: (postSession?: WorkoutSession["postSession"]) => void;
  onReset: () => void;
};

function GuidedWorkoutScreen({
  workout,
  activeRestTimer,
  activeRestRemainingSec,
  nextSetSuggestions,
  workoutAiResponse,
  workoutAiBusy,
  workoutAiNotice,
  workoutAiCanApply,
  coachChatMessages,
  coachChatBusy,
  coachChatNotice,
  onAddSet,
  onDuplicateSet,
  onUpdateSet,
  onStartRest,
  onSuggestNextSet,
  onClearNextSet,
  onApplyNextSet,
  onPauseRest,
  onSkipRest,
  onAddRestTime,
  onCompleteRest,
  onOpenReplaceExercise,
  onOpenAddExercise,
  onRefineWorkoutWithAi,
  onAskCoachChat,
  onApplyWorkoutAi,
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
  const previewRequestTokens = useRef<Record<string, string>>({});
  const visibleEntries = getVisibleEntries(workout);
  const flowUnits = groupWorkoutEntries(visibleEntries);
  const activeUnit = flowUnits.find((unit) => unit.entries.some((entry) => entry.id === flow.activeEntryId)) ?? flowUnits[0];
  const activeEntry = getPreferredGroupEntry(activeUnit, flow.activeEntryId);
  const activeExercise = activeEntry ? exerciseById.get(activeEntry.exerciseId) : undefined;
  const activePreviewState = activeExercise ? previewStates[activeExercise.id] : undefined;
  const activeIsCardio = activeExercise?.category === "cardio";
  const activeUnitIndex = activeUnit ? flowUnits.findIndex((unit) => unit.id === activeUnit.id) : -1;
  const activeGroup = activeUnit?.type === "superset" ? activeUnit.entries : [];
  const nextSupersetLeg = activeEntry ? getNextSupersetLeg(workout, activeEntry) : undefined;
  const nextVisibleEntry = getPreferredGroupEntry(getNextWorkoutGroup(flowUnits, activeEntry?.id));
  const allWorkDone = visibleEntries.every((entry) => entry.sets.filter(setIsLogged).length >= entry.plannedSets);
  const firstFlowEntryId = flowUnits[0]?.entries[0]?.id;

  useEffect(() => {
    writeWorkoutFlow(flow);
  }, [flow]);

  const updateFlow = (patch: Partial<WorkoutFlowState>) => {
    setFlow((current) => ({
      ...current,
      ...patch,
      workoutSessionId: workout.id,
      lastUpdatedAt: new Date().toISOString()
    }));
  };

  const startWorkout = () => {
    updateFlow({
      phase: "warmup",
      activeEntryId: firstFlowEntryId,
      expandedSetId: null,
      startedAt: new Date().toISOString(),
      warmupDone: false
    });
  };

  const completeWarmup = () => {
    updateFlow({
      phase: "exercise",
      activeEntryId: firstFlowEntryId,
      expandedSetId: null,
      warmupDone: true
    });
  };

  const startEntry = (entryId: string) => {
    updateFlow({
      phase: "exercise",
      activeEntryId: entryId,
      expandedSetId: null
    });
  };

  const startFlowUnit = (unit: WorkoutEntryGroup) => {
    const entry = getPreferredGroupEntry(unit, flow.activeEntryId);
    if (entry) {
      startEntry(entry.id);
    }
  };

  const startEditableSet = (entry: ExerciseEntry, initial?: Partial<SetEntry>) => {
    const exercise = exerciseById.get(entry.exerciseId);
    const cardioDefaults =
      exercise?.category === "cardio"
        ? {
            durationMin: initial?.durationMin ?? entry.targetRepRange[0],
            reps: initial?.reps ?? initial?.durationMin ?? entry.targetRepRange[0],
            effort: initial?.effort ?? Math.round(entry.targetRpe ?? 5),
            rpe: initial?.rpe ?? Math.round(entry.targetRpe ?? 5),
            rir: undefined,
            weightKg: undefined
          }
        : {};
    const setId = onAddSet(entry.id, initial?.type ?? "working", { ...cardioDefaults, ...initial });
    if (setId) {
      updateFlow({ phase: "exercise", activeEntryId: entry.id, expandedSetId: setId });
    }
  };

  const duplicateLastSet = (entry: ExerciseEntry) => {
    const setId = onDuplicateSet(entry.id);
    if (setId) {
      updateFlow({ phase: "exercise", activeEntryId: entry.id, expandedSetId: setId });
    }
  };

  const saveSet = (entry: ExerciseEntry, set: SetEntry, setNumber: number) => {
    const completedAt = new Date().toISOString();
    const completedSet = { ...set, completedAt };
    const nextEntry = {
      ...entry,
      sets: entry.sets.map((item) => (item.id === set.id ? completedSet : item))
    };
    const isCardioEntry = exerciseById.get(entry.exerciseId)?.category === "cardio";

    onUpdateSet(entry.id, set.id, { completedAt });
    updateFlow({ activeEntryId: entry.id, expandedSetId: null });

    if (!isCardioEntry) {
      onStartRest(nextEntry, completedSet, setNumber);
    } else if (nextEntry.sets.filter(setIsLogged).length < nextEntry.plannedSets) {
      onSuggestNextSet(nextEntry);
    } else {
      onClearNextSet(entry.id);
    }
  };

  const editSet = (entryId: string, setId: string) => {
    updateFlow({ phase: "exercise", activeEntryId: entryId, expandedSetId: setId });
  };

  const applyNextSet = (entry: ExerciseEntry, suggestion: NextSetCoachResponse) => {
    const setId = onApplyNextSet(entry.id, suggestion);
    if (setId) {
      updateFlow({ phase: "exercise", activeEntryId: entry.id, expandedSetId: setId });
    }
  };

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

  const resetWorkout = () => {
    clearWorkoutFlow();
    setFlow(defaultWorkoutFlow(workout.id));
    onReset();
  };

  const renderSet = (entry: ExerciseEntry, set: SetEntry, index: number) => {
    const editable = flow.expandedSetId === set.id;
    const exercise = exerciseById.get(entry.exerciseId);
    const isCardio = exercise?.category === "cardio";

    if (!editable) {
      return (
        <div className="training-compact-set-row" key={set.id} data-testid={`compact-set-${index + 1}`}>
          <span>{isCardio ? "Cardio" : `Set ${index + 1}`}</span>
          <strong>{isCardio ? formatCardioSummary(set) : formatSetSummary(set)}</strong>
          <button type="button" onClick={() => editSet(entry.id, set.id)}>
            Edit
          </button>
        </div>
      );
    }

    if (isCardio) {
      const duration = set.durationMin ?? set.reps;
      const effort = set.effort ?? set.rpe ?? Math.round(entry.targetRpe ?? 5);

      return (
        <div className="training-set-row training-cardio-log-row" key={set.id}>
          <div className="training-set-number" aria-label={`Cardio log ${index + 1}`}>
            <small>Log</small>
            <strong>{index + 1}</strong>
          </div>
          <label className="training-set-field training-set-field--duration">
            <small>Minutes</small>
            <input
              inputMode="numeric"
              aria-label={`Cardio log ${index + 1} minutes`}
              value={duration}
              onFocus={selectNumericInput}
              onClick={selectNumericInput}
              onChange={(event) => {
                const nextDuration = Number(event.target.value) || 0;
                onUpdateSet(entry.id, set.id, { durationMin: nextDuration, reps: nextDuration });
              }}
            />
          </label>
          <label className="training-set-field training-cardio-effort">
            <small>Effort</small>
            <span>{effort}/10</span>
            <input
              type="range"
              min="1"
              max="10"
              aria-label={`Cardio log ${index + 1} effort`}
              value={effort}
              onChange={(event) => {
                const nextEffort = Math.max(1, Math.min(10, Number(event.target.value) || effort));
                onUpdateSet(entry.id, set.id, { effort: nextEffort, rpe: nextEffort });
              }}
            />
          </label>
          <label className="training-set-field training-set-field--watts">
            <small>Watts</small>
            <input inputMode="numeric" aria-label={`Cardio log ${index + 1} watts`} value={set.watts ?? ""} onFocus={selectNumericInput} onClick={selectNumericInput} onChange={(event) => onUpdateSet(entry.id, set.id, { watts: Number(event.target.value) || undefined })} />
          </label>
          <label className="training-set-field training-set-field--calories">
            <small>Calories</small>
            <input inputMode="numeric" aria-label={`Cardio log ${index + 1} calories`} value={set.calories ?? ""} onFocus={selectNumericInput} onClick={selectNumericInput} onChange={(event) => onUpdateSet(entry.id, set.id, { calories: Number(event.target.value) || undefined })} />
          </label>
          <button type="button" className="training-set-rest-button" onClick={() => saveSet(entry, set, index + 1)} aria-label={`Save cardio log ${index + 1}`}>
            <CheckCircle2 size={16} />
            Save cardio
          </button>
        </div>
      );
    }

    return (
      <div className="training-set-row" key={set.id}>
        <div className="training-set-number" aria-label={`Set ${index + 1}`}>
          <small>Set</small>
          <strong>{index + 1}</strong>
        </div>
        <label className="training-set-field training-set-field--type">
          <small>Type</small>
          <select value={set.type} onChange={(event) => onUpdateSet(entry.id, set.id, { type: event.target.value as SetType })} aria-label={`Set ${index + 1} type`}>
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
        <label className="training-set-field training-set-field--load">
          <small>Load · kg</small>
          <span className="training-unit-input">
            <input inputMode="decimal" aria-label={`Set ${index + 1} load in kg`} value={set.weightKg ?? ""} onFocus={selectNumericInput} onClick={selectNumericInput} onChange={(event) => onUpdateSet(entry.id, set.id, { weightKg: Number(event.target.value) || undefined })} />
          </span>
        </label>
        <label className="training-set-field training-set-field--reps">
          <small>Reps</small>
          <input inputMode="numeric" aria-label={`Set ${index + 1} reps`} value={set.reps} onFocus={selectNumericInput} onClick={selectNumericInput} onChange={(event) => onUpdateSet(entry.id, set.id, { reps: Number(event.target.value) || 0 })} />
        </label>
        <label className="training-set-field training-set-field--rir">
          <small>RIR</small>
          <input inputMode="numeric" aria-label={`Set ${index + 1} reps in reserve`} value={set.rir ?? ""} onFocus={selectNumericInput} onClick={selectNumericInput} onChange={(event) => onUpdateSet(entry.id, set.id, { rir: Number(event.target.value) })} />
        </label>
        <button type="button" className={`training-pain-button ${set.pain ? "is-warning" : ""}`} onClick={() => onUpdateSet(entry.id, set.id, { pain: !set.pain })} aria-label={`Set ${index + 1} pain flag`} aria-pressed={set.pain}>
          <small>Pain</small>
          <span>{set.pain ? "Pain" : "No pain"}</span>
        </button>
        <button type="button" className="training-set-rest-button" onClick={() => saveSet(entry, set, index + 1)} aria-label={`Save set ${index + 1}`}>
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
        <button type="button" className={`training-pain-button ${saunaColdPlanned ? "is-active" : ""}`} aria-pressed={saunaColdPlanned} onClick={() => setSaunaColdPlanned((current) => !current)}>
          <small>Recovery</small>
          <span>{saunaColdPlanned ? "Sauna/cold planned" : "No sauna/cold"}</span>
        </button>
      </section>

      <button type="button" className="training-finish-button" onClick={() => onFinish({ sessionRpe: postRpe, pain: postPain, energyAfter, saunaColdPlanned })}>
        <CheckCircle2 size={19} />
        Finish session
      </button>
    </>
  );

  return (
    <section className="training-screen" data-testid="workout-screen">
      <div className="training-section-heading">
        <div>
          <span className="training-label">Today&apos;s workout</span>
          <h2>{flow.phase === "idle" ? "Start, warm up, then log one exercise at a time" : activeExercise?.name ?? "Guided workout"}</h2>
          {workout.notes ? <p>{workout.notes}</p> : null}
          <div className="training-meta-row">
            <span>Session {workout.sameDaySequence ?? 1}</span>
            <span>{workout.sessionSlot ?? "today"}</span>
            <span>{workout.sessionIntent ?? "strength"}</span>
          </div>
        </div>
        <div className="training-heading-actions">
          <button type="button" className="training-ghost-button" data-testid="add-exercise" onClick={() => onOpenAddExercise(activeEntry?.id, activeExercise?.id)}>
            <Plus size={17} />
            Add exercise
          </button>
          <button type="button" className="training-ghost-button" data-testid="workout-ai-check" onClick={onRefineWorkoutWithAi} disabled={workoutAiBusy}>
            <Brain size={17} />
            {workoutAiBusy ? "Checking..." : "Ask AI"}
          </button>
          <button type="button" className="training-ghost-button" onClick={resetWorkout}>
            <RotateCcw size={17} />
            Reset
          </button>
        </div>
      </div>

      <CoachChatPanel
        messages={coachChatMessages}
        busy={coachChatBusy}
        notice={coachChatNotice}
        title="Coach chat"
        subtitle={activeExercise ? `Ask about ${activeExercise.name}, fatigue, technique, or what to log.` : "Ask about this workout, fatigue, technique, or what to log."}
        onAsk={(question) => onAskCoachChat(question, workout, activeExercise?.id)}
      />

      {(workoutAiBusy || workoutAiNotice || workoutAiResponse) ? (
        <WorkoutAiReviewPanel
          response={workoutAiResponse}
          notice={workoutAiNotice}
          busy={workoutAiBusy}
          canApply={workoutAiCanApply}
          onApply={onApplyWorkoutAi}
        />
      ) : null}

      {flow.phase === "idle" ? (
        <section className="training-flow-hero">
          <div>
            <span className="training-label">Ready</span>
            <h3>{workout.sessionType} · {estimateWorkoutDuration(workout)} min</h3>
            <p>{workout.exercises.length} exercises planned. The logger will show one active set at a time and collapse completed sets into compact rows.</p>
          </div>
          <button type="button" className="training-primary-button" onClick={startWorkout}>
            <PlayCircle size={18} />
            Start workout
          </button>
        </section>
      ) : null}

      <div className="training-flow-shell">
        <aside className="training-flow-timeline" aria-label="Workout exercise flow">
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
              <button key={unit.id} type="button" className={active ? "is-active" : ""} onClick={() => startFlowUnit(unit)}>
                <span>{index + 1}</span>
                <strong>{label}</strong>
                <small>{detail}</small>
              </button>
            );
          })}
        </aside>

        <div className="training-flow-main">
          {flow.phase === "warmup" ? (
            <section className="training-warmup-card training-warmup-card--guided" data-testid="guided-warmup">
              <Clock3 size={20} />
              <div>
                <span className="training-label">Warmup</span>
                <strong>Raise temperature, then ramp the first lift</strong>
                <p>5-8 min easy cardio, band pull-aparts 2 x 15-20, external rotations 1-2 x 15, then a few light ramp sets by feel. No logging needed here.</p>
                <div className="training-card-actions">
                  <button type="button" className="training-primary-button" onClick={completeWarmup}>
                    I&apos;m done with warmup
                  </button>
                  <button type="button" onClick={() => updateFlow({ phase: "exercise", warmupDone: false, activeEntryId: firstFlowEntryId })}>
                    Skip warmup
                  </button>
                </div>
              </div>
            </section>
          ) : null}

          {flow.phase === "exercise" && activeEntry && activeExercise ? (
            <article className={`training-exercise-card training-exercise-card--active ${activeEntry.skipped ? "is-skipped" : ""}`} data-testid={`exercise-card-${activeExercise.id}`} data-exercise-id={activeExercise.id}>
              <div className="training-exercise-card__top">
                <div>
                  <span>{activeGroup.length > 1 ? "exercise: superset" : activeExercise.category}</span>
                  <h3>{activeExercise.name}</h3>
                  <p>
                    {activeGroup.length > 1
                      ? `Part of ${activeGroup.map(getEntryLabel).join(" + ")} · current leg ${activeEntry.plannedSets} sets · ${activeEntry.targetRepRange[0]}-${activeEntry.targetRepRange[1]} reps`
                      : activeIsCardio
                      ? `${activeEntry.plannedSets} cardio log · ${activeEntry.targetRepRange[0]}-${activeEntry.targetRepRange[1]} min · effort ${Math.round(activeEntry.targetRpe ?? 5)}/10`
                      : `${activeEntry.plannedSets} sets · ${activeEntry.targetRepRange[0]}-${activeEntry.targetRepRange[1]} reps · rest ${activeEntry.supersetRestSeconds ?? suggestRestSeconds(activeExercise, "working", activeEntry.trainingFocus)} sec`}
                  </p>
                  <div className="training-focus-row">
                    <span>{formatTrainingFocus(activeEntry.trainingFocus)}</span>
                    {activeEntry.supersetGroupId ? <span>paired work</span> : null}
                    <span>{activeUnitIndex + 1}/{flowUnits.length}</span>
                  </div>
                </div>
                <div className="training-exercise-card__tools">
                  <button type="button" className="training-swap-button" data-testid={`preview-${activeExercise.id}`} onClick={() => loadPreview(activeExercise)} aria-label={`${activePreviewState ? "Hide" : "Show"} preview for ${activeExercise.name}`}>
                    {activePreviewState ? <EyeOff size={18} /> : <Eye size={18} />}
                    <span>{activePreviewState ? "Hide preview" : "Preview"}</span>
                  </button>
                  <button type="button" className="training-swap-button" data-testid={`machine-taken-${activeExercise.id}`} onClick={() => onOpenReplaceExercise(activeEntry, activeExercise, "similar")} aria-label={`Change ${activeExercise.name}`}>
                    <Shuffle size={18} />
                    <span>Change exercise</span>
                  </button>
                </div>
              </div>

              {activeGroup.length > 1 ? (
                <div className="training-superset-flow-card" data-testid="superset-group">
                  <div>
                    <span className="training-label">Exercise: superset</span>
                    <strong>{activeGroup.map(getEntryLabel).join(" + ")}</strong>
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
                            {logged}/{entry.plannedSets} sets · {entry.targetRepRange[0]}-{entry.targetRepRange[1]} reps
                          </small>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : null}

              {activePreviewState ? <ExercisePreviewPanel state={activePreviewState} fallbackExercise={activeExercise} /> : null}

              <div className="training-exercise-recommendation" data-priority={activeEntry.musclePriority ?? "maintenance"}>
                <div>
                  <span>Suggested today</span>
                  <strong>
                    {activeIsCardio
                      ? `${activeEntry.targetRepRange[0]}-${activeEntry.targetRepRange[1]} min · effort ${Math.round(activeEntry.targetRpe ?? 5)}/10`
                      : `${activeEntry.recommendedWeightKg ? `${activeEntry.recommendedWeightKg} kg` : "Choose by feel"} · ${activeEntry.targetRepRange[0]}-${activeEntry.targetRepRange[1]} reps`}
                  </strong>
                  <small>
                    {activeExercise.primaryMuscles.map((muscle) => muscleLabels[muscle]).slice(0, 3).join(" / ") || "General conditioning"} · {activeEntry.intensityZone ?? "moderate"}
                    {activeIsCardio ? "" : ` · target ${activeEntry.targetRir ?? 2} RIR / RPE ${activeEntry.targetRpe ?? 8}`}
                  </small>
                </div>
                <div>
                  <span>{activeEntry.musclePriority === "gap" ? "Coverage gap" : activeEntry.musclePriority === "protected" ? "Protected" : activeEntry.musclePriority === "anchor" ? "Anchor" : "Why included"}</span>
                  <p>{activeEntry.whyIncluded}</p>
                  {activeEntry.whyReduced ? <p className="is-warning">{activeEntry.whyReduced}</p> : null}
                </div>
              </div>

              {activeEntry.weightReason || activeEntry.progressionRule ? (
                <div className="training-coach-rule">
                  {activeEntry.weightReason ? <p>{activeEntry.weightReason}</p> : null}
                  {activeEntry.progressionRule ? <p>{activeEntry.progressionRule}</p> : null}
                </div>
              ) : null}

              <div className="training-set-list">
                <p className="training-rir-help">{activeIsCardio ? "Log cardio once with minutes, effort, and optional watts or calories." : "RIR = reps left in reserve. Saved sets collapse; tap Edit to change one."}</p>
                {activeEntry.sets.length === 0 ? <p className="training-empty">{activeIsCardio ? "No cardio logged yet. Add one simple effort log when finished." : "No sets logged yet. Start the first working set from the suggested load, reps, and target RIR."}</p> : null}
                {activeEntry.sets.map((set, index) => renderSet(activeEntry, set, index))}
              </div>

              {activeRestTimer?.exerciseEntryId === activeEntry.id ? (
                <RestTimer
                  timer={activeRestTimer}
                  remainingSec={activeRestRemainingSec}
                  onPause={onPauseRest}
                  onSkip={onSkipRest}
                  onAddThirty={() => onAddRestTime(30)}
                  onDone={onCompleteRest}
                />
              ) : null}

              <WorkoutNextActions
                workout={workout}
                entry={activeEntry}
                nextSupersetLeg={nextSupersetLeg}
                nextVisibleEntry={nextVisibleEntry}
                expandedSetId={flow.expandedSetId}
                allWorkDone={allWorkDone}
                nextSetState={nextSetSuggestions[activeEntry.id]}
                isCardio={activeIsCardio}
                onStartSet={() => startEditableSet(activeEntry)}
                onDuplicate={() => duplicateLastSet(activeEntry)}
                onRestLast={() => {
                  const set = activeEntry.sets.at(-1);
                  if (set) {
                    onStartRest(activeEntry, set, activeEntry.sets.length);
                  }
                }}
                onStartNextSuperset={() => startNextSuperset(activeEntry)}
                onStartNextRound={() => startNextRound(activeEntry)}
                onMoveNext={moveToNextEntry}
                onSkip={() => {
                  onSkip(activeEntry.id);
                  moveToNextEntry();
                }}
                onSuggestNext={() => onSuggestNextSet(activeEntry)}
                onApplyNext={(suggestion) => applyNextSet(activeEntry, suggestion)}
                onPostSession={() => updateFlow({ phase: "postSession", expandedSetId: null })}
              />

              {activeEntry.sets.some((set) => set.type === "dropset") && !activeExercise.suitableForDropsets ? (
                <p className="training-set-warning" data-testid={`dropset-warning-${activeExercise.id}`}>
                  Dropsets are better kept for low-risk accessories. Treat this as optional caution and keep the main lift clean.
                </p>
              ) : null}

              {activeEntry.sets.length > 0 ? <p className="training-progression">{recommendProgression(activeExercise, activeEntry)}</p> : null}
            </article>
          ) : null}

          {flow.phase === "postSession" ? renderPostSession() : null}
        </div>
      </div>
    </section>
  );
}

function WorkoutAiReviewPanel({
  response,
  notice,
  busy,
  canApply,
  onApply
}: {
  response: CoachDraftResponse | null;
  notice: string | null;
  busy: boolean;
  canApply: boolean;
  onApply: () => void;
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

function FormattedAiText({ text }: { text: string }) {
  const nodes: ReactNode[] = [];
  const boldPattern = /\*\*([^*]+?)\*\*/g;
  let lastIndex = 0;
  let key = 0;

  const pushPlainText = (value: string) => {
    if (!value) {
      return;
    }

    value.split(/\n/).forEach((part, index) => {
      if (index > 0) {
        nodes.push(<br key={`br-${key++}`} />);
      }
      if (part) {
        nodes.push(part);
      }
    });
  };

  for (const match of text.matchAll(boldPattern)) {
    pushPlainText(text.slice(lastIndex, match.index));
    nodes.push(
      <strong key={`strong-${key++}`} className="training-ai-mark">
        {match[1]}
      </strong>
    );
    lastIndex = match.index + match[0].length;
  }

  pushPlainText(text.slice(lastIndex));
  return <>{nodes.length > 0 ? nodes : text}</>;
}

function CoachChatPanel({
  messages,
  busy,
  notice,
  title,
  subtitle,
  onAsk
}: {
  messages: CoachChatMessage[];
  busy: boolean;
  notice: string | null;
  title: string;
  subtitle: string;
  onAsk: (question: string) => void | Promise<void>;
}) {
  const [draft, setDraft] = useState("");
  const visibleMessages = messages.slice(-6);

  const submit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const question = draft.trim();
    if (!question || busy) {
      return;
    }

    setDraft("");
    void onAsk(question);
  };

  return (
    <section className="training-coach-chat" data-testid="coach-chat-panel">
      <div className="training-coach-chat__heading">
        <div>
          <span className="training-label">Coach chat</span>
          <strong>{title}</strong>
          <p>{subtitle}</p>
        </div>
        <MessageCircle size={21} />
      </div>

      {visibleMessages.length > 0 ? (
        <div className="training-coach-chat__messages" aria-live="polite">
          {visibleMessages.map((message) => (
            <article key={message.id} data-role={message.role}>
              {message.role === "user" ? (
                <p>{message.question}</p>
              ) : message.response ? (
                <>
                  <p className="training-coach-chat__lead"><FormattedAiText text={message.response.whatToDoNow} /></p>
                  <div>
                    <span>Why</span>
                    {message.response.why.slice(0, 3).map((item) => <p key={item}><FormattedAiText text={item} /></p>)}
                  </div>
                  <div className="training-coach-chat__answer-grid">
                    <span><FormattedAiText text={message.response.howHard} /></span>
                    <span><FormattedAiText text={message.response.howToLog} /></span>
                  </div>
                  {message.response.whatToAvoid.length > 0 ? (
                    <div className="training-coach-chat__chips">
                      {message.response.whatToAvoid.slice(0, 4).map((item) => <span key={item}><FormattedAiText text={item} /></span>)}
                    </div>
                  ) : null}
                  {message.response.cautions.slice(0, 2).map((item) => <p key={item} className="is-warning"><FormattedAiText text={item} /></p>)}
                  {message.response.followUpQuestion ? <p><FormattedAiText text={message.response.followUpQuestion} /></p> : null}
                </>
              ) : (
                <p>{message.text ? <FormattedAiText text={message.text} /> : null}</p>
              )}
            </article>
          ))}
        </div>
      ) : null}

      <form className="training-coach-chat__form" onSubmit={submit}>
        <label>
          Ask coach
          <textarea
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            placeholder="I feel tired. Should I keep going?"
            rows={2}
            aria-label="Ask coach chat"
          />
        </label>
        <button type="submit" className="training-primary-button" disabled={busy || !draft.trim()} data-testid="coach-chat-submit">
          <Send size={17} />
          {busy ? "Asking..." : "Ask"}
        </button>
      </form>
      {notice ? <p className="training-coach-chat__notice">{notice}</p> : null}
    </section>
  );
}

function ExercisePickerModal({
  state,
  workout,
  onClose,
  onSelect
}: {
  state: ExercisePickerState;
  workout: WorkoutSession;
  onClose: () => void;
  onSelect: (exerciseId: string) => void;
}) {
  const [activeTab, setActiveTab] = useState<ExercisePickerTab>(state.initialTab);
  const [query, setQuery] = useState("");
  const sourceExercise = state.sourceExerciseId ? exerciseById.get(state.sourceExerciseId) : undefined;
  const currentExerciseIds = new Set(workout.exercises.map((entry) => entry.exerciseId));
  const similarContext = sourceExercise?.goals.includes("strength") ? { preferSameEquipment: true, goal: "strength" as const } : { preferSameEquipment: true };

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  const similarOptions = sourceExercise
    ? suggestSubstitutions(sourceExercise, exercises, similarContext).map((suggestion) => ({
        exercise: suggestion.exercise,
        reason: `${suggestion.reason} Use ${suggestion.adjustedRepRange[0]}-${suggestion.adjustedRepRange[1]} reps.`
      }))
    : [];
  const normalizedQuery = query.trim().toLowerCase();
  const allOptions = exercises
    .filter((exercise) => {
      if (!normalizedQuery) {
        return true;
      }

      return `${exercise.name} ${exercise.category} ${exercise.movementPattern} ${exercise.primaryMuscles.join(" ")} ${exercise.secondaryMuscles.join(" ")} ${exercise.equipment.join(" ")}`
        .toLowerCase()
        .includes(normalizedQuery);
    })
    .map((exercise) => ({
      exercise,
      reason: `${exercise.category} · ${exercise.suggestedRepRange[0]}-${exercise.suggestedRepRange[1]} reps · ${exercise.equipment.join(", ")}`
    }));
  const options = activeTab === "similar" ? similarOptions : allOptions;
  const title = state.mode === "replace" ? "Change exercise" : "Add exercise";
  const subtitle =
    state.mode === "replace"
      ? sourceExercise
        ? `Replace ${sourceExercise.name}. Similar keeps the pattern; All lets you choose anything.`
        : "Choose a replacement from the active exercise library."
      : "Add any exercise from the active library. Favorites added later will appear here too.";

  return (
    <div className="training-picker-overlay" role="presentation" onMouseDown={(event) => {
      if (event.currentTarget === event.target) {
        onClose();
      }
    }}>
      <section className="training-picker-dialog" role="dialog" aria-modal="true" aria-labelledby="exercise-picker-title" data-testid="exercise-picker-modal">
        <div className="training-picker-header">
          <div>
            <span className="training-label">{state.mode === "replace" ? "Swap" : "Workout builder"}</span>
            <h2 id="exercise-picker-title">{title}</h2>
            <p>{subtitle}</p>
          </div>
          <button type="button" className="training-ghost-button" onClick={onClose}>
            Close
          </button>
        </div>

        <div className="training-picker-tabs" role="tablist" aria-label="Exercise picker mode">
          <button type="button" role="tab" aria-selected={activeTab === "similar"} className={activeTab === "similar" ? "is-active" : ""} data-testid="exercise-picker-tab-similar" onClick={() => setActiveTab("similar")} disabled={!sourceExercise}>
            Similar
          </button>
          <button type="button" role="tab" aria-selected={activeTab === "all"} className={activeTab === "all" ? "is-active" : ""} data-testid="exercise-picker-tab-all" onClick={() => setActiveTab("all")}>
            All
          </button>
        </div>

        {activeTab === "all" ? (
          <label className="training-picker-search">
            <span>Search exercises</span>
            <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Exercise, muscle, equipment" aria-label="Search exercises" />
          </label>
        ) : null}

        <div className="training-picker-list">
          {options.length === 0 ? (
            <p className="training-empty">{activeTab === "similar" ? "No close substitutions found. Use All to choose freely." : "No exercises match that search."}</p>
          ) : null}
          {options.slice(0, 80).map(({ exercise, reason }) => {
            const isSource = sourceExercise?.id === exercise.id;
            const alreadyInWorkout = currentExerciseIds.has(exercise.id);

            return (
              <button
                key={exercise.id}
                type="button"
                className="training-picker-option"
                data-testid={`exercise-picker-option-${exercise.id}`}
                onClick={() => onSelect(exercise.id)}
                disabled={state.mode === "replace" && isSource}
              >
                <span>
                  <strong>{exercise.name}</strong>
                  <small>{reason}</small>
                </span>
                <span className="training-picker-option__meta">
                  {alreadyInWorkout ? <em>in workout</em> : null}
                  {exercise.mainLift ? <em>main</em> : null}
                  <em>{exercise.riskLevel}</em>
                </span>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
}

function WorkoutNextActions({
  workout,
  entry,
  nextSupersetLeg,
  nextVisibleEntry,
  expandedSetId,
  allWorkDone,
  nextSetState,
  isCardio,
  onStartSet,
  onDuplicate,
  onRestLast,
  onStartNextSuperset,
  onStartNextRound,
  onMoveNext,
  onSkip,
  onSuggestNext,
  onApplyNext,
  onPostSession
}: {
  workout: WorkoutSession;
  entry: ExerciseEntry;
  nextSupersetLeg?: ExerciseEntry;
  nextVisibleEntry?: ExerciseEntry;
  expandedSetId?: string | null;
  allWorkDone: boolean;
  nextSetState?: NextSetSuggestionState;
  isCardio?: boolean;
  onStartSet: () => void;
  onDuplicate: () => void;
  onRestLast: () => void;
  onStartNextSuperset: () => void;
  onStartNextRound: () => void;
  onMoveNext: () => void;
  onSkip: () => void;
  onSuggestNext: () => void;
  onApplyNext: (suggestion: NextSetCoachResponse) => void;
  onPostSession: () => void;
}) {
  const loggedSets = entry.sets.filter(setIsLogged).length;
  const hasOpenSet = Boolean(expandedSetId);
  const lastSet = entry.sets.at(-1);
  const nextSet = nextSetState?.response;
  const canSuggestNextSet = !isCardio && loggedSets < entry.plannedSets;
  const nextSupersetLoggedSets = nextSupersetLeg ? getEntryLoggedCount(nextSupersetLeg) : 0;
  const nextSupersetIsBehind = nextSupersetLeg ? loggedSets > nextSupersetLoggedSets && nextSupersetLoggedSets < nextSupersetLeg.plannedSets : false;
  const firstSupersetLeg = getSupersetEntries(workout, entry)[0];
  const canStartNextRound = Boolean(!nextSupersetLeg && firstSupersetLeg && getEntryLoggedCount(firstSupersetLeg) < firstSupersetLeg.plannedSets && loggedSets > 0);

  return (
    <div className="training-flow-actions">
      {!hasOpenSet ? (
        <div className="training-flow-actions__primary">
          {nextSupersetLeg && nextSupersetIsBehind ? (
            <button type="button" className="training-primary-button" onClick={onStartNextSuperset}>
              <Shuffle size={17} />
              Start next
            </button>
          ) : canStartNextRound && firstSupersetLeg ? (
            <button type="button" className="training-primary-button" onClick={onStartNextRound}>
              <Shuffle size={17} />
              Start next round
            </button>
          ) : loggedSets < entry.plannedSets ? (
            <button type="button" className="training-primary-button" data-testid={`add-set-${getEntryLabel(entry).toLowerCase().replace(/[^a-z0-9]+/g, "-")}`} onClick={onStartSet}>
              <Plus size={17} />
              {isCardio ? "Log cardio" : `Set ${entry.sets.length + 1}`}
            </button>
          ) : allWorkDone ? (
            <button type="button" className="training-primary-button" onClick={onPostSession}>
              <CheckCircle2 size={17} />
              Post-session check
            </button>
          ) : (
            <button type="button" className="training-primary-button" onClick={onMoveNext}>
              Next exercise
            </button>
          )}

          {nextSupersetLeg && nextSupersetIsBehind ? (
            <div className="training-flow-next">
              <span>Next in superset: {getEntryLabel(nextSupersetLeg)}</span>
            </div>
          ) : null}

          {canStartNextRound && firstSupersetLeg ? (
            <div className="training-flow-next">
              <span>Next round: {getEntryLabel(firstSupersetLeg)}</span>
            </div>
          ) : null}

          {!nextSupersetIsBehind && loggedSets >= entry.plannedSets && nextVisibleEntry ? (
            <div className="training-flow-next">
              <span>Next exercise: {getEntryLabel(nextVisibleEntry)}</span>
              <button type="button" onClick={onMoveNext}>
                Continue
              </button>
            </div>
          ) : null}
        </div>
      ) : null}

      <div className="training-card-actions">
        {!isCardio ? (
          <>
            <button type="button" onClick={onDuplicate} disabled={entry.sets.length === 0}>
              <Copy size={17} />
              Duplicate last
            </button>
            <button type="button" data-testid={`start-rest-${getEntryLabel(entry).toLowerCase().replace(/[^a-z0-9]+/g, "-")}`} onClick={onRestLast} disabled={!lastSet}>
              <TimerReset size={17} />
              Rest last
            </button>
          </>
        ) : null}
        <button type="button" onClick={onSkip}>
          <SkipForward size={17} />
          Skip exercise
        </button>
        {canSuggestNextSet ? (
          <button type="button" data-testid={`suggest-next-set-${getEntryLabel(entry).toLowerCase().replace(/[^a-z0-9]+/g, "-")}`} onClick={onSuggestNext}>
            <Zap size={17} />
            Suggest next set
          </button>
        ) : null}
        <button type="button" onClick={onPostSession}>
          <CheckCircle2 size={17} />
          Post-session check
        </button>
      </div>

      {canSuggestNextSet && nextSetState ? (
        <div className="training-next-set-panel" data-testid={`next-set-suggestion-${getEntryLabel(entry).toLowerCase().replace(/[^a-z0-9]+/g, "-")}`} data-source={nextSet?.source ?? "rules"}>
          <div>
            <span className="training-label">Next set suggestion</span>
            <strong>
              {nextSetState.busy ? "Checking..." : `${nextSet?.recommendedWeightKg ? `${nextSet.recommendedWeightKg} kg · ` : ""}${nextSet?.targetReps ?? entry.targetRepRange[1]} reps · ${nextSet?.targetRir ?? entry.targetRir ?? 2} RIR`}
            </strong>
            {nextSet?.reason ? <p>{nextSet.reason}</p> : null}
            {nextSet?.caution ? <p className="is-warning">{nextSet.caution}</p> : null}
          </div>
          {nextSet ? (
            <button type="button" onClick={() => onApplyNext(nextSet)}>
              Apply
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

function ExercisePreviewPanel({ state, fallbackExercise }: { state: ExercisePreviewState; fallbackExercise: Exercise }) {
  const preview = state.response?.preview;
  const instructions = preview?.instructions.length ? preview.instructions : fallbackExercise.techniqueCues;
  const hasMedia = Boolean(state.busy || preview?.videoUrl || preview?.imageUrl);
  const sourceLabel = preview?.source === "freeExerciseDb" ? "Free Exercise DB" : preview?.source === "wger" ? "wger" : "Local cues";

  return (
    <section className={`training-preview-panel ${hasMedia ? "" : "training-preview-panel--text-only"}`} data-testid={`exercise-preview-${fallbackExercise.id}`}>
      {hasMedia ? (
        <div className="training-preview-panel__media">
          {state.busy ? (
            <div className="training-preview-panel__placeholder">Loading preview...</div>
          ) : preview?.videoUrl ? (
            <video src={preview.videoUrl} controls preload="metadata" playsInline poster={preview.imageUrl} />
          ) : preview?.imageUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={preview.imageUrl} alt={`${preview.title} exercise preview`} loading="lazy" />
          ) : null}
        </div>
      ) : null}
      <div>
        <span className="training-label">{hasMedia ? "Exercise preview" : "Technique cues"}</span>
        <strong>{preview?.title ?? fallbackExercise.name}</strong>
        <ul>
          {instructions.slice(0, 4).map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
        {preview?.externalUrl ? (
          <a className="training-preview-link" href={preview.externalUrl} target="_blank" rel="noreferrer">
            {preview.externalLabel ?? "Open exercise guide"}
          </a>
        ) : null}
        <small>{preview?.attribution ? `${preview.attribution}${preview.licenseTitle ? ` · ${preview.licenseTitle}` : ""}` : sourceLabel}</small>
      </div>
    </section>
  );
}

function RestTimer({
  timer,
  remainingSec,
  onPause,
  onSkip,
  onAddThirty,
  onDone
}: {
  timer: ActiveRestTimer;
  remainingSec: number;
  onPause: () => void;
  onSkip: () => void;
  onAddThirty: () => void;
  onDone: () => void;
}) {
  const elapsed = Math.max(0, timer.durationSec - remainingSec);
  const progress = timer.durationSec > 0 ? Math.max(0, Math.min(100, (elapsed / timer.durationSec) * 100)) : 0;

  return (
    <section className="training-rest-timer" data-testid={`rest-timer-${timer.exerciseEntryId}`}>
      <div>
        <span>Resting after {timer.exerciseName} - Set {timer.setNumber}</span>
        <strong>{formatRestTime(remainingSec)} remaining</strong>
      </div>
      <div className="training-rest-timer__bar" aria-hidden="true">
        <i style={{ width: `${progress}%` }} />
      </div>
      <div className="training-rest-timer__actions">
        <button type="button" onClick={onPause}>
          {timer.status === "paused" ? "Resume" : "Pause"}
        </button>
        <button type="button" onClick={onSkip}>
          Skip
        </button>
        <button type="button" onClick={onAddThirty}>
          Add 30 sec
        </button>
        <button type="button" onClick={onDone}>
          Done
        </button>
      </div>
    </section>
  );
}

function LibraryScreen({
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

  const submitAiPrompt = (event: React.FormEvent<HTMLFormElement>) => {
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
          <span className="training-label">Exercise library</span>
          <h2>Find swaps by pattern, muscle, fatigue, and equipment</h2>
          <p>{customExerciseCount > 0 ? `${customExerciseCount} custom exercise${customExerciseCount === 1 ? "" : "s"} saved locally.` : "Add custom exercises after AI drafts them for review."}</p>
        </div>
      </div>

      <section className="training-library-ai" data-testid="library-ai-panel">
        <div className="training-library-ai__heading">
          <div>
            <span className="training-label">AI exercise builder</span>
            <strong>Add a library exercise</strong>
            <p>Describe the movement, equipment, and what you want it for. AI drafts only; you choose whether to save.</p>
          </div>
          <Brain size={21} />
        </div>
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
      </section>

      <input className="training-search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search exercise, muscle, equipment" />
      <div className="training-library-layout">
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
        <article className="training-panel training-library-detail">
          <span className="training-label">{selected.category}</span>
          <h2>{selected.name}</h2>
          <p>{selected.techniqueCues.join(" · ")}</p>
          <div className="training-chip-row">
            {selected.primaryMuscles.map((muscle) => <span key={muscle}>{muscleLabels[muscle]}</span>)}
          </div>
          <h3>Machine taken</h3>
          {substitutions.map((suggestion) => (
            <div key={suggestion.exercise.id} className="training-sub-row">
              <strong>{suggestion.exercise.name}</strong>
              <span>{suggestion.reason}</span>
              {suggestion.caution ? <small>{suggestion.caution}</small> : null}
            </div>
          ))}
        </article>
      </div>
    </section>
  );
}

function HeatmapScreen({ scores }: { scores: ReturnType<typeof scoreMuscleStimulus> }) {
  return (
    <section className="training-screen">
      <div className="training-section-heading">
        <div>
          <span className="training-label">Body coverage</span>
          <h2>Simple guidance, not medical precision</h2>
        </div>
      </div>
      <section className="training-panel">
        <TrainingHeatmap scores={scores} />
      </section>
      <section className="training-panel">
        <MiniBarChart scores={scores} />
      </section>
    </section>
  );
}

type ProgressView = "overview" | "checkins" | "workouts";

function formatHistoryDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return value;
  }

  return date.toLocaleString(undefined, { weekday: "short", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
}

function countLoggedSets(workout: WorkoutSession) {
  return workout.exercises.reduce((total, entry) => total + entry.sets.filter((set) => set.reps > 0).length, 0);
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
    parts.push(`${set.reps} reps`);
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

function ProgressScreen({ data, scores }: { data: TrainingBackup; scores: ReturnType<typeof scoreMuscleStimulus> }) {
  const [view, setView] = useState<ProgressView>("overview");
  const checkIns = [...data.readiness].sort((a, b) => b.date.localeCompare(a.date));
  const completedWorkouts = [...data.workouts].filter((workout) => workout.completed).sort((a, b) => b.date.localeCompare(a.date));

  return (
    <section className="training-screen">
      <div className="training-section-heading">
        <div>
          <span className="training-label">Progress</span>
          <h2>Strength while cutting, cardio mostly easy, recovery visible</h2>
        </div>
      </div>
      <div className="training-progress-menu" aria-label="Progress sections">
        <button type="button" className={view === "overview" ? "is-active" : ""} onClick={() => setView("overview")}>Overview</button>
        <button type="button" className={view === "checkins" ? "is-active" : ""} onClick={() => setView("checkins")}>Check-ins</button>
        <button type="button" className={view === "workouts" ? "is-active" : ""} onClick={() => setView("workouts")}>Workouts</button>
      </div>

      {view === "overview" ? (
        <>
          <TrendCards workouts={data.workouts} metrics={data.metrics} />
          <section className="training-panel">
            <h2>Weekly cardio</h2>
            <CardioBars cardio={data.cardio} />
          </section>
          <section className="training-panel">
            <h2>Hard sets by muscle</h2>
            <MiniBarChart scores={scores} />
          </section>
          <section className="training-panel">
            <h2>Gamification</h2>
            <div className="training-achievements">
              <Achievement icon={Zap} title="Balanced week" progress={Math.min(100, scores.filter((score) => score.status === "productive").length * 10)} />
              <Achievement icon={Flame} title="Sauna recovery streak" progress={data.recovery.length >= 1 ? 66 : 10} />
              <Achievement icon={CheckCircle2} title="Did the boring stuff" progress={scores.find((score) => score.muscle === "rotatorCuffScapula")?.hardSets ? 75 : 25} />
            </div>
          </section>
        </>
      ) : null}

      {view === "checkins" ? <CheckInHistory checkIns={checkIns} workouts={completedWorkouts} /> : null}
      {view === "workouts" ? <WorkoutHistory workouts={completedWorkouts} /> : null}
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
            <article key={checkIn.id} className="training-history-item">
              <div>
                <span className="training-label">{formatHistoryDate(checkIn.date)}</span>
                <h3>{estimateReadinessFromCheckIn(checkIn)}/100 · {checkIn.sessionSlot ?? "session"} check-in</h3>
                <p>Sleep {checkIn.sleepQuality}/5 · soreness {checkIn.soreness}/5 · focus {checkIn.motivation}/5 · stress {checkIn.stress}/5 · energy {checkIn.energy ?? 3}/5 · {checkIn.timeAvailableMin ?? 60} min</p>
                {checkIn.note ? <p>{checkIn.note}</p> : null}
              </div>
              <div className="training-chip-row">
                <span data-tone={checkIn.pain ? "warning" : undefined}>{checkIn.pain ? "pain flagged" : "no pain"}</span>
                {nextWorkout?.postSession ? <span>after: RPE {nextWorkout.postSession.sessionRpe ?? "?"} · energy {nextWorkout.postSession.energyAfter ?? "?"}/5</span> : null}
              </div>
            </article>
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
            <article key={workout.id} className="training-history-item">
              <div>
                <span className="training-label">{formatHistoryDate(workout.date)}</span>
                <h3>{workout.sessionType} · {workout.durationMin ?? "?"} min</h3>
                <p>{exerciseNames.join(" · ")}</p>
              </div>
              <div className="training-chip-row">
                <span>{workout.sessionSlot ?? "session"}</span>
                <span>{countLoggedSets(workout)} logged sets</span>
                {workout.postSession?.sessionRpe ? <span>RPE {workout.postSession.sessionRpe}/10</span> : null}
                {workout.postSession?.energyAfter ? <span>energy after {workout.postSession.energyAfter}/5</span> : null}
                {workout.postSession?.pain ? <span data-tone="warning">pain flagged</span> : null}
              </div>
              <details className="training-history-details">
                <summary>Show exercise details</summary>
                <div className="training-history-exercise-list">
                  {workout.exercises.map((entry) => {
                    const exercise = exerciseById.get(entry.exerciseId);
                    const loggedSets = entry.sets.filter((set) => set.reps > 0 || set.durationMin);
                    return (
                      <article key={entry.id} className="training-history-exercise">
                        <div>
                          <span className="training-label">{exercise?.movementPattern ?? entry.trainingFocus ?? "exercise"}</span>
                          <h4>{exercise?.name ?? entry.exerciseId}</h4>
                          <p>{entry.plannedSets} planned · {entry.targetRepRange[0]}-{entry.targetRepRange[1]} reps{entry.trainingFocus ? ` · ${entry.trainingFocus}` : ""}</p>
                        </div>
                        {entry.whyIncluded || entry.progressionRule ? (
                          <p>{[entry.whyIncluded, entry.progressionRule].filter(Boolean).join(" ")}</p>
                        ) : null}
                        <div className="training-history-set-list">
                          {loggedSets.length > 0 ? (
                            loggedSets.map((set, index) => (
                              <div key={set.id} className="training-history-set-row">
                                <span>Set {index + 1}</span>
                                <strong>{formatHistorySetSummary(set)}</strong>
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
            </article>
          );
        })}
      </div>
    </section>
  );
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
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(authState.message ?? syncState.message);

  return (
    <main id="main-content" className="training-app training-auth-screen">
      <TrainingPwaRegistrar />
      <section className="training-auth-card">
        <div>
          <span className="training-label">Private training app</span>
          <h1>Sign in to sync and use AI</h1>
          <p>Local training data stays on this device first. Signing in unlocks server sync and protects the OpenAI route from unauthorized use.</p>
        </div>
        {authState.status === "unconfigured" ? (
          <div className="training-auth-warning">
            <AlertTriangle size={18} />
            <span>Add `TRAINING_ACCESS_CODE` and `TRAINING_AUTH_SECRET` to the server environment, then redeploy.</span>
          </div>
        ) : (
          <form
            className="training-auth-form"
            onSubmit={async (event) => {
              event.preventDefault();
              setBusy(true);
              setMessage("Checking access...");
              try {
                await onSignIn(code);
              } catch (error) {
                setMessage(error instanceof Error ? error.message : "Sign-in failed.");
              } finally {
                setBusy(false);
              }
            }}
          >
            <label>
              Training access code
              <input
                value={code}
                onChange={(event) => setCode(event.target.value)}
                type="password"
                autoComplete="current-password"
                inputMode="text"
                placeholder="Enter private code"
              />
            </label>
            <button type="submit" className="training-primary-button" disabled={busy || !code.trim()}>
              <KeyRound size={18} />
              {busy ? "Signing in..." : "Sign in"}
            </button>
          </form>
        )}
        <div className="training-card-actions training-card-actions--wide">
          <button type="button" className="training-ghost-button" onClick={onContinueOffline}>
            <WifiOff size={17} />
            Continue offline
          </button>
        </div>
        {message ? <p className="training-auth-message">{message}</p> : null}
      </section>
    </main>
  );
}

function ProfileScreen({
  profile,
  providerConfig,
  authState,
  syncState,
  onSave,
  onSaveProvider,
  onExport,
  onImport,
  onResetData,
  onLoadDemoData,
  onSignIn,
  onSignOut,
  onSyncNow,
  onContinueOffline
}: {
  profile: UserProfile;
  providerConfig: CoachProviderConfig;
  authState: TrainingAuthState;
  syncState: TrainingSyncState;
  onSave: (profile: UserProfile) => void;
  onSaveProvider: (config: CoachProviderConfig) => void;
  onExport: () => void;
  onImport: (file: File) => void;
  onResetData: () => Promise<void>;
  onLoadDemoData: () => Promise<void>;
  onSignIn: (code: string) => Promise<void>;
  onSignOut: () => Promise<void>;
  onSyncNow: () => Promise<void>;
  onContinueOffline: () => void;
}) {
  const [draft, setDraft] = useState(profile);
  const [providerDraft, setProviderDraft] = useState(providerConfig);
  const [deletePhrase, setDeletePhrase] = useState("");
  const [resetBusy, setResetBusy] = useState(false);
  const [demoBusy, setDemoBusy] = useState(false);
  const [syncBusy, setSyncBusy] = useState(false);
  const [accessCode, setAccessCode] = useState("");
  const [authMessage, setAuthMessage] = useState("");

  const deleteReady = deletePhrase === "DELETE";

  return (
    <section className="training-screen">
      <div className="training-section-heading">
        <div>
          <span className="training-label">Settings/Profile</span>
          <h2>Single-user local setup</h2>
        </div>
      </div>
      <section className="training-panel training-form-grid">
        <label>
          Name optional
          <input value={draft.name ?? ""} onChange={(event) => setDraft({ ...draft, name: event.target.value })} />
        </label>
        <label>
          Height
          <input inputMode="numeric" value={draft.heightCm || ""} onChange={(event) => setDraft({ ...draft, heightCm: Number(event.target.value) || 0 })} />
        </label>
        <label>
          Body weight
          <input inputMode="decimal" value={draft.weightKg || ""} onChange={(event) => setDraft({ ...draft, weightKg: Number(event.target.value) || 0 })} />
        </label>
        <label>
          Body fat range
          <input value={draft.estimatedBodyFatRange} onChange={(event) => setDraft({ ...draft, estimatedBodyFatRange: event.target.value })} />
        </label>
        <label>
          Mode
          <select value={draft.bodyCompMode} onChange={(event) => setDraft({ ...draft, bodyCompMode: event.target.value as UserProfile["bodyCompMode"] })}>
            <option value="cut">Cut</option>
            <option value="maintenance">Maintenance</option>
            <option value="bulk">Bulk</option>
          </select>
        </label>
        <label>
          Weekly strength days
          <input inputMode="numeric" value={draft.weeklyTrainingAvailability} onChange={(event) => setDraft({ ...draft, weeklyTrainingAvailability: Number(event.target.value) || 3 })} />
        </label>
        <label>
          Split
          <select value={draft.preferredTrainingSplit} onChange={(event) => setDraft({ ...draft, preferredTrainingSplit: event.target.value as UserProfile["preferredTrainingSplit"] })}>
            <option value="3-day full body">3-day full body</option>
            <option value="4-day upper/lower">4-day upper/lower</option>
            <option value="custom">Custom</option>
          </select>
        </label>
        <label className="training-form-grid__wide">
          Injury/limitation notes
          <textarea value={draft.injuryNotes} onChange={(event) => setDraft({ ...draft, injuryNotes: event.target.value })} />
        </label>
      </section>

      <section className="training-panel training-sync-panel">
        <div className="training-section-heading">
          <div>
            <span className="training-label">Access and sync</span>
            <h2>{authState.status === "authenticated" ? "Signed in" : "Local-only"}</h2>
            <p>{syncState.message}</p>
          </div>
          <Cloud size={22} />
        </div>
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
            <button type="button" className="training-ghost-button" onClick={onSignOut}>
              <LogOut size={17} />
              Sign out
            </button>
          </div>
        ) : (
          <div className="training-form-grid">
            <label>
              Training access code
              <input type="password" value={accessCode} onChange={(event) => setAccessCode(event.target.value)} placeholder="Enter private code" />
            </label>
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
      </section>

      <section className="training-panel training-data-panel">
        <div className="training-section-heading">
          <div>
            <span className="training-label">Local data</span>
            <h2>Backup, restore, reset</h2>
          </div>
        </div>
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
      </section>

      <div className="training-card-actions training-card-actions--wide">
        <button type="button" onClick={() => onSave(draft)}>
          <Save size={17} />
          Save profile
        </button>
      </div>

      <section className="training-panel training-provider-panel">
        <div className="training-section-heading">
          <div>
            <span className="training-label">Coach provider</span>
            <h2>Rules first, AI optional</h2>
          </div>
          <Brain size={22} />
        </div>
        <div className="training-form-grid">
          <label>
            Mode
            <select
              value={providerDraft.mode}
              onChange={(event) => {
                const mode = event.target.value as CoachProviderConfig["mode"];
                setProviderDraft({
                  ...providerDraft,
                  mode,
                  dailyRequestLimit: mode === "rulesOnly" ? 0 : providerDraft.dailyRequestLimit && providerDraft.dailyRequestLimit > 0 ? providerDraft.dailyRequestLimit : 3,
                  timeoutMs: mode === "rulesOnly" ? 0 : providerDraft.timeoutMs && providerDraft.timeoutMs >= AI_TIMEOUT_MIN_MS ? providerDraft.timeoutMs : AI_TIMEOUT_DEFAULT_MS
                });
              }}
            >
              <option value="rulesOnly">Rules only</option>
              <option value="aiAssistCheap">AI assist: cheap</option>
              <option value="aiAssistQuality">AI assist: higher quality</option>
            </select>
          </label>
          <label>
            Daily AI draft limit
            <input inputMode="numeric" value={providerDraft.dailyRequestLimit ?? 3} onChange={(event) => setProviderDraft({ ...providerDraft, dailyRequestLimit: Number(event.target.value) || 3 })} />
          </label>
          <label>
            Timeout ms
            <input inputMode="numeric" value={providerDraft.timeoutMs ?? AI_TIMEOUT_DEFAULT_MS} onChange={(event) => setProviderDraft({ ...providerDraft, timeoutMs: Number(event.target.value) || AI_TIMEOUT_DEFAULT_MS })} />
          </label>
          <div className="training-provider-panel__status">
            <strong>{providerDraft.mode === "rulesOnly" ? "Local rules only" : "Server-key AI assist"}</strong>
            <p>No API key is stored in the browser. AI assist only runs through the training coach server route; otherwise the local workout plan stays active.</p>
          </div>
        </div>
        <div className="training-card-actions training-card-actions--wide">
          <button type="button" onClick={() => onSaveProvider(providerDraft)}>
            <Save size={17} />
            Save coach engine
          </button>
        </div>
      </section>

      <section className="training-disclaimer">
        <AlertTriangle size={18} />
        <p>
          Not medical advice. Stop exercise, sauna, or cold exposure if you feel dizzy, chest pain, severe pain, or unusual symptoms. Avoid aggressive heat/cold exposure when ill, dehydrated, intoxicated, or faint.
        </p>
      </section>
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
  const [cardioType, setCardioType] = useState<CardioType>("crosstrainer");
  const [cardioIntensity, setCardioIntensity] = useState<CardioIntensity>("easy");
  const [cardioMinutes, setCardioMinutes] = useState(30);
  const [metricWeight, setMetricWeight] = useState(0);
  const [metricWaist, setMetricWaist] = useState(0);

  return (
    <section className="training-panel training-quick-log">
      <div className="training-section-heading">
        <div>
          <span className="training-label">Quick logs</span>
          <h2>Cardio, sauna/cold, body metrics</h2>
        </div>
      </div>
      <div className="training-quick-log__grid">
        <article>
          <h3>Cardio</h3>
          <select value={cardioType} onChange={(event) => setCardioType(event.target.value as CardioType)}>
            <option value="crosstrainer">Crosstrainer</option>
            <option value="running">Running</option>
            <option value="walking">Walking</option>
            <option value="cycling">Cycling</option>
          </select>
          <input inputMode="numeric" value={cardioMinutes} onChange={(event) => setCardioMinutes(Number(event.target.value) || 0)} aria-label="Cardio minutes" />
          <select value={cardioIntensity} onChange={(event) => setCardioIntensity(event.target.value as CardioIntensity)}>
            <option value="easy">Easy</option>
            <option value="moderate">Moderate</option>
            <option value="hard">Hard</option>
          </select>
          <button
            type="button"
            onClick={() =>
              onSaveCardio({
                id: newId("cardio"),
                date: new Date().toISOString(),
                type: cardioType,
                durationMin: cardioMinutes,
                rpe: cardioIntensity === "hard" ? 8 : cardioIntensity === "moderate" ? 6 : 4,
                intensity: cardioIntensity,
                intervals: cardioIntensity === "hard",
                notes: cardioType === "crosstrainer" ? "Post-gym easy/moderate default" : undefined
              })
            }
          >
            <Activity size={17} />
            Log cardio
          </button>
        </article>

        <article>
          <h3>Sauna/cold</h3>
          <button
            type="button"
            onClick={() =>
              onSaveRecovery({
                id: newId("recovery"),
                date: new Date().toISOString(),
                sauna: { temperatureC: 80, durationMin: 30, rounds: 3 },
                cold: { durationSeconds: 45, timing: "between rounds" },
                contrastCycles: 3,
                subjectiveFeeling: "good",
                hydrationReminderDone: true,
                dizzinessOrHeadache: false,
                sleepImpact: "same"
              })
            }
          >
            <Flame size={17} />
            Log 80C / 30 min
          </button>
          <p>Hydrate after sauna. Reduce heat load if dizzy, headache, or sleep gets worse.</p>
        </article>

        <article>
          <h3>Body metric</h3>
          <input inputMode="decimal" value={metricWeight || ""} onChange={(event) => setMetricWeight(Number(event.target.value) || 0)} aria-label="Body weight" />
          <input inputMode="decimal" value={metricWaist || ""} onChange={(event) => setMetricWaist(Number(event.target.value) || 0)} aria-label="Waist centimeters" />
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
    </section>
  );
}

function Achievement({ icon: Icon, title, progress }: { icon: React.ComponentType<{ size?: number }>; title: string; progress: number }) {
  return (
    <article>
      <Icon size={18} />
      <div>
        <strong>{title}</strong>
        <span><i style={{ width: `${Math.min(100, progress)}%` }} /></span>
      </div>
      <em>{Math.round(progress)}%</em>
    </article>
  );
}

function createDraftWorkout(blockId: TrainingBlockId, now = new Date()): WorkoutSession {
  return {
    id: newId("workout"),
    date: now.toISOString(),
    sessionType: "upper strength",
    blockId,
    completed: false,
    exercises: getDefaultWorkoutEntries(blockId)
  };
}

function enrichWorkoutForToday(workout: WorkoutSession, data: TrainingBackup, option?: AdaptivePlanOption, parentPlanId?: string, now = new Date()): WorkoutSession {
  const readiness = getTodaysReadiness(data.readiness, now);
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
  const plan = buildWeeklyPlan(data.profile, blockId, now);
  const muscleScores = scoreMuscleStimulus(data.workouts, exercises, now);
  const readiness = getTodaysReadiness(data.readiness, now);
  const recentMuscleRecovery = buildRecentMuscleRecovery(data.workouts, readiness, exercises, now);
  const decision = buildAdaptiveCoachDecision({
    profile: data.profile,
    activeBlockId: blockId,
    plan,
    workouts: data.workouts,
    cardio: data.cardio,
    recovery: data.recovery,
    metrics: data.metrics,
    readiness,
    muscleScores,
    recentMuscleRecovery,
    now
  });
  const selectedOption = option ?? decision.options.find((item) => item.id === decision.recommendedOptionId) ?? decision.options[0];

  const draft = buildPersonalizedWorkoutDraft({
    profile: data.profile,
    blockId,
    option: selectedOption,
    readiness,
    readinessScore: decision.readiness,
    workouts: data.workouts,
    cardio: data.cardio,
    recovery: data.recovery,
    metrics: data.metrics,
    muscleScores,
    recentMuscleRecovery,
    now
  });

  return enrichWorkoutForToday(draft, data, selectedOption, decision.id, now);
}

function buildCoachExerciseCatalog(activeExercises: Exercise[]): CoachExerciseCatalogItem[] {
  return activeExercises.map((exercise) => ({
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
    suitableForSupersets: exercise.suitableForSupersets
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
    availableExerciseCatalog: buildCoachExerciseCatalog(exercises)
  };
}

function buildCoachDraftRequest(data: TrainingBackup, readiness: ReadinessCheckIn, localDecision: CoachDraftRequest["localDecision"], deterministicDraft: WorkoutSession, now = new Date(), userRequest?: string): CoachDraftRequest {
  const todayKey = localDateKey(now);
  const sameDaySessions = data.workouts.filter((workout) => workout.completed && localDateKey(new Date(workout.date)) === todayKey);
  const block = getBlock(deterministicDraft.blockId);
  const recentWorkouts = data.workouts.slice(0, 14);
  const recentCardio = data.cardio.slice(0, 14);
  const recentRecovery = data.recovery.slice(0, 10);
  const hardSetsByMuscle = Object.fromEntries(scoreMuscleStimulus(data.workouts, exercises, now).map((score) => [score.muscle, score.hardSets]));
  const recentMuscleRecovery = buildRecentMuscleRecovery(data.workouts, readiness, exercises, now);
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
    trainingPhilosophy: [
      "Preserve strength and muscle during the cut.",
      "Avoid excessive fatigue.",
      "Most cardio should be easy or moderate.",
      "Pain means adjust or stop, not push through."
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
      hardSetsByMovement,
      underTargetMuscles: localDecision.heatmapTargets,
      protectedMuscles: Array.from(new Set([...localDecision.fatigueMuscles, ...recentMuscleRecovery.protectedMuscles])),
      recentMuscleRecovery,
      muscleSoreness: readiness.muscleSoreness,
      hardCardioCount: recentCardio.filter((session) => session.intensity === "hard" || session.intervals || session.rpe >= 8).length
    },
    recentWorkouts,
    recentCardio,
    recentRecovery,
    recentMetrics: data.metrics.slice(-8),
    availableExerciseCatalog: buildCoachExerciseCatalog(exercises),
    localDecision,
    deterministicDraft,
    userRequest:
      userRequest ??
      (sameDaySessions.length > 0
        ? "I want a useful second session today. Avoid repeating exercises and muscles already hit; offer low-interference strength, carries/core/arms, or conditioning if recovery-only would be too easy."
        : "Generate today's plan.")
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

  return enrichWorkoutForToday(accepted, data, option, parentPlanId, now);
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
  const providerName = mode === "aiAssistCheap" ? "AI assist: cheap" : mode === "aiAssistQuality" ? "AI assist: higher quality" : "Rules only";
  const model = mode === "aiAssistQuality" ? "gpt-5.4-mini" : mode === "aiAssistCheap" ? "gpt-5.4-nano" : "rules";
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

function getPreviousExerciseSets(data: TrainingBackup, exerciseId: string) {
  const latestSession = data.workouts
    .filter((workout) => workout.completed)
    .sort((a, b) => b.date.localeCompare(a.date))
    .find((workout) => workout.exercises.some((entry) => entry.exerciseId === exerciseId && entry.sets.length > 0));

  return latestSession?.exercises.find((entry) => entry.exerciseId === exerciseId)?.sets ?? [];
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
    targetRepRange: entry.targetRepRange,
    plannedSets: entry.plannedSets,
    currentSets: entry.sets,
    previousSets: getPreviousExerciseSets(data, entry.exerciseId),
    readiness: {
      sleepQuality: readiness.sleepQuality,
      soreness: readiness.soreness,
      motivation: readiness.motivation,
      stress: readiness.stress,
      pain: readiness.pain,
      energy: readiness.energy,
      timeAvailableMin: readiness.timeAvailableMin
    },
    deterministic
  };
}

function createSet(entry: ExerciseEntry, exercise: Exercise, type: SetType): SetEntry {
  const last = entry.sets.at(-1);
  const suggestedWeight = type === "warmup" || type === "prehab" ? undefined : entry.recommendedWeightKg;
  return {
    id: newId("set"),
    type,
    weightKg: last?.weightKg ?? suggestedWeight,
    reps: last?.reps ?? entry.targetRepRange[1],
    rir: type === "warmup" || type === "prehab" ? 4 : entry.targetRir ?? 2,
    rpe: type === "warmup" || type === "prehab" ? 6 : entry.targetRpe ?? 8,
    restSeconds: entry.supersetRestSeconds ?? suggestRestSeconds(exercise, type, entry.trainingFocus),
    pain: false
  };
}

function estimateWorkoutDuration(workout: WorkoutSession) {
  const setCount = workout.exercises.reduce((total, entry) => total + entry.sets.length, 0);
  return Math.max(35, Math.min(110, 25 + setCount * 4));
}

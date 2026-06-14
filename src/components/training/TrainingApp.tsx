"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Brain,
  CheckCircle2,
  Clock3,
  Copy,
  Download,
  Dumbbell,
  Flame,
  HeartPulse,
  Library,
  Plus,
  RotateCcw,
  Save,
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
import { buildPersonalizedWorkoutDraft, buildWeeklyPlan, generateWarmupSets, getDefaultWorkoutEntries, recommendProgression, recommendTrainingBlock, suggestRestSeconds } from "@/features/training/planner";
import { exerciseById, exercises, getBlock } from "@/features/training/seed";
import { scoreMuscleStimulus, summarizeRecovery, summarizeWeeklyCardio } from "@/features/training/scoring";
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
  saveProfile,
  saveReadinessCheckIn,
  saveRecovery,
  saveWorkout
} from "@/features/training/storage";
import { muscleLabels } from "@/features/training/types";
import type {
  AdaptivePlanOption,
  BodyMetric,
  CardioIntensity,
  CardioSession,
  CoachDraftRequest,
  CoachDraftResponse,
  CoachNote,
  CoachProviderConfig,
  CardioType,
  Exercise,
  ExerciseEntry,
  ReadinessCheckIn,
  RecoverySession,
  SetEntry,
  SetType,
  TrainingBackup,
  TrainingBlockId,
  UserProfile,
  WorkoutSession
} from "@/features/training/types";

type Tab = "dashboard" | "workout" | "library" | "heatmap" | "progress" | "profile";

interface TimerState {
  seconds: number;
  total: number;
  running: boolean;
  label: string;
}

type CoachRouteResult = {
  ok: boolean;
  configured?: boolean;
  response?: CoachDraftResponse;
  message?: string;
};

const AI_TIMEOUT_DEFAULT_MS = 20000;
const AI_TIMEOUT_MIN_MS = 10000;
const AI_TIMEOUT_MAX_MS = 45000;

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

async function clearTrainingRuntimeState() {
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

export function TrainingApp() {
  const [data, setData] = useState<TrainingBackup | null>(null);
  const [activeTab, setActiveTab] = useState<Tab>("dashboard");
  const [activeBlockId, setActiveBlockId] = useState<TrainingBlockId>("cutRecomp");
  const [draftWorkout, setDraftWorkout] = useState<WorkoutSession>(() => createDraftWorkout("cutRecomp"));
  const [timer, setTimer] = useState<TimerState>({ seconds: 0, total: 0, running: false, label: "Rest timer" });
  const [machineTakenEntryId, setMachineTakenEntryId] = useState<string | null>(null);
  const [notice, setNotice] = useState("Loading local training data...");
  const [aiCoachResponse, setAiCoachResponse] = useState<CoachDraftResponse | null>(null);
  const [aiCoachBusy, setAiCoachBusy] = useState(false);
  const [aiCoachNotice, setAiCoachNotice] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    loadTrainingData()
      .then((loaded) => {
        if (!mounted) {
          return;
        }
        setData(loaded);
        const recommended = recommendTrainingBlock(loaded.profile, loaded.workouts);
        setActiveBlockId(recommended);
        setDraftWorkout(createPersonalizedDraftFromData(loaded, recommended));
        setNotice("Offline local data ready.");
      })
      .catch(() => {
        if (!mounted) {
          return;
        }
        const fallback = createFreshTrainingData();
        setData(fallback);
        const recommended = recommendTrainingBlock(fallback.profile, fallback.workouts);
        setActiveBlockId(recommended);
        setDraftWorkout(createPersonalizedDraftFromData(fallback, recommended));
        setNotice("IndexedDB unavailable, using in-memory fresh data for this session.");
      });

    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    if (!timer.running || timer.seconds <= 0) {
      return;
    }

    const interval = window.setInterval(() => {
      setTimer((current) => {
        if (current.seconds <= 1) {
          return { ...current, seconds: 0, running: false };
        }

        return { ...current, seconds: current.seconds - 1 };
      });
    }, 1000);

    return () => window.clearInterval(interval);
  }, [timer.running, timer.seconds]);

  const plan = useMemo(() => (data ? buildWeeklyPlan(data.profile, activeBlockId) : null), [activeBlockId, data]);
  const muscleScores = useMemo(() => (data ? scoreMuscleStimulus(data.workouts, exercises) : []), [data]);
  const weeklyCardio = useMemo(() => (data ? summarizeWeeklyCardio(data.cardio) : null), [data]);
  const weeklyRecovery = useMemo(() => (data ? summarizeRecovery(data.recovery) : null), [data]);
  const todaysReadiness = useMemo(() => (data ? getTodaysReadiness(data.readiness) : null), [data]);
  const todaysCoachNote = useMemo(() => (data ? getTodaysCoachNote(data.coachNotes) : null), [data]);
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
            muscleScores
          })
        : null,
    [activeBlockId, data, muscleScores, plan, todaysReadiness]
  );
  const activeBlock = getBlock(activeBlockId);
  const recommendedDraftPreview = useMemo(() => (data ? createPersonalizedDraftFromData(data, activeBlockId) : null), [activeBlockId, data]);
  const effectiveRecommendedDraft = aiCoachResponse?.workoutDraft ?? recommendedDraftPreview;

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

  const handleBlockChange = (blockId: TrainingBlockId) => {
    setAiCoachResponse(null);
    setAiCoachNotice(null);
    setActiveBlockId(blockId);
    setDraftWorkout(createPersonalizedDraftFromData(data, blockId));
  };

  const persistWorkout = async () => {
    const workout = { ...draftWorkout, date: new Date().toISOString(), blockId: activeBlockId, completed: true, durationMin: estimateWorkoutDuration(draftWorkout) };
    const nextData = { ...data, workouts: [workout, ...data.workouts.filter((item) => item.id !== workout.id)] };
    setData(nextData);
    setAiCoachResponse(null);
    setAiCoachNotice(null);
    setNotice("Workout saved locally.");
    setDraftWorkout(createPersonalizedDraftFromData(nextData, activeBlockId));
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

  const addSet = (entryId: string, type: SetType = "working") => {
    updateDraftEntry(entryId, (entry) => {
      const exercise = exerciseById.get(entry.exerciseId);
      if (!exercise) {
        return entry;
      }

      return { ...entry, sets: [...entry.sets, createSet(entry, exercise, type)] };
    });
  };

  const duplicateSet = (entryId: string) => {
    updateDraftEntry(entryId, (entry) => {
      const last = entry.sets.at(-1);
      if (!last) {
        const exercise = exerciseById.get(entry.exerciseId);
        return exercise ? { ...entry, sets: [...entry.sets, createSet(entry, exercise, "working")] } : entry;
      }

      return { ...entry, sets: [...entry.sets, { ...last, id: newId("set") }] };
    });
  };

  const updateSet = (entryId: string, setId: string, patch: Partial<SetEntry>) => {
    updateDraftEntry(entryId, (entry) => ({
      ...entry,
      sets: entry.sets.map((set) => (set.id === setId ? { ...set, ...patch } : set))
    }));
  };

  const startRest = (entry: ExerciseEntry, setType: SetType = "working") => {
    const exercise = exerciseById.get(entry.exerciseId);
    const seconds = exercise ? suggestRestSeconds(exercise, setType) : 90;
    setTimer({ seconds, total: seconds, running: true, label: exercise ? `${exercise.name} rest` : "Rest timer" });
  };

  const saveQuickCardio = async (session: CardioSession) => {
    setData((current) => (current ? { ...current, cardio: [session, ...current.cardio] } : current));
    setAiCoachResponse(null);
    setAiCoachNotice(null);
    setNotice("Cardio logged locally.");
    try {
      await saveCardio(session);
    } catch {
      setNotice("Cardio kept in memory, but IndexedDB save failed.");
    }
  };

  const saveQuickRecovery = async (session: RecoverySession) => {
    setData((current) => (current ? { ...current, recovery: [session, ...current.recovery] } : current));
    setAiCoachResponse(null);
    setAiCoachNotice(null);
    setNotice("Recovery logged locally.");
    try {
      await saveRecovery(session);
    } catch {
      setNotice("Recovery kept in memory, but IndexedDB save failed.");
    }
  };

  const saveQuickMetric = async (metric: BodyMetric) => {
    setData((current) => (current ? { ...current, metrics: [...current.metrics, metric] } : current));
    setAiCoachResponse(null);
    setAiCoachNotice(null);
    setNotice("Metric logged locally.");
    try {
      await saveBodyMetric(metric);
    } catch {
      setNotice("Metric kept in memory, but IndexedDB save failed.");
    }
  };

  const persistProfile = async (profile: UserProfile) => {
    setData((current) => (current ? { ...current, profile } : current));
    setAiCoachResponse(null);
    setAiCoachNotice(null);
    setNotice("Profile saved locally.");
    try {
      await saveProfile(profile);
    } catch {
      setNotice("Profile kept in memory, but IndexedDB save failed.");
    }
  };

  const persistReadiness = async (checkIn: ReadinessCheckIn) => {
    const key = localDateKey();
    const saved = { ...checkIn, id: `readiness-${key}`, date: new Date().toISOString() };
    setData((current) =>
      current
        ? {
            ...current,
            readiness: [saved, ...current.readiness.filter((item) => item.id !== saved.id && localDateKey(new Date(item.date)) !== key)]
          }
        : current
    );
    setAiCoachResponse(null);
    setAiCoachNotice(null);
    setNotice("Readiness check-in saved locally.");
    try {
      await saveReadinessCheckIn(saved);
    } catch {
      setNotice("Readiness kept in memory, but IndexedDB save failed.");
    }
  };

  const persistCoachNote = async (note: CoachNote) => {
    const key = localDateKey();
    const saved = { ...note, id: `coach-note-${key}`, date: new Date().toISOString(), updatedAt: new Date().toISOString() };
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
    setNotice(saved.mode === "rulesOnly" ? "Coach engine set to rules only." : "AI assist preference saved. It will only run if the server has an OpenAI key.");
    try {
      await saveCoachProviderConfig(saved);
    } catch {
      setNotice("Provider settings kept in memory, but IndexedDB save failed.");
    }
  };

  const acceptAdaptiveOption = (option: AdaptivePlanOption) => {
    const aiDraft = option.id === adaptiveDecision.recommendedOptionId ? aiCoachResponse?.workoutDraft : undefined;
    setDraftWorkout(aiDraft ? createAcceptedAiWorkout(aiDraft, activeBlockId) : createPersonalizedDraftFromData(data, activeBlockId, option));
    setActiveTab("workout");
    setNotice(`${option.title} loaded as an editable draft${aiDraft ? " with AI assist notes" : ""}.`);
  };

  const refineRecommendedDraftWithAi = async () => {
    if (!recommendedDraftPreview) {
      setAiCoachNotice("No local draft is ready yet.");
      return;
    }

    if (data.coachProviderConfig.mode === "rulesOnly") {
      setAiCoachNotice("Switch the coach provider in Profile to enable AI assist.");
      return;
    }

    const dailyLimit = Math.max(1, data.coachProviderConfig.dailyRequestLimit ?? 3);
    const todayAiRequests = readDailyAiRequestCount();
    if (todayAiRequests >= dailyLimit) {
      setAiCoachNotice(`Daily AI draft limit reached (${dailyLimit}).`);
      return;
    }

    const requestPayload = buildCoachDraftRequest(data, todaysReadiness, adaptiveDecision, recommendedDraftPreview);
    const controller = new AbortController();
    const timeoutMs = Math.max(AI_TIMEOUT_MIN_MS, Math.min(AI_TIMEOUT_MAX_MS, data.coachProviderConfig.timeoutMs ?? AI_TIMEOUT_DEFAULT_MS));
    const timeout = window.setTimeout(() => controller.abort(), timeoutMs);

    setAiCoachBusy(true);
    setAiCoachNotice(null);
    setNotice("AI assist is reviewing the local rules draft...");

    try {
      const response = await fetch("/api/training/coach", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: data.coachProviderConfig.mode,
          request: requestPayload
        }),
        signal: controller.signal
      });
      const result = (await response.json()) as CoachRouteResult;

      if (!response.ok || !result.ok || !result.response) {
        throw new Error(result.message ?? "AI assist request failed.");
      }

      if (result.configured) {
        incrementDailyAiRequestCount();
      }

      setAiCoachResponse(result.response);

      if (result.response.source === "ai") {
        const draftMessage = result.response.workoutDraft ? "AI assist refined the draft. Review it before accepting." : "AI assist added coach notes; the rules workout stayed active.";
        setAiCoachNotice(draftMessage);
        setNotice("AI assist reviewed today's draft.");
      } else if (result.configured === false) {
        setAiCoachNotice("Server key is not configured yet; the rules draft stayed active.");
        setNotice("AI assist is ready for OPENAI_API_KEY.");
      } else {
        const fallbackMessage = result.response.message ?? "Rules draft stayed active.";
        setAiCoachNotice(fallbackMessage);
        setNotice(fallbackMessage);
      }
    } catch (error) {
      const message = error instanceof DOMException && error.name === "AbortError" ? "AI assist timed out locally; the rules draft stayed active." : "AI assist could not be reached; the rules draft stayed active.";
      setAiCoachResponse(null);
      setAiCoachNotice(message);
      setNotice(message);
    } finally {
      window.clearTimeout(timeout);
      setAiCoachBusy(false);
    }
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
    setData(loaded);
    setAiCoachResponse(null);
    setAiCoachNotice(null);
    const recommended = recommendTrainingBlock(loaded.profile, loaded.workouts);
    setActiveBlockId(recommended);
    setDraftWorkout(createPersonalizedDraftFromData(loaded, recommended));
    setNotice("Version-aware backup imported into IndexedDB.");
  };

  const resetLocalData = async () => {
    setNotice("Deleting local training data...");

    try {
      await clearTrainingRuntimeState();
      await deleteTrainingDatabase();
      window.location.replace(`/training?fresh=${Date.now()}`);
    } catch {
      try {
        const fresh = await resetTrainingData();
        setData(fresh);
        setAiCoachResponse(null);
        setAiCoachNotice(null);
        const recommended = recommendTrainingBlock(fresh.profile, fresh.workouts);
        setActiveBlockId(recommended);
        setDraftWorkout(createPersonalizedDraftFromData(fresh, recommended));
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
      setData(demo);
      setAiCoachResponse(null);
      setAiCoachNotice(null);
      const recommended = recommendTrainingBlock(demo.profile, demo.workouts);
      setActiveBlockId(recommended);
      setDraftWorkout(createPersonalizedDraftFromData(demo, recommended));
      setActiveTab("dashboard");
      setNotice("Demo data loaded for testing.");
    } catch {
      setNotice("Demo data could not be loaded into IndexedDB.");
    }
  };

  return (
    <main id="main-content" className="training-app">
      <TrainingPwaRegistrar />
      <div className="training-shell">
        <header className="training-topbar">
          <div>
            <span>Adaptive Coach</span>
            <h1>{plan.days[0]?.type ?? "Today"} · {activeBlock.name}</h1>
          </div>
          <button type="button" className="training-icon-button" onClick={() => setActiveTab("profile")} aria-label="Open settings and profile">
            <Settings2 size={20} />
          </button>
        </header>

        <div className="training-status">
          <WifiOff size={16} />
          <span>{notice}</span>
        </div>

        {activeTab === "dashboard" ? (
          <TrainingCoachDashboard
            data={data}
            plan={plan}
            activeBlockId={activeBlockId}
            onBlockChange={handleBlockChange}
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
            onRefineWithAi={refineRecommendedDraftWithAi}
            quickLog={<QuickLogPanel onSaveCardio={saveQuickCardio} onSaveRecovery={saveQuickRecovery} onSaveMetric={saveQuickMetric} />}
          />
        ) : null}

        {activeTab === "workout" ? (
          <WorkoutScreen
            workout={draftWorkout}
            timer={timer}
            machineTakenEntryId={machineTakenEntryId}
            onAddSet={addSet}
            onDuplicateSet={duplicateSet}
            onUpdateSet={updateSet}
            onStartRest={startRest}
            onMachineTaken={(entryId) => setMachineTakenEntryId((current) => (current === entryId ? null : entryId))}
            onReplaceExercise={(entryId, exerciseId) => {
              updateDraftEntry(entryId, (entry) => {
                const nextExercise = exerciseById.get(exerciseId);
                if (!nextExercise) {
                  return entry;
                }

                return {
                  ...entry,
                  exerciseId,
                  machineTaken: false,
                  targetRepRange: nextExercise.suggestedRepRange,
                  alternativeExerciseIds: nextExercise.substitutions.slice(0, 4),
                  whyIncluded: `${nextExercise.name} keeps the same training pattern while the original station is unavailable.`
                };
              });
              setMachineTakenEntryId(null);
              setNotice("Substitution swapped into the editable workout.");
            }}
            onSkip={(entryId) => updateDraftEntry(entryId, (entry) => ({ ...entry, skipped: !entry.skipped }))}
            onFinish={persistWorkout}
            onReset={() => setDraftWorkout(createPersonalizedDraftFromData(data, activeBlockId))}
            setTimer={setTimer}
          />
        ) : null}

        {activeTab === "library" ? <LibraryScreen /> : null}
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
    </main>
  );
}

function WorkoutScreen({
  workout,
  timer,
  machineTakenEntryId,
  onAddSet,
  onDuplicateSet,
  onUpdateSet,
  onStartRest,
  onMachineTaken,
  onReplaceExercise,
  onSkip,
  onFinish,
  onReset,
  setTimer
}: {
  workout: WorkoutSession;
  timer: TimerState;
  machineTakenEntryId: string | null;
  onAddSet: (entryId: string, type?: SetType) => void;
  onDuplicateSet: (entryId: string) => void;
  onUpdateSet: (entryId: string, setId: string, patch: Partial<SetEntry>) => void;
  onStartRest: (entry: ExerciseEntry, setType?: SetType) => void;
  onMachineTaken: (entryId: string) => void;
  onReplaceExercise: (entryId: string, exerciseId: string) => void;
  onSkip: (entryId: string) => void;
  onFinish: () => void;
  onReset: () => void;
  setTimer: React.Dispatch<React.SetStateAction<TimerState>>;
}) {
  return (
    <section className="training-screen" data-testid="workout-screen">
      <RestTimer timer={timer} setTimer={setTimer} />

      <div className="training-section-heading">
        <div>
          <span className="training-label">Today&apos;s workout</span>
          <h2>Heavy work first. Log fast, stop with intent.</h2>
          {workout.notes ? <p>{workout.notes}</p> : null}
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
        {workout.exercises.map((entry) => {
          const exercise = exerciseById.get(entry.exerciseId);
          if (!exercise) {
            return null;
          }
          const suggestions = suggestSubstitutions(exercise, exercises, { fatigued: entry.sets.length >= entry.plannedSets, goal: "strength" });
          const latestLoggedWeight = [...entry.sets].reverse().find((set) => typeof set.weightKg === "number")?.weightKg;
          const warmupBaseWeight = latestLoggedWeight ?? entry.recommendedWeightKg ?? 0;
          const warmups = generateWarmupSets(warmupBaseWeight);
          const targetMuscles = exercise.primaryMuscles.map((muscle) => muscleLabels[muscle]).slice(0, 3).join(" / ");

          return (
            <article key={entry.id} className={`training-exercise-card ${entry.skipped ? "is-skipped" : ""}`} data-testid={`exercise-card-${exercise.id}`} data-exercise-id={exercise.id}>
              <div className="training-exercise-card__top">
                <div>
                  <span>{exercise.category}</span>
                  <h3>{exercise.name}</h3>
                  <p>
                    {entry.plannedSets} sets · {entry.targetRepRange[0]}-{entry.targetRepRange[1]} reps · rest {suggestRestSeconds(exercise)} sec
                  </p>
                </div>
                <button type="button" className="training-icon-button" data-testid={`machine-taken-${exercise.id}`} onClick={() => onMachineTaken(entry.id)} aria-label={`Show substitutions for ${exercise.name}`}>
                  <Shuffle size={18} />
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

              <div className="training-warmup-mini">
                {warmups.slice(1).map((warmup) => (
                  <span key={warmup.label}>{warmup.label}: {warmup.weightKg} kg x {warmup.reps}</span>
                ))}
              </div>

              <div className="training-set-list">
                {entry.sets.length === 0 ? <p className="training-empty">No sets logged yet. Tap + set and it starts from the suggested load, reps, and target RIR.</p> : null}
                {entry.sets.map((set, index) => (
                  <div className="training-set-row" key={set.id}>
                    <span>{index + 1}</span>
                    <select value={set.type} onChange={(event) => onUpdateSet(entry.id, set.id, { type: event.target.value as SetType })} aria-label={`Set ${index + 1} type for ${exercise.name}`}>
                      <option value="warmup">Warmup</option>
                      <option value="working">Working</option>
                      <option value="backoff">Backoff</option>
                      <option value="dropset">Dropset</option>
                      <option value="superset">Superset</option>
                      <option value="amrap">AMRAP</option>
                      <option value="explosive">Explosive</option>
                      <option value="prehab">Prehab</option>
                    </select>
                    <input inputMode="decimal" aria-label={`Set ${index + 1} weight for ${exercise.name}`} value={set.weightKg ?? ""} onChange={(event) => onUpdateSet(entry.id, set.id, { weightKg: Number(event.target.value) || undefined })} />
                    <input inputMode="numeric" aria-label={`Set ${index + 1} reps for ${exercise.name}`} value={set.reps} onChange={(event) => onUpdateSet(entry.id, set.id, { reps: Number(event.target.value) || 0 })} />
                    <input inputMode="numeric" aria-label={`Set ${index + 1} RIR for ${exercise.name}`} value={set.rir ?? ""} onChange={(event) => onUpdateSet(entry.id, set.id, { rir: Number(event.target.value) })} />
                    <button type="button" className={set.pain ? "is-warning" : ""} onClick={() => onUpdateSet(entry.id, set.id, { pain: !set.pain })} aria-label={`Toggle pain for set ${index + 1} of ${exercise.name}`}>
                      Pain
                    </button>
                  </div>
                ))}
              </div>

              <div className="training-card-actions">
                <button type="button" data-testid={`add-set-${exercise.id}`} onClick={() => onAddSet(entry.id)}>
                  <Plus size={17} />
                  + set
                </button>
                <button type="button" data-testid={`duplicate-set-${exercise.id}`} onClick={() => onDuplicateSet(entry.id)}>
                  <Copy size={17} />
                  Duplicate
                </button>
                <button type="button" data-testid={`start-rest-${exercise.id}`} onClick={() => onStartRest(entry)}>
                  <TimerReset size={17} />
                  Rest
                </button>
                <button type="button" onClick={() => onSkip(entry.id)}>
                  <SkipForward size={17} />
                  {entry.skipped ? "Unskip" : "Skip"}
                </button>
              </div>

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

      <button type="button" className="training-finish-button" onClick={onFinish}>
        <CheckCircle2 size={19} />
        Finish workout quickly
      </button>
    </section>
  );
}

function RestTimer({ timer, setTimer }: { timer: TimerState; setTimer: React.Dispatch<React.SetStateAction<TimerState>> }) {
  const progress = timer.total > 0 ? Math.max(0, Math.min(100, ((timer.total - timer.seconds) / timer.total) * 100)) : 0;
  const minutes = Math.floor(timer.seconds / 60);
  const seconds = String(timer.seconds % 60).padStart(2, "0");

  return (
    <section className="training-rest-timer">
      <div>
        <span>{timer.label}</span>
        <strong>{minutes}:{seconds}</strong>
      </div>
      <div className="training-rest-timer__bar" aria-hidden="true">
        <i style={{ width: `${progress}%` }} />
      </div>
      <div className="training-rest-timer__actions">
        <button type="button" onClick={() => setTimer((current) => ({ ...current, running: !current.running }))}>
          {timer.running ? "Pause" : "Start"}
        </button>
        <button type="button" onClick={() => setTimer({ seconds: 0, total: 0, running: false, label: "Rest timer" })}>
          Clear
        </button>
      </div>
    </section>
  );
}

function LibraryScreen() {
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState("leg-press");
  const selected = exerciseById.get(selectedId) ?? exercises[0];
  const filtered = exercises.filter((exercise) => `${exercise.name} ${exercise.category} ${exercise.equipment.join(" ")}`.toLowerCase().includes(query.toLowerCase()));
  const substitutions = suggestSubstitutions(selected, exercises, { preferSameEquipment: true });

  return (
    <section className="training-screen">
      <div className="training-section-heading">
        <div>
          <span className="training-label">Exercise library</span>
          <h2>Find swaps by pattern, muscle, fatigue, and equipment</h2>
        </div>
      </div>
      <input className="training-search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search exercise, muscle, equipment" />
      <div className="training-library-layout">
        <div className="training-library-list">
          {filtered.map((exercise) => (
            <button key={exercise.id} type="button" className={exercise.id === selected.id ? "is-active" : ""} onClick={() => setSelectedId(exercise.id)}>
              <strong>{exercise.name}</strong>
              <span>{exercise.category} · {exercise.suggestedRepRange[0]}-{exercise.suggestedRepRange[1]} reps</span>
            </button>
          ))}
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

function ProgressScreen({ data, scores }: { data: TrainingBackup; scores: ReturnType<typeof scoreMuscleStimulus> }) {
  return (
    <section className="training-screen">
      <div className="training-section-heading">
        <div>
          <span className="training-label">Progress</span>
          <h2>Strength while cutting, cardio mostly easy, recovery visible</h2>
        </div>
      </div>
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
    </section>
  );
}

function ProfileScreen({
  profile,
  providerConfig,
  onSave,
  onSaveProvider,
  onExport,
  onImport,
  onResetData,
  onLoadDemoData
}: {
  profile: UserProfile;
  providerConfig: CoachProviderConfig;
  onSave: (profile: UserProfile) => void;
  onSaveProvider: (config: CoachProviderConfig) => void;
  onExport: () => void;
  onImport: (file: File) => void;
  onResetData: () => Promise<void>;
  onLoadDemoData: () => Promise<void>;
}) {
  const [draft, setDraft] = useState(profile);
  const [providerDraft, setProviderDraft] = useState(providerConfig);
  const [deletePhrase, setDeletePhrase] = useState("");
  const [resetBusy, setResetBusy] = useState(false);
  const [demoBusy, setDemoBusy] = useState(false);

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
            <p>No API key is stored in the browser. AI assist only runs through `/api/training/coach` when `OPENAI_API_KEY` exists on the server; otherwise the rules draft stays active.</p>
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

function createDraftWorkout(blockId: TrainingBlockId): WorkoutSession {
  return {
    id: newId("workout"),
    date: new Date().toISOString(),
    sessionType: "upper strength",
    blockId,
    completed: false,
    exercises: getDefaultWorkoutEntries(blockId)
  };
}

function createPersonalizedDraftFromData(data: TrainingBackup, blockId: TrainingBlockId, option?: AdaptivePlanOption): WorkoutSession {
  const plan = buildWeeklyPlan(data.profile, blockId);
  const muscleScores = scoreMuscleStimulus(data.workouts, exercises);
  const readiness = getTodaysReadiness(data.readiness);
  const decision = buildAdaptiveCoachDecision({
    profile: data.profile,
    activeBlockId: blockId,
    plan,
    workouts: data.workouts,
    cardio: data.cardio,
    recovery: data.recovery,
    metrics: data.metrics,
    readiness,
    muscleScores
  });
  const selectedOption = option ?? decision.options.find((item) => item.id === decision.recommendedOptionId) ?? decision.options[0];

  return buildPersonalizedWorkoutDraft({
    profile: data.profile,
    blockId,
    option: selectedOption,
    readiness,
    readinessScore: decision.readiness,
    workouts: data.workouts,
    cardio: data.cardio,
    recovery: data.recovery,
    metrics: data.metrics,
    muscleScores
  });
}

function buildCoachDraftRequest(data: TrainingBackup, readiness: ReadinessCheckIn, localDecision: CoachDraftRequest["localDecision"], deterministicDraft: WorkoutSession): CoachDraftRequest {
  return {
    profile: data.profile,
    readiness,
    recentWorkouts: data.workouts.slice(0, 14),
    recentCardio: data.cardio.slice(0, 14),
    recentRecovery: data.recovery.slice(0, 10),
    recentMetrics: data.metrics.slice(-8),
    localDecision,
    deterministicDraft
  };
}

function createAcceptedAiWorkout(workout: WorkoutSession, blockId: TrainingBlockId): WorkoutSession {
  return {
    ...workout,
    id: newId("workout"),
    date: new Date().toISOString(),
    blockId,
    completed: false,
    exercises: workout.exercises.map((entry) => ({
      ...entry,
      id: newId("entry"),
      sets: entry.sets.map((set) => ({ ...set, id: newId("set") }))
    }))
  };
}

function dailyAiRequestStorageKey() {
  return `training-ai-requests-${localDateKey()}`;
}

function readDailyAiRequestCount() {
  if (typeof window === "undefined") {
    return 0;
  }

  return Number(window.localStorage.getItem(dailyAiRequestStorageKey()) ?? 0) || 0;
}

function incrementDailyAiRequestCount() {
  if (typeof window === "undefined") {
    return;
  }

  window.localStorage.setItem(dailyAiRequestStorageKey(), String(readDailyAiRequestCount() + 1));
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
    restSeconds: suggestRestSeconds(exercise, type),
    pain: false
  };
}

function estimateWorkoutDuration(workout: WorkoutSession) {
  const setCount = workout.exercises.reduce((total, entry) => total + entry.sets.length, 0);
  return Math.max(35, Math.min(110, 25 + setCount * 4));
}

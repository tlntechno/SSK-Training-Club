import { countsTowardPerformance } from "./setSemantics";
import type {
  Exercise,
  ExerciseEntry,
  ExerciseHistorySample,
  IntensityZone,
  LoadMode,
  ReadinessCheckIn,
  SetEntry,
  SetPrescriptionSnapshot,
  SetType,
  TrainingFocus,
  WorkoutSession
} from "./types";

export interface DesiredLoadContext {
  setType: SetType;
  trainingFocus?: TrainingFocus;
  intensityZone?: IntensityZone;
  targetRepRange: [number, number];
  targetRir?: number;
  targetRpe?: number;
  loadMode?: LoadMode;
}

export interface ContextualLoadReference {
  sample: ExerciseHistorySample;
  match: "exact" | "focus" | "repRange" | "fallback";
  estimatedOneRepMax?: number;
}

export interface SorenessLoadAdjustment {
  multiplier: number;
  rirFloor?: number;
  useLowerRepTarget: boolean;
  blocked: boolean;
  reason?: string;
}

function calibratedRepFactor(reps: number, rir: number) {
  // High-rep/easy sets are weaker evidence: taper Epley beyond 12 effective reps.
  const effectiveReps = Math.min(30, Math.max(1, reps) + Math.min(5, Math.max(0, rir)));
  return 1 + (Math.min(12, effectiveReps) + Math.max(0, effectiveReps - 12) * 0.5) / 30;
}

function estimatePerformanceMax(set: SetEntry, loadMode?: LoadMode) {
  const weight = set.weightKg;
  if (loadMode === "assistance" || typeof weight !== "number" || !Number.isFinite(weight) || weight <= 0) return undefined;
  const rir = typeof set.rir === "number" && Number.isFinite(set.rir)
    ? set.rir
    : typeof set.rpe === "number" && Number.isFinite(set.rpe) ? 10 - set.rpe : 0;
  return weight * calibratedRepFactor(set.reps, rir);
}

export function buildSetPrescriptionSnapshot(entry: ExerciseEntry, workout?: Pick<WorkoutSession, "sessionType" | "title">): SetPrescriptionSnapshot {
  return {
    trainingFocus: entry.trainingFocus,
    intensityZone: entry.intensityZone,
    targetRepRange: entry.targetRepRange,
    targetRir: entry.targetRir,
    targetRpe: entry.targetRpe,
    loadMode: entry.loadMode,
    sessionType: workout?.sessionType,
    workoutTitle: workout?.title
  };
}

function sampleTime(sample: ExerciseHistorySample) {
  return new Date(sample.completedAt).getTime() || 0;
}

function inferredLoadMode(set: SetEntry, entry: Pick<ExerciseEntry, "loadMode">): LoadMode | undefined {
  if (entry.loadMode) return entry.loadMode;
  if (typeof set.assistanceKg === "number") return "assistance";
  if (typeof set.perHandKg === "number") return "perHand";
  if (typeof set.weightKg === "number") return "load";
  return undefined;
}

/**
 * `grip`: only sets done with this grip (sets without a grip count as `grip.fallback`, the exercise's default), so a
 * wide-grip row's loads don't steer a close-grip row (2026-11-24).
 */
export function getExerciseHistorySamples(workouts: WorkoutSession[], exerciseId: string, limit = 24, grip?: { value: string; fallback: string }): ExerciseHistorySample[] {
  const samples: ExerciseHistorySample[] = [];
  const completed = workouts
    .filter((workout) => workout.completed)
    .sort((a, b) => new Date(b.completedAt ?? b.date).getTime() - new Date(a.completedAt ?? a.date).getTime());

  for (const workout of completed) {
    const entries = workout.exercises.filter((item) => item.exerciseId === exerciseId && !item.skipped);
    for (const entry of entries) {
      for (const set of [...entry.sets].reverse()) {
        // Prehab supplies load evidence only; shared hard-set/progression semantics stay unchanged.
        if ((!countsTowardPerformance(set) && set.type !== "prehab") || !Number.isFinite(set.reps) || set.reps <= 0) continue;
        if (typeof set.weightKg !== "number" && typeof set.assistanceKg !== "number") continue;
        if (grip && (set.grip ?? entry.grip ?? grip.fallback) !== grip.value) continue;
        const fallback = buildSetPrescriptionSnapshot(entry, workout);
        samples.push({
          workoutId: workout.id,
          workoutTitle: workout.title,
          sessionType: workout.sessionType,
          completedAt: set.completedAt ?? workout.completedAt ?? workout.date,
          exerciseId,
          set: { ...set },
          prescription: {
            ...fallback,
            ...set.prescription,
            targetRepRange: set.prescription?.targetRepRange ?? fallback.targetRepRange,
            loadMode: set.prescription?.loadMode ?? inferredLoadMode(set, entry)
          }
        });
        if (samples.length >= limit) return samples.sort((a, b) => sampleTime(b) - sampleTime(a));
      }
    }
  }
  return samples.sort((a, b) => sampleTime(b) - sampleTime(a));
}

function rangesOverlap(a: [number, number], b: [number, number]) {
  return a[0] <= b[1] && b[0] <= a[1];
}

function usableSample(sample: ExerciseHistorySample, desired: DesiredLoadContext) {
  if (sample.set.pain || (!countsTowardPerformance(sample.set) && sample.set.type !== "prehab") || !Number.isFinite(sample.set.reps) || sample.set.reps <= 0) return false;
  const mode = inferredLoadMode(sample.set, sample.prescription);
  if (desired.loadMode && mode && desired.loadMode !== mode) return false;
  if (mode === "assistance") {
    const assistance = sample.set.assistanceKg;
    return desired.loadMode === "assistance" && typeof assistance === "number" && Number.isFinite(assistance) && assistance >= 0;
  }
  const weight = sample.set.weightKg;
  return typeof weight === "number" && Number.isFinite(weight) && weight > 0;
}

export function selectContextualLoadReference(samples: ExerciseHistorySample[], desired: DesiredLoadContext): ContextualLoadReference | undefined {
  const usable = samples.filter((sample) => usableSample(sample, desired)).sort((a, b) => sampleTime(b) - sampleTime(a));
  const tiers: Array<{ match: ContextualLoadReference["match"]; test: (sample: ExerciseHistorySample) => boolean }> = [
    {
      match: "exact",
      test: (sample) => sample.set.type === desired.setType && sample.prescription.trainingFocus === desired.trainingFocus && sample.prescription.intensityZone === desired.intensityZone
    },
    {
      match: "focus",
      test: (sample) => sample.set.type === desired.setType && sample.prescription.trainingFocus === desired.trainingFocus
    },
    {
      match: "repRange",
      test: (sample) => sample.set.type === desired.setType && rangesOverlap(sample.prescription.targetRepRange, desired.targetRepRange)
    },
    { match: "fallback", test: (sample) => countsTowardPerformance(sample.set) },
    { match: "fallback", test: (sample) => sample.set.type === "prehab" }
  ];
  for (const tier of tiers) {
    const sample = usable.find(tier.test);
    if (!sample) continue;
    return {
      sample,
      match: tier.match,
      estimatedOneRepMax: estimatePerformanceMax(sample.set, inferredLoadMode(sample.set, sample.prescription))
    };
  }
  return undefined;
}

function severityMultiplier(severity: "mild" | "sore" | "verySore", primary: boolean) {
  if (primary) {
    return severity === "mild" ? 0.95 : severity === "sore" ? 0.9 : 0.75;
  }
  return severity === "mild" ? 1 : severity === "sore" ? 0.95 : 0.9;
}

export function getSorenessLoadAdjustment(exercise: Exercise, readiness: ReadinessCheckIn, focus?: TrainingFocus): SorenessLoadAdjustment {
  const painAreas = new Set(readiness.painAreas ?? []);
  if (readiness.pain || [...exercise.primaryMuscles, ...exercise.secondaryMuscles].some((muscle) => painAreas.has(muscle))) {
    return { multiplier: 0, rirFloor: 5, useLowerRepTarget: true, blocked: true, reason: "Pain is logged for this movement area, so no working load is suggested." };
  }

  let multiplier = 1;
  let rirFloor: number | undefined;
  let useLowerRepTarget = false;
  let strongest: "mild" | "sore" | "verySore" | undefined;
  let verySorePrimary = false;
  for (const soreness of readiness.muscleSoreness ?? []) {
    const primary = exercise.primaryMuscles.includes(soreness.muscle);
    const secondary = exercise.secondaryMuscles.includes(soreness.muscle);
    if (!primary && !secondary) continue;
    multiplier = Math.min(multiplier, severityMultiplier(soreness.severity, primary));
    if (primary) {
      if (soreness.severity === "verySore") verySorePrimary = true;
      if (soreness.severity === "mild") rirFloor = Math.max(rirFloor ?? 0, 3);
      if (soreness.severity === "sore") rirFloor = Math.max(rirFloor ?? 0, 3);
      if (soreness.severity === "verySore") rirFloor = Math.max(rirFloor ?? 0, 4);
      useLowerRepTarget = soreness.severity !== "mild";
    }
    const rank = { mild: 1, sore: 2, verySore: 3 } as const;
    if (!strongest || rank[soreness.severity] > rank[strongest]) strongest = soreness.severity;
  }

  const blocked = verySorePrimary && focus !== "recovery" && focus !== "prehab";
  return {
    multiplier,
    rirFloor,
    useLowerRepTarget,
    blocked,
    reason: strongest ? `${strongest === "verySore" ? "Very sore" : strongest === "sore" ? "Sore" : "Mildly sore"} muscles cap today's load and progression.` : undefined
  };
}

const intensityCaps: Record<IntensityZone, number> = {
  heavy: 0.92,
  moderate: 0.82,
  easy: 0.72,
  recovery: 0.6
};

export function getContextualLoadCeiling({
  exercise,
  reference,
  targetRepRange,
  targetRir,
  intensityZone,
  readiness,
  trainingFocus
}: {
  exercise: Exercise;
  reference?: ContextualLoadReference;
  targetRepRange: [number, number];
  targetRir: number;
  intensityZone: IntensityZone;
  readiness: ReadinessCheckIn;
  trainingFocus?: TrainingFocus;
}) {
  const soreness = getSorenessLoadAdjustment(exercise, readiness, trainingFocus);
  const targetReps = soreness.useLowerRepTarget || intensityZone === "easy" || intensityZone === "recovery" ? targetRepRange[0] : targetRepRange[1];
  const rirFloor = Math.max(targetRir, soreness.rirFloor ?? 0);
  if (!reference?.estimatedOneRepMax || !Number.isFinite(reference.estimatedOneRepMax) || reference.estimatedOneRepMax <= 0 || inferredLoadMode(reference.sample.set, reference.sample.prescription) === "assistance" || soreness.blocked) {
    return { maxWeightKg: undefined, targetReps, rirFloor, soreness, reliable: false };
  }
  // Active-set callers may still supply an untapered estimate. Never raise that estimate.
  const calibratedMax = estimatePerformanceMax(reference.sample.set, inferredLoadMode(reference.sample.set, reference.sample.prescription));
  const estimatedOneRepMax = Math.min(reference.estimatedOneRepMax, calibratedMax ?? reference.estimatedOneRepMax);
  const translated = estimatedOneRepMax / calibratedRepFactor(targetReps, rirFloor);
  const intensityCap = estimatedOneRepMax * intensityCaps[intensityZone];
  const maxWeightKg = Math.max(0, Math.min(translated, intensityCap) * soreness.multiplier);
  return { maxWeightKg, targetReps, rirFloor, soreness, reliable: true };
}

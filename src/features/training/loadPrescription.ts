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
 * wide-grip row's loads don't steer a close-grip row (2026-11-24). With `keyOf`, grips with the same key count as one.
 */
export function getExerciseHistorySamples(workouts: WorkoutSession[], exerciseId: string, limit = 24, grip?: { value: string; fallback: string; keyOf?: (grip: string) => string }): ExerciseHistorySample[] {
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
        if (grip) {
          // Same width + hands share history (2026-11-25): `keyOf` maps a grip to its progress key.
          const key = grip.keyOf ?? ((value: string) => value);
          if (key(set.grip ?? entry.grip ?? grip.fallback) !== key(grip.value)) continue;
        }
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

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Where the user was before a break, and how far back today's session should go (2026-11-25: after a couple of weeks
 * off the coach treated the lighter comeback sessions as a new baseline and kept suggesting ~50% loads).
 *
 * A break is the latest gap of 7+ days between completed workouts in the last 16 weeks (or since the last workout).
 * The anchor is the best working set of this exercise before it. The next session aims for a share of it:
 * the first one back is handled by the return ramp (multiplier 1 here, the ramp trims it); after a 14+ day break the
 * second session aims for ~93%, then the full level; shorter breaks are back to full on the second session.
 * No anchor when the user is already back (≥ 97%), after 6 sessions back (a lasting change), or when pain was logged
 * around the break: reduced loads after pain or injury stay reduced.
 */
export interface LoadAnchor {
  exerciseId: string;
  weightKg: number;
  reps: number;
  rir?: number;
  date: string;
  estimatedOneRepMax: number;
  recentEstimatedOneRepMax?: number;
  breakDays: number;
  sessionsSinceReturn: number;
  /** Share of the pre-break level for the next session. */
  multiplier: number;
  sample: ExerciseHistorySample;
}

export function getLoadAnchor(workouts: WorkoutSession[], exerciseId: string, grip?: { value: string; fallback: string; keyOf?: (grip: string) => string }, now = new Date()): LoadAnchor | undefined {
  const nowMs = now.getTime();
  const times = workouts
    .filter((workout) => workout.completed)
    .map((workout) => new Date(workout.completedAt ?? workout.date).getTime())
    .filter((time) => Number.isFinite(time) && time <= nowMs && nowMs - time <= 112 * DAY_MS)
    .sort((a, b) => a - b);
  if (!times.length) return undefined;
  let gapIndex = -1;
  let breakDays = 0;
  const sinceLast = (nowMs - times[times.length - 1]) / DAY_MS;
  if (sinceLast >= 7) {
    gapIndex = times.length;
    breakDays = Math.round(sinceLast);
  } else {
    for (let index = times.length - 1; index > 0; index -= 1) {
      const gap = (times[index] - times[index - 1]) / DAY_MS;
      if (gap >= 7) {
        gapIndex = index;
        breakDays = Math.round(gap);
        break;
      }
    }
  }
  if (gapIndex <= 0) return undefined;
  const sessionsSinceReturn = times.length - gapIndex;
  if (sessionsSinceReturn > 6) return undefined;
  const breakStart = times[gapIndex - 1];
  const samples = getExerciseHistorySamples(workouts, exerciseId, 400, grip).filter((sample) => nowMs - sampleTime(sample) <= 112 * DAY_MS);
  if (samples.some((sample) => sample.set.pain && sampleTime(sample) >= breakStart - 14 * DAY_MS)) return undefined;
  const loaded = (sample: ExerciseHistorySample) => countsTowardPerformance(sample.set) && !sample.set.pain && typeof sample.set.weightKg === "number" && sample.set.weightKg > 0;
  const withMax = (sample: ExerciseHistorySample) => ({ sample, max: estimatePerformanceMax(sample.set, inferredLoadMode(sample.set, sample.prescription)) ?? 0 });
  const before = samples.filter((sample) => sampleTime(sample) <= breakStart && loaded(sample)).map(withMax);
  if (!before.length) return undefined;
  const best = before.reduce((top, item) => (item.max > top.max ? item : top), before[0]);
  if (best.max <= 0) return undefined;
  const after = samples.filter((sample) => sampleTime(sample) > breakStart && loaded(sample)).map(withMax);
  const recentBest = after.length ? Math.max(...after.map((item) => item.max)) : undefined;
  if (recentBest !== undefined && recentBest >= best.max * 0.97) return undefined;
  const next = sessionsSinceReturn + 1;
  const long = breakDays >= 14;
  const multiplier = next === 1 ? (long ? 0.85 : 0.9) : next === 2 && long ? 0.93 : 1;
  return {
    exerciseId,
    weightKg: best.sample.set.weightKg!,
    reps: best.sample.set.reps,
    ...(typeof best.sample.set.rir === "number" ? { rir: best.sample.set.rir } : {}),
    date: best.sample.completedAt,
    estimatedOneRepMax: best.max,
    ...(recentBest !== undefined ? { recentEstimatedOneRepMax: recentBest } : {}),
    breakDays,
    sessionsSinceReturn,
    multiplier,
    sample: best.sample
  };
}

/** An anchor from a client request, re-derived on the server from its set (never trusting a sent estimate). */
export function anchorFromRequest(anchor: { weightKg: number; reps: number; rir?: number; todayShare: number } | undefined): Pick<LoadAnchor, "estimatedOneRepMax" | "multiplier"> | undefined {
  if (!anchor || !Number.isFinite(anchor.weightKg) || anchor.weightKg <= 0 || anchor.weightKg > 500 || !Number.isFinite(anchor.reps) || anchor.reps < 1 || anchor.reps > 60) return undefined;
  const rir = typeof anchor.rir === "number" && Number.isFinite(anchor.rir) ? Math.max(0, Math.min(6, anchor.rir)) : 2;
  const multiplier = Number.isFinite(anchor.todayShare) ? Math.max(0.5, Math.min(1, anchor.todayShare)) : 0.85;
  return { estimatedOneRepMax: anchor.weightKg * calibratedRepFactor(anchor.reps, rir), multiplier };
}

/** The heaviest load the anchor allows for a target: the pre-break level times today's share, translated to the reps. */
export function anchoredMaxWeight(anchor: Pick<LoadAnchor, "estimatedOneRepMax" | "multiplier">, targetReps: number, targetRir: number) {
  return (anchor.estimatedOneRepMax * anchor.multiplier) / calibratedRepFactor(targetReps, targetRir);
}

function severityMultiplier(severity: "mild" | "sore" | "verySore", primary: boolean) {
  if (primary) {
    // 2026-12-03: mild soreness barely limits (it's normal when training hard); sore trims; very sore blocks.
    return severity === "mild" ? 0.97 : severity === "sore" ? 0.95 : 0.75;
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
      if (soreness.severity === "sore") rirFloor = Math.max(rirFloor ?? 0, 2);
      if (soreness.severity === "verySore") rirFloor = Math.max(rirFloor ?? 0, 4);
      // Only very sore work drops to the low end of the rep range; "sore" keeps the reps and trims the load.
      useLowerRepTarget = useLowerRepTarget || soreness.severity === "verySore";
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
  heavy: 0.95,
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
  trainingFocus,
  anchor
}: {
  exercise: Exercise;
  reference?: ContextualLoadReference;
  targetRepRange: [number, number];
  targetRir: number;
  intensityZone: IntensityZone;
  readiness: ReadinessCheckIn;
  trainingFocus?: TrainingFocus;
  /** Pre-break level (getLoadAnchor): lighter comeback sessions don't lower the ceiling below it. */
  anchor?: Pick<LoadAnchor, "estimatedOneRepMax" | "multiplier">;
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
  // A set taken to failure (0 in reserve) may use the full calibrated estimate for its reps (2026-12-03).
  const intensityCap = estimatedOneRepMax * (rirFloor <= 0 ? 1 : intensityCaps[intensityZone]);
  const recentMax = Math.min(translated, intensityCap);
  const anchorMax = anchor ? Math.min(anchoredMaxWeight(anchor, targetReps, rirFloor), anchor.estimatedOneRepMax * anchor.multiplier * intensityCaps[intensityZone]) : 0;
  const maxWeightKg = Math.max(0, Math.max(recentMax, anchorMax) * soreness.multiplier);
  return { maxWeightKg, targetReps, rirFloor, soreness, reliable: true };
}

/**
 * The hard ceiling for an AI next-set load (2026-11-25). The rule engine's own suggestion is a reference, not a
 * ceiling: the AI may go further, up to the lowest of
 * - proven load plus a step: the last working set today +10% with 2+ extra reps in reserve, +5% at the target reserve,
 *   no increase below it (at least one practical load step when there was plenty in reserve);
 * - the history ceiling: the best e1RM from today, earlier sets with this grip and the pre-break anchor, translated to
 *   the AI's reps and reserve and capped per intensity zone;
 * - soreness from today's check-in.
 * It never falls below the rule suggestion (already within its own limits). Pain or blocked soreness: no load.
 */
export interface NextSetSafetyBand {
  maxWeightKg?: number;
  rirFloor: number;
  blocked: boolean;
}

export function nextSetSafetyBand(input: {
  exercise?: Exercise;
  currentSets: SetEntry[];
  previousSets: ExerciseHistorySample[];
  targetReps: number;
  targetRir: number;
  intensityZone?: IntensityZone;
  trainingFocus?: TrainingFocus;
  readiness?: ReadinessCheckIn;
  anchor?: Pick<LoadAnchor, "estimatedOneRepMax" | "multiplier">;
  deterministic: { recommendedWeightKg?: number; targetRir?: number };
  /** The learned step scale (0.5-2.5): above 1 the band's step grows with it; it never lowers the band. */
  learnedRate?: number;
}): NextSetSafetyBand {
  const soreness = input.exercise && input.readiness ? getSorenessLoadAdjustment(input.exercise, input.readiness, input.trainingFocus) : { multiplier: 1, blocked: false, useLowerRepTarget: false } as SorenessLoadAdjustment;
  // A set to failure (rule target 0) may stay at 0; otherwise the AI keeps at least 1 in reserve.
  const rirFloor = Math.max(Math.min(1, input.deterministic.targetRir ?? 2), soreness.rirFloor ?? 0, (input.deterministic.targetRir ?? 2) - 1);
  const working = input.currentSets.filter((set) => set.completedAt && set.type !== "warmup" && typeof set.weightKg === "number" && set.weightKg > 0);
  const last = working[working.length - 1];
  if (soreness.blocked || last?.pain) return { blocked: true, rirFloor };
  const reserveTarget = Math.max(rirFloor, input.targetRir);
  let proven: number | undefined;
  if (last) {
    const weight = last.weightKg!;
    const reserve = typeof last.rir === "number" ? last.rir : typeof last.rpe === "number" ? 10 - last.rpe : 2;
    const plenty = reserve >= (input.deterministic.targetRir ?? 2) + 2;
    const scale = Math.max(1, Math.min(2.5, input.learnedRate ?? 1));
    const share = Math.min(0.3, (plenty ? 0.1 : reserve >= (input.deterministic.targetRir ?? 2) ? 0.05 : 0) * scale);
    const practicalStep = input.exercise?.mainLift || weight >= 20 ? 2.5 : 1;
    proven = Math.max(weight * (1 + share), plenty ? weight + practicalStep : weight);
    // More reps than the proven set: the e1RM ceiling below decides how much load those reps allow.
  }
  const maxes = [
    ...working.map((set) => estimatePerformanceMax(set) ?? 0),
    ...input.previousSets.filter((sample) => !sample.set.pain && countsTowardPerformance(sample.set)).map((sample) => estimatePerformanceMax(sample.set, inferredLoadMode(sample.set, sample.prescription)) ?? 0),
    input.anchor ? input.anchor.estimatedOneRepMax * input.anchor.multiplier : 0
  ];
  const best = Math.max(0, ...maxes);
  const history = best > 0 ? Math.min(best / calibratedRepFactor(input.targetReps, reserveTarget), best * intensityCaps[input.intensityZone ?? "moderate"]) : undefined;
  const candidates = [proven, history].filter((value): value is number => typeof value === "number");
  const ceiling = candidates.length ? Math.min(...candidates) * soreness.multiplier : undefined;
  const floor = input.deterministic.recommendedWeightKg;
  const maxWeightKg = ceiling === undefined ? floor : Math.max(ceiling, floor ?? 0);
  return { maxWeightKg, rirFloor, blocked: false };
}

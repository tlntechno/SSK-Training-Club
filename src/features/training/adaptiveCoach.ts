import { getCoachProviderName, getStoredCoachModel, normalizeCoachProviderMode } from "./coachModels";
import { buildTrainingDurationPolicy } from "./durationPolicy";
import { normalizeGamificationState } from "./gamification";
import { migrateMergedExercises } from "./exerciseGrips";
import { AI_TIMEOUT_DEFAULT_MS, AI_TIMEOUT_MAX_MS, AI_TIMEOUT_MIN_MS, buildIllnessPolicy, normalizeIllnessLevel } from "./types";
import { normalizeExercisePreferences } from "./exercisePreferences";
import { normalizeEffortIntent } from "./effortIntent";
import { isHardSet } from "./scoring";
import { getExercise } from "./seed";
import type {
  AdaptivePlanOption,
  BodyMetric,
  BodyRegion,
  SessionDetails,
  SessionKind,
  WorkoutPlanDay,
  CardioSession,
  CoachDecision,
  CoachNote,
  CoachProviderConfig,
  Exercise,
  MuscleStimulusScore,
  RecentMuscleRecoverySummary,
  ReadinessCheckIn,
  ReadinessFactor,
  ReadinessScore,
  RecoverySession,
  SessionType,
  TrainingBackup,
  TrainingBlockId,
  TrainingContext,
  CoachHeadsUp,
  UserProfile,
  WorkoutPlan,
  WorkoutSession
} from "./types";

type BackupWithV2Defaults = Omit<TrainingBackup, "readiness" | "coachNotes" | "coachProviderConfig" | "customExercises" | "gamification" | "version"> & {
  version?: 1 | 2 | 3;
  readiness?: ReadinessCheckIn[];
  coachNotes?: CoachNote[];
  coachProviderConfig?: CoachProviderConfig;
  customExercises?: Exercise[];
  gamification?: Partial<TrainingBackup["gamification"]>;
};

interface BuildAdaptiveCoachDecisionInput {
  profile: UserProfile;
  activeBlockId: TrainingBlockId;
  plan: WorkoutPlan;
  workouts: WorkoutSession[];
  cardio: CardioSession[];
  recovery: RecoverySession[];
  metrics: BodyMetric[];
  readiness: ReadinessCheckIn;
  muscleScores: MuscleStimulusScore[];
  recentMuscleRecovery?: RecentMuscleRecoverySummary;
  trainingContext?: TrainingContext;
  now?: Date;
}

const lowerBodyTypes = new Set<SessionType>(["lower strength", "lower volume"]);

function isGlobalPerformanceConcern(trend: TrainingContext["performance"]["falling"][number]) {
  return trend.severeTargetShortfall === true || trend.sustainedTargetShortfall === true || trend.missedTargets >= 2 || trend.highEffortSets >= 3;
}

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));
const dateKey = (date: Date | string) => new Date(date).toISOString().slice(0, 10);
const titleCase = (value: string) => value.replace(/\b\w/g, (letter) => letter.toUpperCase());
function inferSlot(now = new Date()) {
  const hour = now.getHours();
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

function isWithinRollingWeek(dateIso: string, now = new Date()) {
  const start = new Date(now);
  start.setDate(start.getDate() - 6);
  start.setHours(0, 0, 0, 0);
  return new Date(dateIso) >= start;
}

function getSameDayCompletedWorkouts(workouts: WorkoutSession[], now = new Date()) {
  const key = dateKey(now);
  return workouts.filter((session) => session.completed && dateKey(session.date) === key);
}

/** Separate sessions today: a "part 2" added to an earlier session is the same session (2026-12-02). */
function countSameDaySessions(workouts: WorkoutSession[]) {
  return workouts.filter((session) => !session.continuesWorkoutId).length;
}

/**
 * Hard sets logged today (2026-12-02): only sets near failure count (isHardSet: 3 or fewer reps in reserve). An AMRAP
 * logs a set per station and round, so 5 rounds of 5 stations used to count as 25 "hard" sets even when it felt
 * moderate, which turned every later session that day into recovery.
 */
function countLoggedHardSets(workouts: WorkoutSession[]) {
  return workouts.reduce((total, session) => total + session.exercises.reduce((entryTotal, entry) => entryTotal + entry.sets.filter((set) => !set.pain && isHardSet(set)).length, 0), 0);
}

/** Today was genuinely heavy: lots of hard sets, or a session rated brutal (session RPE 10). */
const SAME_DAY_HEAVY_HARD_SETS = 15;
function sameDayWasHeavy(workouts: WorkoutSession[], hardSets: number) {
  return hardSets >= SAME_DAY_HEAVY_HARD_SETS || workouts.some((session) => (session.postSession?.sessionRpe ?? 0) >= 10);
}

const muscleWords: Partial<Record<string, string>> = { frontDelts: "shoulders", sideDelts: "shoulders", rearDelts: "shoulders", rotatorCuffScapula: "shoulders", chest: "chest", lowerBack: "lower back", quads: "knees", hamstrings: "hamstrings", glutes: "hips", calves: "calves", biceps: "elbows", triceps: "elbows", forearms: "wrists" };

/**
 * The coach's one heads-up for today (2026-12-03): what it noticed that might call for a lighter day, in a friendly,
 * no-blame tone, and the user decides. The most relevant signal leads: time away, a big earlier session today, lifts
 * that dipped, a local pain area (which is routed around either way; the question is only about the rest).
 */
export function buildCoachHeadsUp(input: { context?: TrainingContext; sameDayWorkouts: WorkoutSession[]; sameDayHardSets: number; answer?: "easier" | "asPlanned" }): CoachHeadsUp | undefined {
  const { context, answer } = input;
  const ramp = context?.returnRamp;
  if (ramp && (ramp.active || ramp.suggested) && typeof ramp.daysSinceLastCompletedWorkout === "number") {
    return { kind: "timeAway", title: "Welcome back", message: `It's been ${ramp.daysSinceLastCompletedWorkout} days since your last session. No shade, but we'd take it a little easier today and build back up from there.`, ...(answer ? { answer } : {}) };
  }
  if (input.sameDayWorkouts.length && sameDayWasHeavy(input.sameDayWorkouts, input.sameDayHardSets)) {
    return { kind: "bigEarlierSession", title: "Big session already today", message: `You've already put in ${input.sameDayHardSets} hard sets today. Something a bit lighter on the muscles you haven't hit might suit.`, ...(answer ? { answer } : {}) };
  }
  const falling = (context?.performance.fallingDetected ?? context?.performance.falling ?? []).filter(isGlobalPerformanceConcern);
  if (falling.length) {
    const names = falling.slice(0, 2).map((trend) => getExercise(trend.exerciseId)?.name ?? "A lift");
    return { kind: "fallingLifts", title: "A couple of lifts dipped", message: `${names.join(" and ")} ${names.length === 1 ? "has" : "have"} dipped the last few sessions. Happens to everyone. Maybe go a bit lighter on ${names.length === 1 ? "it" : "them"} today?`, ...(answer ? { answer } : {}) };
  }
  if (context?.pain.localizedPain) {
    const areas = Array.from(new Set((context.pain.areas ?? []).map((muscle) => muscleWords[muscle] ?? muscle))).slice(0, 2);
    return { kind: "localPain", title: "Pain noted", message: `You flagged your ${areas.join(" and ") || "pain area"}. We'll steer clear of it either way. Want the rest of the session a bit lighter too?`, ...(answer ? { answer } : {}) };
  }
  return undefined;
}

export function createDefaultReadinessCheckIn(now = new Date()): ReadinessCheckIn {
  const key = dateKey(now);
  return {
    id: `readiness-${key}`,
    date: now.toISOString(),
    sleepQuality: 3,
    soreness: 3,
    motivation: 3,
    stress: 3,
    pain: false,
    illnessLevel: 0,
    illnessSymptomsSevere: false,
    energy: 3,
    timeAvailableMin: 60,
    sessionSlot: inferSlot(now)
  };
}

export function createDefaultCoachNote(now = new Date()): CoachNote {
  const key = dateKey(now);
  return {
    id: `coach-note-${key}`,
    date: now.toISOString(),
    body: "",
    updatedAt: now.toISOString()
  };
}

export function createDefaultCoachProviderConfig(now = new Date()): CoachProviderConfig {
  return {
    id: "coach-provider",
    mode: "rulesOnly",
    enabled: false,
    providerName: "Rules only",
    model: "rules",
    dailyRequestLimit: 0,
    timeoutMs: 0,
    updatedAt: now.toISOString()
  };
}

/** Today's check-in, or a neutral default; `preferredMinutes` (from the training setup) sets the default time. */
export function getTodaysReadiness(readiness: ReadinessCheckIn[], now = new Date(), preferredMinutes?: number) {
  const key = dateKey(now);
  const fallback = createDefaultReadinessCheckIn(now);
  const latest = [...readiness].filter((item) => dateKey(item.date) === key).sort((a, b) => b.date.localeCompare(a.date))[0] ?? (preferredMinutes ? { ...fallback, timeAvailableMin: preferredMinutes } : fallback);
  return { ...latest, illnessLevel: normalizeIllnessLevel(latest.illnessLevel), illnessSymptomsSevere: latest.illnessSymptomsSevere === true };
}

export function getTodaysCoachNote(notes: CoachNote[], now = new Date()) {
  const key = dateKey(now);
  return notes.find((item) => dateKey(item.date) === key) ?? createDefaultCoachNote(now);
}

export function normalizeTrainingBackup(backup: BackupWithV2Defaults, now = new Date()): TrainingBackup {
  const providerConfig = backup.coachProviderConfig ?? createDefaultCoachProviderConfig(now);
  const normalizedProviderMode = normalizeCoachProviderMode(providerConfig.mode);
  const providerName = getCoachProviderName(normalizedProviderMode);
  const model = getStoredCoachModel(normalizedProviderMode);
  const requestedDailyLimit = providerConfig.dailyRequestLimit && providerConfig.dailyRequestLimit > 0 ? providerConfig.dailyRequestLimit : 3;
  const requestedTimeoutMs = providerConfig.timeoutMs && providerConfig.timeoutMs >= AI_TIMEOUT_MIN_MS ? providerConfig.timeoutMs : AI_TIMEOUT_DEFAULT_MS;

  return {
    ...backup,
    profile: backup.profile ? normalizeExercisePreferences(backup.profile) : backup.profile,
    // Chin-up, neutral-grip pulldown and close-grip bench became grips of their base exercise (2026-11-25).
    ...(Array.isArray(backup.workouts) ? { workouts: migrateMergedExercises(backup.workouts) } : {}),
    version: 3,
    exportedAt: backup.exportedAt ?? now.toISOString(),
    readiness: (backup.readiness ?? []).map((item) => ({ ...item, illnessLevel: normalizeIllnessLevel(item.illnessLevel), illnessSymptomsSevere: item.illnessSymptomsSevere === true })),
    coachNotes: backup.coachNotes ?? [],
    customExercises: backup.customExercises ?? [],
    gamification: normalizeGamificationState(backup.gamification, now),
    coachProviderConfig: {
      ...createDefaultCoachProviderConfig(now),
      ...providerConfig,
      mode: normalizedProviderMode,
      enabled: normalizedProviderMode !== "rulesOnly" ? providerConfig.enabled === true : false,
      providerName,
      model,
      dailyRequestLimit: normalizedProviderMode === "rulesOnly" ? 0 : Math.max(1, Math.min(20, requestedDailyLimit)),
      timeoutMs: normalizedProviderMode === "rulesOnly" ? 0 : Math.max(AI_TIMEOUT_MIN_MS, Math.min(AI_TIMEOUT_MAX_MS, requestedTimeoutMs))
    }
  };
}

function addFactor(factors: ReadinessFactor[], factor: ReadinessFactor) {
  factors.push({
    ...factor,
    impact: Math.round(factor.impact)
  });
}

function getReadinessBand(value: number): Pick<ReadinessScore, "band" | "label"> {
  if (value >= 80) {
    return { band: "green", label: "Ready" };
  }

  if (value >= 60) {
    return { band: "yellow", label: "Caution" };
  }

  if (value >= 40) {
    return { band: "orange", label: "Modify" };
  }

  return { band: "red", label: "Recover" };
}

function buildReadinessScore(input: BuildAdaptiveCoachDecisionInput, now: Date): ReadinessScore {
  const { readiness, cardio, recovery, metrics, muscleScores } = input;
  const recentCardio = cardio.filter((session) => isWithinRollingWeek(session.date, now));
  const recentRecovery = recovery.filter((session) => isWithinRollingWeek(session.date, now));
  const sameDayWorkouts = getSameDayCompletedWorkouts(input.workouts, now);
  const sameDayPain = sameDayWorkouts.some((session) => session.exercises.some((entry) => entry.sets.some((set) => set.pain)));
  const latestMetric = [...metrics].sort((a, b) => b.date.localeCompare(a.date))[0];
  const fatigueMuscles = muscleScores.filter((score) => score.status === "highFatigue" || score.status === "overdoing");
  const recentProtectedCount = input.recentMuscleRecovery?.protectedMuscles.length ?? 0;
  const hardCardioCount = recentCardio.filter((session) => session.intensity === "hard" || session.intervals || session.rpe >= 8).length;
  const recoveryWarnings = recentRecovery.filter((session) => session.dizzinessOrHeadache).length;
  const factors: ReadinessFactor[] = [];
  // Readiness is the check-in (2026-12-03): a neutral check-in (all 3s) is a normal day at 80. Signals the coach infers
  // (recent muscle load, hard cardio, time away, falling lifts, an earlier session today, a local pain area) are listed
  // for context but don't lower the score; they act where they belong (muscle protection, a lift's load) or through
  // the heads-up the user answers.
  let score = 80;

  const sleepImpact = (readiness.sleepQuality - 3) * 7;
  score += sleepImpact;
  addFactor(factors, {
    id: "sleep",
    label: "Sleep",
    impact: sleepImpact,
    tone: sleepImpact >= 5 ? "positive" : sleepImpact <= -5 ? "warning" : "neutral",
    detail: readiness.sleepQuality >= 4 ? "Sleep quality supports training." : readiness.sleepQuality <= 2 ? "Poor sleep lowers the ceiling today." : "Sleep looks workable."
  });

  const sorenessImpact = (3 - readiness.soreness) * 6;
  score += sorenessImpact;
  addFactor(factors, {
    id: "soreness",
    label: "Soreness",
    impact: sorenessImpact,
    tone: sorenessImpact >= 5 ? "positive" : sorenessImpact <= -5 ? "caution" : "neutral",
    detail: readiness.soreness >= 4 ? "Soreness is high, so reduce fatigue exposure." : readiness.soreness <= 2 ? "Low soreness leaves room for planned work." : "Soreness is manageable."
  });

  const motivationImpact = (readiness.motivation - 3) * 6;
  score += motivationImpact;
  addFactor(factors, {
    id: "motivation",
    label: "Focus",
    impact: motivationImpact,
    tone: motivationImpact >= 5 ? "positive" : motivationImpact <= -5 ? "caution" : "neutral",
    detail: readiness.motivation >= 4 ? "Motivation and focus are good." : readiness.motivation <= 2 ? "Low drive argues for simpler decisions." : "Focus is fine."
  });

  const stressImpact = (3 - readiness.stress) * 5;
  score += stressImpact;
  addFactor(factors, {
    id: "stress",
    label: "Stress",
    impact: stressImpact,
    tone: stressImpact >= 5 ? "positive" : stressImpact <= -5 ? "caution" : "neutral",
    detail: readiness.stress >= 4 ? "Stress is elevated, keep intensity honest." : readiness.stress <= 2 ? "Stress is controlled." : "Stress is not a major limiter."
  });

  if (readiness.pain) {
    score -= 22;
    addFactor(factors, {
      id: "pain",
      label: "Pain flag",
      impact: -22,
      tone: "warning",
      detail: "Pain is a stop-and-adjust signal. Avoid pushing through it."
    });
  }

  if (input.trainingContext?.pain.localizedPain) {
    addFactor(factors, {
      id: "localized-pain",
      label: "Pain area",
      impact: 0,
      tone: "warning",
      detail: input.trainingContext.pain.summary ?? "Local pain area selected, so route around it."
    });
  }

  if (readiness.energy) {
    const energyImpact = (readiness.energy - 3) * 5;
    score += energyImpact;
    addFactor(factors, {
      id: "energy",
      label: "Energy",
      impact: energyImpact,
      tone: energyImpact >= 5 ? "positive" : energyImpact <= -5 ? "caution" : "neutral",
      detail: readiness.energy >= 4 ? "Energy is good enough to train with intent." : readiness.energy <= 2 ? "Low energy favors a simpler session." : "Energy is workable."
    });
  }

  if (fatigueMuscles.length > 0) {
    const impact = 0;
    addFactor(factors, {
      id: "muscle-fatigue",
      label: "Muscle fatigue",
      impact,
      tone: fatigueMuscles.some((item) => item.status === "overdoing") ? "warning" : "caution",
      detail: `${fatigueMuscles.length} muscle zone${fatigueMuscles.length === 1 ? "" : "s"} already show high fatigue.`
    });
  }

  if (recentProtectedCount > 0) {
    const impact = 0;
    addFactor(factors, {
      id: "recent-muscle-recovery",
      label: "Recent muscle load",
      impact,
      tone: "caution",
      detail: `${recentProtectedCount} muscle zone${recentProtectedCount === 1 ? "" : "s"} need short-term recovery from the last 72 hours.`
    });
  }

  if (hardCardioCount > 0) {
    const impact = 0;
    addFactor(factors, {
      id: "hard-cardio",
      label: "Cardio load",
      impact,
      tone: "caution",
      detail: "Hard cardio is already covered; keep the next cardio easy."
    });
  }

  if (input.trainingContext?.returnRamp.active || input.trainingContext?.returnRamp.suggested) {
    const impact = 0;
    addFactor(factors, {
      id: "return-ramp",
      label: "Return ramp",
      impact,
      tone: "caution",
      detail: input.trainingContext.returnRamp.reason ?? "Time away from training means today's ceiling is lower."
    });
  }

  const globalPerformanceConcerns = (input.trainingContext?.performance.fallingDetected ?? input.trainingContext?.performance.falling ?? []).filter(isGlobalPerformanceConcern);
  if (globalPerformanceConcerns.length) {
    const impact = 0;
    addFactor(factors, {
      id: "performance-trend",
      label: "Performance trend",
      impact,
      tone: "caution",
      detail: "Recent main-lift performance is falling, so progression should be conservative."
    });
  }

  if (sameDayWorkouts.length > 0) {
    const sessions = countSameDaySessions(sameDayWorkouts);
    const impact = 0;
    addFactor(factors, {
      id: "same-day-training",
      label: "Trained today",
      impact,
      tone: "neutral",
      detail: `${sessions} completed session${sessions === 1 ? "" : "s"} already logged today. This one leans on the muscles you haven't trained yet.`
    });
  }

  if (sameDayPain) {
    score -= 12;
    addFactor(factors, {
      id: "same-day-pain",
      label: "Pain earlier",
      impact: -12,
      tone: "warning",
      detail: "Pain was logged earlier today, so later plans should stay conservative."
    });
  }

  if (recoveryWarnings > 0) {
    score -= 12;
    addFactor(factors, {
      id: "recovery-warning",
      label: "Recovery warning",
      impact: -12,
      tone: "warning",
      detail: "Recent dizziness or headache means heat/cold should be conservative."
    });
  } else if (recentRecovery.some((session) => session.sauna || session.cold)) {
    score += 3;
    addFactor(factors, {
      id: "sauna-cold",
      label: "Sauna / cold",
      impact: 3,
      tone: "positive",
      detail: "Recent recovery work looks tolerated."
    });
  }

  if (latestMetric?.recoveryRating) {
    const impact = (latestMetric.recoveryRating - 3) * 4;
    score += impact;
    addFactor(factors, {
      id: "body-metric-recovery",
      label: "Body metrics",
      impact,
      tone: impact >= 4 ? "positive" : impact <= -4 ? "caution" : "neutral",
      detail: `Latest recovery rating is ${latestMetric.recoveryRating}/5.`
    });
  }

  const illness = buildIllnessPolicy(readiness);
  if (illness.active) {
    addFactor(factors, {
      id: "illness", label: "Illness", impact: illness.restOnly ? -80 : -40, tone: "warning",
      detail: illness.restOnly ? "Illness calls for rest, not training today." : "Illness or recovery limits today to optional gentle mobility, without cardio."
    });
  }
  const value = Math.round(Math.min(clamp(score, 20, 100), illness.active ? illness.restOnly ? 20 : 39 : 100));
  return {
    value,
    ...getReadinessBand(value),
    factors: factors.sort((a, b) => Math.abs(b.impact) - Math.abs(a.impact))
  };
}

function getRecommendedOptionId(score: number, wholeBodyPain: boolean): AdaptivePlanOption["id"] {
  if (wholeBodyPain || score < 40) {
    return "recovery";
  }

  if (score < 60) {
    return "easier";
  }

  return "planned";
}

function fitDuration(templateMin: number, timeAvailableMin?: number) {
  return buildTrainingDurationPolicy(timeAvailableMin, templateMin).preferredMin;
}

function buildPlanOptions(input: BuildAdaptiveCoachDecisionInput, recommendedOptionId: AdaptivePlanOption["id"], sameDayCompletedCount = 0) {
  const illness = buildIllnessPolicy(input.readiness);
  if (illness.active) {
    return [{
      id: "recovery" as const,
      title: illness.restOnly ? "Rest today" : "Rest or gentle mobility",
      summary: illness.restOnly ? "Skip training today. Let your body recover." : "Rest is welcome. If comfortable, do a little gentle mobility at home, without raising your pulse.",
      intensity: "recovery" as const,
      sessionType: "recovery" as const,
      estimatedDurationMin: Math.min(illness.maxDurationMin, input.readiness.timeAvailableMin ?? illness.maxDurationMin),
      fatigueCost: 1 as const,
      avoidToday: ["Cardio", "Heavy strength training", "Progression", "Sauna and cold exposure"],
      actions: illness.restOnly ? ["Skip the gym and rest.", "Reassess how you feel before returning."] : ["Keep optional light movement to at most 20 minutes, RPE 5 or lower and 4+ RIR.", "Stop if symptoms worsen; skip cardio and heavy work."],
      recommended: true
    }];
  }
  const currentDay = input.plan.days[0];
  const plannedTitle = currentDay ? titleCase(currentDay.type) : "Planned session";
  const hasSameDaySession = sameDayCompletedCount > 0;
  const context = input.trainingContext;
  // "Caution" comes from what the user told us (2026-12-03), or from the heads-up they accepted (time away applied).
  const contextCaution = Boolean(context?.returnRamp.active || input.readiness.sleepQuality <= 2 || (input.readiness.energy ?? 3) <= 2 || input.readiness.soreness >= 4);
  const hardCardioCap = context?.cardio.hardCardioCovered === true;
  const avoidToday = Array.from(new Set([
    ...(hasSameDaySession ? ["Hard intervals", "Extra failure sets"] : ["Random fatigue"]),
    ...(hardCardioCap ? ["Hard cardio"] : []),
    ...(context?.pain.localizedPain ? ["Painful movement patterns"] : []),
    ...(context?.returnRamp.active ? ["PR attempts", "Failure sets"] : [])
  ]));
  const contextActions = [
    context?.returnRamp.active ? "Re-entry day: cap load, trim one set where useful, and leave at least 3 RIR." : "",
    context?.pain.localizedPain ? "Route around the selected pain areas; do not test them with heavy work." : "",
    context?.performance.falling.length ? "Falling performance trend: repeat or reduce load instead of pushing progression." : "",
    hardCardioCap ? "Hard cardio is already covered; keep any conditioning easy." : ""
  ].filter(Boolean);
  const plannedDuration = fitDuration(currentDay?.estimatedDurationMin ?? 70, input.readiness.timeAvailableMin);
  const easierDuration = fitDuration(Math.max(35, (currentDay?.estimatedDurationMin ?? 65) - 20), input.readiness.timeAvailableMin);
  const addonDuration = fitDuration(25, input.readiness.timeAvailableMin);
  const recoveryDuration = fitDuration(30, input.readiness.timeAvailableMin);
  const timeFitAction = input.readiness.timeAvailableMin
    ? input.readiness.timeAvailableMin >= 60
      ? `Use ${plannedDuration} min as the preferred target; keep straight sets and stop when the useful work is covered.`
      : `Fit toward ${plannedDuration} min by trimming optional accessories before pairing compatible work.`
    : "Use planned exercises and sets.";
  // A hard/heavy request turns a planned easy-cardio day into strength work routed around protected muscles.
  // Only reached when readiness, pain, illness, re-entry and same-day gates already allow the planned session.
  const effortIntent = normalizeEffortIntent(input.readiness.effortIntent);
  // What the user picked on the session cards (2026-12-03) shapes the main session; the coach decides when nothing is.
  const kinds = sessionKindsOf(input.readiness);
  const liftChosen = kinds.includes("lift");
  const cardioChosen = kinds.includes("cardio") && !liftChosen;
  const amrapOnly = kinds.length === 1 && kinds[0] === "amrap";
  const strengthRequested = !kinds.length && effortIntent >= 4 && recommendedOptionId === "planned" && (currentDay?.type === "cardio" || currentDay?.type === "recovery");
  const cardioDay = liftChosen ? false : cardioChosen ? true : currentDay?.type === "cardio" || currentDay?.type === "recovery";
  const chosen = kinds.length ? chosenSessionOption({ kinds, details: input.readiness.sessionDetails, currentDay, amrapOnly, liftChosen, cardioChosen, protectedMuscles: [...(input.recentMuscleRecovery?.protectedMuscles ?? []), ...(context?.pain.protectedMuscles ?? [])] }) : undefined;
  const options: AdaptivePlanOption[] = [
    chosen ? {
      id: "planned",
      ...chosen,
      intensity: chosen.sessionType === "cardio" ? "easy" : input.readiness.stress >= 4 || contextCaution ? "caution" : "normal",
      estimatedDurationMin: fitDuration(chosen.estimatedDurationMin, input.readiness.timeAvailableMin),
      fatigueCost: chosen.sessionType === "cardio" ? 2 : effortIntent === 5 ? 4 : 3,
      bestTime: input.readiness.sessionSlot ?? "any",
      avoidToday,
      actions: [...chosen.actions, ...contextActions].slice(0, 6),
      recommended: recommendedOptionId === "planned"
    } : strengthRequested ? {
      id: "planned",
      title: effortIntent === 5 ? "Heavy strength session" : "Strength session",
      summary: "You asked for a harder day, so today’s easy cardio becomes strength work routed around recently loaded muscles.",
      intensity: input.readiness.stress >= 4 || contextCaution ? "caution" : "normal",
      sessionType: "full body",
      estimatedDurationMin: fitDuration(70, input.readiness.timeAvailableMin),
      fatigueCost: effortIntent === 5 ? 4 : 3,
      bestTime: input.readiness.sessionSlot ?? "any",
      avoidToday,
      actions: [
        "Lead with a main lift for muscles that are fresh today.",
        "Keep recently loaded muscles light or skip them.",
        input.readiness.stress >= 4 || contextCaution ? "Keep a rep or two in reserve today." : effortIntent === 5 ? "Max effort: the last set of each lift goes all out." : "Work sets close to your limit.",
        "Easy crosstrainer after lifting if you want it.",
        ...contextActions
      ],
      recommended: true
    } : {
      id: "planned",
      title: `Do planned ${plannedTitle}`,
      summary: currentDay?.mainGoal ?? "Run the planned strength session.",
      intensity: input.readiness.pain || input.readiness.stress >= 4 || contextCaution ? "caution" : "normal",
      sessionType: currentDay?.type ?? "upper strength",
      estimatedDurationMin: plannedDuration,
      fatigueCost: currentDay?.fatigueRating ?? 4,
      bestTime: input.readiness.sessionSlot ?? "any",
      avoidToday,
      actions: [
        timeFitAction,
        hasSameDaySession ? "Session two: trim volume and stop before fatigue piles up." : "No earlier workout logged today.",
        input.readiness.stress >= 4 || contextCaution ? "Keep a rep or two in reserve today." : "Go close to your limit on the main lifts.",
        currentDay?.cardioAddon ?? "Keep cardio easy if you add it.",
        ...contextActions
      ],
      recommended: recommendedOptionId === "planned"
    },
    // On a planned cardio or recovery day the easier choice is easier cardio, not strength (2026-12-03: low readiness on
    // a cardio day got an "easier" full-body strength session while full readiness got the run).
    cardioDay && !hasSameDaySession ? {
      id: "easier",
      title: "Shorter easy cardio",
      summary: "A shorter, conversational version of today's cardio with mobility; no strength work today.",
      intensity: "easy",
      sessionType: currentDay?.type ?? "cardio",
      estimatedDurationMin: easierDuration,
      fatigueCost: 1,
      bestTime: input.readiness.sessionSlot ?? "any",
      avoidToday: ["Intervals", "Hard cardio", "Heavy lifting"],
      actions: ["Keep it conversational the whole way.", "Finish with 5-10 min of mobility.", ...contextActions].slice(0, 6),
      recommended: recommendedOptionId === "easier"
    } : {
      id: "easier",
      title: hasSameDaySession ? "Low-interference strength" : "Easier strength variant",
      summary: hasSameDaySession ? "Second-session lift: useful work away from what you already hit." : "Lower-fatigue version of today with the same main pattern.",
      intensity: "easy",
      sessionType: currentDay?.type === "cardio" || currentDay?.type === "recovery" ? "full body" : currentDay?.type ?? "full body",
      estimatedDurationMin: easierDuration,
      fatigueCost: 2,
      bestTime: input.readiness.sessionSlot ?? "any",
      avoidToday: ["Dropsets", "AMRAPs", "Hard cardio"],
      actions: hasSameDaySession
        ? ["Pick non-overlapping accessories.", "Keep 2-3 RIR.", "No heavy repeats from the earlier session."]
        : ["Remove dropsets and AMRAPs.", "Cut one accessory set per exercise.", "Keep cardio conversational only.", ...contextActions].slice(0, 6),
      recommended: recommendedOptionId === "easier"
    },
    {
      id: "addon",
      title: hasSameDaySession ? "Conditioning / carry finisher" : "Short add-on",
      summary: hasSameDaySession ? "Sweat a bit with carries, core, arms, or easy/moderate conditioning without repeating the morning." : "Short strength top-up if time is tight.",
      intensity: "easy",
      sessionType: currentDay?.type === "cardio" || currentDay?.type === "recovery" ? "full body" : currentDay?.type ?? "full body",
      estimatedDurationMin: addonDuration,
      fatigueCost: 2,
      bestTime: input.readiness.sessionSlot ?? "any",
      avoidToday: Array.from(new Set(["Heavy lower-body loading", "Failure work", "Hard intervals", ...(hardCardioCap ? ["Hard cardio"] : [])])),
      actions: hasSameDaySession
        ? ["Pick 2-3 low-interference movements.", "Use carries, core, arms, or easy/moderate conditioning.", "Avoid repeating exercises from the earlier session."]
        : ["Pick 2-3 movements.", "Leave 3 RIR.", "Stop before it becomes a full session."],
      recommended: recommendedOptionId === "addon"
    },
    {
      id: "recovery",
      title: hasSameDaySession ? "Recovery / mobility" : "Cardio / recovery only",
      summary: hasSameDaySession ? "Easy mobility and low-stress cardio if the earlier session already did enough." : "Low day: keep the streak without loading joints or nervous system.",
      intensity: "recovery",
      sessionType: "recovery",
      estimatedDurationMin: recoveryDuration,
      fatigueCost: 1,
      bestTime: input.readiness.sessionSlot ?? "any",
      avoidToday: Array.from(new Set(["Intervals", "Heavy squats or hinges", "Long cold exposure after priority strength", ...(hardCardioCap ? ["Hard cardio"] : [])])),
      actions: hasSameDaySession
        ? ["Walk or easy crosstrainer 20-40 min.", "Mobility or easy core only.", "Use sauna only if hydrated and symptom-free."]
        : ["Walk or easy crosstrainer 20-40 min.", "Add mobility, cuff, and light core.", "Use sauna only if hydrated and symptom-free."],
      recommended: recommendedOptionId === "recovery"
    }
  ];

  return options;
}

/** The session types picked on the check-in cards, de-duplicated; empty when the coach decides. */
export function sessionKindsOf(readiness: Pick<ReadinessCheckIn, "sessionKinds">): SessionKind[] {
  const valid: SessionKind[] = ["lift", "cardio", "amrap"];
  return valid.filter((kind) => readiness.sessionKinds?.includes(kind));
}

const REGION_SESSION: Record<BodyRegion, SessionType> = { upper: "upper strength", lower: "lower strength", full: "full body" };

/** The main session for the picked types: strength (a region if chosen), cardio, or an AMRAP on its own. */
const LOWER_BODY = new Set(["glutes", "quads", "hamstrings", "calves"]);
const UPPER_BODY = new Set(["chest", "frontDelts", "sideDelts", "rearDelts", "upperBackTraps", "lats", "biceps", "triceps"]);

function chosenSessionOption(input: { kinds: SessionKind[]; details?: SessionDetails; currentDay?: WorkoutPlanDay; amrapOnly: boolean; liftChosen: boolean; cardioChosen: boolean; protectedMuscles: string[] }): Pick<AdaptivePlanOption, "title" | "summary" | "sessionType" | "estimatedDurationMin" | "actions"> {
  const withAmrap = input.kinds.includes("amrap");
  if (input.amrapOnly) {
    return {
      title: "AMRAP session",
      summary: "Your AMRAP: last time's stations, with the load set from how it felt.",
      sessionType: "full body",
      estimatedDurationMin: input.details?.amrapMinutes ?? 15,
      actions: ["Warm up 5 minutes first.", "Steady pace from the first round; rest when you need to.", "Rate it at the end so the next one is set right."]
    };
  }
  if (input.liftChosen) {
    // No body part picked: the half that's fresh (legs trained recently → upper strength, and the other way round).
    const lowerLoaded = input.protectedMuscles.some((muscle) => LOWER_BODY.has(muscle));
    const upperLoaded = input.protectedMuscles.some((muscle) => UPPER_BODY.has(muscle));
    const fresh: SessionType | undefined = lowerLoaded && !upperLoaded ? "upper strength" : upperLoaded && !lowerLoaded ? "lower strength" : undefined;
    const dayType = input.currentDay && input.currentDay.type !== "cardio" && input.currentDay.type !== "recovery" ? input.currentDay.type : "full body";
    const sessionType = input.details?.liftRegion ? REGION_SESSION[input.details.liftRegion] : fresh ?? dayType;
    const extras = [input.kinds.includes("cardio") ? "cardio" : "", withAmrap ? "AMRAP finisher" : ""].filter(Boolean);
    return {
      title: extras.length ? `Strength + ${extras.join(" + ")}` : "Strength session",
      summary: extras.length ? `Lifting first, then ${extras.join(" and ")}.` : "Strength work on the muscles that are fresh today.",
      sessionType,
      estimatedDurationMin: input.currentDay?.estimatedDurationMin ?? 70,
      actions: ["Lead with a main lift for muscles that are fresh today.", ...(withAmrap ? ["The AMRAP starts right after your last lift."] : []), ...(input.kinds.includes("cardio") ? ["Finish with the cardio at the end."] : [])]
    };
  }
  return {
    title: withAmrap ? "Cardio + AMRAP finisher" : "Cardio session",
    summary: withAmrap ? "Cardio first, then a short AMRAP." : "Cardio at the pace you picked.",
    sessionType: "cardio",
    estimatedDurationMin: input.currentDay?.type === "cardio" ? input.currentDay.estimatedDurationMin : 45,
    actions: [input.details?.cardioStyle === "intervals" ? "Intervals: warm up 10 minutes, then work hard, recover easy." : "Keep it conversational the whole way.", ...(withAmrap ? ["The AMRAP starts right after the cardio."] : [])]
  };
}

export function buildAdaptiveCoachDecision(input: BuildAdaptiveCoachDecisionInput): CoachDecision {
  const now = input.now ?? new Date();
  const context = input.trainingContext;
  const readiness = buildReadinessScore(input, now);
  const currentDay = input.plan.days[0];
  const nextDay = input.plan.days[1];
  const sameDayWorkouts = getSameDayCompletedWorkouts(input.workouts, now);
  const sameDayHardSets = countLoggedHardSets(sameDayWorkouts);
  const sameDayPain = sameDayWorkouts.some((session) => session.exercises.some((entry) => entry.sets.some((set) => set.pain)));
  const recentCardio = input.cardio.filter((session) => isWithinRollingWeek(session.date, now));
  const hardCardioCount = recentCardio.filter((session) => session.intensity === "hard" || session.intervals || session.rpe >= 8).length;
  const lowerConflict = (hardCardioCount > 0 || context?.cardio.hardCardioCovered === true) && Boolean(nextDay && lowerBodyTypes.has(nextDay.type));
  const weeklyFatigueMuscles = input.muscleScores
    .filter((score) => score.status === "highFatigue" || score.status === "overdoing")
    .sort((a, b) => b.fatigueScore - a.fatigueScore)
    .slice(0, 5)
    .map((score) => score.muscle);
  const recentProtectedMuscles = Array.from(new Set([...(input.recentMuscleRecovery?.protectedMuscles ?? []), ...(context?.pain.protectedMuscles ?? [])]));
  const recentCautionMuscles = input.recentMuscleRecovery?.cautionMuscles ?? [];
  const fatigueMuscles = Array.from(new Set([...recentProtectedMuscles, ...weeklyFatigueMuscles])).slice(0, 7);
  const heatmapTargets = input.muscleScores
    .filter((score) => score.status === "undertrained" || score.status === "minimum")
    .filter((score) => !recentProtectedMuscles.includes(score.muscle))
    .sort((a, b) => a.hardSets - b.hardSets)
    .slice(0, 5)
    .map((score) => score.muscle);
  // The user decides (2026-12-03). Safety still wins: whole-body pain, illness and pain logged earlier today.
  // Everything else the coach notices (time away, falling lifts, a big earlier session, a local pain area) becomes one
  // heads-up; only "take it a bit easier" makes the day lighter, and a hard or heavy request always gets the session.
  const wholeBodyPain = input.readiness.pain && !(input.readiness.painAreas?.length);
  let recommendedOptionId = getRecommendedOptionId(readiness.value, wholeBodyPain);
  const illness = buildIllnessPolicy(input.readiness);
  const effortIntent = normalizeEffortIntent(input.readiness.effortIntent);
  const headsUp = buildCoachHeadsUp({ context, sameDayWorkouts, sameDayHardSets, answer: input.readiness.headsUp });
  // "Take it a bit easier" applies what the signal suggests: the lighter option after a big earlier session or with a
  // pain area; after time away the re-entry dose, and on dipped lifts ×0.95 on those lifts (both in trainingContext).
  if (headsUp?.answer === "easier" && (headsUp.kind === "bigEarlierSession" || headsUp.kind === "localPain") && recommendedOptionId === "planned") recommendedOptionId = "easier";
  if (effortIntent <= 2 && recommendedOptionId === "planned") recommendedOptionId = "easier";
  if (effortIntent >= 4 && !wholeBodyPain && !sameDayPain) recommendedOptionId = "planned";
  // Picking a session type on the cards is the user deciding: that session, unless they also asked for a light one.
  if (sessionKindsOf(input.readiness).length && effortIntent >= 3 && headsUp?.answer !== "easier" && !wholeBodyPain && !sameDayPain) recommendedOptionId = "planned";
  if (illness.active) recommendedOptionId = "recovery";
  if (sameDayPain && recommendedOptionId !== "recovery") recommendedOptionId = "recovery";
  const options = buildPlanOptions(input, recommendedOptionId, countSameDaySessions(sameDayWorkouts));
  const selected = options.find((option) => option.id === recommendedOptionId) ?? options[0];
  const recoveryWarnings = input.recovery.filter((session) => isWithinRollingWeek(session.date, now) && session.dizzinessOrHeadache).length;
  const warnings: string[] = [];
  const recoveryGuidance: string[] = [];
  const explanation: string[] = [];

  explanation.push(`${readiness.label} readiness at ${readiness.value}/100 from check-in plus local training load.`);
  explanation.push(currentDay ? `Today's planned session is ${currentDay.type}: ${currentDay.mainGoal}.` : "No planned session was found, so the coach falls back to conservative recovery guidance.");

  if (input.readiness.timeAvailableMin && currentDay && input.readiness.timeAvailableMin < currentDay.estimatedDurationMin) {
    explanation.push(`You entered ${input.readiness.timeAvailableMin} min, so the plan is fitted by trimming volume and pairing compatible work.`);
  }

  if (recentProtectedMuscles.length > 0) {
    explanation.push(`The last 72 hours protect ${recentProtectedMuscles.slice(0, 4).map(titleCase).join(", ")}, so today's plan should bias away from those muscles.`);
    warnings.push(`Protect recently loaded muscles: ${recentProtectedMuscles.slice(0, 5).map(titleCase).join(", ")}.`);
  } else if (recentCautionMuscles.length > 0) {
    explanation.push(`Recent training makes ${recentCautionMuscles.slice(0, 4).map(titleCase).join(", ")} caution zones rather than priority targets.`);
  }

  if (effortIntent !== 3) {
    explanation.push(effortIntent >= 4
      ? recommendedOptionId === "planned" ? `You asked for a ${effortIntent === 5 ? "max" : "hard"} session, so that's what you get${readiness.value < 60 ? ". Your check-in is on the low side, so listen to your body as you go" : ""}.` : `You asked for a ${effortIntent === 5 ? "max" : "hard"} session, but pain or illness keeps today lighter.`
      : `You asked for a ${effortIntent === 1 ? "very light" : "light"} session, so the plan uses the lower-fatigue variant.`);
  }

  if (sameDayWorkouts.length > 0) {
    explanation.push(`You already logged ${sameDayWorkouts.length} session${sameDayWorkouts.length === 1 ? "" : "s"} today, so this one leans on the muscles you haven't trained yet.`);
  }

  if (input.readiness.pain) {
    warnings.push("Pain was flagged. Treat this as training guidance to modify or stop, not something to push through.");
    explanation.push("Pain flag overrides the normal readiness threshold.");
  }

  if (context?.pain.localizedPain) {
    warnings.push(context.pain.summary ?? "Local pain area selected. Avoid loading that pattern today.");
    explanation.push("Local pain areas route the plan around risky movement patterns without inventing an injury diagnosis.");
  }

  if (context?.returnRamp.active) {
    warnings.push("Easing back in after time away: no PR attempts today.");
    explanation.push(context.returnRamp.reason ?? "Time away from training lowers today's load and volume ceiling.");
  }

  if (context?.performance.falling.length) {
    warnings.push("Going a bit lighter on the lifts that dipped recently.");
    explanation.push("You chose to go a bit lighter on lifts that dipped the last few sessions.");
  }

  if (sameDayPain) {
    warnings.push("Pain was logged earlier today. Keep session two easy or skip strength.");
    explanation.push("Earlier pain log blocks aggressive second-session progression.");
  }

  if (readiness.value >= 60 && readiness.value < 80) {
    explanation.push("Readiness is a bit below normal from your check-in.");
  }

  if (readiness.value >= 40 && readiness.value < 60) {
    explanation.push("Readiness is in the modify range, so the lower-fatigue strength option is preferred.");
  }

  if (readiness.value < 40) {
    explanation.push("Readiness is low enough that recovery work is the better training decision.");
  }

  if (lowerConflict) {
    warnings.push("Lower strength is next and hard cardio is already logged. Skip intervals today.");
    explanation.push("The coach is protecting lower-body performance by keeping conditioning easy.");
  } else if (context?.cardio.hardCardioCovered) {
    warnings.push("Hard cardio is already covered this week. Keep any extra conditioning easy.");
    explanation.push("The cardio cap is active, so intervals are off the menu today.");
  }

  if (context?.cardio.preferLowImpact) {
    explanation.push("Cardio should bias to crosstrainer or walking because low-impact work fits today's pain/fatigue signals.");
  }

  if (fatigueMuscles.length > 0) {
    warnings.push(`${fatigueMuscles.length} muscle zone${fatigueMuscles.length === 1 ? "" : "s"} show high fatigue. Reduce accessory work there.`);
  }

  if (recoveryWarnings > 0) {
    warnings.push("Recent dizziness or headache was logged. Keep sauna/cold exposure conservative.");
  }

  if (currentDay?.saunaOkay) {
    recoveryGuidance.push(recoveryWarnings > 0 ? "Sauna: skip or shorten if dizziness/headache returns." : "Sauna: fine after training if hydrated and you feel good.");
  } else {
    recoveryGuidance.push("Sauna: optional later, but not needed for today's plan.");
  }

  if (currentDay?.coldOkay) {
    recoveryGuidance.push("Cold: short, consistent exposure is enough. Avoid turning it into a stress test.");
  } else {
    recoveryGuidance.push("Cold: keep it light today.");
  }

  recoveryGuidance.push("Hydrate and stop heat/cold exposure if you feel dizzy, faint, or unusually unwell.");

  if (illness.active) {
    explanation.splice(0, explanation.length, selected.summary, "Illness limits apply regardless of motivation, cycle, or earlier sessions today.");
    warnings.unshift("No cardio, heavy training, or progression while this illness check-in is active.");
    recoveryGuidance.splice(0, recoveryGuidance.length, "Prioritize rest and normal hydration. Skip sauna and cold exposure today.", "Do not exercise with fever or worsening symptoms. Seek medical advice for concerning symptoms.");
  }

  return {
    id: `coach-${input.activeBlockId}-${dateKey(now)}`,
    generatedAt: now.toISOString(),
    ...(headsUp && !illness.active && !wholeBodyPain ? { headsUp } : {}),
    readiness,
    primaryTitle: selected.title,
    primarySummary: selected.summary,
    recommendedOptionId,
    options,
    explanation,
    warnings,
    recoveryGuidance,
    heatmapTargets: illness.active ? [] : heatmapTargets,
    fatigueMuscles,
    recentMuscleRecovery: input.recentMuscleRecovery,
    trainingContext: context,
    conflict: lowerConflict ? "Lower strength is next; avoid hard intervals today." : context?.cardio.hardCardioCovered ? "Hard cardio is already covered; keep conditioning easy today." : undefined
  };
}

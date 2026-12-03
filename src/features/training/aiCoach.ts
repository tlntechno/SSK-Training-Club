import { exerciseById } from "./seed";
import { ISOLATION_PATTERNS } from "./doseRules";
import { cardioTargetMinutes, inferCardioType, validCardioTarget } from "./cardio";
import { normalizeExercisePreferences } from "./exercisePreferences";
import { getContextualLoadCeiling, getExerciseHistorySamples, selectContextualLoadReference, anchorFromRequest, type NextSetSafetyBand } from "./loadPrescription";
import { chooseGrip, gripCatalog, validGripFor } from "./exerciseGrips";
import { boundedRestSeconds, estimateWorkoutDuration, REST_LIMITS_BY_FOCUS } from "./planner";
import { buildTrainingDurationPolicy } from "./durationPolicy";
import { buildIllnessPolicy, normalizeIllnessLevel, recentExposureBlocksExercise } from "./trainingContext";
import { normalizeSetFeedback } from "./types";
import { getEffortIntentOption, normalizeEffortIntent } from "./effortIntent";
import type { CoachChatRequest, CoachChatResponse, CoachDraftRequest, CoachDraftResponse, CoachExerciseCatalogItem, CoachProposal, Exercise, ExerciseEntry, NextSetCoachRequest, NextSetCoachResponse, RecentMuscleRecoverySummary, SetEntry, TrainingContext, WorkoutSession } from "./types";
import type { TrainingLedger } from "./trainingLedger";

export { getCoachModelForMode } from "./coachModels";

const nullableString = { anyOf: [{ type: "string" }, { type: "null" }] } as const;
const nullableNumber = { anyOf: [{ type: "number" }, { type: "null" }] } as const;
const nullableBoolean = { anyOf: [{ type: "boolean" }, { type: "null" }] } as const;

const SET_FEEDBACK_SCHEMA = {
  anyOf: [{ type: "object", additionalProperties: false,
    required: ["difficulty", "repQuality", "capacity", "preferredFocus"],
    properties: {
      difficulty: { type: "integer", enum: [1, 2, 3, 4, 5] },
      repQuality: { anyOf: [{ type: "string", enum: ["smooth", "mixed", "grindy"] }, { type: "null" }] },
      capacity: { anyOf: [{ type: "string", enum: ["more", "same", "less"] }, { type: "null" }] },
      preferredFocus: { anyOf: [{ type: "string", enum: ["strength", "hypertrophy", "explosive", "endurance", "prehab", "recovery"] }, { type: "null" }] }
    }
  }, { type: "null" }]
} as const;

const feedbackGuidance = [
  "Set feedback describes perceived fatigue, rep quality, capacity, and a preference; it does not replace logged reps, RIR, pain, or illness limits.",
  "Difficulty scale: 1 Breezy, 2 Comfy, 3 Just right, 4 Tough, 5 Brutal. Judge a rating against what the set aimed for, not on its own: reserve 0 aims for Brutal, 1 (and 2 on strength or hypertrophy) for Tough, 3 for Just right, 4 for Comfy, 5+ for Breezy. On target: hold the load. Max strength and to-failure sets are meant to be hard: Brutal or Tough with every rep made is on target, so hold; reduce only for missed reps, pain, grindy reps or less capacity, or a rating two or more steps harder than aimed. Easier than aimed progresses by focus: strength Breezy about +12.5%, Comfy about +7.5%, one step easier about +2.5%; hypertrophy about +7.5% / +5% / +2.5%; explosive/endurance one small step on Breezy; prehab/recovery none. A low check-in alone is no reason to cut an on-target set. Never exceed loadPolicy ceilings, soreness or pain limits.",
  "Keep reps inside today's target range. Preferred focus is context for a later explicit choice, never permission to switch to harder work in this session.",
  "loadMode assistance means assistanceKg is help from a machine or band: less assistance is harder, so progression lowers assistance and never treats it as added load. A set with perSide true logged kg and reps for one side; never halve or double it."
];

const SET_ENTRY_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["id", "type", "weightKg", "reps", "rir", "rpe", "restSeconds", "tempo", "pain", "notes", "pairedWithExerciseId", "feedback"],
  properties: {
    id: { type: "string" },
    type: { type: "string", enum: ["warmup", "working", "backoff", "dropset", "superset", "amrap", "explosive", "prehab"] },
    weightKg: nullableNumber,
    reps: { type: "number" },
    rir: nullableNumber,
    rpe: nullableNumber,
    restSeconds: nullableNumber,
    tempo: nullableString,
    pain: { type: "boolean" },
    notes: nullableString,
    pairedWithExerciseId: nullableString,
    feedback: SET_FEEDBACK_SCHEMA
  }
} as const;

const EXERCISE_ENTRY_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: [
    "id",
    "exerciseId",
    "cardioTarget",
    "plannedSets",
    "targetRepRange",
    "sets",
    "notes",
    "skipped",
    "machineTaken",
    "recommendedWeightKg",
    "recommendedPerHandKg",
    "recommendedAssistanceKg",
    "loadMode",
    "weightReason",
    "targetRir",
    "targetRpe",
    "intensityZone",
    "musclePriority",
    "whyIncluded",
    "whyReduced",
    "progressionRule",
    "alternativeExerciseIds",
    "trainingFocus",
    "restSeconds",
    "supersetGroupId",
    "supersetRole",
    "supersetReason",
    "supersetRestSeconds",
    "grip"
  ],
  properties: {
    id: { type: "string" },
    exerciseId: { type: "string" },
    grip: nullableString,
    cardioTarget: { anyOf: [{ type: "object", additionalProperties: false, required: ["durationMin", "distanceMeters", "watts", "intensity", "estimatedDurationMin"], properties: { durationMin: nullableNumber, distanceMeters: nullableNumber, watts: nullableNumber, estimatedDurationMin: nullableNumber, intensity: { anyOf: [{ type: "string", enum: ["easy", "moderate", "hard"] }, { type: "null" }] } } }, { type: "null" }] },
    plannedSets: { type: "integer", minimum: 1, maximum: 5 },
    targetRepRange: { type: "array", minItems: 2, maxItems: 2, items: { type: "integer", minimum: 1, maximum: 60 } },
    sets: { type: "array", maxItems: 0, items: SET_ENTRY_SCHEMA },
    notes: nullableString,
    skipped: nullableBoolean,
    machineTaken: nullableBoolean,
    recommendedWeightKg: nullableNumber,
    recommendedPerHandKg: nullableNumber,
    recommendedAssistanceKg: nullableNumber,
    loadMode: { anyOf: [{ type: "string", enum: ["load", "assistance", "perHand"] }, { type: "null" }] },
    weightReason: nullableString,
    targetRir: nullableNumber,
    targetRpe: nullableNumber,
    intensityZone: { anyOf: [{ type: "string", enum: ["heavy", "moderate", "easy", "recovery"] }, { type: "null" }] },
    musclePriority: { anyOf: [{ type: "string", enum: ["anchor", "gap", "maintenance", "protected", "recovery"] }, { type: "null" }] },
    whyIncluded: nullableString,
    whyReduced: nullableString,
    progressionRule: nullableString,
    alternativeExerciseIds: { anyOf: [{ type: "array", maxItems: 4, items: { type: "string" } }, { type: "null" }] },
    trainingFocus: { anyOf: [{ type: "string", enum: ["strength", "hypertrophy", "explosive", "endurance", "prehab", "recovery"] }, { type: "null" }] },
    restSeconds: { anyOf: [{ type: "number", minimum: 0, maximum: 360 }, { type: "null" }] },
    supersetGroupId: nullableString,
    supersetRole: { anyOf: [{ type: "string", enum: ["primary", "secondary"] }, { type: "null" }] },
    supersetReason: nullableString,
    supersetRestSeconds: nullableNumber
  }
} as const;

const WORKOUT_DRAFT_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["id", "date", "title", "sessionType", "blockId", "exercises", "completed", "durationMin", "notes"],
  properties: {
    id: { type: "string" },
    date: { type: "string" },
    title: { type: "string", minLength: 2, maxLength: 80 },
    sessionType: { type: "string", enum: ["upper strength", "lower strength", "full body", "upper volume", "lower volume", "cardio", "recovery"] },
    blockId: { type: "string", enum: ["strength", "hypertrophy", "explosive", "workCapacity", "cutRecomp", "deload"] },
    exercises: { type: "array", minItems: 0, maxItems: 8, items: EXERCISE_ENTRY_SCHEMA },
    completed: { type: "boolean", const: false },
    durationMin: nullableNumber,
    notes: nullableString
  }
} as const;

const COACH_PROPOSAL_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["summary", "confidence", "recommendedAction", "planEdits", "alternativeOptions", "explanation", "cautions", "motivation", "followUpQuestion", "shouldApplyAutomatically"],
  properties: {
    summary: { type: "string", maxLength: 220 },
    confidence: { type: "string", enum: ["low", "medium", "high"] },
    recommendedAction: { type: "string", enum: ["start_plan", "use_easier_variant", "cardio_recovery", "rest", "ask_user"] },
    planEdits: {
      type: "array",
      maxItems: 6,
      items: {
        type: "object",
        additionalProperties: false,
        required: ["target", "change", "reason"],
        properties: {
          target: { type: "string", maxLength: 80 },
          change: { type: "string", maxLength: 160 },
          reason: { type: "string", maxLength: 180 }
        }
      }
    },
    alternativeOptions: {
      type: "array",
      maxItems: 4,
      items: {
        type: "object",
        additionalProperties: false,
        required: ["title", "reason"],
        properties: {
          title: { type: "string", maxLength: 80 },
          reason: { type: "string", maxLength: 180 }
        }
      }
    },
    explanation: { type: "array", minItems: 1, maxItems: 4, items: { type: "string", maxLength: 180 } },
    cautions: { type: "array", maxItems: 6, items: { type: "string", maxLength: 160 } },
    motivation: { type: "string", maxLength: 140 },
    followUpQuestion: nullableString,
    shouldApplyAutomatically: { type: "boolean", const: false }
  }
} as const;

export const TRAINING_COACH_RESPONSE_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["source", "note", "confidence", "explanation", "warnings", "unchangedRuleAcknowledgements", "substitutions", "workoutDraft", "proposal"],
  properties: {
    source: { type: "string", enum: ["ai"] },
    note: { anyOf: [{ type: "string", maxLength: 900 }, { type: "null" }] },
    confidence: { type: "number", minimum: 0, maximum: 1 },
    explanation: { type: "array", maxItems: 8, items: { type: "string", maxLength: 220 } },
    warnings: { type: "array", maxItems: 6, items: { type: "string", maxLength: 180 } },
    unchangedRuleAcknowledgements: { type: "array", maxItems: 6, items: { type: "string", maxLength: 180 } },
    substitutions: {
      type: "array",
      maxItems: 6,
      items: {
        type: "object",
        additionalProperties: false,
        required: ["exerciseId", "alternativeExerciseIds", "reason"],
        properties: {
          exerciseId: { type: "string" },
          alternativeExerciseIds: { type: "array", maxItems: 4, items: { type: "string" } },
          reason: { type: "string", maxLength: 180 }
        }
      }
    },
    workoutDraft: { anyOf: [WORKOUT_DRAFT_SCHEMA, { type: "null" }] },
    proposal: COACH_PROPOSAL_SCHEMA
  }
} as const;

export const NEXT_SET_RESPONSE_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["recommendedWeightKg", "recommendedPerHandKg", "recommendedAssistanceKg", "targetReps", "targetRir", "targetRpe", "setType", "restSeconds", "restReason", "reason", "caution", "confidence", "shouldApplyAutomatically"],
  properties: {
    recommendedWeightKg: nullableNumber,
    recommendedPerHandKg: nullableNumber,
    recommendedAssistanceKg: nullableNumber,
    targetReps: { type: "number", minimum: 1, maximum: 60 },
    targetRir: nullableNumber,
    targetRpe: nullableNumber,
    setType: { type: "string", enum: ["warmup", "working", "backoff", "dropset", "superset", "amrap", "explosive", "prehab"] },
    restSeconds: { type: "number", minimum: 15, maximum: 360 },
    restReason: { type: "string", maxLength: 180 },
    reason: { type: "string", maxLength: 220 },
    caution: nullableString,
    confidence: { type: "string", enum: ["low", "medium", "high"] },
    shouldApplyAutomatically: { type: "boolean", const: false }
  }
} as const;

export const COACH_CHAT_RESPONSE_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["whatToDoNow", "why", "howHard", "whatToAvoid", "howToLog", "cautions", "followUpQuestion", "shouldApplyAutomatically"],
  properties: {
    whatToDoNow: { type: "string", maxLength: 320 },
    why: { type: "array", minItems: 1, maxItems: 4, items: { type: "string", maxLength: 220 } },
    howHard: { type: "string", maxLength: 180 },
    whatToAvoid: { type: "array", maxItems: 5, items: { type: "string", maxLength: 160 } },
    howToLog: { type: "string", maxLength: 180 },
    cautions: { type: "array", maxItems: 5, items: { type: "string", maxLength: 180 } },
    followUpQuestion: nullableString,
    shouldApplyAutomatically: { type: "boolean", const: false }
  }
} as const;

export function friendlyCoachDraftValidationMessage(issue: string) {
  switch (issue) {
    case "illness_requires_rest":
    case "illness_training_limit":
      return "Your illness check-in calls for rest or gentle mobility only. This AI workout cannot be used today.";
    case "excessive_low_day_volume":
      return "AI suggested too much work for a low day, so the prebuilt plan stayed active.";
    case "low_day_too_aggressive":
      return "AI pushed the low-day intensity too high, so the prebuilt plan stayed active.";
    case "learning_too_aggressive":
      return "AI went heavier than the coach allows before it knows your starting point, so the prebuilt plan stayed active.";
    case "protected_muscle_loaded":
      return "AI tried to load a muscle that needs recovery, so the prebuilt plan stayed active.";
    case "recent_exercise_repeated":
      return "AI repeated an exercise that is still inside its recovery window, so the prebuilt plan stayed active.";
    case "excessive_volume":
      return "AI added too much total volume, so the prebuilt plan stayed active.";
    case "unsafe_entry_progression":
      return "AI suggested a progression that did not pass the local safety checks, so the prebuilt plan stayed active.";
    case "unknown_exercise_id":
      return "AI used an exercise outside the active library, so the prebuilt plan stayed active.";
    case "duration_exceeds_time_cap":
      return "AI made the session longer than your preferred-duration range, so the prebuilt plan stayed active.";
    case "invalid_exercise_count":
      return "AI built too many exercises for this plan, so the prebuilt plan stayed active.";
    case "invalid_entry_shape":
      return "AI returned an exercise setup the app could not log safely, so the prebuilt plan stayed active.";
    case "invalid_proposal":
    case "invalid_explanation_shape":
    case "invalid_confidence":
      return "AI returned a plan with incomplete review notes, so the prebuilt plan stayed active.";
    case "source_not_ai":
    case "response_not_object":
      return "AI returned a response the app could not read safely, so the prebuilt plan stayed active.";
    case "invented_completed_workout":
    case "draft_not_object":
    case "missing_workout_draft":
      return "AI did not return a safe editable workout, so the prebuilt plan stayed active.";
    case "valid":
      return "AI returned a plan that needed extra review, so the prebuilt plan stayed active.";
    default:
      return "AI plan needed local safety review, so the prebuilt plan stayed active.";
  }
}

export function buildRulesFallbackResponse(request: Partial<CoachDraftRequest>, message: string): CoachDraftResponse {
  return {
    decision: request.localDecision,
    workoutDraft: request.deterministicDraft,
    note: message,
    explanation: [message],
    confidence: 1,
    warnings: [],
    unchangedRuleAcknowledgements: ["Local safety plan stayed active."],
    proposal: {
      summary: message,
      confidence: "high",
      recommendedAction: "start_plan",
      planEdits: [],
      alternativeOptions: [],
      explanation: [message],
      cautions: [],
      motivation: "Keep the session simple and log what happens.",
      shouldApplyAutomatically: false
    },
    source: "rules",
    fallback: true,
    message
  };
}

/**
 * What the plan AI receives. The stable part goes first so OpenAI can cache it between requests (2026-11-25): the
 * catalog, then the training ledger (changes once per session), then today's limits and data.
 */
export function sanitizeCoachDraftRequest(request: CoachDraftRequest) {
  const { availableExerciseCatalog, ...today } = sanitizeCoachDraftRequestBody(request);
  return { availableExerciseCatalog, ...(request.trainingLedger ? { trainingLedger: boundTrainingLedger(request.trainingLedger) } : {}), ...today };
}

const boundText = (value: unknown, max: number) => String(value ?? "").slice(0, max);
const boundList = (value: unknown, count: number, max: number) => (Array.isArray(value) ? value.slice(0, count).map((item) => boundText(item, max)) : []);

/** One ledger row from the client, size-bounded on the server (plan ledger and the next-set coach's history). */
function boundLedgerRow(row: TrainingLedger["exercises"][number]) {
  return {
    exerciseId: boundText(row.exerciseId, 80), name: boundText(row.name, 80), ...(row.grip ? { grip: boundText(row.grip, 60) } : {}),
    sessions: boundList(row.sessions, 12, 40), bestE1rm: Number(row.bestE1rm) || 0, bestDate: boundText(row.bestDate, 10), weeksSinceBest: Number(row.weeksSinceBest) || 0,
    ...(typeof row.trendKgPerWeek === "number" ? { trendKgPerWeek: row.trendKgPerWeek } : {}),
    ...(row.returnToForm ? { returnToForm: { preBreak: boundText(row.returnToForm.preBreak, 40), breakDays: Number(row.returnToForm.breakDays) || 0, todayShare: Number(row.returnToForm.todayShare) || 1 } } : {})
  };
}

/** A client-built ledger, size-bounded on the server so it can't be used to send arbitrary bulk text. */
function boundTrainingLedger(ledger: TrainingLedger) {
  const text = boundText;
  const list = boundList;
  return {
    exercises: (Array.isArray(ledger.exercises) ? ledger.exercises : []).slice(0, 25).map(boundLedgerRow),
    lastSessions: (Array.isArray(ledger.lastSessions) ? ledger.lastSessions : []).slice(0, 3).map((session) => ({
      date: text(session.date, 10), ...(session.title ? { title: text(session.title, 60) } : {}),
      exercises: (Array.isArray(session.exercises) ? session.exercises : []).slice(0, 10).map((entry) => ({ name: text(entry.name, 80), ...(entry.grip ? { grip: text(entry.grip, 60) } : {}), sets: list(entry.sets, 8, 100) }))
    })),
    weeklyMuscles: Object.fromEntries(Object.entries(ledger.weeklyMuscles ?? {}).slice(0, 20).map(([muscle, values]) => [text(muscle, 30), (Array.isArray(values) ? values : []).slice(0, 10).map((value) => Number(value) || 0)])),
    events: list(ledger.events, 12, 80),
    votes: Object.fromEntries(Object.entries(ledger.votes ?? {}).slice(0, 30).map(([id, row]) => [text(id, 80), { good: Number(row?.good) || 0, tooLight: Number(row?.tooLight) || 0, tooHeavy: Number(row?.tooHeavy) || 0 }])),
    notes: list(ledger.notes, 10, 200)
  };
}

function sanitizeCoachDraftRequestBody(request: CoachDraftRequest) {
  return {
    planningLimits: buildCoachPlanningLimits(request.deterministicDraft, request.availableExerciseCatalog, request.recentSummary?.recentMuscleRecovery ?? request.localDecision?.recentMuscleRecovery, request.recentSummary?.trainingContext ?? request.localDecision?.trainingContext),
    loadPolicy: { effectiveRepLimit: 30, taperAboveReps: 12, taperFactor: 0.5, intensityCaps: { heavy: 0.92, moderate: 0.82, easy: 0.72, recovery: 0.60 }, primarySorenessCaps: { mild: 0.95, sore: 0.90, verySore: 0.75 }, instruction: "Use actual historical sets for the exact exercise, matching load mode, focus and set type first. Calibrated max = weight * (1 + (min(12, reps+RIR) + max(0, min(30,reps+RIR)-12)*0.5)/30). Divide by the same rep factor at today target reps+target RIR, then apply the lower intensity ceiling and soreness cap. Never invent loads without history. The server validates candidate-specific targets." },
    feedbackGuidance,
    coachingNotes: request.coachingNotes?.slice(0, 5).map((note) => ({ date: note.date, body: note.body.slice(0, 600) })),
    profile: {
      heightCm: request.profile.heightCm,
      weightKg: request.profile.weightKg,
      primaryGoals: request.profile.primaryGoals,
      bodyCompMode: request.profile.bodyCompMode,
      weeklyTrainingAvailability: request.profile.weeklyTrainingAvailability,
      preferredTrainingSplit: request.profile.preferredTrainingSplit,
      cardioPreferences: request.profile.cardioPreferences,
      exercisePreferences: normalizeExercisePreferences(request.profile).exercisePreferences,
      exerciseVarietyPct: normalizeExercisePreferences(request.profile).exerciseVarietyPct,
      recoveryPreferences: request.profile.recoveryPreferences,
      hasInjuryNotes: Boolean(request.profile.injuryNotes.trim()),
      focusAreas: request.profile.focusAreas,
      preferredSessionMin: request.profile.preferredSessionMin,
      twoSessionDays: request.profile.twoSessionDays,
      trainingLocation: request.profile.trainingLocation,
      runsPerWeek: request.profile.runsPerWeek,
      kettlebellCircuits: request.profile.kettlebellCircuits,
      limitationAreas: request.profile.limitationAreas
    },
    staticUserContext: request.staticUserContext,
    readiness: {
      sleepQuality: request.readiness.sleepQuality,
      soreness: request.readiness.soreness,
      motivation: request.readiness.motivation,
      stress: request.readiness.stress,
      pain: request.readiness.pain,
      illnessLevel: normalizeIllnessLevel(request.readiness.illnessLevel),
      illnessSymptomsSevere: request.readiness.illnessSymptomsSevere === true,
      energy: request.readiness.energy,
      timeAvailableMin: request.readiness.timeAvailableMin,
      sessionSlot: request.readiness.sessionSlot,
      effortIntent: request.readiness.effortIntent ? { level: normalizeEffortIntent(request.readiness.effortIntent), label: getEffortIntentOption(request.readiness.effortIntent).label, guidance: getEffortIntentOption(request.readiness.effortIntent).guidance } : undefined,
      note: request.readiness.note?.slice(0, 500),
      muscleSoreness: request.readiness.muscleSoreness,
      painAreas: request.readiness.painAreas
    },
    illness: buildIllnessPolicy(request.readiness),
    todayState: request.todayState
      ? {
          date: request.todayState.date,
          sessionSlot: request.todayState.sessionSlot,
          timeAvailableMin: request.todayState.timeAvailableMin,
          readinessScore: request.todayState.readinessScore,
          pain: request.todayState.pain,
          note: request.todayState.note?.slice(0, 500),
          completedSessionsToday: request.todayState.completedSessionsToday,
          activeSession: request.todayState.activeSession
        }
      : undefined,
    trainingPhilosophy: request.trainingPhilosophy?.slice(0, 6),
    currentCycle: request.currentCycle
      ? {
          id: request.currentCycle.id,
          name: request.currentCycle.name,
          summary: request.currentCycle.summary,
          guidance: request.currentCycle.guidance.slice(0, 4),
          sequence: request.currentCycle.sequence
        }
      : undefined,
    sameDaySessions: request.sameDaySessions?.slice(0, 3).map((session) => ({
      date: session.date,
      title: session.title,
      sessionType: session.sessionType,
      durationMin: session.durationMin,
      hardSets: session.exercises.reduce((total, entry) => total + entry.sets.filter((set) => set.type !== "warmup" && set.type !== "prehab" && set.reps > 0).length, 0)
    })),
    recentSummary: request.recentSummary,
    // With the ledger the long history is summarised there; the last few sessions stay in full.
    recentWorkouts: request.recentWorkouts.slice(0, request.trainingLedger ? 3 : 14).map((session) => ({
      date: session.date,
      title: session.title,
      sessionType: session.sessionType,
      completed: session.completed,
      durationMin: session.durationMin,
      // AMRAPs and the user's own built workouts: context for planning (rounds = conditioning output).
      ...(session.format?.kind === "amrap" ? { format: { kind: "amrap", durationMin: session.format.durationMin, rounds: session.format.result?.rounds, extraReps: session.format.result?.extraReps } } : {}),
      ...(session.builtBy ? { builtBy: session.builtBy } : {}),
      exercises: session.exercises.slice(0, 8).map((entry) => ({
        exerciseId: entry.exerciseId,
        plannedSets: entry.plannedSets,
        targetRepRange: entry.targetRepRange,
        trainingFocus: entry.trainingFocus,
        intensityZone: entry.intensityZone,
        targetRir: entry.targetRir,
        targetRpe: entry.targetRpe,
        loadMode: entry.loadMode,
        sets: entry.sets.slice(0, 6).map((set) => ({
          type: set.type,
          weightKg: set.weightKg,
          perHandKg: set.perHandKg,
          assistanceKg: set.assistanceKg,
          suggestedWeightKg: set.suggestedWeightKg,
          suggestedPerHandKg: set.suggestedPerHandKg,
          suggestedAssistanceKg: set.suggestedAssistanceKg,
          suggestedReps: set.suggestedReps,
          reps: set.reps,
          durationMin: set.durationMin,
          distanceMeters: set.distanceMeters,
          watts: set.watts,
          cardioType: set.cardioType,
          intensity: set.intensity,
          rir: set.rir,
          rpe: set.rpe,
          pain: set.pain,
          feedback: normalizeSetFeedback(set.feedback),
          prescription: set.prescription
        }))
      }))
    })),
    recentCardio: request.recentCardio.slice(0, 14).map((session) => ({
      date: session.date,
      type: session.type,
      durationMin: session.durationMin,
      distanceMeters: session.distanceMeters ?? (session.distanceKm ? session.distanceKm * 1000 : undefined),
      watts: session.watts,
      calories: session.calories,
      rpe: session.rpe,
      intensity: session.intensity,
      intervals: session.intervals
    })),
    recentRecovery: request.recentRecovery.slice(0, 10).map((session) => ({
      date: session.date,
      sauna: Boolean(session.sauna),
      cold: Boolean(session.cold),
      subjectiveFeeling: session.subjectiveFeeling,
      dizzinessOrHeadache: session.dizzinessOrHeadache,
      sleepImpact: session.sleepImpact
    })),
    recentMetrics: request.recentMetrics.slice(-8).map((metric) => ({
      date: metric.date,
      weightKg: metric.weightKg,
      waistCm: metric.waistCm,
      sleepHours: metric.sleepHours,
      recoveryRating: metric.recoveryRating
    })),
    returnToForm: (Array.isArray(request.loadAnchors) ? request.loadAnchors : []).slice(0, 30).filter((anchor) => anchorFromRequest(anchor)).map((anchor) => ({
      exerciseId: String(anchor.exerciseId).slice(0, 80),
      preBreakSet: { weightKg: anchor.weightKg, reps: anchor.reps, rir: anchor.rir ?? null, date: String(anchor.date).slice(0, 30) },
      breakDays: Math.max(0, Math.min(365, Math.round(anchor.breakDays))),
      sessionsSinceReturn: Math.max(0, Math.min(20, Math.round(anchor.sessionsSinceReturn))),
      todayShare: anchorFromRequest(anchor)!.multiplier
    })),
    availableExerciseCatalog: request.availableExerciseCatalog.filter((exercise) => exercise.id !== "mobility" && request.profile.exercisePreferences?.[exercise.id] !== "avoid").slice(0, 200).map((exercise) => ({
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
      // Grips the coach can pick (2026-11-25); progress follows tool + width + hands, the attachment can be swapped.
      ...(gripCatalog(exercise) ? { grips: gripCatalog(exercise) } : {}),
      cardioType: exercise.cardioType,
      doseUnit: exercise.doseUnit,
      gentleWhenIll: exercise.gentleWhenIll
    })),
    localDecision: request.localDecision,
    deterministicDraft: request.deterministicDraft,
    userRequest: request.userRequest?.slice(0, 1600)
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isStringArray(value: unknown, maxItems = 8) {
  return Array.isArray(value) && value.length <= maxItems && value.every((item) => typeof item === "string");
}

function defaultCatalogById() {
  const catalog = new Map<string, CoachExerciseCatalogItem>();
  exerciseById.forEach((exercise) => {
    if (exercise.legacyOnly) return;
    catalog.set(exercise.id, {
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
      cardioType: exercise.cardioType,
      doseUnit: exercise.doseUnit,
      gentleWhenIll: exercise.gentleWhenIll
    });
  });
  return catalog;
}

function buildCatalogById(availableExerciseCatalog?: CoachExerciseCatalogItem[]) {
  if (!availableExerciseCatalog?.length) {
    return defaultCatalogById();
  }

  const catalog = new Map<string, CoachExerciseCatalogItem>();
  for (const exercise of availableExerciseCatalog) {
    if (
      typeof exercise.id === "string" &&
      typeof exercise.name === "string" &&
      Array.isArray(exercise.primaryMuscles) &&
      Array.isArray(exercise.secondaryMuscles) &&
      Array.isArray(exercise.equipment) &&
      Array.isArray(exercise.goals) &&
      Array.isArray(exercise.suggestedRepRange) &&
      exercise.suggestedRepRange.length === 2 &&
      Array.isArray(exercise.suggestedRestSeconds) &&
      exercise.suggestedRestSeconds.length === 2
    ) {
      catalog.set(exercise.id, exercise);
    }
  }
  return catalog.size > 0 ? catalog : defaultCatalogById();
}

function timingExerciseCatalog(catalogById: Map<string, CoachExerciseCatalogItem>): Exercise[] {
  return Array.from(catalogById.values()).map((exercise) => ({ ...exercise, difficulty: "medium", substitutions: [], techniqueCues: [], warnings: [] }));
}

function exerciseHasInventedLog(entry: ExerciseEntry) {
  return entry.sets.some((set) => Boolean(set.completedAt) || set.reps > 0 || typeof set.weightKg === "number" || set.pain);
}

type LoadValidationContext = Pick<CoachDraftRequest, "readiness" | "recentWorkouts" | "loadAnchors">;

function entryIsSafe(entry: ExerciseEntry, catalogById: Map<string, CoachExerciseCatalogItem>, localEntry?: ExerciseEntry, context?: LoadValidationContext) {
  const exercise = catalogById.get(entry.exerciseId);
  if (!exercise) {
    return false;
  }

  if (entry.sets.length > 0 && exerciseHasInventedLog(entry)) {
    return false;
  }

  if (entry.plannedSets < 1 || entry.plannedSets > 5) {
    return false;
  }

  if (entry.targetRepRange[0] < 1 || entry.targetRepRange[1] < entry.targetRepRange[0] || entry.targetRepRange[1] > 60) {
    return false;
  }

  if (typeof entry.recommendedWeightKg === "number" && entry.recommendedWeightKg < 0) {
    return false;
  }

  if (typeof entry.recommendedPerHandKg === "number" && (entry.recommendedPerHandKg < 0 || typeof entry.recommendedWeightKg !== "number" || Math.abs(entry.recommendedPerHandKg * 2 - entry.recommendedWeightKg) > 0.1)) {
    return false;
  }

  if (typeof entry.targetRir === "number" && (entry.targetRir < 0 || entry.targetRir > 6)) {
    return false;
  }

  if (typeof entry.targetRpe === "number" && (entry.targetRpe < 1 || entry.targetRpe > 10)) {
    return false;
  }

  if (context) {
    const desired = { setType: entry.trainingFocus === "prehab" ? "prehab" as const : "working" as const, trainingFocus: entry.trainingFocus, intensityZone: entry.intensityZone ?? "moderate", targetRepRange: entry.targetRepRange, targetRir: entry.targetRir ?? 3, loadMode: entry.loadMode };
    const reference = selectContextualLoadReference(getExerciseHistorySamples(context.recentWorkouts, entry.exerciseId), desired);
    const fullExercise = { ...exercise, difficulty: "medium" as const, substitutions: [], techniqueCues: [], warnings: [] };
    // After a break the pre-break level counts, not only the lighter comeback sessions (2026-11-25).
    const anchor = anchorFromRequest(Array.isArray(context.loadAnchors) ? context.loadAnchors.find((item) => item?.exerciseId === entry.exerciseId) : undefined);
    const ceiling = getContextualLoadCeiling({ anchor, exercise: fullExercise, reference, targetRepRange: entry.targetRepRange, targetRir: desired.targetRir, intensityZone: desired.intensityZone, readiness: context.readiness, trainingFocus: entry.trainingFocus });
    if (entry.targetRir != null && entry.targetRir < ceiling.rirFloor) return false;
    if (entry.recommendedWeightKg != null && (ceiling.maxWeightKg === undefined || entry.recommendedWeightKg > ceiling.maxWeightKg + 0.01)) return false;
    if (entry.recommendedAssistanceKg != null && (!reference || reference.sample.set.assistanceKg === undefined || ceiling.soreness.blocked || entry.recommendedAssistanceKg < reference.sample.set.assistanceKg)) return false;
    // Candidate-specific history authorizes a new exercise, not membership in the fallback draft.
    if (!localEntry) return !ceiling.soreness.blocked || (entry.recommendedWeightKg == null && entry.recommendedAssistanceKg == null);
  }

  if (!localEntry) {
    return entry.recommendedWeightKg == null && entry.recommendedPerHandKg == null && entry.recommendedAssistanceKg == null;
  }

  if (!context && typeof entry.recommendedWeightKg === "number" && (typeof localEntry.recommendedWeightKg !== "number" || entry.recommendedWeightKg > localEntry.recommendedWeightKg + 0.5)) {
    return false;
  }

  if (typeof entry.recommendedAssistanceKg === "number" && typeof localEntry.recommendedAssistanceKg === "number" && entry.recommendedAssistanceKg < localEntry.recommendedAssistanceKg - 0.5) {
    return false;
  }
  if (typeof entry.recommendedAssistanceKg === "number" && typeof localEntry.recommendedAssistanceKg !== "number") return false;

  // The local reserve is a preference, not a floor: the AI may plan one rep closer, never below 1 in reserve unless the
  // rules already go to failure (hypertrophy, 2026-12-03). Low days, soreness and the return ramp keep their own floors.
  if (typeof entry.targetRir === "number" && typeof localEntry.targetRir === "number" && entry.targetRir < Math.max(Math.min(1, localEntry.targetRir), localEntry.targetRir - 1)) {
    return false;
  }

  if (localEntry.whyReduced && entry.plannedSets > localEntry.plannedSets) {
    return false;
  }

  if (localEntry.intensityZone === "easy" || localEntry.intensityZone === "recovery") {
    if ((entry.targetRpe ?? localEntry.targetRpe ?? 7) > (localEntry.targetRpe ?? 7) + 0.5) {
      return false;
    }

    if ((entry.targetRir ?? localEntry.targetRir ?? 3) < (localEntry.targetRir ?? 3)) {
      return false;
    }
  }

  return true;
}

function getWorkoutDraftReviewIssue(value: unknown, catalogById: Map<string, CoachExerciseCatalogItem>, allowRestOnly = false): string | null {
  if (!isRecord(value)) {
    return "draft_not_object";
  }

  if (value.completed !== false) {
    return "invented_completed_workout";
  }

  if (typeof value.title !== "string" || value.title.trim().length < 2 || value.title.trim().length > 80) {
    return "invalid_workout_title";
  }

  if (typeof value.sessionType !== "string" || !["upper strength", "lower strength", "full body", "upper volume", "lower volume", "cardio", "recovery"].includes(value.sessionType)) {
    return "invalid_session_type";
  }

  if (!Array.isArray(value.exercises) || (!allowRestOnly && value.exercises.length === 0) || value.exercises.length > 10) {
    return "invalid_exercise_count";
  }

  if (value.completedAt || value.postSession) return "invented_completed_workout";
  if (typeof value.durationMin === "number" && (!Number.isFinite(value.durationMin) || value.durationMin < 0 || value.durationMin > 240)) {
    return "duration_exceeds_time_cap";
  }

  const exerciseIds = new Set<string>();
  const entryIds = new Set<string>();
  for (const entry of value.exercises) {
    if (!isRecord(entry) || typeof entry.exerciseId !== "string" || typeof entry.plannedSets !== "number" || !Array.isArray(entry.targetRepRange) || !Array.isArray(entry.sets)) {
      return "invalid_entry_shape";
    }

    if (!catalogById.has(entry.exerciseId)) {
      return "unknown_exercise_id";
    }
    if (exerciseIds.has(entry.exerciseId) || (typeof entry.id === "string" && entryIds.has(entry.id))) return "invalid_entry_shape";
    exerciseIds.add(entry.exerciseId);
    if (typeof entry.id === "string") entryIds.add(entry.id);

    const candidate = entry as unknown as ExerciseEntry;
    if (!validCardioTarget(entry.cardioTarget) || (entry.cardioTarget != null && catalogById.get(candidate.exerciseId)?.category !== "cardio")) return "invalid_cardio_target";
    if (candidate.sets.length > 0) {
      return "invented_completed_workout";
    }

    if (!Number.isInteger(candidate.plannedSets) || candidate.plannedSets < 1 || candidate.plannedSets > 8) {
      return "invalid_entry_shape";
    }

    if (candidate.targetRepRange.length !== 2 || !candidate.targetRepRange.every((rep) => Number.isInteger(rep)) || candidate.targetRepRange[0] < 1 || candidate.targetRepRange[1] < candidate.targetRepRange[0] || candidate.targetRepRange[1] > 60) {
      return "invalid_entry_shape";
    }

    for (const field of ["recommendedWeightKg", "recommendedPerHandKg", "recommendedAssistanceKg", "targetRir", "targetRpe", "restSeconds", "supersetRestSeconds"] as const) {
      const number = entry[field];
      if (number !== undefined && number !== null && (typeof number !== "number" || !Number.isFinite(number) || number < 0)) return "invalid_entry_shape";
    }
    if (typeof candidate.recommendedWeightKg === "number" && candidate.recommendedWeightKg < 0) {
      return "invalid_entry_shape";
    }

    if (typeof candidate.recommendedPerHandKg === "number" && (candidate.recommendedPerHandKg < 0 || typeof candidate.recommendedWeightKg !== "number" || Math.abs(candidate.recommendedPerHandKg * 2 - candidate.recommendedWeightKg) > 0.1)) {
      return "invalid_entry_shape";
    }

    if (typeof candidate.targetRir === "number" && (candidate.targetRir < 0 || candidate.targetRir > 6)) {
      return "invalid_entry_shape";
    }

    if (typeof candidate.targetRpe === "number" && (candidate.targetRpe < 1 || candidate.targetRpe > 10)) {
      return "invalid_entry_shape";
    }
    const unhurriedMovement = ["cardio", "mobility", "recovery"].includes(catalogById.get(candidate.exerciseId)?.category ?? "");
    if ([candidate.restSeconds, candidate.supersetRestSeconds].some((rest) => typeof rest === "number" && (rest > 360 || (rest < 15 && !unhurriedMovement)))) return "invalid_entry_shape";
  }

  return null;
}

/** Limits while the coach is still learning the user's starting point (user request 2026-11-19). */
function learningLimits(trainingContext?: TrainingContext) {
  const calibration = trainingContext?.calibration;
  if (!calibration || (calibration.startingPointKnown && calibration.unmappedPatterns.length === 0)) return undefined;
  return {
    startingPointKnown: calibration.startingPointKnown,
    prioritizePatterns: calibration.unmappedPatterns,
    limitedPatterns: calibration.startingPointKnown ? calibration.unmappedPatterns : "all",
    minimumRir: 2,
    maximumRpe: 8,
    noHeavyIntensity: true
  };
}

/** Whether an AI entry breaks the learning limits: heavy, under RIR 2 or over RPE 8 on a pattern without data. */
function learningLimitBroken(trainingContext: TrainingContext | undefined, exercise: Pick<CoachExerciseCatalogItem, "category" | "movementPattern">, entry: Pick<ExerciseEntry, "intensityZone" | "targetRir" | "targetRpe">) {
  const limits = learningLimits(trainingContext);
  if (!limits || exercise.category === "cardio" || exercise.category === "mobility" || exercise.category === "recovery") return false;
  if (limits.limitedPatterns !== "all" && !limits.limitedPatterns.includes(exercise.movementPattern)) return false;
  return entry.intensityZone === "heavy" || (typeof entry.targetRir === "number" && entry.targetRir < limits.minimumRir) || (typeof entry.targetRpe === "number" && entry.targetRpe > limits.maximumRpe);
}

export function buildCoachPlanningLimits(localDraft?: WorkoutSession, availableExerciseCatalog?: CoachExerciseCatalogItem[], recentMuscleRecovery?: RecentMuscleRecoverySummary, trainingContext?: TrainingContext) {
  const catalogById = buildCatalogById(availableExerciseCatalog);
  const localTotalSets = localDraft?.exercises.reduce((total, entry) => total + entry.plannedSets, 0) ?? 0;
  // A low day is a recovery day or an all-easy strength day (pain, a very light request). A planned easy-cardio day is
  // not: accessories added to it keep their normal dose (2026-12-03, the user decides how hard).
  const lowDay = localDraft?.sessionType === "recovery" || (localDraft?.sessionType !== "cardio" && localDraft?.exercises.every((entry) => entry.intensityZone === "easy" || entry.intensityZone === "recovery") === true);
  const protectedMuscles = Array.from(new Set([
    ...(localDraft?.exercises.filter((entry) => entry.whyReduced || entry.musclePriority === "protected").flatMap((entry) => catalogById.get(entry.exerciseId)?.primaryMuscles ?? []) ?? []),
    ...(recentMuscleRecovery?.protectedMuscles ?? []),
    ...(trainingContext?.pain.protectedMuscles ?? [])
  ]));
  const snapshotIllness = buildIllnessPolicy({ illnessLevel: localDraft?.illnessLevel, illnessSymptomsSevere: localDraft?.illnessSymptomsSevere });
  const contextIllness = buildIllnessPolicy({ illnessLevel: trainingContext?.illness?.level, illnessSymptomsSevere: trainingContext?.illness?.severeSymptoms });
  const illness = snapshotIllness.restOnly ? snapshotIllness : contextIllness.active ? contextIllness : snapshotIllness;
  return {
    lowDay,
    maxExercises: 8,
    maxSetsPerExercise: 5,
    maxTotalSets: Math.min(localTotalSets > 0 ? Math.max(18, localTotalSets + 4) : 40, lowDay ? Math.max(8, localTotalSets + 2) : 40),
    maximumDurationMin: localDraft ? buildTrainingDurationPolicy(localDraft.timeBudgetMin, estimateWorkoutDuration(localDraft, timingExerciseCatalog(catalogById))).maximumMin : 240,
    protectedMuscles,
    excludedExerciseIds: Array.from(catalogById.values()).filter((exercise) => recentExposureBlocksExercise(trainingContext, exercise) || (trainingContext?.pain.globalPain && exercise.category !== "recovery") || (trainingContext?.pain.avoidPatterns.includes(exercise.movementPattern) && !exercise.goals.includes("prehab") && !exercise.goals.includes("recovery")) || (lowDay && (exercise.mainLift || exercise.riskLevel === "high"))).map((exercise) => exercise.id),
    illness: { ...illness, allowedExerciseIds: Array.from(catalogById.values()).filter((exercise) => exercise.gentleWhenIll || ["face-pull", "band-external-rotation"].includes(exercise.id)).map((exercise) => exercise.id), maxExercises: illness.restOnly ? 0 : 3, maxTotalSets: 4, maxSetsPerExercise: 2 },
    lowDayEffort: lowDay ? { maximumRpe: 7.5, minimumRir: 3, noHeavyIntensity: true } : undefined,
    protectedMuscleEffort: { maximumRpe: 7, maximumSets: 2, noHeavyIntensity: true },
    returnRamp: trainingContext?.returnRamp,
    hardCardioCovered: trainingContext?.cardio.hardCardioCovered === true,
    learning: learningLimits(trainingContext),
    restSecondsByFocus: REST_LIMITS_BY_FOCUS,
    exerciseCeilings: localDraft?.exercises.map((entry) => ({ exerciseId: entry.exerciseId, maximumLoadKg: entry.recommendedWeightKg ?? null, minimumAssistanceKg: entry.recommendedAssistanceKg ?? null, minimumRir: entry.targetRir ?? null, maximumSets: entry.whyReduced || trainingContext?.returnRamp.active ? entry.plannedSets : 5, maximumRpe: entry.intensityZone === "easy" || entry.intensityZone === "recovery" ? (entry.targetRpe ?? 7) + 0.5 : 10 })) ?? [],
    instructions: [
      "Choose only catalog exercises not in excludedExerciseIds. Keep completed false and every sets array empty.",
      "Honor exercisePreferences: avoid is excluded, love outranks like within suitable patterns. Use exerciseVarietyPct as an approximate accessory exploration share; keep main lifts stable. Never override safety to satisfy preference.",
      "For cardio use cardioTarget with durationMin or distanceMeters, optional watts and intensity. For a distance target include estimatedDurationMin for scheduling; do not log it as actual time. Never express meters as repetitions. Mobility is a category: choose a named catalog movement, never generic mobility.",
      "Cardio, mobility and recovery may use zero rest. Strength exercises need at least 15 seconds when specifying rest; null uses the local default. Respect each exercise doseUnit for holds, carries and stretches.",
      "Null load fields mean choose by target RIR. Use exact-exercise history and loadPolicy for candidate-specific rep/intensity targets; no reliable history means all load fields null. Local draft is a fallback, not an exercise whitelist.",
      "exerciseCeilings describe the fallback prescription only. Recalculate candidate-specific load ceilings from exact-exercise history and loadPolicy when changing reps, focus or intensity. Respect minimumRir and readiness restrictions; no reliable history means omit load. Per-hand load must be half total load.",
      "Low days exclude main lifts, high-risk exercises, and heavy intensity. Respect protectedMuscleEffort when any primary muscle is protected.",
      "During returnRamp do not add sets to existing exercises, or prescribe heavy main lifts; respect its targetRirFloor.",
      "trainingLedger is the long history: per exercise and grip the best set of each session for 16 weeks, the e1RM trend per week, the best level and weeks since it; weekly hard sets per muscle; breaks, pain and illness; the user's votes on suggestions; recent notes. Use it to see trends: progress steadily where the trend is rising, change rep range, grip or exercise on a plateau, and build back after breaks.",
      "returnToForm lists exercises the user is building back to after a break: lighter sessions since the break are NOT a new baseline. Aim loads at preBreakSet translated to today's reps and reserve, times todayShare, unless pain, illness or injury says otherwise. Do not keep prescribing comeback-session loads.",
      "trainingFocus strength means max strength: heavy compound work at 3-6 reps at 1 rep in reserve (RPE 9); a brutal-feeling set is on target. Hypertrophy goes to failure (0 in reserve), except heavy barbell squat, deadlift and bench, which stop at 1 with only the last set taken to failure. Hypertrophy is 6-15 reps; isolation exercises (leg extension, rear delt fly, raises, curls) use hypertrophy 8-15 or endurance 12-20 at a meaningful load, never strength. A strength label above 6 reps is relabelled locally.",
      "For exercises with grips, set grip to one of the exercise's grips. Progress follows tool + width + hands; the attachment (Bar, Angled bar, MAG, V-handle, Rope, Single handle) can be swapped without losing progress. Pick the width and hands for the muscles you want (wide overhand rows: upper back and rear delts; close or underhand: lats and biceps). Null keeps the coach's local choice.",
      "Active illness requires recovery sessionType, recovery intensity, only illness.allowedExerciseIds, no positive loads, and its duration, RPE, RIR, exercise and set limits. Rest-only requires an empty exercises array.",
      "Keep restSeconds inside restSecondsByFocus for the exercise's trainingFocus: strength rests longest, hypertrophy less, light high-rep endurance work least; values outside are moved inside locally.",
      "Specify restSeconds per exercise (null uses the local default). Include every planned set and each cardio bout; use rep ranges as minutes for cardio. Supersets alternate legs and use full rest between rounds, not after each leg.",
      "While learning is set the coach doesn't know the user's starting point yet: include learning.prioritizePatterns first where they fit today, use a test-style top set (6-10 reps at RIR 2-3) for them, and keep learning.minimumRir and no heavy intensity for learning.limitedPatterns (all strength work when startingPointKnown is false). No aggressive progression and no block switches until then.",
      "Duration is calculated locally from reps, sets, rest, warmup and transitions. Do not add a full final-set rest before unrelated muscles; setup happens during the transition rest. Time and total-volume preferences can be reviewed by the user; pain, illness, recovery and load limits cannot be overridden."
    ]
  };
}

function getWorkoutDraftSafetyIssue(
  value: unknown,
  localDraft: WorkoutSession | undefined,
  catalogById: Map<string, CoachExerciseCatalogItem>,
  recentMuscleRecovery?: RecentMuscleRecoverySummary,
  trainingContext?: TrainingContext,
  loadContext?: LoadValidationContext
): string | null {
  if (!isRecord(value)) {
    return "draft_not_object";
  }

  const snapshotIllness = buildIllnessPolicy({ illnessLevel: localDraft?.illnessLevel, illnessSymptomsSevere: localDraft?.illnessSymptomsSevere });
  const contextIllness = buildIllnessPolicy({ illnessLevel: trainingContext?.illness?.level, illnessSymptomsSevere: trainingContext?.illness?.severeSymptoms });
  const illness = snapshotIllness.restOnly ? snapshotIllness : contextIllness.active ? contextIllness : snapshotIllness;
  const reviewIssue = getWorkoutDraftReviewIssue(value, catalogById, illness.active);
  if (reviewIssue) return reviewIssue;
  const limits = buildCoachPlanningLimits(localDraft, Array.from(catalogById.values()), recentMuscleRecovery, trainingContext);
  if (illness.active && Array.isArray(value.exercises)) {
    if (value.sessionType !== "recovery") return "illness_training_limit";
    if (illness.restOnly && value.exercises.length > 0) return "illness_requires_rest";
    if (value.exercises.length > 3 || [value.durationMin, value.estimatedDurationMin].some((duration) => typeof duration === "number" && (!Number.isFinite(duration) || duration > illness.maxDurationMin))) return "illness_training_limit";
    let illnessSets = 0;
    for (const entry of value.exercises) {
      if (!isRecord(entry) || !limits.illness.allowedExerciseIds.includes(String(entry.exerciseId)) || typeof entry.plannedSets !== "number" || entry.plannedSets > 2 || entry.intensityZone !== "recovery" || typeof entry.targetRpe !== "number" || entry.targetRpe > illness.maxRpe || typeof entry.targetRir !== "number" || entry.targetRir < illness.minRir || [entry.recommendedWeightKg, entry.recommendedPerHandKg, entry.recommendedAssistanceKg].some((load) => typeof load === "number" && load > 0) || (Array.isArray(entry.plannedSetTypes) && entry.plannedSetTypes.some((type) => type !== "prehab" && type !== "working"))) return "illness_training_limit";
      illnessSets += entry.plannedSets;
    }
    if (illnessSets > 4) return "illness_training_limit";
  }

  if (value.completed !== false) {
    return "invented_completed_workout";
  }

  if (typeof value.title !== "string" || value.title.trim().length < 2 || value.title.trim().length > 80) {
    return "invalid_workout_title";
  }

  if (!Array.isArray(value.exercises) || (!illness.active && value.exercises.length === 0) || value.exercises.length > limits.maxExercises) {
    return "invalid_exercise_count";
  }

  const aiTotalSets = value.exercises.reduce((total, entry) => total + (isRecord(entry) && typeof entry.plannedSets === "number" ? entry.plannedSets : 0), 0);
  const localLowDay = limits.lowDay;
  const candidateDuration = estimateWorkoutDuration(value as unknown as WorkoutSession, timingExerciseCatalog(catalogById));
  const protectedMuscles = new Set(limits.protectedMuscles);
  const localEntries = new Map(localDraft?.exercises.map((entry) => [entry.exerciseId, entry]) ?? []);

  for (const entry of value.exercises) {
    if (!isRecord(entry) || typeof entry.exerciseId !== "string" || typeof entry.plannedSets !== "number" || !Array.isArray(entry.targetRepRange)) {
      return "invalid_entry_shape";
    }

    const exercise = catalogById.get(entry.exerciseId);
    if (!exercise) {
      return "unknown_exercise_id";
    }

    const candidate = entry as unknown as ExerciseEntry;
    const localEntry = localEntries.get(entry.exerciseId);
    const mode = inferCardioType(exercise);
    if (mode && trainingContext?.pain.avoidCardioTypes.includes(mode)) return "protected_muscle_loaded";
    if (exercise.category === "cardio" && candidate.cardioTarget?.intensity === "hard" && (localLowDay || trainingContext?.cardio.hardCardioCovered || trainingContext?.returnRamp.active)) return "low_day_too_aggressive";
    if (trainingContext?.pain.globalPain && exercise.category !== "recovery") return "protected_muscle_loaded";
    if (recentExposureBlocksExercise(trainingContext, exercise)) {
      return "recent_exercise_repeated";
    }
    if (trainingContext?.pain.avoidPatterns.includes(exercise.movementPattern) && !exercise.goals.includes("prehab") && !exercise.goals.includes("recovery")) {
      return "protected_muscle_loaded";
    }
    if (learningLimitBroken(trainingContext, exercise, candidate)) return "learning_too_aggressive";

    if (trainingContext?.returnRamp.active) {
      if (exercise.mainLift && (candidate.intensityZone === "heavy" || (candidate.targetRpe ?? 7) > 7.5 || (candidate.targetRir ?? 3) < trainingContext.returnRamp.targetRirFloor)) {
        return "low_day_too_aggressive";
      }

      if (typeof candidate.recommendedWeightKg === "number" && typeof localEntry?.recommendedWeightKg === "number" && candidate.recommendedWeightKg > localEntry.recommendedWeightKg + 0.5) {
        return "unsafe_entry_progression";
      }

      if (localEntry && candidate.plannedSets > localEntry.plannedSets) {
        return "return_ramp_volume_limit";
      }
    }

    if (
      trainingContext?.cardio.hardCardioCovered &&
      exercise.movementPattern === "cardio" &&
      (exercise.id.includes("interval") || exercise.id.includes("tempo") || candidate.intensityZone === "heavy" || (candidate.targetRpe ?? 7) > 7.5)
    ) {
      return "low_day_too_aggressive";
    }

    if (localLowDay && (exercise.mainLift || exercise.riskLevel === "high" || candidate.intensityZone === "heavy" || (candidate.targetRpe ?? 7) > 7.5 || (candidate.targetRir ?? 3) < 3)) {
      return "low_day_too_aggressive";
    }

    if (exercise.primaryMuscles.some((muscle) => protectedMuscles.has(muscle)) && (candidate.intensityZone === "heavy" || (candidate.targetRpe ?? 7) > 7 || candidate.plannedSets > 2)) {
      return "protected_muscle_loaded";
    }

    if (!entryIsSafe(candidate, catalogById, localEntry, loadContext)) {
      return "unsafe_entry_progression";
    }
  }

  // Safety issues take precedence so a volume/time warning cannot hide a hard constraint.
  if (aiTotalSets > limits.maxTotalSets) return localLowDay ? "excessive_low_day_volume" : "excessive_volume";
  if (candidateDuration > limits.maximumDurationMin) return "duration_exceeds_time_cap";
  return null;
}

function workoutDraftIsSafe(value: unknown, localDraft: WorkoutSession | undefined, catalogById: Map<string, CoachExerciseCatalogItem>, recentMuscleRecovery?: RecentMuscleRecoverySummary, trainingContext?: TrainingContext, loadContext?: LoadValidationContext): value is WorkoutSession {
  return getWorkoutDraftSafetyIssue(value, localDraft, catalogById, recentMuscleRecovery, trainingContext, loadContext) === null;
}

function normalizeNullableText(value: string | null | undefined) {
  return typeof value === "string" ? value : undefined;
}

function normalizeNullableNumber(value: number | null | undefined) {
  return typeof value === "number" ? value : undefined;
}

function normalizeAiSet(set: SetEntry): SetEntry {
  return {
    ...set,
    weightKg: normalizeNullableNumber(set.weightKg),
    rir: normalizeNullableNumber(set.rir),
    rpe: normalizeNullableNumber(set.rpe),
    restSeconds: normalizeNullableNumber(set.restSeconds),
    tempo: normalizeNullableText(set.tempo),
    notes: normalizeNullableText(set.notes),
    pairedWithExerciseId: normalizeNullableText(set.pairedWithExerciseId)
  };
}


/**
 * "Strength" means heavy, low-rep work on a compound lift (≤ 6 reps). Anything else the AI labels strength is really
 * hypertrophy, or endurance for high-rep isolation (2026-11-25: leg extension at 10 reps and rear delt fly at 12–25
 * were shown as Strength, with strength rest periods).
 */
const DRAFT_LEVEL_ISSUES = new Set(["excessive_volume", "excessive_low_day_volume", "duration_exceeds_time_cap", "invalid_exercise_count"]);

/**
 * Every safety issue in a draft, per exercise where it belongs (2026-12-03), for the one re-run with feedback: the
 * whole draft is checked, then each exercise on its own; session-level issues (volume, time, count) are reported once.
 */
export function collectWorkoutDraftIssues(draft: WorkoutSession, localDraft: WorkoutSession | undefined, availableExerciseCatalog?: CoachExerciseCatalogItem[], recentMuscleRecovery?: RecentMuscleRecoverySummary, trainingContext?: TrainingContext, loadContext?: LoadValidationContext): Array<{ exerciseId?: string; issue: string }> {
  const catalogById = buildCatalogById(availableExerciseCatalog);
  const whole = getWorkoutDraftSafetyIssue(draft, localDraft, catalogById, recentMuscleRecovery, trainingContext, loadContext);
  if (!whole) return [];
  const issues: Array<{ exerciseId?: string; issue: string }> = [];
  for (const entry of draft.exercises) {
    const single = getWorkoutDraftSafetyIssue({ ...draft, exercises: [entry] }, localDraft, catalogById, recentMuscleRecovery, trainingContext, loadContext);
    if (single && !DRAFT_LEVEL_ISSUES.has(single)) issues.push({ exerciseId: entry.exerciseId, issue: single });
  }
  if (DRAFT_LEVEL_ISSUES.has(whole) || !issues.length) issues.push({ issue: whole });
  return issues;
}

export function normalizeTrainingFocus(focus: ExerciseEntry["trainingFocus"] | null | undefined, repRange: [number, number] | undefined, exercise?: Pick<Exercise, "movementPattern" | "mainLift" | "category"> & { equipment?: string[] }) {
  if (focus !== "strength") return focus ?? undefined;
  const top = repRange?.[1] ?? 6;
  const isolation = Boolean(exercise && (ISOLATION_PATTERNS.has(exercise.movementPattern) || (!exercise.mainLift && /isolation|arms|shoulders|calves|core/.test(exercise.category))));
  if (top <= 6 && !isolation) return "strength";
  return isolation && (repRange?.[0] ?? 0) >= 15 ? "endurance" : "hypertrophy";
}

type GripFallback = { deterministicDraft?: WorkoutSession; recentWorkouts?: WorkoutSession[] };

function normalizeAiExerciseEntry(entry: ExerciseEntry, catalogById?: Map<string, CoachExerciseCatalogItem>, fallback?: GripFallback): ExerciseEntry {
  const catalogExercise = catalogById?.get(entry.exerciseId) ?? exerciseById.get(entry.exerciseId);
  const trainingFocus = normalizeTrainingFocus(entry.trainingFocus, entry.targetRepRange, catalogExercise);
  const alternativeExerciseIds = Array.isArray(entry.alternativeExerciseIds)
    ? entry.alternativeExerciseIds.filter((id) => !catalogById || catalogById.has(id)).slice(0, 4)
    : undefined;

  // The AI's grip if the exercise offers it, else the local plan's, else the coach's own pick (2026-11-25).
  const grip = validGripFor(catalogExercise, entry.grip)
    ?? fallback?.deterministicDraft?.exercises.find((item) => item.exerciseId === entry.exerciseId)?.grip
    ?? (catalogExercise ? chooseGrip(catalogExercise, fallback?.recentWorkouts ?? []) : undefined);
  return {
    ...entry,
    grip,
    coachGrip: grip,
    notes: normalizeNullableText(entry.notes),
    skipped: entry.skipped === true ? true : undefined,
    machineTaken: entry.machineTaken === true ? true : undefined,
    recommendedWeightKg: normalizeNullableNumber(entry.recommendedWeightKg),
    recommendedPerHandKg: normalizeNullableNumber(entry.recommendedPerHandKg),
    recommendedAssistanceKg: normalizeNullableNumber(entry.recommendedAssistanceKg),
    loadMode: entry.loadMode ?? undefined,
    weightReason: normalizeNullableText(entry.weightReason),
    targetRir: normalizeNullableNumber(entry.targetRir),
    targetRpe: normalizeNullableNumber(entry.targetRpe),
    intensityZone: entry.intensityZone ?? undefined,
    musclePriority: entry.musclePriority ?? undefined,
    whyIncluded: normalizeNullableText(entry.whyIncluded),
    whyReduced: normalizeNullableText(entry.whyReduced),
    progressionRule: normalizeNullableText(entry.progressionRule),
    alternativeExerciseIds: alternativeExerciseIds?.length ? alternativeExerciseIds : undefined,
    trainingFocus,
    restSeconds: (() => {
      const rest = normalizeNullableNumber(entry.restSeconds);
      return typeof rest === "number" ? boundedRestSeconds(rest, trainingFocus, catalogExercise) : rest;
    })(),
    cardioTarget: entry.cardioTarget ? { durationMin: normalizeNullableNumber(entry.cardioTarget.durationMin), distanceMeters: normalizeNullableNumber(entry.cardioTarget.distanceMeters), watts: normalizeNullableNumber(entry.cardioTarget.watts), intensity: entry.cardioTarget.intensity ?? undefined, estimatedDurationMin: cardioTargetMinutes(entry.cardioTarget, inferCardioType(catalogById?.get(entry.exerciseId) ?? exerciseById.get(entry.exerciseId))) } : undefined,
    supersetGroupId: normalizeNullableText(entry.supersetGroupId),
    supersetRole: entry.supersetRole ?? undefined,
    supersetReason: normalizeNullableText(entry.supersetReason),
    supersetRestSeconds: normalizeNullableNumber(entry.supersetRestSeconds),
    sets: entry.sets.map(normalizeAiSet)
  };
}

function normalizeAiWorkoutDraft(draft: WorkoutSession, catalogById?: Map<string, CoachExerciseCatalogItem>, fallback?: GripFallback): WorkoutSession {
  const normalized = {
    ...draft,
    title: draft.title?.trim().slice(0, 80),
    durationMin: normalizeNullableNumber(draft.durationMin),
    notes: normalizeNullableText(draft.notes),
    exercises: draft.exercises.map((entry) => normalizeAiExerciseEntry(entry, catalogById, fallback))
  };
  const durationMin = estimateWorkoutDuration(normalized, catalogById ? timingExerciseCatalog(catalogById) : undefined);
  return { ...normalized, durationMin, estimatedDurationMin: durationMin };
}

function validateCoachProposal(value: unknown): CoachProposal | undefined {
  if (!isRecord(value)) {
    return undefined;
  }

  if (value.shouldApplyAutomatically !== false || typeof value.summary !== "string" || !["low", "medium", "high"].includes(String(value.confidence)) || !["start_plan", "use_easier_variant", "cardio_recovery", "rest", "ask_user"].includes(String(value.recommendedAction))) {
    return undefined;
  }

  if (!isStringArray(value.explanation, 4) || !isStringArray(value.cautions, 6) || typeof value.motivation !== "string") {
    return undefined;
  }

  const planEdits = Array.isArray(value.planEdits)
    ? value.planEdits.filter((item): item is CoachProposal["planEdits"][number] => isRecord(item) && typeof item.target === "string" && typeof item.change === "string" && typeof item.reason === "string").slice(0, 6)
    : [];
  const alternativeOptions = Array.isArray(value.alternativeOptions)
    ? value.alternativeOptions.filter((item): item is CoachProposal["alternativeOptions"][number] => isRecord(item) && typeof item.title === "string" && typeof item.reason === "string").slice(0, 4)
    : [];

  return {
    summary: value.summary,
    confidence: value.confidence as CoachProposal["confidence"],
    recommendedAction: value.recommendedAction as CoachProposal["recommendedAction"],
    planEdits,
    alternativeOptions,
    explanation: value.explanation as string[],
    cautions: value.cautions as string[],
    motivation: value.motivation,
    followUpQuestion: typeof value.followUpQuestion === "string" ? value.followUpQuestion : undefined,
    shouldApplyAutomatically: false
  };
}

function validateSubstitutions(value: unknown, catalogById: Map<string, CoachExerciseCatalogItem>): CoachDraftResponse["substitutions"] | null {
  if (value === undefined) {
    return [];
  }

  if (
    !Array.isArray(value) ||
    value.some((item) => {
      if (!isRecord(item) || typeof item.exerciseId !== "string" || !catalogById.has(item.exerciseId) || !isStringArray(item.alternativeExerciseIds, 4)) {
        return true;
      }

      const alternatives = item.alternativeExerciseIds as string[];
      return alternatives.some((id) => !catalogById.has(id));
    })
  ) {
    return null;
  }

  return value as CoachDraftResponse["substitutions"];
}

export function getCoachDraftValidationIssue(value: unknown, deterministicDraft?: WorkoutSession, availableExerciseCatalog?: CoachExerciseCatalogItem[], recentMuscleRecovery?: RecentMuscleRecoverySummary, trainingContext?: TrainingContext, loadContext?: LoadValidationContext): string {
  if (!isRecord(value)) {
    return "response_not_object";
  }

  if (value.source !== "ai") {
    return "source_not_ai";
  }

  if (typeof value.confidence !== "number" || value.confidence < 0 || value.confidence > 1) {
    return "invalid_confidence";
  }

  if (!isStringArray(value.explanation) || !isStringArray(value.warnings, 6) || !isStringArray(value.unchangedRuleAcknowledgements, 6)) {
    return "invalid_explanation_shape";
  }

  if (!validateCoachProposal(value.proposal)) {
    return "invalid_proposal";
  }

  if (value.workoutDraft === undefined || value.workoutDraft === null) {
    return "missing_workout_draft";
  }

  return getWorkoutDraftSafetyIssue(value.workoutDraft, deterministicDraft, buildCatalogById(availableExerciseCatalog), recentMuscleRecovery, trainingContext, loadContext) ?? "valid";
}

export function validateCoachDraftResponse(value: unknown, deterministicDraft?: WorkoutSession, availableExerciseCatalog?: CoachExerciseCatalogItem[], recentMuscleRecovery?: RecentMuscleRecoverySummary, trainingContext?: TrainingContext, loadContext?: LoadValidationContext): CoachDraftResponse | null {
  if (!isRecord(value)) {
    return null;
  }

  if (value.source !== "ai") {
    return null;
  }

  if (typeof value.confidence !== "number" || value.confidence < 0 || value.confidence > 1) {
    return null;
  }

  if (!isStringArray(value.explanation) || !isStringArray(value.warnings, 6) || !isStringArray(value.unchangedRuleAcknowledgements, 6)) {
    return null;
  }

  const proposal = validateCoachProposal(value.proposal);
  if (!proposal) {
    return null;
  }

  const catalogById = buildCatalogById(availableExerciseCatalog);
  const substitutions = validateSubstitutions(value.substitutions, catalogById);
  if (!substitutions) {
    return null;
  }

  if (value.workoutDraft === undefined || value.workoutDraft === null) {
    return null;
  }

  if (!workoutDraftIsSafe(value.workoutDraft, deterministicDraft, catalogById, recentMuscleRecovery, trainingContext, loadContext)) {
    return null;
  }

  const workoutDraft = normalizeAiWorkoutDraft(value.workoutDraft, catalogById, { deterministicDraft, recentWorkouts: loadContext?.recentWorkouts });
  workoutDraft.illnessLevel = normalizeIllnessLevel(deterministicDraft?.illnessLevel ?? trainingContext?.illness?.level);
  workoutDraft.illnessSymptomsSevere = deterministicDraft?.illnessSymptomsSevere === true || trainingContext?.illness?.severeSymptoms === true;

  return {
    workoutDraft,
    note: typeof value.note === "string" ? value.note : undefined,
    explanation: value.explanation as string[],
    confidence: value.confidence,
    warnings: value.warnings as string[],
    substitutions,
    unchangedRuleAcknowledgements: value.unchangedRuleAcknowledgements as string[],
    proposal,
    source: "ai"
  };
}

const overridableDraftIssues = new Set(["excessive_volume", "excessive_low_day_volume", "duration_exceeds_time_cap", "valid"]);

export function validateReviewableRejectedCoachDraftResponse(value: unknown, rejectedDraftIssue: string, availableExerciseCatalog?: CoachExerciseCatalogItem[]): CoachDraftResponse | null {
  if (!overridableDraftIssues.has(rejectedDraftIssue)) return null;
  if (!isRecord(value) || getWorkoutDraftReviewIssue(value.workoutDraft, buildCatalogById(availableExerciseCatalog))) return null;
  return buildRejectedDraftPresentation(value, rejectedDraftIssue, availableExerciseCatalog, false);
}

export function presentRejectedCoachDraftResponse(value: unknown, localDraft?: WorkoutSession, availableExerciseCatalog?: CoachExerciseCatalogItem[], recentMuscleRecovery?: RecentMuscleRecoverySummary, trainingContext?: TrainingContext, loadContext?: LoadValidationContext): CoachDraftResponse | null {
  if (!isRecord(value)) return null;
  // Recheck the workout itself: malformed review metadata must not mask a safety conflict.
  const safetyIssue = getWorkoutDraftSafetyIssue(value.workoutDraft, localDraft, buildCatalogById(availableExerciseCatalog), recentMuscleRecovery, trainingContext, loadContext) ?? "valid";
  const issue = safetyIssue === "valid" ? getCoachDraftValidationIssue(value, localDraft, availableExerciseCatalog, recentMuscleRecovery, trainingContext, loadContext) : safetyIssue;
  const presentation = buildRejectedDraftPresentation(value, issue, availableExerciseCatalog, !overridableDraftIssues.has(safetyIssue));
  if (presentation?.workoutDraft) {
    presentation.workoutDraft.illnessLevel = normalizeIllnessLevel(localDraft?.illnessLevel ?? trainingContext?.illness?.level);
    presentation.workoutDraft.illnessSymptomsSevere = localDraft?.illnessSymptomsSevere === true || trainingContext?.illness?.severeSymptoms === true;
  }
  return presentation;
}

function buildRejectedDraftPresentation(value: unknown, rejectedDraftIssue: string, availableExerciseCatalog: CoachExerciseCatalogItem[] | undefined, previewOnly: boolean): CoachDraftResponse | null {
  if (!isRecord(value)) {
    return null;
  }

  if (value.source !== "ai") {
    return null;
  }

  if (value.workoutDraft === undefined || value.workoutDraft === null) {
    return null;
  }

  const catalogById = buildCatalogById(availableExerciseCatalog);
  const reviewIssue = getWorkoutDraftReviewIssue(value.workoutDraft, catalogById, true);
  const rawDraft = value.workoutDraft;
  if (!isRecord(rawDraft) || !Array.isArray(rawDraft.exercises)) return null;
  const rejectedWorkoutPreview: CoachDraftResponse["rejectedWorkoutPreview"] = reviewIssue ? {
    title: typeof rawDraft.title === "string" ? rawDraft.title.trim().slice(0, 80) || "AI workout to review" : "AI workout to review",
    sessionType: typeof rawDraft.sessionType === "string" ? rawDraft.sessionType.slice(0, 40) : "Needs revision",
    exercises: rawDraft.exercises.slice(0, 10).filter(isRecord).map((entry) => ({
      name: typeof entry.exerciseId === "string" ? catalogById.get(entry.exerciseId)?.name ?? `${entry.exerciseId.slice(0, 80)} (not in library)` : "Exercise needs revision",
      prescription: Number.isInteger(entry.plannedSets) && Array.isArray(entry.targetRepRange) && entry.targetRepRange.length === 2 && entry.targetRepRange.every((rep) => typeof rep === "number" && Number.isFinite(rep) && rep > 0 && rep <= 60)
        ? `${entry.plannedSets} x ${entry.targetRepRange.join("-")}` : "Prescription needs revision"
    }))
  } : undefined;
  previewOnly = previewOnly || Boolean(reviewIssue);

  const detail = friendlyCoachDraftValidationMessage(rejectedDraftIssue);
  const confidence = typeof value.confidence === "number" && value.confidence >= 0 && value.confidence <= 1 ? value.confidence : 0.5;
  const explanation = isStringArray(value.explanation) ? value.explanation as string[] : [detail];
  const warnings = isStringArray(value.warnings, 6) ? value.warnings as string[] : [];
  const unchangedRuleAcknowledgements = isStringArray(value.unchangedRuleAcknowledgements, 6) ? value.unchangedRuleAcknowledgements as string[] : ["Local coach marked this as manual review only."];
  const proposal = validateCoachProposal(value.proposal) ?? {
    summary: typeof value.note === "string" ? value.note : detail,
    confidence: confidence >= 0.75 ? "high" : confidence >= 0.45 ? "medium" : "low",
    recommendedAction: "ask_user",
    planEdits: [],
    alternativeOptions: [],
    explanation: [detail],
    cautions: ["Review the plan carefully before choosing it."],
    motivation: "Use this only if you intentionally accept the extra fatigue or tradeoff.",
    followUpQuestion: null,
    shouldApplyAutomatically: false
  };
  const substitutions = validateSubstitutions(value.substitutions, catalogById) ?? [];
  const workoutDraft = value.workoutDraft as WorkoutSession;
  return {
    workoutDraft: reviewIssue ? undefined : normalizeAiWorkoutDraft(workoutDraft, catalogById),
    rejectedWorkoutPreview,
    note: typeof value.note === "string" ? value.note : undefined,
    explanation,
    confidence,
    warnings: Array.from(new Set([...warnings, detail])).slice(0, 6),
    substitutions,
    unchangedRuleAcknowledgements,
    proposal,
    source: "ai",
    rejectedDraftIssue,
    requiresUserOverride: !previewOnly,
    previewOnly,
    message: previewOnly
      ? `${detail} The AI draft is shown for review, but cannot be started. Generate a safer revision or choose the prebuilt workout.`
      : `${detail} You can still choose this AI draft manually if you want to accept that tradeoff.`
  };
}

export function validateCoachAdviceResponse(value: unknown, availableExerciseCatalog?: CoachExerciseCatalogItem[]): CoachDraftResponse | null {
  if (!isRecord(value)) {
    return null;
  }

  if (value.source !== "ai") {
    return null;
  }

  if (typeof value.confidence !== "number" || value.confidence < 0 || value.confidence > 1) {
    return null;
  }

  if (!isStringArray(value.explanation) || !isStringArray(value.warnings, 6) || !isStringArray(value.unchangedRuleAcknowledgements, 6)) {
    return null;
  }

  const proposal = validateCoachProposal(value.proposal);
  if (!proposal) {
    return null;
  }

  const catalogById = buildCatalogById(availableExerciseCatalog);
  const substitutions = validateSubstitutions(value.substitutions, catalogById);
  if (!substitutions) {
    return null;
  }

  return {
    note: typeof value.note === "string" ? value.note : undefined,
    explanation: value.explanation as string[],
    confidence: value.confidence,
    warnings: value.warnings as string[],
    substitutions,
    unchangedRuleAcknowledgements: value.unchangedRuleAcknowledgements as string[],
    proposal,
    source: "ai"
  };
}

export function sanitizeNextSetCoachRequest(request: NextSetCoachRequest) {
  return {
    feedbackGuidance,
    userCalibration: request.userCalibration ? {
      bias: Math.max(-3, Math.min(3, Math.round(request.userCalibration.bias))),
      ...(typeof request.userCalibration.rate === "number" && Number.isFinite(request.userCalibration.rate) ? { rate: Math.max(0.5, Math.min(2.5, request.userCalibration.rate)) } : {}),
      note: request.userCalibration.note.slice(0, 320)
    } : undefined,
    exercise: request.exercise,
    ...(request.grip ? { grip: request.grip.slice(0, 40) } : {}),
    // The long view (2026-11-26): 16 weeks of best sets with this grip, the trend and the best level.
    ...(request.history && typeof request.history === "object" ? { history: boundLedgerRow(request.history) } : {}),
    ...(anchorFromRequest(request.loadAnchor) ? { returnToForm: { preBreakSet: { weightKg: request.loadAnchor!.weightKg, reps: request.loadAnchor!.reps, rir: request.loadAnchor!.rir ?? null }, breakDays: Math.round(request.loadAnchor!.breakDays), sessionsSinceReturn: Math.round(request.loadAnchor!.sessionsSinceReturn), todayShare: anchorFromRequest(request.loadAnchor)!.multiplier } } : {}),
    trainingFocus: request.trainingFocus,
    intensityZone: request.intensityZone,
    loadMode: request.loadMode,
    targetRepRange: request.targetRepRange,
    plannedSets: request.plannedSets,
    currentSets: request.currentSets.slice(-6).map((set) => ({
      type: set.type,
      weightKg: set.weightKg,
      perHandKg: set.perHandKg,
      assistanceKg: set.assistanceKg,
      suggestedWeightKg: set.suggestedWeightKg,
      suggestedPerHandKg: set.suggestedPerHandKg,
      suggestedAssistanceKg: set.suggestedAssistanceKg,
      suggestedReps: set.suggestedReps,
      reps: set.reps,
      rir: set.rir,
      rpe: set.rpe,
      pain: set.pain,
      feedback: normalizeSetFeedback(set.feedback),
      ...(set.perSide ? { perSide: true } : {}),
      // What the user wrote on the set ("empty bar, can't go lighter"), so the suggestion respects it (2026-11-24).
      ...(set.notes?.trim() ? { note: set.notes.trim().slice(0, 240) } : {})
    })),
    previousSets: request.previousSets.slice(0, 6).map((history) => {
      const sample = history as typeof history & { set?: SetEntry };
      const set = sample.set ?? history as unknown as SetEntry;
      return {
        workoutTitle: sample.workoutTitle,
        sessionType: sample.sessionType,
        completedAt: sample.completedAt,
        prescription: sample.prescription,
        set: {
          type: set.type,
          weightKg: set.weightKg,
          perHandKg: set.perHandKg,
          assistanceKg: set.assistanceKg,
          reps: set.reps,
          rir: set.rir,
          rpe: set.rpe,
          pain: set.pain,
          ...(set.perSide ? { perSide: true } : {}),
          feedback: normalizeSetFeedback(set.feedback),
          ...(set.notes?.trim() ? { note: set.notes.trim().slice(0, 240) } : {})
        }
      };
    }),
    readiness: { ...request.readiness, illnessLevel: normalizeIllnessLevel(request.readiness?.illnessLevel) },
    illness: buildIllnessPolicy(request.readiness ?? {}),
    deterministic: request.deterministic
  };
}

export function sanitizeCoachChatRequest(request: CoachChatRequest) {
  return {
    question: request.question.trim().slice(0, 900),
    context: sanitizeCoachDraftRequest(request.context),
    activeExerciseId: request.activeExerciseId,
    activeWorkout: request.activeWorkout
      ? {
          id: request.activeWorkout.id,
          title: request.activeWorkout.title,
          sessionType: request.activeWorkout.sessionType,
          blockId: request.activeWorkout.blockId,
          durationMin: request.activeWorkout.durationMin,
          sessionSlot: request.activeWorkout.sessionSlot,
          sessionIntent: request.activeWorkout.sessionIntent,
          sameDaySequence: request.activeWorkout.sameDaySequence,
          completed: request.activeWorkout.completed,
          loggedSetCount: request.activeWorkout.exercises.reduce((total, entry) => total + entry.sets.filter((set) => Boolean(set.completedAt)).length, 0),
          exercises: request.activeWorkout.exercises.slice(0, 8).map((entry) => ({
            exerciseId: entry.exerciseId,
            plannedSets: entry.plannedSets,
            targetRepRange: entry.targetRepRange,
            targetRir: entry.targetRir,
            targetRpe: entry.targetRpe,
            intensityZone: entry.intensityZone,
            trainingFocus: entry.trainingFocus,
            whyIncluded: entry.whyIncluded,
            whyReduced: entry.whyReduced,
            loggedSets: entry.sets
              .filter((set) => Boolean(set.completedAt))
              .slice(-4)
              .map((set) => ({
                type: set.type,
                weightKg: set.weightKg,
                perHandKg: set.perHandKg,
                assistanceKg: set.assistanceKg,
                suggestedWeightKg: set.suggestedWeightKg,
                suggestedPerHandKg: set.suggestedPerHandKg,
                suggestedReps: set.suggestedReps,
                reps: set.reps,
                rir: set.rir,
                rpe: set.rpe,
                pain: set.pain,
                feedback: normalizeSetFeedback(set.feedback)
              }))
          }))
        }
      : undefined
  };
}

export function buildRulesCoachChatResponse(request: CoachChatRequest, message?: string): CoachChatResponse {
  const question = request.question.toLowerCase();
  const activeEntry = request.activeExerciseId ? request.activeWorkout?.exercises.find((entry) => entry.exerciseId === request.activeExerciseId) : undefined;
  const loggedSets = activeEntry?.sets.filter((set) => Boolean(set.completedAt)).length ?? 0;
  const plannedSets = activeEntry?.plannedSets ?? request.activeWorkout?.exercises[0]?.plannedSets ?? 2;
  const tired = /tired|fatigue|flat|low energy|rough|sluggish/.test(question) || request.context.readiness.energy !== undefined && request.context.readiness.energy <= 2;
  const enoughSets = /sets?|enough|keep going|continue|more/.test(question);
  const overheadPress = /overhead press|press|elbow|elbows/.test(question);

  if (overheadPress && /elbow|elbows|form|technique/.test(question)) {
    return {
      whatToDoNow: "For overhead pressing, keep elbows slightly in front of the bar at the bottom, wrists stacked over elbows, and press up/back so the bar finishes over mid-foot.",
      why: ["That keeps the shoulder in a stronger position and lets your upper back, triceps, and core share the load.", "A tucked-too-far elbow position can turn the press into a grindy front-delt movement."],
      howHard: "Use a load you can press without leaning back hard; stop with 1-3 reps in reserve.",
      whatToAvoid: ["Sharp shoulder pain", "Excessive low-back lean", "Pressing from behind the head unless specifically planned"],
      howToLog: "Log normal sets with load, reps, and RIR. Add a note if elbow or shoulder position felt off.",
      cautions: ["This is coaching guidance, not medical diagnosis. Pain changes the plan."],
      followUpQuestion: null,
      shouldApplyAutomatically: false,
      source: "rules"
    };
  }

  if (enoughSets && tired) {
    return {
      whatToDoNow: loggedSets >= plannedSets ? "Stop this exercise here, or do one very easy backoff only if movement still feels crisp." : "Finish the planned sets, but keep the next one easier and avoid adding bonus volume today.",
      why: ["Feeling tired shifts the win toward clean work and recovery, not proving you can do more.", "The next recommendation adapts better from honest logged sets than from extra fatigue."],
      howHard: "Aim for 3 RIR and RPE 6-7. No grinders.",
      whatToAvoid: ["Failure reps", "Adding hard sets just because the number feels low", "Repeating painful reps"],
      howToLog: "Save the set exactly as it happened, including RIR. If you stop early, use the post-session note.",
      cautions: ["If pain appears or form changes, stop or swap."],
      followUpQuestion: null,
      shouldApplyAutomatically: false,
      source: "rules"
    };
  }

  return {
    whatToDoNow: message ?? "Use the prebuilt plan as the safety floor. Make the next set clean, conservative, and easy to log.",
    why: ["Local rules still protect pain, fatigue, same-day training, and recovery constraints.", "AI chat never saves edits or invents completed sets."],
    howHard: "Stay around the planned RIR/RPE unless readiness is low; then leave more reps in reserve.",
    whatToAvoid: ["Painful reps", "Aggressive progression on a low-readiness day", "Unlogged extra work that changes tomorrow's recommendation"],
    howToLog: "Log what actually happens: load, reps, RIR, pain flag, and a short note if you changed the plan.",
    cautions: ["This is training guidance, not medical advice."],
    followUpQuestion: null,
    shouldApplyAutomatically: false,
    source: "rules"
  };
}

export function validateCoachChatResponse(value: unknown): CoachChatResponse | null {
  if (!isRecord(value)) {
    return null;
  }

  if (value.shouldApplyAutomatically !== false || typeof value.whatToDoNow !== "string" || typeof value.howHard !== "string" || typeof value.howToLog !== "string") {
    return null;
  }

  if (!isStringArray(value.why, 4) || !isStringArray(value.whatToAvoid, 5) || !isStringArray(value.cautions, 5)) {
    return null;
  }

  return {
    whatToDoNow: value.whatToDoNow.slice(0, 320),
    why: (value.why as string[]).slice(0, 4),
    howHard: value.howHard.slice(0, 180),
    whatToAvoid: (value.whatToAvoid as string[]).slice(0, 5),
    howToLog: value.howToLog.slice(0, 180),
    cautions: (value.cautions as string[]).slice(0, 5),
    followUpQuestion: typeof value.followUpQuestion === "string" ? value.followUpQuestion : undefined,
    shouldApplyAutomatically: false,
    source: "ai"
  };
}

/**
 * Validate an AI next-set suggestion. With a safety band (2026-11-25) the load may go above the rule suggestion up to
 * the band's ceiling, and reserve down to its floor; without one the rule suggestion stays the ceiling (older callers).
 * `issues` collects why an answer was refused, for the admin AI-quality view.
 */
export function validateNextSetCoachResponse(value: unknown, deterministic: NextSetCoachResponse, bandFor?: (targetReps: number, targetRir: number) => NextSetSafetyBand, issues?: string[]): NextSetCoachResponse | null {
  const reject = (reason: string) => { issues?.push(reason); return null; };
  if (deterministic.stopTraining) return reject("stop");
  if (!isRecord(value)) {
    return null;
  }
  const numericFields = ["targetReps", "targetRir", "targetRpe", "restSeconds", "recommendedWeightKg", "recommendedPerHandKg", "recommendedAssistanceKg"];
  if (numericFields.some((key) => value[key] != null && (typeof value[key] !== "number" || !Number.isFinite(value[key])))) return null;

  if (value.shouldApplyAutomatically !== false || !["low", "medium", "high"].includes(String(value.confidence)) || !["warmup", "working", "backoff", "dropset", "superset", "amrap", "explosive", "prehab"].includes(String(value.setType))) {
    return null;
  }

  if (typeof value.targetReps !== "number" || value.targetReps < 1 || value.targetReps > 60 || typeof value.restSeconds !== "number" || value.restSeconds < 15 || value.restSeconds > 360 || typeof value.reason !== "string") {
    return null;
  }
  if (deterministic.targetRepRange && (value.targetReps < deterministic.targetRepRange[0] || value.targetReps > deterministic.targetRepRange[1])) return null;

  const targetRir = normalizeNullableNumber(value.targetRir as number | null | undefined) ?? deterministic.targetRir;
  const targetRpe = normalizeNullableNumber(value.targetRpe as number | null | undefined) ?? deterministic.targetRpe;
  const recommendedWeightKg = normalizeNullableNumber(value.recommendedWeightKg as number | null | undefined) ?? deterministic.recommendedWeightKg;
  const recommendedPerHandKg = normalizeNullableNumber(value.recommendedPerHandKg as number | null | undefined)
    ?? (deterministic.recommendedPerHandKg !== undefined && recommendedWeightKg !== undefined ? recommendedWeightKg / 2 : deterministic.recommendedPerHandKg);
  const recommendedAssistanceKg = normalizeNullableNumber(value.recommendedAssistanceKg as number | null | undefined) ?? deterministic.recommendedAssistanceKg;

  if ((recommendedWeightKg !== undefined && recommendedWeightKg < 0) || (recommendedPerHandKg !== undefined && recommendedPerHandKg < 0) || (recommendedAssistanceKg !== undefined && recommendedAssistanceKg < 0)) {
    return null;
  }

  if (recommendedPerHandKg !== undefined && (recommendedWeightKg === undefined || Math.abs(recommendedPerHandKg * 2 - recommendedWeightKg) > 0.1)) {
    return null;
  }

  if (targetRir !== undefined && (targetRir < 0 || targetRir > 6)) {
    return null;
  }

  if (targetRpe !== undefined && (targetRpe < 4 || targetRpe > 10)) {
    return null;
  }

  const band = bandFor?.(Math.round(value.targetReps as number), targetRir ?? deterministic.targetRir ?? 2);
  if (band?.blocked) return reject("stop");
  if (band) {
    if (targetRir !== undefined && targetRir < band.rirFloor) return reject("rir_below_floor");
    if (targetRpe !== undefined && targetRpe > Math.max(deterministic.targetRpe ?? 0, 10 - band.rirFloor)) return reject("rpe_above_limit");
  } else {
    if (targetRir !== undefined && deterministic.targetRir !== undefined && targetRir < deterministic.targetRir) return reject("rir_below_floor");
    if (targetRpe !== undefined && deterministic.targetRpe !== undefined && targetRpe > deterministic.targetRpe) return reject("rpe_above_limit");
  }
  if (["dropset", "amrap", "explosive", "superset"].includes(String(value.setType)) && value.setType !== deterministic.setType) return null;

  const loadCeiling = band ? band.maxWeightKg : deterministic.recommendedWeightKg === undefined ? undefined : deterministic.recommendedWeightKg + 0.5;
  if (recommendedWeightKg !== undefined && (loadCeiling === undefined || recommendedWeightKg > loadCeiling + 0.01)) {
    return reject("load_above_band");
  }

  if (recommendedAssistanceKg !== undefined && deterministic.recommendedAssistanceKg !== undefined && recommendedAssistanceKg < deterministic.recommendedAssistanceKg - 0.5) {
    return null;
  }
  if (recommendedAssistanceKg !== undefined && deterministic.recommendedAssistanceKg === undefined) return null;

  return {
    recommendedWeightKg,
    recommendedPerHandKg,
    recommendedAssistanceKg,
    targetReps: Math.round(value.targetReps),
    targetRepRange: deterministic.targetRepRange,
    targetRir,
    targetRpe,
    setType: value.setType as NextSetCoachResponse["setType"],
    restSeconds: Math.round(value.restSeconds),
    restReason: typeof value.restReason === "string" ? value.restReason.slice(0, 180) : deterministic.restReason,
    reason: value.reason.slice(0, 220),
    caution: normalizeNullableText(value.caution as string | null | undefined) ?? deterministic.caution,
    confidence: value.confidence as NextSetCoachResponse["confidence"],
    shouldApplyAutomatically: false,
    source: "ai"
  };
}

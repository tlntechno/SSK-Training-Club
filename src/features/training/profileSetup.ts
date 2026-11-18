/**
 * Training setup wizard (user request 2026-11-18): plain questions with tappable cards that map onto the profile
 * fields the planner and AI coach already use, plus a suggested training block with a short explanation.
 * Pure: no React, no storage.
 */
import { trainingBlockTargets } from "./trainingContext";
import type { CardioType, CoachFocus, Exercise, LimitationArea, MovementPattern, RecoveryPreference, TrainingBlockId, TrainingGoal, TrainingLocation, TrainingSplit, UserProfile } from "./types";

export type WeightDirection = UserProfile["bodyCompMode"];
export type VarietyChoice = "steady" | "mix" | "surprise";

export interface TrainingSetupAnswers {
  focus: CoachFocus[];
  weight: WeightDirection;
  daysPerWeek: number;
  sessionMin: number;
  twoSessionDays: boolean;
  split: TrainingSplit;
  location: TrainingLocation;
  running: boolean;
  runsPerWeek: number;
  crosstrainer: boolean;
  sauna: boolean;
  cold: boolean;
  kettlebellCircuits: boolean;
  limitations: LimitationArea[];
  limitationNote: string;
  variety: VarietyChoice;
  /** The block to switch to, or null to keep the current one. */
  switchToBlock: TrainingBlockId | null;
}

export const FOCUS_OPTIONS: { id: CoachFocus; title: string; detail: string }[] = [
  { id: "loseFat", title: "Lose belly fat", detail: "Lean out while keeping strength" },
  { id: "stronger", title: "Get stronger", detail: "Heavier main lifts over time" },
  { id: "muscle", title: "Build muscle", detail: "More size and shape" },
  { id: "fitness", title: "Better fitness", detail: "Cardio and work capacity" },
  { id: "moveBetter", title: "Move better", detail: "Fewer aches, better mobility" },
  { id: "consistency", title: "Just be consistent", detail: "Show up and keep it simple" }
];
export const MAX_FOCUS = 2;

export const WEIGHT_OPTIONS: { id: WeightDirection; title: string; detail: string }[] = [
  { id: "cut", title: "Losing slowly", detail: "A small, steady calorie deficit" },
  { id: "maintenance", title: "Holding steady", detail: "Same weight, better body" },
  { id: "bulk", title: "Gaining slowly", detail: "A small surplus to build" }
];

export const DAY_OPTIONS = [2, 3, 4, 5] as const;
export const SESSION_MINUTE_OPTIONS = [30, 45, 60, 75, 90] as const;

export const SPLIT_OPTIONS: { id: TrainingSplit; title: string; detail: string }[] = [
  { id: "coach decides", title: "Let the coach decide", detail: "Picks what fits your week and recovery" },
  { id: "3-day full body", title: "Full body each time", detail: "Every session hits the whole body" },
  { id: "4-day upper/lower", title: "Upper / lower", detail: "Alternate upper-body and lower-body days" },
  { id: "push/pull/legs", title: "Push / pull / legs", detail: "Pressing, pulling and leg days in turn" }
];

export const LOCATION_OPTIONS: { id: TrainingLocation; title: string; detail: string }[] = [
  { id: "fullGym", title: "A full gym", detail: "Barbells, dumbbells, cables and machines" },
  { id: "homeGym", title: "A home gym", detail: "Barbell, rack, bench and dumbbells, no machines" },
  { id: "kettlebells", title: "Kettlebells and bodyweight", detail: "At home, outside or travelling" },
  { id: "varies", title: "It varies", detail: "Plan for a gym; swap exercises when needed" }
];

export const LIMITATION_OPTIONS: { id: LimitationArea; title: string }[] = [
  { id: "shoulder", title: "Shoulder" },
  { id: "elbow", title: "Elbow" },
  { id: "wrist", title: "Wrist" },
  { id: "neck", title: "Neck" },
  { id: "lowerBack", title: "Lower back" },
  { id: "hip", title: "Hip" },
  { id: "knee", title: "Knee" },
  { id: "ankle", title: "Ankle" }
];

export const VARIETY_OPTIONS: { id: VarietyChoice; title: string; detail: string; pct: number }[] = [
  { id: "steady", title: "Same lifts", detail: "Easy to track progress week to week", pct: 10 },
  { id: "mix", title: "A mix", detail: "Main lifts stay, accessories rotate", pct: 20 },
  { id: "surprise", title: "Surprise me", detail: "New exercises more often", pct: 40 }
];

const focusGoals: Record<CoachFocus, TrainingGoal> = {
  loseFat: "fatLoss",
  stronger: "strength",
  muscle: "hypertrophy",
  fitness: "conditioning",
  moveBetter: "health",
  consistency: "health"
};

function focusFromGoals(goals: TrainingGoal[]): CoachFocus[] {
  const map: Partial<Record<TrainingGoal, CoachFocus>> = { fatLoss: "loseFat", strength: "stronger", hypertrophy: "muscle", conditioning: "fitness", health: "moveBetter" };
  return [...new Set(goals.map((goal) => map[goal]).filter((focus): focus is CoachFocus => Boolean(focus)))].slice(0, MAX_FOCUS);
}

function varietyFromPct(pct: number | undefined): VarietyChoice {
  const value = pct ?? 20;
  return value <= 10 ? "steady" : value >= 30 ? "surprise" : "mix";
}

/** Prefills the wizard from the saved profile. */
export function answersFromProfile(profile: UserProfile): TrainingSetupAnswers {
  return {
    focus: profile.focusAreas?.length ? profile.focusAreas.slice(0, MAX_FOCUS) : focusFromGoals(profile.primaryGoals),
    weight: profile.bodyCompMode,
    daysPerWeek: Math.min(5, Math.max(2, Math.round(profile.weeklyTrainingAvailability || 3))),
    sessionMin: profile.preferredSessionMin ?? 60,
    twoSessionDays: profile.twoSessionDays ?? false,
    split: profile.preferredTrainingSplit === "custom" ? "coach decides" : profile.preferredTrainingSplit,
    location: profile.trainingLocation ?? "fullGym",
    running: profile.cardioPreferences.includes("running"),
    runsPerWeek: profile.runsPerWeek ?? 2,
    crosstrainer: profile.cardioPreferences.includes("crosstrainer"),
    sauna: profile.recoveryPreferences.includes("sauna"),
    cold: profile.recoveryPreferences.includes("cold shower") || profile.recoveryPreferences.includes("contrast"),
    kettlebellCircuits: profile.kettlebellCircuits ?? false,
    limitations: profile.limitationAreas ?? [],
    limitationNote: profile.injuryNotes,
    variety: varietyFromPct(profile.exerciseVarietyPct),
    switchToBlock: null
  };
}

/** Writes the answers back onto the profile; fields the wizard does not ask about are kept. */
export function applySetupAnswers(profile: UserProfile, answers: TrainingSetupAnswers, now: Date): UserProfile {
  const goals = [...new Set(answers.focus.map((focus) => focusGoals[focus]))];
  if (!goals.includes("health")) goals.push("health");
  const otherCardio = profile.cardioPreferences.filter((type) => type !== "running" && type !== "crosstrainer");
  const cardio: CardioType[] = [...(answers.running ? ["running" as const] : []), ...(answers.crosstrainer ? ["crosstrainer" as const] : []), ...otherCardio];
  const otherRecovery = profile.recoveryPreferences.filter((item) => item !== "sauna" && item !== "cold shower" && item !== "contrast");
  const recovery: RecoveryPreference[] = [...(answers.sauna ? ["sauna" as const] : []), ...(answers.cold ? ["cold shower" as const] : []), ...otherRecovery];
  return {
    ...profile,
    focusAreas: answers.focus.slice(0, MAX_FOCUS),
    primaryGoals: goals,
    bodyCompMode: answers.weight,
    weeklyTrainingAvailability: answers.daysPerWeek,
    preferredSessionMin: answers.sessionMin,
    twoSessionDays: answers.twoSessionDays,
    preferredTrainingSplit: answers.split,
    trainingLocation: answers.location,
    cardioPreferences: cardio,
    runsPerWeek: answers.running ? answers.runsPerWeek : undefined,
    recoveryPreferences: recovery,
    kettlebellCircuits: answers.kettlebellCircuits,
    limitationAreas: answers.limitations,
    injuryNotes: answers.limitationNote.trim(),
    exerciseVarietyPct: VARIETY_OPTIONS.find((option) => option.id === answers.variety)?.pct ?? 20,
    requestedBlock: answers.switchToBlock ? { blockId: answers.switchToBlock, requestedAt: now.toISOString() } : profile.requestedBlock,
    updatedAt: now.toISOString()
  };
}

/** The block that best serves the chosen focus (the first pick leads). */
export function suggestBlockForFocus(focus: CoachFocus[], weight: WeightDirection): TrainingBlockId {
  const lead = focus[0];
  if (lead === "loseFat" || (weight === "cut" && (lead === "stronger" || lead === "consistency" || !lead))) return "cutRecomp";
  if (lead === "stronger") return "strength";
  if (lead === "muscle") return "hypertrophy";
  if (lead === "fitness") return "workCapacity";
  return weight === "cut" ? "cutRecomp" : "strength";
}

/** Plain-language differences between blocks, for the review step. */
export const BLOCK_EXPLAINERS: Record<TrainingBlockId, { name: string; feel: string; reps: string }> = {
  cutRecomp: { name: "Cut / Recomp", feel: "Keep your strength while you lean out, without chasing fatigue.", reps: "Moderate volume, 2–3 reps left in the tank" },
  strength: { name: "Strength", feel: "Heavier main lifts with fewer reps and longer rests.", reps: "Mostly 3–6 reps on the main lifts" },
  hypertrophy: { name: "Muscle building", feel: "More sets and reps, closer to failure, more accessories.", reps: "Mostly 6–15 reps, 1–3 left in the tank" },
  explosive: { name: "Explosive / Athletic", feel: "Fast, crisp power work done fresh, then strength.", reps: "Low reps, full rest, speed first" },
  workCapacity: { name: "Fitness / Work capacity", feel: "More conditioning and circuits, higher reps, heavy anchors stay.", reps: "Higher reps, shorter rests, one hard cardio day" },
  deload: { name: "Deload / Recovery", feel: "Far fewer hard sets, easy cardio and mobility so you come back fresher.", reps: "Light, easy sets" }
};

/** Roughly how many weeks a block lasts at the chosen training frequency. */
export function blockWeeks(blockId: TrainingBlockId, daysPerWeek: number) {
  return Math.max(1, Math.round(trainingBlockTargets[blockId] / Math.max(1, daysPerWeek)));
}

export const WHY_BLOCKS = [
  "Your body adapts to what you repeat, then progress slows down.",
  "Focusing on one quality for a few weeks pushes it forward; switching keeps progress coming and gives joints a break.",
  "Strength work stays in every block, so nothing you built is lost."
];

const noEquipment = /bodyweight|mat|wall|doorway|step|box|band|ball|foam roller|shoes|ab wheel/;
const gymOnly = /machine|cable|sled|ski erg|stair climber|crosstrainer|landmine|preacher|back extension|trap bar|dip bars|parallel bars|rope|straight bar/;

/** Whether the user's usual training place has the equipment for an exercise. */
export function locationAllowsExercise(location: TrainingLocation | undefined, exercise: Pick<Exercise, "equipment">) {
  if (!location || location === "fullGym" || location === "varies") return true;
  const equipment = exercise.equipment.map((item) => item.toLowerCase());
  if (location === "kettlebells") return equipment.some((item) => item.includes("kettlebell")) || equipment.every((item) => noEquipment.test(item));
  return equipment.every((item) => !gymOnly.test(item));
}

export const limitationLabels: Record<LimitationArea, string> = Object.fromEntries(LIMITATION_OPTIONS.map((option) => [option.id, option.title])) as Record<LimitationArea, string>;

/** Movement patterns that load each body area. */
const limitationPatterns: Record<LimitationArea, MovementPattern[]> = {
  shoulder: ["verticalPush", "horizontalPush", "shoulderIsolation", "verticalPull"],
  elbow: ["armIsolation", "verticalPull", "horizontalPush"],
  wrist: ["horizontalPush", "verticalPush", "carry"],
  neck: ["verticalPush", "carry"],
  lowerBack: ["hinge", "squat"],
  hip: ["hinge", "singleLeg", "squat"],
  knee: ["squat", "singleLeg"],
  ankle: ["singleLeg", "calf", "squat"]
};

/**
 * Ranking penalty for an exercise that loads an area the user goes easy on: high-risk or technical moves drop out
 * (the planner discards scores below -20), heavy main lifts drop well down, gentler options stay available.
 */
export function limitationPenalty(areas: LimitationArea[] | undefined, exercise: Pick<Exercise, "movementPattern" | "riskLevel" | "difficulty" | "mainLift">) {
  if (!areas?.length || !areas.some((area) => limitationPatterns[area].includes(exercise.movementPattern))) return 0;
  if (exercise.riskLevel === "high" || exercise.difficulty === "technical") return 100;
  if (exercise.mainLift) return 25;
  return exercise.riskLevel === "medium" ? 12 : 4;
}

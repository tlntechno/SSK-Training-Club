import { getBlock } from "./seed";
import type {
  BodyCompMode,
  CardioSession,
  Exercise,
  ExerciseEntry,
  SetEntry,
  TrainingBlockId,
  UserProfile,
  WorkoutPlan,
  WorkoutPlanDay,
  WorkoutSession
} from "./types";

const dayNames = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export function recommendTrainingBlock(profile: UserProfile, recentWorkouts: WorkoutSession[] = [], bodyCompMode: BodyCompMode = profile.bodyCompMode): TrainingBlockId {
  const hardLowerSessions = recentWorkouts.filter((session) => session.sessionType === "lower strength").length;

  if (bodyCompMode === "cut" && profile.primaryGoals.includes("strength")) {
    return "cutRecomp";
  }

  if (profile.primaryGoals.includes("conditioning") && hardLowerSessions < 2) {
    return "workCapacity";
  }

  if (profile.primaryGoals.includes("hypertrophy")) {
    return "hypertrophy";
  }

  return "strength";
}

export function buildWeeklyPlan(profile: UserProfile, blockId: TrainingBlockId, now = new Date()): WorkoutPlan {
  const strengthDays = profile.weeklyTrainingAvailability >= 4 ? 4 : 3;
  const template: Omit<WorkoutPlanDay, "id" | "dayName">[] =
    strengthDays >= 4
      ? [
          { type: "upper strength", mainGoal: "Heavy press and pull exposure", estimatedDurationMin: 75, fatigueRating: 4, cardioAddon: "20-30 min easy crosstrainer", saunaOkay: true, coldOkay: true, notes: ["Keep rest long enough on main lifts", "No arm dropsets before heavy pressing"] },
          { type: "cardio", mainGoal: "Easy run, 7-10 km conversational pace", estimatedDurationMin: 55, fatigueRating: 2, saunaOkay: false, coldOkay: true, notes: ["Keep it easy unless this is the one hard cardio day"] },
          { type: "lower strength", mainGoal: "Squat or hinge anchor plus posterior chain", estimatedDurationMin: 82, fatigueRating: 5, cardioAddon: "Optional 10-20 min very easy crosstrainer", saunaOkay: true, coldOkay: true, notes: ["Avoid intervals today", "Stop accessories once quads and posterior chain are covered"] },
          { type: "recovery", mainGoal: "Low day: steps, mobility, rotator cuff", estimatedDurationMin: 30, fatigueRating: 1, saunaOkay: true, coldOkay: true, notes: ["Good day for 5-8 min cuff and forearms", "Hydrate if sauna"] },
          { type: "upper volume", mainGoal: "Back/chest volume and shoulder health", estimatedDurationMin: 68, fatigueRating: 3, cardioAddon: "20-40 min easy/moderate crosstrainer", saunaOkay: true, coldOkay: true, notes: ["Safe isolation dropsets only at the end"] },
          { type: "cardio", mainGoal: "One harder conditioning option if recovery is good", estimatedDurationMin: 42, fatigueRating: 3, saunaOkay: false, coldOkay: true, notes: ["Do not place hard intervals before lower day", "Tempo beats all-out work while cutting"] },
          { type: "full body", mainGoal: "Strength maintenance and heatmap gaps", estimatedDurationMin: 65, fatigueRating: 3, cardioAddon: "Skip cardio if legs feel flat", saunaOkay: true, coldOkay: true, notes: ["Pick 1 heavy anchor, then fill gaps"] }
        ]
      : [
          { type: "full body", mainGoal: "Heavy anchor plus full-body minimums", estimatedDurationMin: 75, fatigueRating: 4, cardioAddon: "20-30 min easy crosstrainer", saunaOkay: true, coldOkay: true, notes: ["Main lift first", "No circuit fatigue during strength work"] },
          { type: "cardio", mainGoal: "Easy run, 7-10 km", estimatedDurationMin: 55, fatigueRating: 2, saunaOkay: false, coldOkay: true, notes: ["Keep most cardio easy"] },
          { type: "upper strength", mainGoal: "Heavy press/pull with prehab", estimatedDurationMin: 70, fatigueRating: 3, cardioAddon: "20-40 min easy crosstrainer", saunaOkay: true, coldOkay: true, notes: ["Add face pulls or external rotations"] },
          { type: "recovery", mainGoal: "Low day or active recovery", estimatedDurationMin: 25, fatigueRating: 1, saunaOkay: true, coldOkay: true, notes: ["Hydrate after sauna", "Reduce heat if sleep suffers"] },
          { type: "lower strength", mainGoal: "Squat/hinge exposure", estimatedDurationMin: 80, fatigueRating: 5, saunaOkay: true, coldOkay: true, notes: ["Avoid hard cardio before and after if possible"] },
          { type: "cardio", mainGoal: "Optional tempo or easy run", estimatedDurationMin: 45, fatigueRating: 3, saunaOkay: false, coldOkay: true, notes: ["Only hard if recovery is good and lower day is not tomorrow"] },
          { type: "recovery", mainGoal: "Walk, mobility, cuff, forearms", estimatedDurationMin: 35, fatigueRating: 1, saunaOkay: true, coldOkay: true, notes: ["Low guilt, high consistency"] }
        ];

  return {
    generatedAt: now.toISOString(),
    blockId,
    days: template.map((day, index) => {
      const date = new Date(now);
      date.setDate(date.getDate() + index);
      return {
        ...day,
        id: `${blockId}-${index}`,
        dayName: dayNames[date.getDay()]
      };
    })
  };
}

export function suggestRestSeconds(exercise: Exercise, setType: SetEntry["type"] = "working") {
  if (setType === "warmup") {
    return 60;
  }

  if (setType === "explosive") {
    return 150;
  }

  if (setType === "dropset" || setType === "superset") {
    return 60;
  }

  if (exercise.mainLift && (exercise.movementPattern === "squat" || exercise.movementPattern === "hinge" || exercise.movementPattern === "horizontalPush" || exercise.movementPattern === "verticalPush")) {
    return 210;
  }

  if (exercise.category === "arms" || exercise.category === "shoulders" || exercise.category === "calves" || exercise.category === "rotator cuff / scapular control") {
    return 75;
  }

  return Math.round((exercise.suggestedRestSeconds[0] + exercise.suggestedRestSeconds[1]) / 2);
}

export function generateWarmupSets(workingWeightKg: number) {
  if (workingWeightKg <= 0) {
    return [
      { label: "Light movement", weightKg: 0, reps: 10 },
      { label: "Easy ramp", weightKg: 0, reps: 8 }
    ];
  }

  const round = (value: number) => Math.round(value / 2.5) * 2.5;
  return [
    { label: "Empty/light", weightKg: Math.max(0, round(workingWeightKg * 0.2)), reps: 8 },
    { label: "40%", weightKg: round(workingWeightKg * 0.4), reps: 5 },
    { label: "60%", weightKg: round(workingWeightKg * 0.6), reps: 3 },
    { label: "75-85%", weightKg: round(workingWeightKg * 0.8), reps: 1 }
  ];
}

export function recommendProgression(exercise: Exercise, entry: ExerciseEntry) {
  const workingSets = entry.sets.filter((set) => set.type === "working" || set.type === "backoff");
  if (workingSets.length === 0) {
    return "Log working sets first, then progression gets specific.";
  }

  const upperTarget = entry.targetRepRange[1];
  const lowerTarget = entry.targetRepRange[0];
  const allTop = workingSets.every((set) => set.reps >= upperTarget && (set.rir ?? 1) >= 1 && (set.rpe ?? 8) < 9.5);
  const missed = workingSets.some((set) => set.reps < lowerTarget || (set.rpe ?? 8) >= 10);

  if (allTop) {
    const increment = exercise.mainLift && (exercise.movementPattern === "squat" || exercise.movementPattern === "hinge") ? "2.5-5 kg" : exercise.mainLift ? "2.5 kg" : "the smallest jump or 1-2 reps";
    return `Progress next time: add ${increment}.`;
  }

  if (missed) {
    return "Hold load or reduce slightly. Get clean reps before pushing again, especially during the cut.";
  }

  return "Repeat this load and try to add one rep while keeping 1-2 RIR.";
}

export function cardioSchedulingAdvice(plan: WorkoutPlan, cardio: CardioSession[]) {
  const hardCardio = cardio.filter((session) => session.intensity === "hard" || session.intervals);
  const lowerTomorrow = plan.days[1]?.type === "lower strength";

  if (hardCardio.length >= 1) {
    return "Hard cardio is already covered this week. Next cardio should be easy zone work or walking.";
  }

  if (lowerTomorrow) {
    return "Lower strength is next. Avoid intervals today; pick easy crosstrainer or a conversational run.";
  }

  return "Cardio can be easy today. Save one harder tempo/interval option for a day away from heavy lower work.";
}

export function getDefaultWorkoutEntries(blockId: TrainingBlockId): ExerciseEntry[] {
  const block = getBlock(blockId);
  const strengthBiased = block.emphasis.strength >= 50;
  const ids = strengthBiased
    ? ["bench-press", "chest-supported-row", "lat-pulldown", "lateral-raise", "face-pull"]
    : ["leg-press", "incline-dumbbell-press", "cable-row", "leg-extension", "triceps-pushdown"];

  return ids.map((exerciseId, index) => ({
    id: `planned-${exerciseId}`,
    exerciseId,
    plannedSets: index === 0 ? 4 : 3,
    targetRepRange: index === 0 ? [4, 6] : [8, 12],
    sets: [],
    notes: index === ids.length - 1 ? "Good place for cuff, forearms or safe isolation work." : undefined
  }));
}

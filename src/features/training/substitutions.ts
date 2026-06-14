import type { Exercise, ExerciseGoal } from "./types";

export interface SubstitutionContext {
  fatigued?: boolean;
  preferSameEquipment?: boolean;
  goal?: ExerciseGoal;
}

export interface SubstitutionSuggestion {
  exercise: Exercise;
  reason: string;
  adjustedRepRange: [number, number];
  caution?: string;
}

export function suggestSubstitutions(target: Exercise, exercises: Exercise[], context: SubstitutionContext = {}): SubstitutionSuggestion[] {
  const direct = target.substitutions
    .map((id) => exercises.find((exercise) => exercise.id === id))
    .filter((exercise): exercise is Exercise => Boolean(exercise));

  const candidates = exercises
    .filter((exercise) => exercise.id !== target.id)
    .filter((exercise) => exercise.primaryMuscles.some((muscle) => target.primaryMuscles.includes(muscle)) || exercise.movementPattern === target.movementPattern)
    .filter((exercise) => !(context.fatigued && exercise.riskLevel === "high" && !target.mainLift));

  const merged = [...direct, ...candidates.filter((candidate) => !direct.some((item) => item.id === candidate.id))];

  return merged
    .map((exercise) => {
      let score = 0;
      if (exercise.movementPattern === target.movementPattern) {
        score += 4;
      }
      score += exercise.primaryMuscles.filter((muscle) => target.primaryMuscles.includes(muscle)).length * 3;
      score += exercise.secondaryMuscles.filter((muscle) => target.primaryMuscles.includes(muscle)).length;
      if (exercise.equipment.some((equipment) => target.equipment.includes(equipment))) {
        score += context.preferSameEquipment ? 3 : 1;
      }
      if (exercise.riskLevel === "low") {
        score += context.fatigued ? 2 : 0;
      }
      if (target.mainLift && exercise.mainLift) {
        score += 2;
      }
      if (!target.mainLift && !exercise.mainLift) {
        score += 1;
      }
      if (context.goal && exercise.goals.includes(context.goal)) {
        score += 2;
      }

      return { exercise, score };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, 5)
    .map(({ exercise }) => ({
      exercise,
      adjustedRepRange: target.mainLift && !exercise.mainLift ? [6, 10] : exercise.suggestedRepRange,
      reason: getReason(target, exercise),
      caution: getCaution(target, exercise, context)
    }));
}

function getReason(target: Exercise, suggestion: Exercise) {
  if (suggestion.movementPattern === target.movementPattern) {
    return "Same movement pattern with similar primary muscle coverage.";
  }

  const shared = suggestion.primaryMuscles.filter((muscle) => target.primaryMuscles.includes(muscle));
  if (shared.length > 0) {
    return `Keeps the main target on ${shared.join(", ")}.`;
  }

  return "Closest useful replacement from the current exercise database.";
}

function getCaution(target: Exercise, suggestion: Exercise, context: SubstitutionContext) {
  if (context.fatigued && suggestion.riskLevel === "high") {
    return "Use conservative load because fatigue is already high.";
  }

  if (target.mainLift && !suggestion.mainLift) {
    return "Treat as a hypertrophy replacement; do not chase the same heavy loading.";
  }

  if (suggestion.riskLevel === "high") {
    return "Warm up properly and avoid dropsets.";
  }

  return undefined;
}

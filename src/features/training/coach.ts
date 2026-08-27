import { getBlock } from "./seed";
import { cardioSchedulingAdvice, recommendTrainingBlock } from "./planner";
import { getEnoughMessage, scoreMuscleStimulus, summarizeRecovery, summarizeWeeklyCardio } from "./scoring";
import { muscleLabels } from "./types";
import type { CardioSession, CoachRecommendation, Exercise, RecoverySession, TrainingBlockId, UserProfile, WorkoutPlan, WorkoutSession } from "./types";

export function buildCoachRecommendations(
  profile: UserProfile,
  activeBlockId: TrainingBlockId,
  plan: WorkoutPlan,
  workouts: WorkoutSession[],
  cardio: CardioSession[],
  recovery: RecoverySession[],
  exerciseList: Exercise[]
): CoachRecommendation[] {
  const scores = scoreMuscleStimulus(workouts, exerciseList, new Date(), activeBlockId);
  const cardioSummary = summarizeWeeklyCardio(cardio);
  const recoverySummary = summarizeRecovery(recovery);
  const recommendedBlock = recommendTrainingBlock(profile, workouts);
  const weakMuscles = scores.filter((score) => score.status === "undertrained").slice(0, 3);
  const hotMuscles = scores.filter((score) => score.status === "highFatigue" || score.status === "overdoing").slice(0, 2);
  const block = getBlock(activeBlockId);

  const recommendations: CoachRecommendation[] = [
    {
      id: "today",
      area: "training",
      title: "Today: strength-focused cut",
      body: `Run ${plan.days[0]?.type ?? "full body"} with ${block.emphasis.strength}% strength bias. Heavy work first, accessories second, then stop when the target is covered.`,
      priority: "high"
    },
    {
      id: "heatmap",
      area: "heatmap",
      title: "Enough signal",
      body: getEnoughMessage(scores),
      priority: hotMuscles.length > 0 ? "high" : "medium"
    },
    {
      id: "cardio",
      area: "cardio",
      title: "Cardio next move",
      body: cardioSchedulingAdvice(plan, cardio),
      priority: cardioSummary.hardMinutes > 25 ? "high" : "medium"
    },
    {
      id: "recovery",
      area: "recovery",
      title: "Sauna and cold",
      body:
        recoverySummary.warnings > 0
          ? "A dizziness/headache flag is logged. Reduce heat load, hydrate, and keep cold exposure gentle."
          : "Sauna after gym is fine if you feel good and hydrate. Short under-1-minute cold showers are treated as recovery habit, not a major adaptation blocker.",
      priority: recoverySummary.warnings > 0 ? "high" : "low"
    },
    {
      id: "block",
      area: "training",
      title: "Block recommendation",
      body:
        recommendedBlock === activeBlockId
          ? `${getBlock(activeBlockId).name} still fits: preserve strength while cutting fat and keep cardio mostly easy.`
          : `Consider switching to ${getBlock(recommendedBlock).name}; it better matches the recent week.`,
      priority: recommendedBlock === activeBlockId ? "low" : "medium"
    }
  ];

  if (weakMuscles.length > 0) {
    recommendations.push({
      id: "gaps",
      area: "heatmap",
      title: "Coverage gaps",
      body: `Smallest useful additions: ${weakMuscles.map((score) => muscleLabels[score.muscle]).join(", ")}.`,
      priority: "medium"
    });
  }

  if (hotMuscles.length > 0) {
    recommendations.push({
      id: "fatigue",
      area: "training",
      title: "Do not add junk volume",
      body: `${hotMuscles.map((score) => muscleLabels[score.muscle]).join(", ")} already look high. Keep extra sets away from those areas today.`,
      priority: "high"
    });
  }

  recommendations.push({
    id: "safety",
    area: "safety",
    title: "Safety guardrail",
    body: "Not medical advice. Stop exercise, sauna, or cold exposure if dizzy, chest pain, severe pain, or unusual symptoms appear.",
    priority: "low"
  });

  return recommendations;
}

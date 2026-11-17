import { exerciseById } from "@/features/training/seed";
import { muscleLabels, type CoachDecision, type ReadinessCheckIn, type WorkoutSession } from "@/features/training/types";
import { getEffortIntentOption } from "@/features/training/effortIntent";
import { formatReserve, type EffortLanguage } from "./effortLanguage";

const ratingLabels = ["", "Breezy", "Comfy", "Just right", "Tough", "Brutal"] as const;

/**
 * Short, true lines for the AI preparation screen: the inputs the plan request actually carries (check-in, readiness,
 * recently trained and sore muscles, the last logged sets with reps left and ratings, intensity choice, time budget).
 * Shown one by one so the user sees their own history being taken into account. No invented AI reasoning.
 */
export function buildAiThinkingLines({ checkIn, decision, workouts, effortLanguage, now }: {
  checkIn: ReadinessCheckIn;
  decision: CoachDecision;
  workouts: WorkoutSession[];
  effortLanguage: EffortLanguage;
  now: Date;
}): string[] {
  const lines: string[] = [];
  lines.push(`Reading your check-in: sleep ${checkIn.sleepQuality}/5, energy ${checkIn.energy ?? 3}/5, ${checkIn.timeAvailableMin ?? 60} min`);
  lines.push(`Readiness ${decision.readiness.value}/100 · ${decision.readiness.label.toLowerCase()}`);
  if (checkIn.effortIntent && checkIn.effortIntent !== 3) lines.push(`You asked for a ${getEffortIntentOption(checkIn.effortIntent).label.toLowerCase()} session`);

  const sore = (checkIn.muscleSoreness ?? []).map((item) => muscleLabels[item.muscle]).slice(0, 3);
  const pain = (checkIn.painAreas ?? []).map((muscle) => muscleLabels[muscle]).slice(0, 2);
  if (pain.length) lines.push(`Pain in ${pain.join(", ").toLowerCase()}: routing around it`);
  if (sore.length) lines.push(`Sore ${sore.join(", ").toLowerCase()}: keeping load off them`);
  const recent = decision.recentMuscleRecovery?.trainedMuscles72h.map((muscle) => muscleLabels[muscle]).slice(0, 3) ?? [];
  if (recent.length) lines.push(`Trained recently: ${recent.join(", ").toLowerCase()}`);

  const completed = workouts
    .filter((workout) => workout.completed)
    .sort((a, b) => new Date(b.completedAt ?? b.date).getTime() - new Date(a.completedAt ?? a.date).getTime())
    .slice(0, 3);
  let setLines = 0;
  for (const workout of completed) {
    const days = Math.max(0, Math.round((now.getTime() - new Date(workout.completedAt ?? workout.date).getTime()) / 86400000));
    const when = days === 0 ? "today" : days === 1 ? "yesterday" : `${days} days ago`;
    for (const entry of workout.exercises) {
      if (setLines >= 4) break;
      const exercise = exerciseById.get(entry.exerciseId);
      if (!exercise || exercise.category === "cardio") continue;
      const best = entry.sets
        .filter((set) => set.completedAt && set.type !== "warmup" && set.reps > 0)
        .sort((a, b) => (b.weightKg ?? 0) - (a.weightKg ?? 0) || b.reps - a.reps)[0];
      if (!best) continue;
      const load = typeof best.weightKg === "number" && best.weightKg > 0 ? `${best.weightKg} kg x ${best.reps}` : `${best.reps} reps`;
      const reserve = typeof best.rir === "number" && effortLanguage !== "ratingOnly" ? `, ${formatReserve(best.rir, effortLanguage)}` : "";
      const rating = best.feedback?.difficulty ? `, felt ${ratingLabels[best.feedback.difficulty].toLowerCase()}` : "";
      lines.push(`${exercise.name} ${when}: ${load}${reserve}${rating}`);
      setLines += 1;
    }
  }
  if (setLines === 0) lines.push("No logged sets yet: starting from your profile and cycle");
  lines.push(`Fitting it into ${checkIn.timeAvailableMin ?? 60} minutes`);
  lines.push("Checking loads against your recent best sets");
  return lines;
}

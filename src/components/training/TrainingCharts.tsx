"use client";

import { muscleLabels } from "@/features/training/types";
import type { BodyMetric, CardioSession, MuscleStimulusScore, WorkoutSession } from "@/features/training/types";
import { calculateVolumeLoad, estimateOneRepMax, summarizeWeeklyCardio } from "@/features/training/scoring";

type WeeklyCardioSummary = ReturnType<typeof summarizeWeeklyCardio>;

export function MiniBarChart({ scores }: { scores: MuscleStimulusScore[] }) {
  const sorted = [...scores].sort((a, b) => b.hardSets - a.hardSets).slice(0, 7);
  const max = Math.max(8, ...sorted.map((score) => score.hardSets));

  return (
    <div className="training-chart" aria-label="Weekly hard sets per muscle">
      {sorted.map((score) => (
        <div className="training-chart__row" key={score.muscle}>
          <span>{muscleLabels[score.muscle]}</span>
          <div className="training-chart__track">
            <i style={{ width: `${Math.min(100, (score.hardSets / max) * 100)}%` }} />
          </div>
          <strong>{score.hardSets.toFixed(1)}</strong>
        </div>
      ))}
    </div>
  );
}

export function CardioBars({ cardio, summary: providedSummary }: { cardio: CardioSession[]; summary?: WeeklyCardioSummary }) {
  const summary = providedSummary ?? summarizeWeeklyCardio(cardio);
  const total = Math.max(1, summary.totalMinutes);

  return (
    <div className="training-cardio-bars" aria-label="Weekly cardio intensity split">
      <div>
        <span style={{ width: `${(summary.easyMinutes / total) * 100}%` }} data-zone="easy" />
        <span style={{ width: `${(summary.moderateMinutes / total) * 100}%` }} data-zone="moderate" />
        <span style={{ width: `${(summary.hardMinutes / total) * 100}%` }} data-zone="hard" />
      </div>
      <p>
        {summary.easyMinutes} easy min · {summary.hardMinutes} hard min · {summary.runs} runs · {summary.crosstrainer} cross
      </p>
    </div>
  );
}

export function TrendCards({ workouts, metrics }: { workouts: WorkoutSession[]; metrics: BodyMetric[] }) {
  const completedWorkouts = workouts.filter((workout) => workout.completed).sort((a, b) => b.date.localeCompare(a.date));
  const hasDemoHistory =
    completedWorkouts.length > 0 &&
    completedWorkouts.every((workout) => workout.id.startsWith("demo-")) &&
    metrics.length > 0 &&
    metrics.every((metric) => metric.id.startsWith("metric-"));
  const bestBench = completedWorkouts
    .flatMap((session) => session.exercises)
    .filter((entry) => entry.exerciseId === "bench-press")
    .flatMap((entry) => entry.sets)
    .filter((set) => set.weightKg && set.reps > 0 && set.type !== "warmup")
    .map((set) => estimateOneRepMax(set.weightKg ?? 0, set.reps))
    .sort((a, b) => b - a)[0];
  const latestMetric = metrics.at(-1);
  const firstMetric = metrics[0];
  const latestVolume = completedWorkouts[0] ? calculateVolumeLoad(completedWorkouts[0]) : 0;
  const weightChange = latestMetric?.weightKg && firstMetric?.weightKg ? Math.round((latestMetric.weightKg - firstMetric.weightKg) * 10) / 10 : 0;
  const waistChange = latestMetric?.waistCm && firstMetric?.waistCm ? Math.round((latestMetric.waistCm - firstMetric.waistCm) * 10) / 10 : 0;
  const sampleCopy = hasDemoHistory ? "Sample data, not your actual number" : null;
  const benchValue = bestBench ? `${bestBench} kg` : "Log sets";
  const volumeValue = latestVolume ? `${Math.round(latestVolume).toLocaleString()} kg` : "No session";
  const weightValue = `${weightChange <= 0 ? "" : "+"}${weightChange} kg`;
  const waistValue = `${waistChange <= 0 ? "" : "+"}${waistChange} cm`;
  const markerSummary = hasDemoHistory
    ? "Sample markers hidden until opened"
    : `${bestBench ? "Bench estimate ready" : "Bench estimate needs logs"} · ${latestVolume ? "last volume ready" : "finish workout for volume"}`;

  return (
    <details className="training-panel training-progress-snapshot" aria-label="Progress snapshot">
      <summary className="training-progress-snapshot__heading">
        <div>
          <span className="training-label">Progress snapshot</span>
          <h2>Strength markers</h2>
          <small>{markerSummary}</small>
        </div>
      </summary>
      <div className="training-progress-snapshot__body">
        <div className="training-progress-snapshot__grid">
          <article data-source={hasDemoHistory ? "demo" : "user"}>
            <span>Bench e1RM</span>
            <strong>{benchValue}</strong>
            <small>{sampleCopy ?? (bestBench ? "Best estimate from completed bench sets" : "Log a bench set to estimate")}</small>
          </article>
          <article data-source={hasDemoHistory ? "demo" : "user"}>
            <span>Last volume</span>
            <strong>{volumeValue}</strong>
            <small>{sampleCopy ?? (latestVolume ? "Most recent completed workout" : "Finish a workout to track")}</small>
          </article>
        </div>
        <details className="training-progress-snapshot__more">
          <summary>
            <div>
              <span>Body metrics</span>
              <small>{weightValue} · waist {waistValue}</small>
            </div>
          </summary>
          <div className="training-progress-snapshot__grid training-progress-snapshot__grid--body">
            <article data-source={hasDemoHistory ? "demo" : "user"}>
              <span>Weight trend</span>
              <strong>{weightValue}</strong>
              <small>{sampleCopy ?? (metrics.length >= 2 ? "First to latest body metric" : "Add body metrics to track")}</small>
            </article>
            <article data-source={hasDemoHistory ? "demo" : "user"}>
              <span>Waist trend</span>
              <strong>{waistValue}</strong>
              <small>{sampleCopy ?? (metrics.length >= 2 ? "First to latest waist entry" : "Add waist entries to track")}</small>
            </article>
          </div>
        </details>
      </div>
    </details>
  );
}

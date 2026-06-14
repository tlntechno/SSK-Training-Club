"use client";

import { muscleLabels } from "@/features/training/types";
import type { BodyMetric, CardioSession, MuscleStimulusScore, WorkoutSession } from "@/features/training/types";
import { calculateVolumeLoad, estimateOneRepMax, summarizeWeeklyCardio } from "@/features/training/scoring";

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

export function CardioBars({ cardio }: { cardio: CardioSession[] }) {
  const summary = summarizeWeeklyCardio(cardio);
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
  const latestBench = workouts
    .flatMap((session) => session.exercises)
    .find((entry) => entry.exerciseId === "bench-press")
    ?.sets.filter((set) => set.weightKg)
    .map((set) => estimateOneRepMax(set.weightKg ?? 0, set.reps))
    .sort((a, b) => b - a)[0];
  const latestMetric = metrics.at(-1);
  const firstMetric = metrics[0];
  const latestVolume = workouts[0] ? calculateVolumeLoad(workouts[0]) : 0;
  const weightChange = latestMetric?.weightKg && firstMetric?.weightKg ? Math.round((latestMetric.weightKg - firstMetric.weightKg) * 10) / 10 : 0;
  const waistChange = latestMetric?.waistCm && firstMetric?.waistCm ? Math.round((latestMetric.waistCm - firstMetric.waistCm) * 10) / 10 : 0;

  return (
    <div className="training-trends">
      <article>
        <span>Bench e1RM</span>
        <strong>{latestBench ? `${latestBench} kg` : "Log sets"}</strong>
      </article>
      <article>
        <span>Last volume</span>
        <strong>{latestVolume ? `${Math.round(latestVolume).toLocaleString()} kg` : "No session"}</strong>
      </article>
      <article>
        <span>Weight trend</span>
        <strong>{weightChange <= 0 ? "" : "+"}{weightChange} kg</strong>
      </article>
      <article>
        <span>Waist trend</span>
        <strong>{waistChange <= 0 ? "" : "+"}{waistChange} cm</strong>
      </article>
    </div>
  );
}

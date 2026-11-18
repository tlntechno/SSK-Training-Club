"use client";

import { muscleLabels } from "@/features/training/types";
import type { CardioSession, MuscleStimulusScore } from "@/features/training/types";
import { summarizeWeeklyCardio } from "@/features/training/scoring";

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

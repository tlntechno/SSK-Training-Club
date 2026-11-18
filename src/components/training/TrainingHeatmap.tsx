"use client";

import { useId, useMemo, useState } from "react";
import Body, { type ExtendedBodyPart, type Slug } from "react-muscle-highlighter";
import { muscleLabels } from "@/features/training/types";
import type { MuscleGroup, MuscleStimulusScore } from "@/features/training/types";

// Ember palette (2026-11-18): warm grey, dim sage, sage = going well, honey = high fatigue, brick = too much.
// SVG fill attributes cannot read CSS variables, so the values mirror palette.css.
const statusColor: Record<MuscleStimulusScore["status"], string> = {
  undertrained: "#4a433c",
  minimum: "#75835f",
  productive: "#a9c79a",
  highFatigue: "#e9bf4f",
  overdoing: "#f0705f"
};
const statusScale = [statusColor.undertrained, statusColor.minimum, statusColor.productive, statusColor.highFatigue, statusColor.overdoing];

const statusIntensity: Record<MuscleStimulusScore["status"], number> = {
  undertrained: 1,
  minimum: 2,
  productive: 3,
  highFatigue: 4,
  overdoing: 5
};

const muscleBodyParts: Record<MuscleGroup, Slug[]> = {
  chest: ["chest"],
  frontDelts: ["deltoids"],
  sideDelts: ["deltoids"],
  rearDelts: ["deltoids"],
  upperBackTraps: ["upper-back", "trapezius"],
  lats: ["upper-back"],
  biceps: ["biceps"],
  triceps: ["triceps"],
  forearmsGrip: ["forearm", "hands"],
  abs: ["abs"],
  obliques: ["obliques"],
  lowerBack: ["lower-back"],
  glutes: ["gluteal"],
  quads: ["quadriceps"],
  hamstrings: ["hamstring"],
  calves: ["calves"],
  rotatorCuffScapula: ["deltoids", "upper-back"]
};

const bodyPartPrimaryMuscles: Partial<Record<Slug, MuscleGroup[]>> = {
  abs: ["abs"],
  biceps: ["biceps"],
  calves: ["calves"],
  chest: ["chest"],
  deltoids: ["frontDelts", "sideDelts", "rearDelts", "rotatorCuffScapula"],
  forearm: ["forearmsGrip"],
  gluteal: ["glutes"],
  hamstring: ["hamstrings"],
  hands: ["forearmsGrip"],
  "lower-back": ["lowerBack"],
  obliques: ["obliques"],
  quadriceps: ["quads"],
  trapezius: ["upperBackTraps"],
  triceps: ["triceps"],
  "upper-back": ["upperBackTraps", "lats", "rotatorCuffScapula"]
};

interface TrainingHeatmapProps {
  scores: MuscleStimulusScore[];
  compact?: boolean;
}

export function TrainingHeatmap({ scores, compact = false }: TrainingHeatmapProps) {
  const [selected, setSelected] = useState<MuscleGroup>("chest");
  const scoreByMuscle = useMemo(() => new Map(scores.map((score) => [score.muscle, score])), [scores]);
  const selectedScore = scoreByMuscle.get(selected);

  const bodyData = useMemo(() => buildBodyData(scores), [scores]);
  // The body library gives each muscle path its slug as id; a scoped rule makes the selected group pulse.
  const scope = useId().replace(/[^a-zA-Z0-9]/g, "");
  const selectedPaths = muscleBodyParts[selected].map((slug) => `[data-heatmap-scope="${scope}"] path[id="${slug}"]`).join(", ");
  const selectedRule = `${selectedPaths} { animation: training-heatmap-pulse 1.8s ease-in-out infinite; } @media (prefers-reduced-motion: reduce) { ${selectedPaths} { animation: none; stroke: #fff; stroke-width: 7; } }`;

  return (
    <div className={`training-heatmap ${compact ? "training-heatmap--compact" : ""}`}>
      <style>{selectedRule}</style>
      <div className="training-heatmap__figures" aria-label="Weekly muscle stimulus heatmap" data-heatmap-scope={scope}>
        <div className="training-heatmap__figure" aria-label="Front muscle coverage">
          <Body
            data={bodyData}
            side="front"
            gender="male"
            scale={compact ? 1.05 : 1.2}
            colors={statusScale}
            defaultFill="rgba(255, 255, 255, 0.07)"
            defaultStroke="rgba(255, 255, 255, 0.16)"
            defaultStrokeWidth={0.7}
            border="none"
            onBodyPartPress={(part) => selectBodyPart(part.slug, scoreByMuscle, setSelected)}
          />
        </div>

        <div className="training-heatmap__figure" aria-label="Back muscle coverage">
          <Body
            data={bodyData}
            side="back"
            gender="male"
            scale={compact ? 1.05 : 1.2}
            colors={statusScale}
            defaultFill="rgba(255, 255, 255, 0.07)"
            defaultStroke="rgba(255, 255, 255, 0.16)"
            defaultStrokeWidth={0.7}
            border="none"
            onBodyPartPress={(part) => selectBodyPart(part.slug, scoreByMuscle, setSelected)}
          />
        </div>
      </div>

      {compact ? (
        <MuscleSelector scores={scores} onSelect={setSelected} />
      ) : (
        <details className="training-heatmap__control-disclosure">
          <summary>
            <span>Muscle selector</span>
            <small>{scores.length} tracked areas</small>
          </summary>
          <MuscleSelector scores={scores} onSelect={setSelected} />
        </details>
      )}

      {!compact && selectedScore ? (
        <div className="training-heatmap__readout">
          <span>{muscleLabels[selectedScore.muscle]} · {blockLabel(selectedScore.blockId)} target</span>
          <strong>{(selectedScore.qualitySets ?? selectedScore.hardSets).toFixed(1)}/{selectedScore.targetMin ?? 3}-{selectedScore.targetMax ?? 12} quality sets</strong>
          <p>{statusText(selectedScore.status)}</p>
        </div>
      ) : null}
    </div>
  );
}

function blockLabel(blockId: MuscleStimulusScore["blockId"]) {
  if (blockId === "cutRecomp") return "Strength Cut/Recomp";
  if (blockId === "strength") return "Strength";
  if (blockId === "hypertrophy") return "Hypertrophy Support";
  if (blockId === "explosive") return "Explosive";
  if (blockId === "workCapacity") return "Work Capacity";
  if (blockId === "deload") return "Deload";
  return "Current block";
}

function MuscleSelector({ scores, onSelect }: { scores: MuscleStimulusScore[]; onSelect: (muscle: MuscleGroup) => void }) {
  return (
    <div className="training-heatmap__data-controls" aria-label="Detailed muscle heatmap controls">
      {scores.map((score) => (
        <button
          key={score.muscle}
          type="button"
          data-testid={`heatmap-region-${score.muscle}`}
          data-muscle={score.muscle}
          data-status={score.status}
          onClick={() => onSelect(score.muscle)}
        >
          {muscleLabels[score.muscle]}
        </button>
      ))}
    </div>
  );
}

function buildBodyData(scores: MuscleStimulusScore[]): readonly ExtendedBodyPart[] {
  const bodyParts = new Map<Slug, { status: MuscleStimulusScore["status"]; hardSets: number }>();

  for (const score of scores) {
    for (const slug of muscleBodyParts[score.muscle]) {
      const current = bodyParts.get(slug);
      if (!current || statusIntensity[score.status] > statusIntensity[current.status] || (score.status === current.status && score.hardSets > current.hardSets)) {
        bodyParts.set(slug, { status: score.status, hardSets: score.hardSets });
      }
    }
  }

  return Array.from(bodyParts.entries()).map(([slug, score]) => ({
    slug,
    intensity: statusIntensity[score.status],
    color: statusColor[score.status],
    styles: {
      fill: statusColor[score.status],
      stroke: score.status === "highFatigue" || score.status === "overdoing" ? "rgba(255, 255, 255, 0.8)" : "rgba(17, 15, 13, 0.75)",
      strokeWidth: score.status === "highFatigue" || score.status === "overdoing" ? 1.1 : 0.65
    }
  }));
}

function selectBodyPart(slug: Slug | undefined, scoreByMuscle: Map<MuscleGroup, MuscleStimulusScore>, setSelected: (muscle: MuscleGroup) => void) {
  if (!slug) {
    return;
  }

  const candidates = bodyPartPrimaryMuscles[slug] ?? [];
  const best = candidates
    .map((muscle) => scoreByMuscle.get(muscle))
    .filter((score): score is MuscleStimulusScore => Boolean(score))
    .sort((a, b) => statusIntensity[b.status] - statusIntensity[a.status] || b.hardSets - a.hardSets)[0];

  if (best) {
    setSelected(best.muscle);
  }
}

function statusText(status: MuscleStimulusScore["status"]) {
  switch (status) {
    case "productive":
      return "Productive zone: enough signal without chasing junk volume.";
    case "minimum":
      return "Minimum covered. Add only if this is a priority.";
    case "highFatigue":
      return "High fatigue. You probably have enough here this week.";
    case "overdoing":
      return "Overdoing warning. Pull volume back and recover.";
    default:
      return "Undertrained this week. A few quality hard sets would help.";
  }
}

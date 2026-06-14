"use client";

import { useMemo, useState } from "react";
import { muscleLabels } from "@/features/training/types";
import type { MuscleGroup, MuscleStimulusScore } from "@/features/training/types";

const statusClass: Record<MuscleStimulusScore["status"], string> = {
  undertrained: "training-heatmap__region--under",
  minimum: "training-heatmap__region--minimum",
  productive: "training-heatmap__region--productive",
  highFatigue: "training-heatmap__region--high",
  overdoing: "training-heatmap__region--over"
};

interface TrainingHeatmapProps {
  scores: MuscleStimulusScore[];
  compact?: boolean;
}

export function TrainingHeatmap({ scores, compact = false }: TrainingHeatmapProps) {
  const [selected, setSelected] = useState<MuscleGroup>("chest");
  const scoreByMuscle = useMemo(() => new Map(scores.map((score) => [score.muscle, score])), [scores]);
  const selectedScore = scoreByMuscle.get(selected);

  const regionProps = (muscle: MuscleGroup) => {
    const score = scoreByMuscle.get(muscle);

    return {
    tabIndex: 0,
    role: "button",
    "aria-label": `${muscleLabels[muscle]} heatmap region: ${score?.status ?? "undertrained"}`,
    "data-testid": `heatmap-region-${muscle}`,
    "data-muscle": muscle,
    "data-status": score?.status ?? "undertrained",
    className: `training-heatmap__region ${statusClass[score?.status ?? "undertrained"]}`,
    onClick: () => setSelected(muscle),
    onKeyDown: (event: React.KeyboardEvent<SVGElement>) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        setSelected(muscle);
      }
    }
  };
  };

  return (
    <div className={`training-heatmap ${compact ? "training-heatmap--compact" : ""}`}>
      <div className="training-heatmap__figures" aria-label="Weekly muscle stimulus heatmap">
        <svg viewBox="0 0 180 320" aria-label="Front muscle coverage">
          <title>Front muscle coverage</title>
          <ellipse cx="90" cy="28" rx="22" ry="24" className="training-heatmap__base" />
          <rect x="68" y="54" width="44" height="22" rx="11" className="training-heatmap__base" />
          <path d="M55 78h70l14 86H41Z" className="training-heatmap__base" />
          <rect x="38" y="82" width="22" height="98" rx="11" className="training-heatmap__base" />
          <rect x="120" y="82" width="22" height="98" rx="11" className="training-heatmap__base" />
          <rect x="55" y="166" width="28" height="116" rx="14" className="training-heatmap__base" />
          <rect x="97" y="166" width="28" height="116" rx="14" className="training-heatmap__base" />
          <rect x="62" y="270" width="18" height="38" rx="9" className="training-heatmap__base" />
          <rect x="100" y="270" width="18" height="38" rx="9" className="training-heatmap__base" />

          <path d="M61 82h58l-10 40H71Z" {...regionProps("chest")} />
          <path d="M57 78h25l-9 31H45Z" {...regionProps("frontDelts")} />
          <path d="M98 78h25l12 31h-28Z" {...regionProps("frontDelts")} />
          <rect x="37" y="105" width="18" height="38" rx="9" {...regionProps("biceps")} />
          <rect x="125" y="105" width="18" height="38" rx="9" {...regionProps("biceps")} />
          <rect x="35" y="144" width="20" height="38" rx="10" {...regionProps("forearmsGrip")} />
          <rect x="125" y="144" width="20" height="38" rx="10" {...regionProps("forearmsGrip")} />
          <path d="M73 123h34l8 41H65Z" {...regionProps("abs")} />
          <path d="M59 124h14l-8 40H49Z" {...regionProps("obliques")} />
          <path d="M107 124h14l10 40h-16Z" {...regionProps("obliques")} />
          <rect x="55" y="170" width="29" height="78" rx="13" {...regionProps("quads")} />
          <rect x="96" y="170" width="29" height="78" rx="13" {...regionProps("quads")} />
          <rect x="62" y="250" width="19" height="56" rx="9" {...regionProps("calves")} />
          <rect x="99" y="250" width="19" height="56" rx="9" {...regionProps("calves")} />
          <circle cx="55" cy="74" r="10" {...regionProps("rotatorCuffScapula")} />
          <circle cx="125" cy="74" r="10" {...regionProps("rotatorCuffScapula")} />
        </svg>

        <svg viewBox="0 0 180 320" aria-label="Back muscle coverage">
          <title>Back muscle coverage</title>
          <ellipse cx="90" cy="28" rx="22" ry="24" className="training-heatmap__base" />
          <rect x="68" y="54" width="44" height="22" rx="11" className="training-heatmap__base" />
          <path d="M55 78h70l14 86H41Z" className="training-heatmap__base" />
          <rect x="38" y="82" width="22" height="98" rx="11" className="training-heatmap__base" />
          <rect x="120" y="82" width="22" height="98" rx="11" className="training-heatmap__base" />
          <rect x="55" y="166" width="28" height="116" rx="14" className="training-heatmap__base" />
          <rect x="97" y="166" width="28" height="116" rx="14" className="training-heatmap__base" />
          <rect x="62" y="270" width="18" height="38" rx="9" className="training-heatmap__base" />
          <rect x="100" y="270" width="18" height="38" rx="9" className="training-heatmap__base" />

          <path d="M66 77h48l-9 35H75Z" {...regionProps("upperBackTraps")} />
          <path d="M55 99h35l-14 64H42Z" {...regionProps("lats")} />
          <path d="M90 99h35l13 64h-34Z" {...regionProps("lats")} />
          <path d="M73 116h34l8 48H65Z" {...regionProps("lowerBack")} />
          <rect x="38" y="101" width="18" height="44" rx="9" {...regionProps("triceps")} />
          <rect x="124" y="101" width="18" height="44" rx="9" {...regionProps("triceps")} />
          <rect x="36" y="145" width="20" height="37" rx="10" {...regionProps("forearmsGrip")} />
          <rect x="124" y="145" width="20" height="37" rx="10" {...regionProps("forearmsGrip")} />
          <ellipse cx="70" cy="176" rx="16" ry="18" {...regionProps("glutes")} />
          <ellipse cx="110" cy="176" rx="16" ry="18" {...regionProps("glutes")} />
          <rect x="56" y="197" width="27" height="55" rx="13" {...regionProps("hamstrings")} />
          <rect x="97" y="197" width="27" height="55" rx="13" {...regionProps("hamstrings")} />
          <rect x="62" y="250" width="19" height="56" rx="9" {...regionProps("calves")} />
          <rect x="99" y="250" width="19" height="56" rx="9" {...regionProps("calves")} />
          <path d="M53 76h20l-12 30H42Z" {...regionProps("rearDelts")} />
          <path d="M107 76h20l11 30h-19Z" {...regionProps("rearDelts")} />
          <circle cx="55" cy="74" r="10" {...regionProps("rotatorCuffScapula")} />
          <circle cx="125" cy="74" r="10" {...regionProps("rotatorCuffScapula")} />
        </svg>
      </div>

      {!compact && selectedScore ? (
        <div className="training-heatmap__readout">
          <span>{muscleLabels[selectedScore.muscle]}</span>
          <strong>{selectedScore.hardSets.toFixed(1)} hard sets</strong>
          <p>{statusText(selectedScore.status)}</p>
        </div>
      ) : null}
    </div>
  );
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

"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { ArrowRight, CheckCircle2, SlidersHorizontal, Sparkles } from "lucide-react";
import type {
  PortfolioScopeBudgetId,
  PortfolioScopeFrictionId,
  PortfolioScopeOption,
  PortfolioScopeRecommendation,
  PortfolioScopeTimelineId
} from "@/content/portfolio";

type ScopeChooserProps = {
  budgets: Array<PortfolioScopeOption<PortfolioScopeBudgetId>>;
  timelines: Array<PortfolioScopeOption<PortfolioScopeTimelineId>>;
  frictions: Array<PortfolioScopeOption<PortfolioScopeFrictionId>>;
  recommendations: PortfolioScopeRecommendation[];
};

const frictionTargets = {
  trust: "website",
  "manual-work": "internal-tool",
  "platform-ux": "mendix",
  handoffs: "automation"
} satisfies Record<PortfolioScopeFrictionId, PortfolioScopeRecommendation["id"]>;

function scoreRecommendation(
  recommendation: PortfolioScopeRecommendation,
  budgetId: PortfolioScopeBudgetId,
  timelineId: PortfolioScopeTimelineId,
  frictionId: PortfolioScopeFrictionId
) {
  let score = recommendation.id === frictionTargets[frictionId] ? 8 : 0;

  if (budgetId === "lean" && (recommendation.id === "website" || recommendation.id === "mendix")) {
    score += 1;
  }

  if (budgetId === "room" && (recommendation.id === "internal-tool" || recommendation.id === "automation")) {
    score += 1;
  }

  if (timelineId === "now" && (recommendation.id === "website" || recommendation.id === "automation")) {
    score += 1;
  }

  if (timelineId === "quarter" && (recommendation.id === "internal-tool" || recommendation.id === "mendix")) {
    score += 1;
  }

  return score;
}

export function ScopeChooser({ budgets, timelines, frictions, recommendations }: ScopeChooserProps) {
  const [budgetId, setBudgetId] = useState<PortfolioScopeBudgetId>(budgets[1]?.id ?? budgets[0]?.id ?? "focused");
  const [timelineId, setTimelineId] = useState<PortfolioScopeTimelineId>(
    timelines[1]?.id ?? timelines[0]?.id ?? "month"
  );
  const [frictionId, setFrictionId] = useState<PortfolioScopeFrictionId>(
    frictions[0]?.id ?? "trust"
  );

  const selectedBudget = budgets.find((budget) => budget.id === budgetId) ?? budgets[0];
  const selectedTimeline = timelines.find((timeline) => timeline.id === timelineId) ?? timelines[0];
  const selectedFriction = frictions.find((friction) => friction.id === frictionId) ?? frictions[0];

  const recommendation = useMemo(() => {
    return recommendations.reduce<PortfolioScopeRecommendation | undefined>((best, item) => {
      if (!best) {
        return item;
      }

      const currentScore = scoreRecommendation(item, budgetId, timelineId, frictionId);
      const bestScore = scoreRecommendation(best, budgetId, timelineId, frictionId);

      return currentScore > bestScore ? item : best;
    }, undefined);
  }, [budgetId, frictionId, recommendations, timelineId]);

  if (!selectedBudget || !selectedTimeline || !selectedFriction || !recommendation) {
    return null;
  }

  return (
    <div className="scope-chooser" aria-label="Scope chooser">
      <div className="scope-chooser__controls">
        <ChoiceGroup
          label="Budget appetite"
          options={budgets}
          selectedId={budgetId}
          onSelect={setBudgetId}
        />
        <ChoiceGroup
          label="Pace"
          options={timelines}
          selectedId={timelineId}
          onSelect={setTimelineId}
        />
        <ChoiceGroup
          label="Main friction"
          options={frictions}
          selectedId={frictionId}
          onSelect={setFrictionId}
        />
      </div>

      <article className="scope-chooser__result">
        <header>
          <div>
            <span>Recommended start</span>
            <h3>{recommendation.title}</h3>
          </div>
          <SlidersHorizontal size={42} strokeWidth={1.45} />
        </header>

        <p>{recommendation.text}</p>

        <div className="scope-chooser__summary">
          <div>
            <span>Selected shape</span>
            <strong>{recommendation.label}</strong>
          </div>
          <div>
            <span>Likely start</span>
            <strong>{recommendation.likelyStart}</strong>
          </div>
          <div>
            <span>First decision</span>
            <strong>{recommendation.firstDecision}</strong>
          </div>
        </div>

        <div className="scope-chooser__proof">
          <Sparkles size={18} strokeWidth={1.7} />
          <span>{recommendation.proof}</span>
        </div>

        <div className="scope-chooser__deliverables">
          {recommendation.deliverables.map((item) => (
            <small key={item}>
              <CheckCircle2 size={14} strokeWidth={1.9} />
              {item}
            </small>
          ))}
        </div>

        <div className="scope-chooser__actions">
          <Link className="portfolio-button portfolio-button--accent" href="/#contact">
            Shape this scope <ArrowRight size={18} />
          </Link>
          <Link className="portfolio-button portfolio-button--ghost" href="/#launch-plan">
            See sprint path <ArrowRight size={18} />
          </Link>
        </div>
      </article>
    </div>
  );
}

function ChoiceGroup<T extends string>({
  label,
  options,
  selectedId,
  onSelect
}: {
  label: string;
  options: Array<PortfolioScopeOption<T>>;
  selectedId: T;
  onSelect: (id: T) => void;
}) {
  return (
    <fieldset className="scope-chooser__group">
      <legend>{label}</legend>
      <div>
        {options.map((option) => (
          <button
            aria-pressed={option.id === selectedId}
            data-selected={option.id === selectedId}
            key={option.id}
            onClick={() => onSelect(option.id)}
            type="button"
          >
            <span>{option.label}</span>
            <strong>{option.value}</strong>
            <small>{option.note}</small>
          </button>
        ))}
      </div>
    </fieldset>
  );
}

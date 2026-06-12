"use client";

import Link from "next/link";
import type { CSSProperties } from "react";
import { useMemo, useState } from "react";
import { ArrowRight, CheckCircle2, ClipboardList, Gauge, Layers3 } from "lucide-react";
import type { PortfolioReadinessItem, PortfolioReadinessOutcome } from "@/content/portfolio";

type ReadinessAuditProps = {
  items: PortfolioReadinessItem[];
  outcomes: PortfolioReadinessOutcome[];
};

type AxisId = PortfolioReadinessItem["axis"];

const axisLabels: Record<AxisId, string> = {
  website: "Trust surface",
  tooling: "Workflow clarity",
  platform: "System readiness"
};

export function ReadinessAudit({ items, outcomes }: ReadinessAuditProps) {
  const [selectedIds, setSelectedIds] = useState<string[]>(() => items.slice(0, 2).map((item) => item.id));

  const selectedItems = useMemo(
    () => items.filter((item) => selectedIds.includes(item.id)),
    [items, selectedIds]
  );

  const outcome = useMemo(() => {
    const score = selectedIds.length;

    return outcomes.find((item) => score >= item.range[0] && score <= item.range[1]) ?? outcomes[0];
  }, [outcomes, selectedIds.length]);

  const axisSummary = useMemo(
    () =>
      (Object.keys(axisLabels) as AxisId[]).map((axis) => {
        const total = items.filter((item) => item.axis === axis).length;
        const selected = selectedItems.filter((item) => item.axis === axis).length;

        return {
          id: axis,
          label: axisLabels[axis],
          total,
          selected,
          percentage: total > 0 ? Math.round((selected / total) * 100) : 0
        };
      }),
    [items, selectedItems]
  );

  const scorePercentage = items.length > 0 ? Math.round((selectedIds.length / items.length) * 100) : 0;

  function toggleItem(id: string) {
    setSelectedIds((currentIds) =>
      currentIds.includes(id) ? currentIds.filter((itemId) => itemId !== id) : [...currentIds, id]
    );
  }

  if (!outcome) {
    return null;
  }

  return (
    <div className="readiness-audit" aria-label="Project readiness audit">
      <div className="readiness-audit__checklist">
        <div className="readiness-audit__intro">
          <ClipboardList size={30} strokeWidth={1.65} />
          <div>
            <p>Quick readiness check</p>
            <h3>Tick what is already true.</h3>
          </div>
        </div>

        <div className="readiness-audit__items">
          {items.map((item) => {
            const isSelected = selectedIds.includes(item.id);

            return (
              <button
                aria-pressed={isSelected}
                data-selected={isSelected}
                key={item.id}
                onClick={() => toggleItem(item.id)}
                type="button"
              >
                <span>
                  {isSelected ? <CheckCircle2 size={17} strokeWidth={1.8} /> : <Layers3 size={17} strokeWidth={1.7} />}
                  {item.label}
                </span>
                <strong>{item.title}</strong>
                <small>{item.text}</small>
              </button>
            );
          })}
        </div>
      </div>

      <aside className="readiness-audit__result">
        <header>
          <span>{outcome.label}</span>
          <Gauge size={30} strokeWidth={1.65} />
          <h3>{outcome.title}</h3>
          <p>{outcome.text}</p>
        </header>

        <div
          aria-label={`Readiness score ${scorePercentage} percent`}
          className="readiness-audit__score"
          role="img"
          style={{ "--readiness-score": `${scorePercentage}%` } as CSSProperties}
        >
          <span>
            {selectedIds.length}/{items.length}
          </span>
          <strong>{scorePercentage}% ready</strong>
          <div>
            <i />
          </div>
        </div>

        <div className="readiness-audit__axes" aria-label="Readiness by area">
          {axisSummary.map((axis) => (
            <div key={axis.id} style={{ "--axis-score": `${axis.percentage}%` } as CSSProperties}>
              <span>{axis.label}</span>
              <strong>
                {axis.selected}/{axis.total}
              </strong>
              <i />
            </div>
          ))}
        </div>

        <div className="readiness-audit__next">
          <span>Recommended next move</span>
          <p>{outcome.nextStep}</p>
          <strong>{outcome.proof}</strong>
        </div>

        <div className="readiness-audit__actions">
          <Link className="portfolio-button portfolio-button--accent" href="/#contact">
            Use this in a brief <ArrowRight size={17} />
          </Link>
          <Link className="portfolio-button portfolio-button--ghost" href="/#launch-plan">
            See sprint path <ArrowRight size={17} />
          </Link>
        </div>
      </aside>
    </div>
  );
}

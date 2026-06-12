"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { ArrowRight, Blocks, Box, CheckCircle2, Globe2, PlugZap, TriangleAlert } from "lucide-react";
import type { PortfolioTransformation } from "@/content/portfolio";

type TransformationDiagnosticProps = {
  transformations: PortfolioTransformation[];
};

const transformationIcons = {
  website: Globe2,
  workflow: Blocks,
  platform: Box,
  automation: PlugZap
} satisfies Record<PortfolioTransformation["id"], typeof Globe2>;

export function TransformationDiagnostic({ transformations }: TransformationDiagnosticProps) {
  const [activeId, setActiveId] = useState(transformations[0]?.id ?? "");
  const activeTransformation = useMemo(
    () => transformations.find((transformation) => transformation.id === activeId) ?? transformations[0],
    [activeId, transformations]
  );

  if (!activeTransformation) {
    return null;
  }

  const ActiveIcon = transformationIcons[activeTransformation.id];

  return (
    <div className="transformation-diagnostic">
      <div className="transformation-diagnostic__rail" role="tablist" aria-label="Transformation diagnostics">
        {transformations.map((transformation) => {
          const Icon = transformationIcons[transformation.id];
          const isActive = transformation.id === activeTransformation.id;

          return (
            <button
              aria-controls={`transformation-panel-${transformation.id}`}
              aria-selected={isActive}
              data-active={isActive}
              id={`transformation-tab-${transformation.id}`}
              key={transformation.id}
              onClick={() => setActiveId(transformation.id)}
              role="tab"
              type="button"
            >
              <Icon size={18} strokeWidth={1.8} />
              <span>{transformation.label}</span>
            </button>
          );
        })}
      </div>

      <article
        aria-labelledby={`transformation-tab-${activeTransformation.id}`}
        className="transformation-diagnostic__panel"
        id={`transformation-panel-${activeTransformation.id}`}
        role="tabpanel"
      >
        <header className="transformation-diagnostic__summary">
          <span>Diagnostic</span>
          <ActiveIcon size={38} strokeWidth={1.45} />
          <h3>{activeTransformation.problem}</h3>
          <p>{activeTransformation.action}</p>
          <Link className="portfolio-button portfolio-button--accent" href="/#contact">
            Ask for this audit <ArrowRight size={18} />
          </Link>
        </header>

        <div className="transformation-diagnostic__compare">
          <section className="transformation-diagnostic__state transformation-diagnostic__state--before">
            <div>
              <TriangleAlert size={18} strokeWidth={1.8} />
              <span>{activeTransformation.beforeTitle}</span>
            </div>
            <ul>
              {activeTransformation.before.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </section>

          <section className="transformation-diagnostic__state transformation-diagnostic__state--after">
            <div>
              <CheckCircle2 size={18} strokeWidth={1.8} />
              <span>{activeTransformation.afterTitle}</span>
            </div>
            <ul>
              {activeTransformation.after.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </section>
        </div>

        <aside className="transformation-diagnostic__signals" aria-label="Improvement signals">
          {activeTransformation.signals.map((signal) => (
            <div key={signal.label}>
              <span>{signal.label}</span>
              <strong>{signal.value}</strong>
            </div>
          ))}
        </aside>
      </article>
    </div>
  );
}

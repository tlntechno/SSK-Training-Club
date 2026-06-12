"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { ArrowRight, Blocks, Box, CheckCircle2, Globe2, PlugZap } from "lucide-react";
import type { PortfolioClientPreview } from "@/content/portfolio";

type ClientPreviewStudioProps = {
  previews: PortfolioClientPreview[];
};

const previewIcons = {
  "local-service": Globe2,
  "operations-tool": Blocks,
  "mendix-solution": Box,
  "automation-flow": PlugZap
} satisfies Record<PortfolioClientPreview["id"], typeof Globe2>;

export function ClientPreviewStudio({ previews }: ClientPreviewStudioProps) {
  const [activeId, setActiveId] = useState(previews[0]?.id ?? "");
  const activePreview = useMemo(
    () => previews.find((preview) => preview.id === activeId) ?? previews[0],
    [activeId, previews]
  );

  if (!activePreview) {
    return null;
  }

  const ActiveIcon = previewIcons[activePreview.id];

  return (
    <div className="client-preview-studio">
      <div className="client-preview-studio__tabs" role="tablist" aria-label="Client preview scenarios">
        {previews.map((preview) => {
          const Icon = previewIcons[preview.id];
          const isActive = preview.id === activePreview.id;

          return (
            <button
              aria-controls={`client-preview-panel-${preview.id}`}
              aria-selected={isActive}
              data-active={isActive}
              id={`client-preview-tab-${preview.id}`}
              key={preview.id}
              onClick={() => setActiveId(preview.id)}
              role="tab"
              type="button"
            >
              <Icon size={18} strokeWidth={1.8} />
              <span>{preview.label}</span>
            </button>
          );
        })}
      </div>

      <article
        aria-labelledby={`client-preview-tab-${activePreview.id}`}
        className="client-preview-studio__panel"
        id={`client-preview-panel-${activePreview.id}`}
        role="tabpanel"
      >
        <div className="client-preview-studio__copy">
          <span>{activePreview.clientType} preview</span>
          <h3>{activePreview.title}</h3>
          <p>{activePreview.outcome}</p>
          <div>
            <Link className="portfolio-button portfolio-button--accent" href="/#contact">
              Shape something like this <ArrowRight size={18} />
            </Link>
            <Link className="portfolio-button portfolio-button--ghost" href="/work">
              See proof <ArrowRight size={18} />
            </Link>
          </div>
        </div>

        <div className="client-preview-studio__screen" aria-label={`${activePreview.clientType} concept preview`}>
          <div className="client-preview-screen__chrome">
            <span />
            <span />
            <span />
            <strong>{activePreview.status}</strong>
          </div>
          <div className="client-preview-screen__nav">
            <strong>{activePreview.label}</strong>
            <span>Live concept</span>
            <ActiveIcon size={20} strokeWidth={1.7} />
          </div>
          <div className="client-preview-screen__hero">
            <small>{activePreview.clientType}</small>
            <h4>{activePreview.headline}</h4>
            <p>{activePreview.subheadline}</p>
            <div>
              <span>{activePreview.primaryCta}</span>
              <span>{activePreview.secondaryCta}</span>
            </div>
          </div>
          <div className="client-preview-screen__modules">
            {activePreview.modules.map((module) => (
              <span key={module}>{module}</span>
            ))}
          </div>
        </div>

        <aside className="client-preview-studio__blueprint">
          <div>
            <span>Build flow</span>
            <ol>
              {activePreview.flow.map((step) => (
                <li key={step}>{step}</li>
              ))}
            </ol>
          </div>
          <div>
            <span>Likely stack</span>
            <div className="client-preview-studio__stack">
              {activePreview.stack.map((item) => (
                <small key={item}>{item}</small>
              ))}
            </div>
          </div>
          <p>
            <CheckCircle2 size={17} />
            {activePreview.proof}
          </p>
        </aside>
      </article>
    </div>
  );
}

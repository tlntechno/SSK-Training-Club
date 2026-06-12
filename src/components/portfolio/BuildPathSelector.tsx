"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { ArrowRight, Blocks, Box, CheckCircle2, Clock3, Globe2, PlugZap } from "lucide-react";
import type { PortfolioBuildPath } from "@/content/portfolio";

type BuildPathSelectorItem = Omit<PortfolioBuildPath, "icon">;

type BuildPathSelectorProps = {
  paths: BuildPathSelectorItem[];
};

const buildPathIcons = {
  website: Globe2,
  "internal-tool": Blocks,
  mendix: Box,
  automation: PlugZap
} satisfies Record<PortfolioBuildPath["id"], typeof Globe2>;

export function BuildPathSelector({ paths }: BuildPathSelectorProps) {
  const [activeId, setActiveId] = useState(paths[0]?.id ?? "");
  const selectedPath = useMemo(
    () => paths.find((path) => path.id === activeId) ?? paths[0],
    [activeId, paths]
  );

  if (!selectedPath) {
    return null;
  }

  const SelectedIcon = buildPathIcons[selectedPath.id];

  return (
    <div className="build-path-selector">
      <div className="build-path-selector__options" role="tablist" aria-label="Build paths">
        {paths.map((path) => {
          const Icon = buildPathIcons[path.id];
          const isActive = path.id === selectedPath.id;

          return (
            <button
              aria-controls={`build-path-panel-${path.id}`}
              aria-selected={isActive}
              data-active={isActive}
              id={`build-path-tab-${path.id}`}
              key={path.id}
              onClick={() => setActiveId(path.id)}
              role="tab"
              type="button"
            >
              <span>
                <Icon size={18} strokeWidth={1.8} />
                {path.label}
              </span>
              <strong>{path.title}</strong>
            </button>
          );
        })}
      </div>

      <article
        aria-labelledby={`build-path-tab-${selectedPath.id}`}
        className="build-path-selector__panel"
        id={`build-path-panel-${selectedPath.id}`}
        role="tabpanel"
      >
        <header>
          <div>
            <span>Selected build</span>
            <h3>{selectedPath.title}</h3>
          </div>
          <SelectedIcon size={42} strokeWidth={1.45} />
        </header>
        <p>{selectedPath.text}</p>

        <div className="build-path-selector__meta">
          <div>
            <Clock3 size={17} />
            <span>Likely pace</span>
            <strong>{selectedPath.timeline}</strong>
          </div>
          <div>
            <CheckCircle2 size={17} />
            <span>Proof angle</span>
            <strong>{selectedPath.proof}</strong>
          </div>
        </div>

        <div className="build-path-selector__columns">
          <div>
            <span>Deliverables</span>
            <ul>
              {selectedPath.deliverables.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </div>
          <div>
            <span>Stack</span>
            <div>
              {selectedPath.stack.map((item) => (
                <small key={item}>{item}</small>
              ))}
            </div>
          </div>
        </div>

        <div className="build-path-selector__actions">
          <Link className="portfolio-button portfolio-button--accent" href="/#contact">
            Shape this build <ArrowRight size={18} />
          </Link>
          <Link className="portfolio-button portfolio-button--ghost" href="/work">
            See proof <ArrowRight size={18} />
          </Link>
        </div>
      </article>
    </div>
  );
}

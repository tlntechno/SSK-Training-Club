"use client";

import { useMemo, useState } from "react";
import { AlertTriangle, AppWindow, ArrowRight, Box, CheckCircle2, ClipboardCheck, Database, PlugZap } from "lucide-react";
import type { ArchitectureLayer } from "@/content/portfolio";

type ArchitectureInspectorLayer = Omit<ArchitectureLayer, "icon">;

type ArchitectureInspectorProps = {
  layers: ArchitectureInspectorLayer[];
};

const architectureIcons: Record<ArchitectureInspectorLayer["iconKey"], typeof AppWindow> = {
  interface: AppWindow,
  platform: Box,
  integration: PlugZap,
  operations: Database
};

export function ArchitectureInspector({ layers }: ArchitectureInspectorProps) {
  const [activeKey, setActiveKey] = useState(layers[0]?.iconKey ?? "interface");

  const activeLayer = useMemo(
    () => layers.find((layer) => layer.iconKey === activeKey) ?? layers[0],
    [activeKey, layers]
  );

  if (!activeLayer) {
    return null;
  }

  const ActiveIcon = architectureIcons[activeLayer.iconKey];

  return (
    <div className="architecture-inspector" aria-label="Interactive architecture showcase">
      <div className="architecture-inspector__rail" role="tablist" aria-label="Architecture layers">
        {layers.map((layer) => {
          const Icon = architectureIcons[layer.iconKey];
          const isActive = layer.iconKey === activeLayer.iconKey;

          return (
            <button
              aria-controls={`architecture-panel-${layer.iconKey}`}
              aria-selected={isActive}
              data-active={isActive}
              id={`architecture-tab-${layer.iconKey}`}
              key={layer.iconKey}
              onClick={() => setActiveKey(layer.iconKey)}
              role="tab"
              type="button"
            >
              <span>{layer.label}</span>
              <Icon size={24} strokeWidth={1.7} />
              <strong>{layer.title}</strong>
            </button>
          );
        })}
      </div>

      <article
        aria-labelledby={`architecture-tab-${activeLayer.iconKey}`}
        className="architecture-inspector__panel"
        id={`architecture-panel-${activeLayer.iconKey}`}
        role="tabpanel"
      >
        <header>
          <span>Selected layer {activeLayer.label}</span>
          <ActiveIcon size={31} strokeWidth={1.65} />
          <h3>{activeLayer.title}</h3>
          <p>{activeLayer.text}</p>
        </header>

        <div className="architecture-inspector__flow" aria-label={`${activeLayer.title} connection flow`}>
          {activeLayer.flow.map((step, index) => (
            <span key={step}>
              {step}
              {index < activeLayer.flow.length - 1 ? <ArrowRight size={14} /> : null}
            </span>
          ))}
        </div>

        <div className="architecture-inspector__decisions">
          {activeLayer.decisions.map((decision) => (
            <div key={decision.label}>
              <span>{decision.label}</span>
              <p>{decision.text}</p>
            </div>
          ))}
        </div>

        <div className="architecture-inspector__evidence">
          <div>
            <AlertTriangle size={17} />
            <span>Risk to remove</span>
            <p>{activeLayer.risk}</p>
          </div>
          <div>
            <CheckCircle2 size={17} />
            <span>Proof to show</span>
            <p>{activeLayer.proof}</p>
          </div>
          <div>
            <ClipboardCheck size={17} />
            <span>Handover trace</span>
            <p>{activeLayer.handoff}</p>
          </div>
        </div>

        <div className="architecture-inspector__tools" aria-label={`${activeLayer.title} tools`}>
          {activeLayer.tools.map((tool) => (
            <small key={tool}>{tool}</small>
          ))}
        </div>
      </article>
    </div>
  );
}

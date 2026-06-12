"use client";

import Link from "next/link";
import type { CSSProperties } from "react";
import { useMemo, useState } from "react";
import {
  AppWindow,
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  Database,
  FileCheck2,
  GitBranch,
  ListChecks,
  Mail,
  RefreshCw,
  ShieldCheck
} from "lucide-react";
import type { PortfolioLaunchProofItem } from "@/content/portfolio";

type LaunchProofChecklistProps = {
  items: PortfolioLaunchProofItem[];
};

const areaOrder: PortfolioLaunchProofItem["area"][] = ["Experience", "Reliability", "Ownership"];

const launchProofIcons = {
  route: GitBranch,
  screen: AppWindow,
  asset: FileCheck2,
  contact: Mail,
  content: Database,
  handover: ClipboardCheck,
  fallback: RefreshCw,
  next: ListChecks
} satisfies Record<PortfolioLaunchProofItem["iconKey"], typeof ShieldCheck>;

function getProofPosture(selectedCount: number, totalCount: number) {
  const score = totalCount > 0 ? selectedCount / totalCount : 0;

  if (score >= 0.88) {
    return {
      label: "Ship-ready",
      title: "The demo has a credible launch trail.",
      text: "Core routes, responsive behavior, assets, ownership notes and next steps are all visible enough to trust."
    };
  }

  if (score >= 0.5) {
    return {
      label: "Almost there",
      title: "The shape is strong, but a few checks still need proof.",
      text: "Enough is in place to move forward, with the remaining items turned into a practical launch punch list."
    };
  }

  return {
    label: "Clarify first",
    title: "The idea needs a tighter proof path before build-out.",
    text: "Start by deciding which route, screen, workflow and owner signals must be true before the work goes live."
  };
}

export function LaunchProofChecklist({ items }: LaunchProofChecklistProps) {
  const [selectedIds, setSelectedIds] = useState<string[]>(() => items.slice(0, 5).map((item) => item.id));

  const selectedItems = useMemo(
    () => items.filter((item) => selectedIds.includes(item.id)),
    [items, selectedIds]
  );

  const selectedProofs = useMemo(() => selectedItems.map((item) => item.proof), [selectedItems]);
  const progress = items.length > 0 ? Math.round((selectedIds.length / items.length) * 100) : 0;
  const posture = getProofPosture(selectedIds.length, items.length);

  const areaSummary = useMemo(
    () =>
      areaOrder.map((area) => {
        const total = items.filter((item) => item.area === area).length;
        const selected = selectedItems.filter((item) => item.area === area).length;

        return {
          area,
          total,
          selected,
          percentage: total > 0 ? Math.round((selected / total) * 100) : 0
        };
      }),
    [items, selectedItems]
  );

  function toggleItem(id: string) {
    setSelectedIds((currentIds) =>
      currentIds.includes(id) ? currentIds.filter((itemId) => itemId !== id) : [...currentIds, id]
    );
  }

  return (
    <div className="launch-proof-board" aria-label="Launch proof checklist">
      <aside className="launch-proof-board__summary">
        <div className="launch-proof-board__summary-top">
          <div>
            <p>Launch proof board</p>
            <h3>{posture.title}</h3>
          </div>
          <ShieldCheck size={42} strokeWidth={1.45} />
        </div>

        <div
          aria-label={`${progress} percent of launch proof checks selected`}
          className="launch-proof-board__meter"
          role="img"
          style={{ "--launch-proof-progress": `${progress}%` } as CSSProperties}
        >
          <span>{posture.label}</span>
          <strong>
            {selectedIds.length}/{items.length}
          </strong>
          <div>
            <i />
          </div>
        </div>

        <p>{posture.text}</p>

        <div className="launch-proof-board__areas" aria-label="Launch proof by area">
          {areaSummary.map((area) => (
            <div key={area.area} style={{ "--launch-proof-area": `${area.percentage}%` } as CSSProperties}>
              <span>{area.area}</span>
              <strong>
                {area.selected}/{area.total}
              </strong>
              <i />
            </div>
          ))}
        </div>

        <div className="launch-proof-board__proofs">
          <span>What this proves</span>
          {selectedProofs.length > 0 ? (
            selectedProofs.slice(0, 4).map((proof) => (
              <strong key={proof}>
                <CheckCircle2 size={15} strokeWidth={1.85} />
                {proof}
              </strong>
            ))
          ) : (
            <strong>
              <ShieldCheck size={15} strokeWidth={1.85} />
              Select checks to build a launch trail.
            </strong>
          )}
        </div>

        <div className="launch-proof-board__actions">
          <Link className="portfolio-button portfolio-button--accent" href="/#contact">
            Use this launch bar <ArrowRight size={17} />
          </Link>
          <Link className="portfolio-button portfolio-button--ghost" href="/#handover">
            See handover pack <ArrowRight size={17} />
          </Link>
        </div>
      </aside>

      <div className="launch-proof-board__checks">
        {items.map((item) => {
          const isSelected = selectedIds.includes(item.id);
          const Icon = launchProofIcons[item.iconKey];

          return (
            <button
              aria-pressed={isSelected}
              data-selected={isSelected}
              key={item.id}
              onClick={() => toggleItem(item.id)}
              type="button"
            >
              <span>
                {isSelected ? (
                  <CheckCircle2 size={18} strokeWidth={1.85} />
                ) : (
                  <ClipboardCheck size={18} strokeWidth={1.7} />
                )}
                {item.label}
              </span>
              <Icon size={28} strokeWidth={1.45} />
              <strong>{item.title}</strong>
              <small>{item.text}</small>
              <em>{item.proof}</em>
            </button>
          );
        })}
      </div>
    </div>
  );
}

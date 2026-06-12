"use client";

import Link from "next/link";
import type { MouseEvent } from "react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowRight,
  Blocks,
  Bot,
  CircleHelp,
  ClipboardCheck,
  ClipboardList,
  Database,
  Dumbbell,
  Mail,
  Rocket,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Wrench,
  X
} from "lucide-react";
import type { PortfolioQuickAction } from "@/content/portfolio";

type PortfolioQuickLauncherProps = {
  actions: PortfolioQuickAction[];
};

const quickActionIcons = {
  spark: Sparkles,
  services: Wrench,
  work: Blocks,
  architecture: Database,
  contact: Mail,
  ssk: Dumbbell,
  brief: Bot,
  launch: Rocket,
  scope: SlidersHorizontal,
  quality: ShieldCheck,
  handover: ClipboardCheck,
  questions: CircleHelp,
  readiness: ClipboardList
} satisfies Record<PortfolioQuickAction["icon"], typeof Sparkles>;

function scrollToPortfolioHash(hash: string) {
  const id = hash.slice(1);

  if (!id) {
    return;
  }

  const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const behavior: ScrollBehavior = prefersReducedMotion ? "auto" : "smooth";

  function scrollOnce(nextBehavior: ScrollBehavior) {
    const target = document.getElementById(id);

    if (!target) {
      return;
    }

    target.scrollIntoView({ behavior: nextBehavior, block: "start" });
  }

  window.requestAnimationFrame(() => {
    scrollOnce(behavior);

    window.requestAnimationFrame(() => {
      scrollOnce(behavior);
    });
  });

  window.setTimeout(() => scrollOnce(behavior), 260);
  window.setTimeout(() => scrollOnce("auto"), 760);
}

export function PortfolioQuickLauncher({ actions }: PortfolioQuickLauncherProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  const closeLauncher = useCallback(() => {
    setIsOpen(false);
    setQuery("");
  }, []);

  const filteredActions = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();

    if (!normalizedQuery) {
      return actions;
    }

    return actions.filter((action) => {
      const searchable = [action.label, action.eyebrow, action.text, ...action.keywords].join(" ").toLowerCase();
      return searchable.includes(normalizedQuery);
    });
  }, [actions, query]);

  function handleResultClick(event: MouseEvent<HTMLAnchorElement>, href: string) {
    if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) {
      return;
    }

    const nextUrl = new URL(href, window.location.origin);

    if (nextUrl.origin === window.location.origin && nextUrl.pathname === window.location.pathname && nextUrl.hash) {
      event.preventDefault();
      closeLauncher();
      window.history.pushState(null, "", `${nextUrl.pathname}${nextUrl.hash}`);
      scrollToPortfolioHash(nextUrl.hash);

      return;
    }

    window.setTimeout(closeLauncher, 0);
  }

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setIsOpen(true);
        return;
      }

      if (event.key === "Escape") {
        closeLauncher();
      }
    }

    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [closeLauncher]);

  useEffect(() => {
    if (!isOpen) {
      return;
    }

    inputRef.current?.focus();
  }, [isOpen]);

  return (
    <div className="portfolio-quick-launcher">
      <button
        aria-expanded={isOpen}
        aria-label={isOpen ? "Close quick launcher" : "Open quick launcher"}
        className="portfolio-quick-launcher__toggle"
        onClick={() => {
          if (isOpen) {
            closeLauncher();
            return;
          }

          setIsOpen(true);
        }}
        type="button"
      >
        <Search size={16} />
        <span>Find fit</span>
      </button>

      {isOpen ? (
        <div className="portfolio-quick-launcher__overlay" role="presentation">
          <div
            aria-label="Portfolio quick launcher"
            aria-modal="true"
            className="portfolio-quick-launcher__dialog"
            role="dialog"
          >
            <div className="portfolio-quick-launcher__search">
              <Search size={18} />
              <label>
                <span>Search portfolio</span>
                <input
                  ref={inputRef}
                  type="search"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Try website, Mendix, automation or SSK"
                />
              </label>
              <button aria-label="Close quick launcher" onClick={closeLauncher} type="button">
                <X size={17} />
              </button>
            </div>

            <div className="portfolio-quick-launcher__results">
              {filteredActions.length > 0 ? (
                filteredActions.map((action) => {
                  const Icon = quickActionIcons[action.icon];

                  return (
                    <Link
                      className="portfolio-quick-launcher__result"
                      href={action.href}
                      key={action.id}
                      onClick={(event) => handleResultClick(event, action.href)}
                    >
                      <Icon size={24} strokeWidth={1.65} />
                      <span>
                        <small>{action.eyebrow}</small>
                        <strong>{action.label}</strong>
                        <em>{action.text}</em>
                      </span>
                      <ArrowRight size={17} />
                    </Link>
                  );
                })
              ) : (
                <p className="portfolio-quick-launcher__empty">No matching path yet. Try a broader word.</p>
              )}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

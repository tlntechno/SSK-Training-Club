"use client";

import { useEffect, useState, type RefObject } from "react";
import { ChevronDown } from "lucide-react";

/** Pixels of scroll left before the hint hides (so the last bit of padding does not keep it alive). */
const SLACK_PX = 32;

/**
 * True while the page (no container) or the given scroll container can still scroll down. Re-measures on scroll,
 * resize and content size changes.
 */
export function useMoreBelow(container?: RefObject<HTMLElement | null>, enabled = true) {
  const [more, setMore] = useState(false);
  useEffect(() => {
    if (!enabled) return;
    const element = container?.current ?? null;
    let frame = 0;
    const measure = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const remaining = element
          ? element.scrollHeight - element.scrollTop - element.clientHeight
          : document.documentElement.scrollHeight - window.scrollY - window.innerHeight;
        setMore(remaining > SLACK_PX);
      });
    };
    const scroller: HTMLElement | Window = element ?? window;
    scroller.addEventListener("scroll", measure, { passive: true });
    window.addEventListener("resize", measure);
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(measure);
    for (const child of Array.from((element ?? document.body).children)) observer?.observe(child);
    measure();
    return () => {
      cancelAnimationFrame(frame);
      scroller.removeEventListener("scroll", measure);
      window.removeEventListener("resize", measure);
      observer?.disconnect();
    };
  }, [container, enabled]);
  return enabled && more;
}

/**
 * A small liquid-glass round button with a gently bouncing chevron, shown while there is more to scroll. Tapping it
 * scrolls down most of a screen. "attached" sits centred above a FloatingAction dock; "floating" sits at the bottom
 * centre of the viewport (or of a full-screen dialog).
 */
export function MoreBelowHint({ container, placement = "floating" }: { container?: RefObject<HTMLElement | null>; placement?: "attached" | "floating" | "stacked" }) {
  const visible = useMoreBelow(container);
  const scrollDown = () => {
    const element = container?.current ?? null;
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const distance = (element?.clientHeight ?? window.innerHeight) * 0.7;
    (element ?? window).scrollBy({ top: distance, behavior: reduce ? "auto" : "smooth" });
  };
  return <button
    type="button"
    className={`training-more-below training-more-below--${placement}`}
    data-visible={visible}
    data-testid="more-below"
    aria-label="Scroll down for more"
    aria-hidden={!visible}
    tabIndex={visible ? 0 : -1}
    onClick={scrollDown}
  >
    <ChevronDown size={17} strokeWidth={2.4} aria-hidden="true" />
  </button>;
}

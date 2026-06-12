"use client";

import { useEffect } from "react";

function scrollToCurrentHash(behavior: ScrollBehavior) {
  const id = window.location.hash.slice(1);

  if (!id) {
    return;
  }

  const target = document.getElementById(id);
  target?.scrollIntoView({ behavior, block: "start" });
}

export function PortfolioHashScroller() {
  useEffect(() => {
    const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const getBehavior = () => (prefersReducedMotion.matches ? "auto" : "smooth");

    const initialTimers = [
      window.setTimeout(() => scrollToCurrentHash("auto"), 0),
      window.setTimeout(() => scrollToCurrentHash("auto"), 450),
      window.setTimeout(() => scrollToCurrentHash("auto"), 1000),
      window.setTimeout(() => scrollToCurrentHash("auto"), 1600)
    ];

    function handleHashChange() {
      window.setTimeout(() => scrollToCurrentHash(getBehavior()), 0);
      window.setTimeout(() => scrollToCurrentHash(getBehavior()), 260);
      window.setTimeout(() => scrollToCurrentHash("auto"), 760);
    }

    window.addEventListener("hashchange", handleHashChange);

    return () => {
      initialTimers.forEach((timer) => window.clearTimeout(timer));
      window.removeEventListener("hashchange", handleHashChange);
    };
  }, []);

  return null;
}

"use client";

import { useEffect, useRef, useState } from "react";
import { scrollExperience } from "@/content/scrollExperience";

const SNAP_DISTANCE_PX = 300;
const SCROLL_IDLE_MS = 280;
const SNAP_DURATION_MS = 760;
const STEP_SNAP_DURATION_MS = 210;
const SNAP_COOLDOWN_MS = 1200;
const SNAP_TARGET_TOLERANCE_PX = 4;
const STEP_WHEEL_THRESHOLD_PX = 18;
const STEP_COOLDOWN_MS = 620;
const TRACKPAD_EVENT_MAX_DELTA_PX = 84;
const TRACKPAD_RELEASE_IDLE_MS = 130;
const TRACKPAD_COMMIT_DISTANCE_PX = 120;
const TRACKPAD_FLICK_DELTA_PX = 52;
const TRACKPAD_FLICK_MS = 220;
const BREADCRUMB_EDGE_PX = 200;
const BREADCRUMB_HIDE_DELAY_MS = 900;
const DESKTOP_QUERY = "(min-width: 900px) and (pointer: fine)";

type ScrollDirection = "up" | "down" | null;

type SectionNavItem = {
  id: string;
  label: string;
};

type SectionTarget = SectionNavItem & {
  target: number;
};

type BreadcrumbRevealSource = "hidden" | "scroll" | "edge";

type TrackpadGesture = {
  accumulatedY: number;
  currentTarget: SectionTarget;
  lastScrollY: number;
  maxTarget: number;
  minTarget: number;
  maxAbsDeltaY: number;
  nextTarget: SectionTarget | null;
  previousTarget: SectionTarget | null;
  startedAt: number;
};

function getHeaderOffset() {
  const scrolledValue = getComputedStyle(document.documentElement).getPropertyValue("--header-scrolled-height");
  const scrolledParsed = Number.parseFloat(scrolledValue);
  const header = document.querySelector<HTMLElement>(".site-header");

  if (header) {
    const currentHeight = header.getBoundingClientRect().height;
    return Number.isFinite(scrolledParsed) ? Math.min(currentHeight, scrolledParsed) : currentHeight;
  }

  const value = getComputedStyle(document.documentElement).getPropertyValue("--header-height");
  const parsed = Number.parseFloat(value);

  return Number.isFinite(parsed) ? parsed : 0;
}

function getSectionElements() {
  return Array.from(document.querySelectorAll<HTMLElement>("[data-snap-section]"));
}

function getSectionNavItems(): SectionNavItem[] {
  return getSectionElements()
    .map((section, index) => ({
      id: section.id || `section-${index + 1}`,
      label: section.dataset.sectionLabel || `Sektion ${index + 1}`
    }))
    .filter((section) => section.label !== "Footer");
}

function getSectionTargets(): SectionTarget[] {
  const headerOffset = getHeaderOffset();

  return getSectionElements()
    .map((section, index) => ({
      id: section.id || `section-${index + 1}`,
      label: section.dataset.sectionLabel || `Sektion ${index + 1}`,
      target: Math.max(0, section.getBoundingClientRect().top + window.scrollY - headerOffset)
    }))
    .sort((a, b) => a.target - b.target);
}

function getActiveIndex(targets = getSectionTargets()) {
  if (!targets.length) {
    return 0;
  }

  return targets.reduce(
    (best, target, index) => {
      const distance = Math.abs(target.target - window.scrollY);
      return distance < best.distance ? { distance, index } : best;
    },
    { distance: Number.POSITIVE_INFINITY, index: 0 }
  ).index;
}

function shouldIgnoreScrollShortcuts() {
  if (document.body.classList.contains("menu-open")) {
    return true;
  }

  const activeElement = document.activeElement;
  const tagName = activeElement?.tagName.toLowerCase();

  return tagName === "input" || tagName === "textarea" || tagName === "select";
}

function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), max);
}

function isLikelyTrackpadWheel(event: WheelEvent) {
  const absDeltaY = Math.abs(event.deltaY);

  return (
    event.deltaMode === WheelEvent.DOM_DELTA_PIXEL &&
    (absDeltaY < TRACKPAD_EVENT_MAX_DELTA_PX || Math.abs(event.deltaX) > 0 || !Number.isInteger(absDeltaY))
  );
}

export function ScrollSnapAssist() {
  const timeoutRef = useRef<number | null>(null);
  const animationFrameRef = useRef<number | null>(null);
  const activeFrameRef = useRef<number | null>(null);
  const breadcrumbTimerRef = useRef<number | null>(null);
  const stepCorrectionTimerRef = useRef<number | null>(null);
  const stepIdleCorrectionTimerRef = useRef<number | null>(null);
  const trackpadReleaseTimerRef = useRef<number | null>(null);
  const previousScrollBehaviorRef = useRef<string | null>(null);
  const lastScrollYRef = useRef(0);
  const lastSnapAtRef = useRef(0);
  const lastSnapTargetRef = useRef<number | null>(null);
  const stepCooldownUntilRef = useRef(0);
  const trackpadGestureRef = useRef<TrackpadGesture | null>(null);
  const pointerNearEdgeRef = useRef(false);
  const directionRef = useRef<ScrollDirection>(null);
  const snappingRef = useRef(false);
  const [sections, setSections] = useState<SectionNavItem[]>([]);
  const [activeIndex, setActiveIndex] = useState(0);
  const [breadcrumbVisible, setBreadcrumbVisible] = useState(false);
  const [breadcrumbRevealSource, setBreadcrumbRevealSource] = useState<BreadcrumbRevealSource>("hidden");

  useEffect(() => {
    const mode = scrollExperience.mode;
    const mediaQuery = window.matchMedia(DESKTOP_QUERY);
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    lastScrollYRef.current = window.scrollY;
    document.documentElement.dataset.scrollMode = mode;

    function clearTimer() {
      if (timeoutRef.current) {
        window.clearTimeout(timeoutRef.current);
        timeoutRef.current = null;
      }
    }

    function clearBreadcrumbTimer() {
      if (breadcrumbTimerRef.current) {
        window.clearTimeout(breadcrumbTimerRef.current);
        breadcrumbTimerRef.current = null;
      }
    }

    function clearStepCorrectionTimer() {
      if (stepCorrectionTimerRef.current) {
        window.clearTimeout(stepCorrectionTimerRef.current);
        stepCorrectionTimerRef.current = null;
      }
    }

    function clearStepIdleCorrectionTimer() {
      if (stepIdleCorrectionTimerRef.current) {
        window.clearTimeout(stepIdleCorrectionTimerRef.current);
        stepIdleCorrectionTimerRef.current = null;
      }
    }

    function clearTrackpadReleaseTimer() {
      if (trackpadReleaseTimerRef.current) {
        window.clearTimeout(trackpadReleaseTimerRef.current);
        trackpadReleaseTimerRef.current = null;
      }
    }

    function showBreadcrumb(source: Exclude<BreadcrumbRevealSource, "hidden"> = "scroll") {
      if (!scrollExperience.showBreadcrumb || !mediaQuery.matches) {
        return;
      }

      setBreadcrumbRevealSource(source);
      setBreadcrumbVisible(true);
    }

    function hideBreadcrumb() {
      clearBreadcrumbTimer();
      setBreadcrumbRevealSource("hidden");
      setBreadcrumbVisible(false);
    }

    function showBreadcrumbWhileScrolling() {
      if (pointerNearEdgeRef.current) {
        showBreadcrumb("edge");
        return;
      }

      showBreadcrumb("scroll");
      clearBreadcrumbTimer();

      breadcrumbTimerRef.current = window.setTimeout(() => {
        if (!pointerNearEdgeRef.current) {
          setBreadcrumbRevealSource("hidden");
          setBreadcrumbVisible(false);
        }
      }, BREADCRUMB_HIDE_DELAY_MS);
    }

    function cancelAnimation() {
      if (animationFrameRef.current) {
        window.cancelAnimationFrame(animationFrameRef.current);
        animationFrameRef.current = null;
      }

      if (previousScrollBehaviorRef.current !== null) {
        document.documentElement.style.scrollBehavior = previousScrollBehaviorRef.current;
        previousScrollBehaviorRef.current = null;
      }

      snappingRef.current = false;
    }

    function runWithInstantScroll(callback: () => void) {
      const previousScrollBehavior = document.documentElement.style.scrollBehavior;
      document.documentElement.style.scrollBehavior = "auto";
      callback();
      document.documentElement.style.scrollBehavior = previousScrollBehavior;
    }

    function jumpTo(targetY: number) {
      runWithInstantScroll(() => {
        window.scrollTo(0, targetY);
      });
      lastScrollYRef.current = window.scrollY;
      requestActiveUpdate();
    }

    function easeOutCubic(progress: number) {
      return 1 - Math.pow(1 - progress, 3);
    }

    function requestActiveUpdate() {
      if (activeFrameRef.current) {
        return;
      }

      activeFrameRef.current = window.requestAnimationFrame(() => {
        activeFrameRef.current = null;
        setActiveIndex(getActiveIndex());
      });
    }

    function animateTo(targetY: number, duration = SNAP_DURATION_MS, onComplete?: () => void) {
      cancelAnimation();

      const startY = window.scrollY;
      const distance = targetY - startY;
      const startedAt = window.performance.now();

      if (Math.abs(distance) <= 2) {
        return;
      }

      snappingRef.current = true;
      lastSnapAtRef.current = startedAt;
      lastSnapTargetRef.current = targetY;
      previousScrollBehaviorRef.current = document.documentElement.style.scrollBehavior;
      document.documentElement.style.scrollBehavior = "auto";

      function step(now: number) {
        const progress = Math.min(1, (now - startedAt) / duration);
        const eased = easeOutCubic(progress);

        window.scrollTo(0, startY + distance * eased);

        if (progress < 1) {
          animationFrameRef.current = window.requestAnimationFrame(step);
          return;
        }

        animationFrameRef.current = null;
        document.documentElement.style.scrollBehavior = previousScrollBehaviorRef.current ?? "";
        previousScrollBehaviorRef.current = null;
        snappingRef.current = false;
        lastScrollYRef.current = window.scrollY;
        requestActiveUpdate();
        onComplete?.();
      }

      animationFrameRef.current = window.requestAnimationFrame(step);
    }

    function correctStepTarget(id: string) {
      const target = getSectionTargets().find((section) => section.id === id);

      if (!target || Math.abs(target.target - window.scrollY) <= 2) {
        return;
      }

      jumpTo(target.target);
    }

    function stepToTarget(target: SectionTarget) {
      showBreadcrumb();
      clearStepCorrectionTimer();
      clearTrackpadReleaseTimer();
      trackpadGestureRef.current = null;
      stepCooldownUntilRef.current = window.performance.now() + STEP_SNAP_DURATION_MS + STEP_COOLDOWN_MS;
      animateTo(target.target, STEP_SNAP_DURATION_MS, () => {
        correctStepTarget(target.id);
        stepCorrectionTimerRef.current = window.setTimeout(() => {
          correctStepTarget(target.id);
          stepCorrectionTimerRef.current = null;
        }, 260);
      });
    }

    function refreshSections() {
      setSections(getSectionNavItems());
      requestActiveUpdate();
    }

    function getDirectionalTarget(currentY: number) {
      const direction = directionRef.current;

      if (!direction) {
        return null;
      }

      const targets = getSectionTargets();

      if (direction === "down") {
        return targets.find((target) => target.target > currentY + 2 && target.target - currentY <= SNAP_DISTANCE_PX) ?? null;
      }

      return [...targets].reverse().find((target) => target.target < currentY - 2 && currentY - target.target <= SNAP_DISTANCE_PX) ?? null;
    }

    function getStepTarget(direction: Exclude<ScrollDirection, null>) {
      const targets = getSectionTargets();
      const currentIndex = getActiveIndex(targets);

      if (direction === "down") {
        return targets[currentIndex + 1] ?? null;
      }

      return targets[currentIndex - 1] ?? null;
    }

    function correctNearestStepTarget() {
      const targets = getSectionTargets();
      const target = targets[getActiveIndex(targets)];

      if (target && Math.abs(target.target - window.scrollY) > 2) {
        jumpTo(target.target);
      }
    }

    function scheduleStepIdleCorrection() {
      if (mode !== "steps" || snappingRef.current || trackpadGestureRef.current) {
        return;
      }

      clearStepIdleCorrectionTimer();
      stepIdleCorrectionTimerRef.current = window.setTimeout(() => {
        stepIdleCorrectionTimerRef.current = null;

        if (!snappingRef.current && !trackpadGestureRef.current) {
          correctNearestStepTarget();
          stepIdleCorrectionTimerRef.current = window.setTimeout(() => {
            stepIdleCorrectionTimerRef.current = null;

            if (!snappingRef.current && !trackpadGestureRef.current) {
              correctNearestStepTarget();
            }
          }, 240);
        }
      }, TRACKPAD_RELEASE_IDLE_MS + 40);
    }

    function clampTrackpadCorridor() {
      const gesture = trackpadGestureRef.current;

      if (!gesture || snappingRef.current) {
        return;
      }

      const clampedY = clamp(window.scrollY, gesture.minTarget, gesture.maxTarget);

      if (Math.abs(clampedY - window.scrollY) > 1) {
        jumpTo(clampedY);
      } else {
        gesture.lastScrollY = window.scrollY;
      }
    }

    function startTrackpadGesture() {
      const targets = getSectionTargets();
      const currentIndex = getActiveIndex(targets);
      const currentTarget = targets[currentIndex];

      if (!currentTarget) {
        return null;
      }

      const gesture: TrackpadGesture = {
        accumulatedY: 0,
        currentTarget,
        lastScrollY: window.scrollY,
        maxTarget: targets[currentIndex + 1]?.target ?? currentTarget.target,
        minTarget: targets[currentIndex - 1]?.target ?? currentTarget.target,
        maxAbsDeltaY: 0,
        nextTarget: targets[currentIndex + 1] ?? null,
        previousTarget: targets[currentIndex - 1] ?? null,
        startedAt: window.performance.now()
      };

      trackpadGestureRef.current = gesture;

      return gesture;
    }

    function findNearestTrackpadTarget(gesture: TrackpadGesture) {
      return [gesture.previousTarget, gesture.currentTarget, gesture.nextTarget]
        .filter((target): target is SectionTarget => Boolean(target))
        .reduce((best, target) => {
          const distance = Math.abs(target.target - window.scrollY);
          return distance < best.distance ? { distance, target } : best;
        }, { distance: Number.POSITIVE_INFINITY, target: gesture.currentTarget }).target;
    }

    function finishTrackpadGesture() {
      const gesture = trackpadGestureRef.current;

      if (!gesture) {
        return;
      }

      trackpadGestureRef.current = null;

      const elapsed = window.performance.now() - gesture.startedAt;
      const travelled = window.scrollY - gesture.currentTarget.target;
      const direction = gesture.accumulatedY > 0 ? "down" : "up";
      const directionalTarget = direction === "down" ? gesture.nextTarget : gesture.previousTarget;
      const shouldCommit =
        Math.abs(travelled) >= TRACKPAD_COMMIT_DISTANCE_PX ||
        Math.abs(gesture.accumulatedY) >= TRACKPAD_COMMIT_DISTANCE_PX ||
        (gesture.maxAbsDeltaY >= TRACKPAD_FLICK_DELTA_PX && elapsed <= TRACKPAD_FLICK_MS);

      const target = shouldCommit && directionalTarget ? directionalTarget : findNearestTrackpadTarget(gesture);

      stepToTarget(target);
    }

    function handleTrackpadWheel(event: WheelEvent) {
      const gesture = trackpadGestureRef.current ?? startTrackpadGesture();

      if (!gesture) {
        return;
      }

      showBreadcrumb();
      clearTrackpadReleaseTimer();

      gesture.accumulatedY += event.deltaY;
      gesture.maxAbsDeltaY = Math.max(gesture.maxAbsDeltaY, Math.abs(event.deltaY));

      trackpadReleaseTimerRef.current = window.setTimeout(() => {
        trackpadReleaseTimerRef.current = null;
        finishTrackpadGesture();
      }, TRACKPAD_RELEASE_IDLE_MS);
    }

    function snapIfClose() {
      timeoutRef.current = null;

      if (!mediaQuery.matches || reducedMotion.matches || snappingRef.current || shouldIgnoreScrollShortcuts()) {
        return;
      }

      const currentY = window.scrollY;
      const target = getDirectionalTarget(currentY);

      if (target === null) {
        return;
      }

      const isRecentSameTarget =
        lastSnapTargetRef.current !== null &&
        Math.abs(lastSnapTargetRef.current - target.target) <= SNAP_TARGET_TOLERANCE_PX &&
        window.performance.now() - lastSnapAtRef.current < SNAP_COOLDOWN_MS;

      if (isRecentSameTarget) {
        return;
      }

      animateTo(target.target);
    }

    function handleTrackedScroll() {
      const currentY = window.scrollY;
      const delta = currentY - lastScrollYRef.current;

      if (Math.abs(delta) > 1) {
        directionRef.current = delta > 0 ? "down" : "up";
        lastScrollYRef.current = currentY;
      }

      requestActiveUpdate();
      showBreadcrumbWhileScrolling();
      clampTrackpadCorridor();
      scheduleStepIdleCorrection();
    }

    function handleAssistScroll() {
      handleTrackedScroll();

      if (!mediaQuery.matches || reducedMotion.matches || snappingRef.current) {
        return;
      }

      clearTimer();
      timeoutRef.current = window.setTimeout(snapIfClose, SCROLL_IDLE_MS);
    }

    function handleNativeScroll() {
      handleTrackedScroll();
    }

    function handleUserScrollIntent() {
      cancelAnimation();
    }

    function handleStepWheel(event: WheelEvent) {
      if (!mediaQuery.matches || reducedMotion.matches || shouldIgnoreScrollShortcuts()) {
        return;
      }

      if (Math.abs(event.deltaY) < STEP_WHEEL_THRESHOLD_PX) {
        return;
      }

      const now = window.performance.now();

      if (snappingRef.current || now < stepCooldownUntilRef.current) {
        event.preventDefault();
        return;
      }

      if (isLikelyTrackpadWheel(event)) {
        handleTrackpadWheel(event);
        return;
      }

      event.preventDefault();

      const direction = event.deltaY > 0 ? "down" : "up";
      const target = getStepTarget(direction);

      if (target) {
        directionRef.current = direction;
        stepToTarget(target);
      }
    }

    function handleStepKeyDown(event: KeyboardEvent) {
      const nextKeys = ["ArrowDown", "PageDown", " "];
      const previousKeys = ["ArrowUp", "PageUp"];
      const direction = nextKeys.includes(event.key) ? "down" : previousKeys.includes(event.key) ? "up" : null;

      if (!direction) {
        return;
      }

      if (!mediaQuery.matches || reducedMotion.matches || shouldIgnoreScrollShortcuts()) {
        return;
      }

      if (snappingRef.current || window.performance.now() < stepCooldownUntilRef.current) {
        event.preventDefault();
        return;
      }

      const target = getStepTarget(direction);

      if (target) {
        event.preventDefault();
        clearTrackpadReleaseTimer();
        trackpadGestureRef.current = null;
        directionRef.current = direction;
        stepToTarget(target);
      }
    }

    function handlePointerMove(event: MouseEvent) {
      if (!scrollExperience.showBreadcrumb || !mediaQuery.matches) {
        return;
      }

      const nearEdge = event.clientX <= BREADCRUMB_EDGE_PX;

      if (nearEdge) {
        pointerNearEdgeRef.current = true;
        clearBreadcrumbTimer();
        showBreadcrumb("edge");
        return;
      }

      if (pointerNearEdgeRef.current) {
        pointerNearEdgeRef.current = false;
        hideBreadcrumb();
      }
    }

    refreshSections();
    window.addEventListener("resize", refreshSections);
    window.addEventListener("mousemove", handlePointerMove, { passive: true });

    if (mode === "assist") {
      window.addEventListener("scroll", handleAssistScroll, { passive: true });
      window.addEventListener("wheel", handleUserScrollIntent, { passive: true });
      window.addEventListener("touchstart", handleUserScrollIntent, { passive: true });
      window.addEventListener("keydown", handleUserScrollIntent);
    } else if (mode === "steps") {
      window.addEventListener("scroll", handleNativeScroll, { passive: true });
      window.addEventListener("wheel", handleStepWheel, { passive: false });
      window.addEventListener("keydown", handleStepKeyDown);
    } else {
      window.addEventListener("scroll", handleNativeScroll, { passive: true });
    }

    return () => {
      clearTimer();
      clearBreadcrumbTimer();
      clearStepCorrectionTimer();
      clearStepIdleCorrectionTimer();
      clearTrackpadReleaseTimer();
      cancelAnimation();
      trackpadGestureRef.current = null;

      if (activeFrameRef.current) {
        window.cancelAnimationFrame(activeFrameRef.current);
        activeFrameRef.current = null;
      }

      if (document.documentElement.dataset.scrollMode === mode) {
        delete document.documentElement.dataset.scrollMode;
      }

      window.removeEventListener("resize", refreshSections);
      window.removeEventListener("mousemove", handlePointerMove);
      window.removeEventListener("scroll", handleAssistScroll);
      window.removeEventListener("scroll", handleNativeScroll);
      window.removeEventListener("wheel", handleUserScrollIntent);
      window.removeEventListener("touchstart", handleUserScrollIntent);
      window.removeEventListener("keydown", handleUserScrollIntent);
      window.removeEventListener("wheel", handleStepWheel);
      window.removeEventListener("keydown", handleStepKeyDown);
    };
  }, []);

  function scrollToSection(id: string) {
    const target = getSectionTargets().find((section) => section.id === id);

    if (!target) {
      return;
    }

    window.scrollTo({
      top: target.target,
      behavior: "smooth"
    });
  }

  if (!scrollExperience.showBreadcrumb || sections.length < 2) {
    return null;
  }

  return (
    <nav
      className="section-breadcrumb"
      aria-label="Sektioner på startsidan"
      data-scroll-mode={scrollExperience.mode}
      data-reveal-source={breadcrumbRevealSource}
      data-visible={breadcrumbVisible}
    >
      <ol>
        {sections.map((section, index) => (
          <li key={section.id}>
            <button
              type="button"
              aria-current={activeIndex === index ? "step" : undefined}
              onClick={() => scrollToSection(section.id)}
            >
              <span className="section-breadcrumb__dot" aria-hidden="true" />
              <span className="section-breadcrumb__label">{section.label}</span>
            </button>
          </li>
        ))}
      </ol>
    </nav>
  );
}

/**
 * Placement of the floating rest timer from the real layout: the measured navigation bar (bottom bar on phones,
 * top bar on wide screens), the viewport height and an open on-screen keyboard. The timer sits just above a
 * bottom nav (never on it), and its height is capped so content stays visible above it (the exercise title or
 * the set form, plus a top nav). Taller content scrolls inside the timer, whose summary row (collapse, time, Skip)
 * stays pinned and reachable.
 */
export const REST_FLOAT_GAP_PX = 8;
export const REST_FLOAT_MIN_CONTENT_ABOVE_PX = 72;
export const REST_FLOAT_MIN_HEIGHT_PX = 56; // the summary row with collapse and Skip
export const REST_FLOAT_MAX_SHARE = 0.46;

export type RestFloatPlacement = { bottom: number; maxHeight: number };

export function computeRestFloatPlacement({ viewportHeight, navRect, keyboardInset = 0 }: {
  viewportHeight: number;
  /** Bounding rect of the visible navigation bar, or null when none is rendered. */
  navRect: { top: number; bottom: number } | null;
  keyboardInset?: number;
}): RestFloatPlacement {
  const navAtBottom = Boolean(navRect && navRect.top > viewportHeight / 2);
  let bottom = navAtBottom && navRect ? viewportHeight - navRect.top + REST_FLOAT_GAP_PX : REST_FLOAT_GAP_PX * 2;
  // With the keyboard open the bottom nav is behind it; the timer rides just above the keyboard instead.
  if (keyboardInset > 0) bottom = keyboardInset + REST_FLOAT_GAP_PX;
  const reservedTop = (!navAtBottom && navRect ? Math.max(0, navRect.bottom) : 0) + REST_FLOAT_MIN_CONTENT_ABOVE_PX;
  const room = viewportHeight - bottom - reservedTop;
  const visibleHeight = viewportHeight - Math.max(0, keyboardInset);
  const maxHeight = Math.max(REST_FLOAT_MIN_HEIGHT_PX, Math.min(Math.floor(visibleHeight * REST_FLOAT_MAX_SHARE), Math.floor(room)));
  return { bottom: Math.round(bottom), maxHeight };
}

type Target = { style: Pick<CSSStyleDeclaration, "setProperty" | "removeProperty"> };
type Listenable = Pick<EventTarget, "addEventListener" | "removeEventListener">;

/** Keeps --rest-float-bottom / --rest-float-max on `target` in sync with the layout; cleanup removes both. */
export function attachRestFloatPlacement(target: Target | null | undefined, env: {
  win: Listenable & { innerHeight: number; visualViewport?: (Listenable & { height: number; offsetTop: number }) | null };
  measureNav: () => { top: number; bottom: number } | null;
  keyboardInset: () => number;
}): () => void {
  if (!target) return () => {};
  const apply = () => {
    const placement = computeRestFloatPlacement({ viewportHeight: env.win.innerHeight, navRect: env.measureNav(), keyboardInset: env.keyboardInset() });
    target.style.setProperty("--rest-float-bottom", `${placement.bottom}px`);
    target.style.setProperty("--rest-float-max", `${placement.maxHeight}px`);
  };
  apply();
  const viewport = env.win.visualViewport;
  env.win.addEventListener("resize", apply);
  env.win.addEventListener("orientationchange", apply);
  viewport?.addEventListener("resize", apply);
  viewport?.addEventListener("scroll", apply);
  return () => {
    env.win.removeEventListener("resize", apply);
    env.win.removeEventListener("orientationchange", apply);
    viewport?.removeEventListener("resize", apply);
    viewport?.removeEventListener("scroll", apply);
    target.style.removeProperty("--rest-float-bottom");
    target.style.removeProperty("--rest-float-max");
  };
}

/**
 * How far to scroll so a control that is on screen but under the bottom overlays (bottom nav, floating rest timer)
 * becomes tappable. Returns 0 when it is already clear. A target entirely below the viewport is only revealed when
 * `allowBelowFold` is set (an explicit Edit/Add set), so an exercise heading focused on entry is not pushed away.
 * The scroll never moves `keepTop` (the set header) above `minTop`.
 */
export function computeRevealScroll({ target, viewportHeight, overlayTops, keepTop, minTop = REST_FLOAT_MIN_CONTENT_ABOVE_PX, allowBelowFold = false }: {
  target: { top: number; bottom: number };
  viewportHeight: number;
  overlayTops: number[];
  keepTop?: number;
  minTop?: number;
  allowBelowFold?: boolean;
}) {
  if (target.top >= viewportHeight && !allowBelowFold) return 0;
  const clearBottom = Math.min(viewportHeight, ...overlayTops) - REST_FLOAT_GAP_PX;
  const needed = Math.ceil(target.bottom - clearBottom);
  if (needed <= 0) return 0;
  const allowed = typeof keepTop === "number" ? Math.max(0, Math.floor(keepTop - minTop)) : needed;
  return Math.min(needed, allowed);
}

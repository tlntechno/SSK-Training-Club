/**
 * On-screen keyboard handling for the workout screen, without hiding the rest timer or the navigation.
 * The keyboard inset is the part of the layout viewport covered at the bottom (layout height minus the visual
 * viewport's height and top offset). While it is open, the app root gets data-keyboard="open" and
 * --training-keyboard-inset, so CSS can lift the floating rest timer above the keyboard and reserve content space.
 */
export const KEYBOARD_MIN_INSET_PX = 80; // smaller differences are browser toolbars/zoom, not a keyboard

export function computeKeyboardInset({ layoutHeight, visualHeight, visualOffsetTop }: { layoutHeight: number; visualHeight: number; visualOffsetTop: number }) {
  const inset = Math.round(layoutHeight - visualHeight - Math.max(0, visualOffsetTop));
  return Number.isFinite(inset) && inset >= KEYBOARD_MIN_INSET_PX ? inset : 0;
}

type StyleTarget = {
  style: Pick<CSSStyleDeclaration, "setProperty" | "removeProperty">;
  setAttribute: (name: string, value: string) => void;
  removeAttribute: (name: string) => void;
};
type ViewportLike = Pick<EventTarget, "addEventListener" | "removeEventListener"> & { height: number; offsetTop: number };
type WindowLike = Pick<EventTarget, "addEventListener" | "removeEventListener"> & { innerHeight: number; visualViewport?: ViewportLike | null };

/** Tracks the keyboard inset on `target` until the returned cleanup runs (cleanup also clears the state). */
export function attachKeyboardInset(target: StyleTarget | null | undefined, win: WindowLike | undefined): () => void {
  const viewport = win?.visualViewport;
  if (!target || !win || !viewport) return () => {};
  const apply = () => {
    const inset = computeKeyboardInset({ layoutHeight: win.innerHeight, visualHeight: viewport.height, visualOffsetTop: viewport.offsetTop });
    if (inset > 0) {
      target.style.setProperty("--training-keyboard-inset", `${inset}px`);
      target.setAttribute("data-keyboard", "open");
    } else {
      target.style.removeProperty("--training-keyboard-inset");
      target.removeAttribute("data-keyboard");
    }
  };
  apply();
  viewport.addEventListener("resize", apply);
  viewport.addEventListener("scroll", apply);
  win.addEventListener("resize", apply);
  return () => {
    viewport.removeEventListener("resize", apply);
    viewport.removeEventListener("scroll", apply);
    win.removeEventListener("resize", apply);
    target.style.removeProperty("--training-keyboard-inset");
    target.removeAttribute("data-keyboard");
  };
}

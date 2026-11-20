import type { ReactNode, RefObject } from "react";
import { MoreBelowHint } from "./MoreBelowHint";
import "./floating-action.css";

/**
 * A floating action in the app's liquid glass (design feedback 2026-11-18: floating buttons must match the other
 * floating layers). The pane gets the shared glass body, blur, depth and specular rim from glass.css; the action
 * inside stays a flat coloured button with a concentric radius.
 *
 * - "dock": full-width pane above the tab bar, aligned with the rest panel (fixed; top-docked nav on wide screens
 *   moves it to the bottom edge). Pass one or two buttons.
 * - "round": a small round pane for an icon button; it sits in the flow (sticky to the bottom of its scroll area),
 *   so the caller's container decides where it lives.
 *
 * `moreBelow` adds the animated "more below" arrow above a dock: `true` watches the page, a ref watches that scroll
 * container.
 */
export function FloatingAction({ children, variant = "dock", label, className = "", testId, moreBelow, sticky = false }: {
  children: ReactNode;
  /** The dock sticks to the bottom of its scroll container (a full-screen dialog) instead of the viewport; the
   *  "more below" arrow then rides along just above it. */
  sticky?: boolean;
  moreBelow?: boolean | RefObject<HTMLElement | null>;
  variant?: "dock" | "round";
  /** Accessible name for the group when it holds more than one action. */
  label?: string;
  className?: string;
  testId?: string;
}) {
  // The hint is a sibling, not a child: glass inside glass would only blur the dock, not the page behind it.
  if (sticky && variant === "dock") {
    // Fixed positioning inside a dialog is measured from the dialog and scrolls away with it (design feedback
    // 2026-11-20: the arrow stayed mid-page); one sticky stack keeps the arrow on top of the dock.
    return <div className="training-floating-stack">
      {moreBelow ? <MoreBelowHint placement="stacked" container={moreBelow === true ? undefined : moreBelow} /> : null}
      <div className={`training-floating-action training-floating-action--dock ${className}`.trim()} role={label ? "group" : undefined} aria-label={label} data-testid={testId}>
        {children}
      </div>
    </div>;
  }
  return <>
    {moreBelow && variant === "dock" ? <MoreBelowHint placement="attached" container={moreBelow === true ? undefined : moreBelow} /> : null}
    <div className={`training-floating-action training-floating-action--${variant} ${className}`.trim()} role={label ? "group" : undefined} aria-label={label} data-testid={testId}>
      {children}
    </div>
  </>;
}

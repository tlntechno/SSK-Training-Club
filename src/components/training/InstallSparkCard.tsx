"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { ArrowDown, ArrowUp, Check, Copy, Download, ExternalLink, Menu, MonitorDown, MoreHorizontal, MoreVertical, PlusSquare, Smartphone, X } from "lucide-react";
import {
  detectInstallContext,
  getCapturedPrompt,
  installContextApplies,
  installPromptVersion,
  isAndroid,
  isRunningStandalone,
  showInstallPrompt,
  subscribeInstallPrompt,
  wasInstalledThisSession,
  type InstallContext,
  type InstallGuideId
} from "@/features/training/installPrompt";
import "./install-card.css";

export const INSTALL_CARD_DISMISSED_KEY = "spark-install-card-dismissed";

function readDismissed() {
  try { return localStorage.getItem(INSTALL_CARD_DISMISSED_KEY) === "1"; } catch { return false; }
}
function writeDismissed() {
  try { localStorage.setItem(INSTALL_CARD_DISMISSED_KEY, "1"); } catch { /* storage unavailable: hide for this visit only */ }
}

function currentContext(): InstallContext {
  if (typeof window === "undefined") return "unsupported";
  if (wasInstalledThisSession()) return "installed";
  return detectInstallContext({ userAgent: navigator.userAgent, standalone: isRunningStandalone(), hasPrompt: Boolean(getCapturedPrompt()), maxTouchPoints: navigator.maxTouchPoints });
}

/** Whether there is anything to offer on this device right now (used to add it as the last setup step). */
export function installCardApplies() {
  return installContextApplies(currentContext());
}

/** The install context, kept current as the browser offers or uses its install prompt or the display mode changes. */
function useInstallContext() {
  useSyncExternalStore(subscribeInstallPrompt, installPromptVersion, () => 0);
  const [, setStandaloneTick] = useState(0);
  useEffect(() => {
    const media = typeof window.matchMedia === "function" ? window.matchMedia("(display-mode: standalone)") : null;
    const onChange = () => setStandaloneTick((tick) => tick + 1);
    media?.addEventListener?.("change", onChange);
    return () => media?.removeEventListener?.("change", onChange);
  }, []);
  return currentContext();
}

/** Mounted on the client (the install state exists only in the browser). */
function useMounted() {
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => setMounted(true), 0);
    return () => window.clearTimeout(timer);
  }, []);
  return mounted;
}

/** The iOS Share button: a square with an arrow up out of it. */
function ShareIcon({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M8.5 9H6.8A1.8 1.8 0 0 0 5 10.8v8.4A1.8 1.8 0 0 0 6.8 21h10.4a1.8 1.8 0 0 0 1.8-1.8v-8.4A1.8 1.8 0 0 0 17.2 9h-1.7" />
      <path d="M12 14.5V3" />
      <path d="M8.5 6.3 12 2.8l3.5 3.5" />
    </svg>
  );
}

const Word = ({ children }: { children: string }) => <span className="training-install-card__step-word">{children}</span>;

interface GuideStep { icon: ReactNode; title: string; detail: string }
interface InstallGuide { browser: string; title: string; steps: GuideStep[]; hint?: { direction: "up" | "down"; text: string } }

/** Step-by-step install guides, one per browser, matching where each browser keeps its menu. */
const GUIDES: Record<InstallGuideId, InstallGuide> = {
  iosSafari: {
    browser: "Safari", title: "Add Spark to your Home Screen",
    steps: [
      { icon: <ShareIcon />, title: "Tap Share", detail: "In the toolbar at the bottom (top on iPad). On newer iPhones it's in the ••• menu" },
      { icon: <PlusSquare size={20} />, title: "Tap “Add to Home Screen”", detail: "Scroll down the share menu if you don't see it" },
      { icon: <Word>Add</Word>, title: "Tap Add", detail: "Top right. Spark appears on your Home Screen" }
    ],
    hint: { direction: "down", text: "Share is down here" }
  },
  iosChrome: {
    browser: "Chrome", title: "Add Spark to your Home Screen",
    steps: [
      { icon: <ShareIcon />, title: "Tap Share", detail: "In the address bar at the top right" },
      { icon: <PlusSquare size={20} />, title: "Tap “Add to Home Screen”", detail: "Scroll down the share menu if you don't see it" },
      { icon: <Word>Add</Word>, title: "Tap Add", detail: "Spark appears on your Home Screen" }
    ],
    hint: { direction: "up", text: "Share is up here" }
  },
  iosEdge: {
    browser: "Edge", title: "Add Spark to your Home Screen",
    steps: [
      { icon: <MoreHorizontal size={20} />, title: "Tap the ••• menu", detail: "In the bar at the bottom of the screen" },
      { icon: <ShareIcon />, title: "Tap Share, then “Add to Home Screen”", detail: "Scroll down the share menu if you don't see it" },
      { icon: <Word>Add</Word>, title: "Tap Add", detail: "Spark appears on your Home Screen" }
    ],
    hint: { direction: "down", text: "The menu is down here" }
  },
  iosFirefox: {
    browser: "Firefox", title: "Add Spark to your Home Screen",
    steps: [
      { icon: <Menu size={20} />, title: "Tap the ☰ menu", detail: "In the bar at the bottom of the screen" },
      { icon: <ShareIcon />, title: "Tap Share, then “Add to Home Screen”", detail: "Scroll down the share menu if you don't see it" },
      { icon: <Word>Add</Word>, title: "Tap Add", detail: "Spark appears on your Home Screen" }
    ],
    hint: { direction: "down", text: "The menu is down here" }
  },
  androidChrome: {
    browser: "Chrome", title: "Install Spark",
    steps: [
      { icon: <MoreVertical size={20} />, title: "Tap the ⋮ menu", detail: "Top right, next to the address bar" },
      { icon: <Smartphone size={20} />, title: "Tap “Add to home screen”", detail: "Some phones call it “Install app”" },
      { icon: <Word>Install</Word>, title: "Tap Install", detail: "Spark appears with your other apps" }
    ],
    hint: { direction: "up", text: "The menu is up here" }
  },
  androidSamsung: {
    browser: "Samsung Internet", title: "Install Spark",
    steps: [
      { icon: <Menu size={20} />, title: "Tap the ☰ menu", detail: "In the bar at the bottom of the screen" },
      { icon: <PlusSquare size={20} />, title: "Tap “Add page to”", detail: "Then choose Home screen" },
      { icon: <Word>Add</Word>, title: "Tap Add", detail: "Spark appears on your home screen" }
    ],
    hint: { direction: "down", text: "The menu is down here" }
  },
  androidFirefox: {
    browser: "Firefox", title: "Install Spark",
    steps: [
      { icon: <MoreVertical size={20} />, title: "Tap the ⋮ menu", detail: "Next to the address bar" },
      { icon: <Smartphone size={20} />, title: "Tap “Add app to Home screen”", detail: "Older versions call it “Install”" },
      { icon: <Word>Add</Word>, title: "Tap Add", detail: "Spark appears on your home screen" }
    ]
  },
  androidEdge: {
    browser: "Edge", title: "Install Spark",
    steps: [
      { icon: <MoreHorizontal size={20} />, title: "Tap the ••• menu", detail: "In the bar at the bottom of the screen" },
      { icon: <Smartphone size={20} />, title: "Tap “Add to phone”", detail: "Swipe the menu sideways if you don't see it" },
      { icon: <Word>Install</Word>, title: "Tap Install", detail: "Spark appears with your other apps" }
    ],
    hint: { direction: "down", text: "The menu is down here" }
  },
  desktopChrome: {
    browser: "Chrome", title: "Install Spark on this computer",
    steps: [
      { icon: <MonitorDown size={20} />, title: "Click the install icon", detail: "At the right end of the address bar" },
      { icon: <MoreVertical size={20} />, title: "No icon? Open the ⋮ menu", detail: "Cast, save and share, then “Install page as app”" },
      { icon: <Word>Install</Word>, title: "Click Install", detail: "Spark opens in its own window" }
    ]
  },
  desktopEdge: {
    browser: "Edge", title: "Install Spark on this computer",
    steps: [
      { icon: <MonitorDown size={20} />, title: "Click “App available”", detail: "The icon at the right end of the address bar" },
      { icon: <MoreHorizontal size={20} />, title: "No icon? Open the ••• menu", detail: "Apps, then “Install this site as an app”" },
      { icon: <Word>Install</Word>, title: "Click Install", detail: "Spark opens in its own window" }
    ]
  },
  macSafari: {
    browser: "Safari", title: "Add Spark to your Dock",
    steps: [
      { icon: <Word>File</Word>, title: "Open the File menu", detail: "In the menu bar at the top of the screen" },
      { icon: <PlusSquare size={20} />, title: "Choose “Add to Dock”", detail: "Or use Share in the toolbar" },
      { icon: <Word>Add</Word>, title: "Click Add", detail: "Spark opens in its own window" }
    ]
  }
};

const isGuide = (context: InstallContext): context is InstallGuideId => context in GUIDES;

export function installTitle(context: InstallContext) {
  if (context === "prompt") return "Install Spark";
  if (isGuide(context)) return GUIDES[context].title;
  return typeof navigator !== "undefined" && isAndroid(navigator.userAgent) ? "Open Spark in Chrome" : "Open Spark in Safari";
}

/** The install instructions for the browser in use: one button, a guide, or "open in your browser". */
function InstallSparkBody({ context, onInstalled }: { context: InstallContext; onInstalled?: () => void }) {
  const [copied, setCopied] = useState(false);
  const android = isAndroid(navigator.userAgent);
  const copyLink = async () => {
    const url = `${window.location.origin}/training`;
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      const field = document.createElement("textarea");
      field.value = url;
      field.setAttribute("readonly", "");
      field.style.position = "fixed";
      field.style.opacity = "0";
      document.body.appendChild(field);
      field.select();
      try { document.execCommand("copy"); } catch { /* the instructions still say where to go */ }
      field.remove();
    }
    setCopied(true);
  };

  if (context === "prompt") {
    return (
      <button type="button" className="training-primary-button training-install-card__action" data-testid="install-spark-button" onClick={() => void showInstallPrompt().then((outcome) => { if (outcome === "accepted") onInstalled?.(); })}>
        <Download size={18} />Install Spark
      </button>
    );
  }

  if (isGuide(context)) {
    const guide = GUIDES[context];
    return (
      <>
        {guide.hint?.direction === "up" ? <p className="training-install-card__toolbar-hint is-up" aria-hidden="true"><ArrowUp size={18} /><span>{guide.hint.text}</span></p> : null}
        <ol className="training-install-card__steps" data-testid="install-steps" data-browser={guide.browser}>
          {guide.steps.map((step) => (
            <li key={step.title}>
              <span className="training-install-card__step-icon">{step.icon}</span>
              <div><strong>{step.title}</strong><small>{step.detail}</small></div>
            </li>
          ))}
        </ol>
        {guide.hint?.direction === "down" ? <p className="training-install-card__toolbar-hint" aria-hidden="true"><ArrowDown size={18} /><span>{guide.hint.text}</span></p> : null}
      </>
    );
  }

  const chromeIntent = `intent://${window.location.host}/training#Intent;scheme=https;package=com.android.chrome;end`;
  return (
    <>
      <p className="training-install-card__note">
        {context === "otherBrowser"
          ? android ? "This browser can't install Spark. Open it in Chrome to add it to your home screen." : "This browser can't add Spark to the Home Screen. Copy the link and open it in Safari."
          : android
            ? "You're in an app's built-in browser, which can't install Spark. Open it in Chrome instead."
            : "You're in an app's built-in browser, which can't add Spark to the Home Screen. Tap ••• or the share menu and choose Open in Safari, or copy the link."}
      </p>
      <div className="training-install-card__buttons">
        {android ? <a className="training-primary-button training-install-card__action" href={chromeIntent} data-testid="install-open-browser"><ExternalLink size={18} />Open in Chrome</a> : null}
        <button type="button" className={android ? "training-ghost-button training-install-card__action" : "training-primary-button training-install-card__action"} data-testid="install-copy-link" onClick={() => void copyLink()}>
          {copied ? <Check size={18} /> : <Copy size={18} />}{copied ? "Link copied" : "Copy link"}
        </button>
      </div>
      {copied ? <p className="training-install-card__note" role="status">Paste it into {android ? "Chrome" : "Safari"}&apos;s address bar, then add Spark from there.</p> : null}
    </>
  );
}

function InstallSparkHeader({ context, titleId, onClose }: { context: InstallContext; titleId: string; onClose?: () => void }) {
  return (
    <header>
      {/* eslint-disable-next-line @next/next/no-img-element -- a small static app icon; image optimization would only add cost */}
      <img src="/brand/spark/spark-app-icon-ember-192.png" alt="" width={48} height={48} />
      <div>
        <span className="training-label">{isGuide(context) ? `In ${GUIDES[context].browser}` : "Spark on your home screen"}</span>
        <h2 id={titleId}>{installTitle(context)}</h2>
      </div>
      {onClose ? <button type="button" className="training-install-card__close" aria-label="Dismiss install suggestion" onClick={onClose}><X size={18} /></button> : null}
    </header>
  );
}

const WHY = "Opens full screen like an app, stays signed in, and is one tap away at the gym.";

/**
 * Install Spark as a bottom sheet that slides up (user request 2026-11-19), only when Spark isn't installed and the
 * browser has some way to install it. "Not now", the close button and tapping outside remember the choice on this
 * device unless `remember` is false (opened on purpose from Profile).
 */
export function InstallSparkSheet({ open, remember = true, onClose }: { open: boolean; remember?: boolean; onClose: () => void }) {
  const context = useInstallContext();
  const dialog = useRef<HTMLDialogElement>(null);
  const applies = installContextApplies(context);
  const visible = open && applies;

  useEffect(() => {
    const element = dialog.current;
    if (visible && element && !element.open) element.showModal();
  }, [visible]);
  useEffect(() => {
    // Installed while open (appinstalled, or accepted in the browser's dialog): nothing left to do.
    if (open && !applies) onClose();
  }, [applies, onClose, open]);

  if (!visible) return null;
  const close = () => {
    if (remember) writeDismissed();
    onClose();
  };
  return (
    <dialog
      ref={dialog}
      className="training-install-sheet"
      data-testid="install-spark-sheet"
      data-context={context}
      aria-labelledby="install-spark-sheet-title"
      onCancel={(event) => { event.preventDefault(); close(); }}
      onClick={(event) => { if (event.target === event.currentTarget) close(); }}
    >
      <section className="training-install-card training-install-sheet__panel">
        <span className="training-install-sheet__handle" aria-hidden="true" />
        <InstallSparkHeader context={context} titleId="install-spark-sheet-title" onClose={close} />
        <p className="training-install-card__why">{WHY}</p>
        <InstallSparkBody context={context} onInstalled={onClose} />
        <button type="button" className="training-ghost-button training-install-card__action" data-testid="install-not-now" onClick={close}>Not now</button>
      </section>
    </dialog>
  );
}

/**
 * Today: a slim, quiet banner instead of a sheet that pops up by itself (Pontus, 2026-11-19). Shown after the first
 * completed workout when Spark isn't installed and the user hasn't said no on this device. Tapping it opens the full
 * install sheet; the close button, or "Not now" in the sheet, hides it on this device.
 */
export function InstallSparkBanner({ eligible }: { eligible: boolean }) {
  const context = useInstallContext();
  const mounted = useMounted();
  const [open, setOpen] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [justHidden, setJustHidden] = useState(false);
  useEffect(() => {
    if (!justHidden) return;
    const timer = window.setTimeout(() => setJustHidden(false), 6000);
    return () => window.clearTimeout(timer);
  }, [justHidden]);
  if (!mounted || !eligible || !installContextApplies(context)) return null;
  // After hiding it, say where it lives so it can be found again.
  if (justHidden) return <p className="training-install-banner training-install-banner--note" role="status" data-testid="install-banner-hidden">Hidden. You can add Spark to your Home Screen any time from Profile → Settings.</p>;
  if (!open && (dismissed || readDismissed())) return null;
  return (
    <>
      <div className="training-install-banner" data-testid="install-spark-banner">
        <button type="button" className="training-install-banner__open" data-testid="install-banner-open" onClick={() => setOpen(true)}>
          <i aria-hidden="true"><Download size={16} /></i>
          <span>For the best experience, add Spark to your Home Screen</span>
        </button>
        <button type="button" className="training-install-banner__close" aria-label="Hide this tip" data-testid="install-banner-close" onClick={() => { writeDismissed(); setDismissed(true); setJustHidden(true); }}>
          <X size={16} aria-hidden="true" />
        </button>
      </div>
      <InstallSparkSheet open={open} onClose={() => { setOpen(false); if (readDismissed()) { setDismissed(true); setJustHidden(true); } }} />
    </>
  );
}

/** Profile → Settings: install Spark any time (also after "Not now"). Hidden when installed or not possible. */
export function InstallSparkSettingRow() {
  const context = useInstallContext();
  const mounted = useMounted();
  const [open, setOpen] = useState(false);
  if (!mounted || !installContextApplies(context)) return null;
  return (
    <>
      <button type="button" className="training-panel training-install-setting" data-testid="install-spark-setting" onClick={() => setOpen(true)}>
        <i aria-hidden="true"><Download size={18} /></i>
        <span><span className="training-label">App</span><strong>{installTitle(context)}</strong><small>{WHY}</small></span>
      </button>
      <InstallSparkSheet open={open} remember={false} onClose={() => setOpen(false)} />
    </>
  );
}

/** The last setup step: the same instructions inline, with "Not now" continuing setup. */
export function InstallSparkCard({ onDone }: { variant?: "onboarding"; onDone?: () => void }) {
  const context = useInstallContext();
  const mounted = useMounted();
  if (!mounted || !installContextApplies(context)) return null;
  return (
    <section className="training-panel training-install-card training-install-card--onboarding" data-testid="install-spark-card" data-context={context} aria-labelledby="install-spark-title">
      <InstallSparkHeader context={context} titleId="install-spark-title" />
      <p className="training-install-card__why">{WHY}</p>
      <InstallSparkBody context={context} onInstalled={onDone} />
      <button type="button" className="training-ghost-button training-install-card__action" data-testid="install-not-now" onClick={onDone}>Not now</button>
    </section>
  );
}

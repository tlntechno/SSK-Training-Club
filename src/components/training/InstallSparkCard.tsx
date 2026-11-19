"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { ArrowDown, Check, Copy, Download, ExternalLink, PlusSquare, X } from "lucide-react";
import {
  detectInstallContext,
  getCapturedPrompt,
  installPromptVersion,
  isAndroid,
  isRunningStandalone,
  showInstallPrompt,
  subscribeInstallPrompt,
  wasInstalledThisSession,
  type InstallContext
} from "@/features/training/installPrompt";
import "./install-card.css";

export const INSTALL_CARD_DISMISSED_KEY = "spark-install-card-dismissed";

function readDismissed() {
  try { return localStorage.getItem(INSTALL_CARD_DISMISSED_KEY) === "1"; } catch { return false; }
}
function writeDismissed() {
  try { localStorage.setItem(INSTALL_CARD_DISMISSED_KEY, "1"); } catch { /* storage unavailable: hide for this visit only */ }
}

/** Whether the card has anything to offer on this device right now (used to add it as the last setup step). */
export function installCardApplies() {
  if (typeof window === "undefined" || wasInstalledThisSession()) return false;
  const context = detectInstallContext({ userAgent: navigator.userAgent, standalone: isRunningStandalone(), hasPrompt: Boolean(getCapturedPrompt()), maxTouchPoints: navigator.maxTouchPoints });
  return context !== "installed" && context !== "unsupported";
}

/** Safari's Share button: a square with an arrow up out of it. */
function SafariShareIcon({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M8.5 9H6.8A1.8 1.8 0 0 0 5 10.8v8.4A1.8 1.8 0 0 0 6.8 21h10.4a1.8 1.8 0 0 0 1.8-1.8v-8.4A1.8 1.8 0 0 0 17.2 9h-1.7" />
      <path d="M12 14.5V3" />
      <path d="M8.5 6.3 12 2.8l3.5 3.5" />
    </svg>
  );
}

/**
 * Install Spark on the home screen (user request 2026-11-19). Shows the right path for the device: a one-tap install
 * where the browser offers it (Chrome, Edge), a three-step guide in iPhone Safari, and "open in your browser" with a
 * copy-link button inside apps like Gmail or Instagram. Hidden when Spark already runs installed, and once dismissed on
 * this device.
 */
export function InstallSparkCard({ variant = "today", onDone }: {
  /** "onboarding": the last step of setup, with a "Not now" that continues instead of a close button. */
  variant?: "today" | "onboarding";
  onDone?: () => void;
}) {
  useSyncExternalStore(subscribeInstallPrompt, installPromptVersion, () => 0);
  const [ready, setReady] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [standalone, setStandalone] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    // Read device state after mount (localStorage and display mode don't exist on the server).
    const timer = window.setTimeout(() => {
      setDismissed(variant === "today" && readDismissed());
      setStandalone(isRunningStandalone());
      setReady(true);
    }, 0);
    const media = typeof window.matchMedia === "function" ? window.matchMedia("(display-mode: standalone)") : null;
    const onChange = () => setStandalone(isRunningStandalone());
    media?.addEventListener?.("change", onChange);
    return () => { window.clearTimeout(timer); media?.removeEventListener?.("change", onChange); };
  }, [variant]);

  if (!ready) return null;
  const context: InstallContext = wasInstalledThisSession()
    ? "installed"
    : detectInstallContext({ userAgent: navigator.userAgent, standalone, hasPrompt: Boolean(getCapturedPrompt()), maxTouchPoints: navigator.maxTouchPoints });
  if (context === "installed" || context === "unsupported" || dismissed) return null;

  const dismiss = () => {
    if (variant === "today") writeDismissed();
    setDismissed(true);
    onDone?.();
  };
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
      try { document.execCommand("copy"); } catch { /* the link is still shown below */ }
      field.remove();
    }
    setCopied(true);
  };
  const android = isAndroid(navigator.userAgent);
  const chromeIntent = `intent://${window.location.host}/training#Intent;scheme=https;package=com.android.chrome;end`;

  return (
    <section className={`training-panel training-install-card training-install-card--${variant}`} data-testid="install-spark-card" data-context={context} aria-labelledby="install-spark-title">
      <header>
        {/* eslint-disable-next-line @next/next/no-img-element -- a small static app icon; image optimization would only add cost */}
        <img src="/brand/spark/spark-app-icon-carbon-192.png" alt="" width={44} height={44} />
        <div>
          <span className="training-label">Spark on your home screen</span>
          <h2 id="install-spark-title">
            {context === "prompt" ? "Install Spark" : context === "iosSafari" ? "Add Spark to your Home Screen" : android ? "Open Spark in Chrome" : "Open Spark in Safari"}
          </h2>
        </div>
        {variant === "today" ? <button type="button" className="training-install-card__close" aria-label="Dismiss install suggestion" onClick={dismiss}><X size={18} /></button> : null}
      </header>
      <p className="training-install-card__why">Opens full screen like an app, stays signed in, and is one tap away at the gym.</p>

      {context === "prompt" ? (
        <button type="button" className="training-primary-button training-install-card__action" data-testid="install-spark-button" onClick={() => void showInstallPrompt().then(() => undefined)}>
          <Download size={18} />Install Spark
        </button>
      ) : null}

      {context === "iosSafari" ? (
        <>
          <ol className="training-install-card__steps" data-testid="install-ios-steps">
            <li>
              <span className="training-install-card__step-icon"><SafariShareIcon /></span>
              <div><strong>Tap Share</strong><small>In Safari&apos;s toolbar at the bottom of the screen (top on iPad)</small></div>
            </li>
            <li>
              <span className="training-install-card__step-icon"><PlusSquare size={20} /></span>
              <div><strong>Tap &ldquo;Add to Home Screen&rdquo;</strong><small>Scroll down the share menu if you don&apos;t see it</small></div>
            </li>
            <li>
              <span className="training-install-card__step-icon training-install-card__step-icon--text">Add</span>
              <div><strong>Tap Add</strong><small>Top right. Spark appears on your Home Screen</small></div>
            </li>
          </ol>
          <p className="training-install-card__toolbar-hint" aria-hidden="true"><ArrowDown size={18} /><span>Share is down here</span></p>
        </>
      ) : null}

      {context === "inAppBrowser" || context === "iosOtherBrowser" ? (
        <>
          <p className="training-install-card__note">
            {context === "iosOtherBrowser"
              ? "On iPhone, only Safari can add Spark to the Home Screen. Copy the link and open it in Safari."
              : android
                ? "You're in an app's built-in browser, which can't install Spark. Open it in Chrome instead."
                : "You're in an app's built-in browser, which can't add Spark to the Home Screen. Tap ••• or the share menu and choose Open in Safari, or copy the link."}
          </p>
          <div className="training-install-card__buttons">
            {android && context === "inAppBrowser" ? (
              <a className="training-primary-button training-install-card__action" href={chromeIntent} data-testid="install-open-browser"><ExternalLink size={18} />Open in Chrome</a>
            ) : null}
            <button type="button" className={android && context === "inAppBrowser" ? "training-ghost-button training-install-card__action" : "training-primary-button training-install-card__action"} data-testid="install-copy-link" onClick={() => void copyLink()}>
              {copied ? <Check size={18} /> : <Copy size={18} />}{copied ? "Link copied" : "Copy link"}
            </button>
          </div>
          {copied ? <p className="training-install-card__note" role="status">Paste it into {android ? "Chrome" : "Safari"}&apos;s address bar, then add Spark from there.</p> : null}
        </>
      ) : null}

      {variant === "onboarding" ? (
        <button type="button" className="training-ghost-button training-install-card__action" data-testid="install-not-now" onClick={dismiss}>Not now</button>
      ) : null}
    </section>
  );
}

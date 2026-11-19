/**
 * Installing Spark on the home screen (user request 2026-11-19). Pure platform detection plus a tiny client store
 * for the browser's install prompt: `beforeinstallprompt` can fire right after load, long before the install card is
 * shown, so it is captured app-wide (TrainingPwaRegistrar) and kept here until the card asks for it.
 */

export type InstallContext =
  /** Already running from the home screen: nothing to show. */
  | "installed"
  /** Chrome/Edge (Android or desktop) with a captured install prompt: one button. */
  | "prompt"
  /** iPhone or iPad in Safari: Share -> Add to Home Screen -> Add. */
  | "iosSafari"
  /** iOS in another browser (Chrome, Firefox, Edge...): only Safari can add to the home screen. */
  | "iosOtherBrowser"
  /** An app's built-in browser (Gmail, Instagram, Facebook...): open the link in the real browser first. */
  | "inAppBrowser"
  /** Nothing useful to offer (desktop Safari/Firefox, or Chrome before it offers the prompt). */
  | "unsupported";

export interface InstallEnvironment {
  userAgent: string;
  /** matchMedia('(display-mode: standalone)') or navigator.standalone (iOS). */
  standalone: boolean;
  /** A beforeinstallprompt event has been captured and not used yet. */
  hasPrompt: boolean;
  /** iPadOS 13+ reports a Mac user agent; touch points tell them apart. */
  maxTouchPoints?: number;
}

const IN_APP = /FBAN|FBAV|FB_IAB|Instagram|Line\/|LinkedInApp|Snapchat|Twitter|TikTok|musical_ly|Pinterest|GSA\/|Gmail|MicroMessenger|; wv\)/i;
const IOS_OTHER_BROWSER = /CriOS|FxiOS|EdgiOS|OPiOS|OPT\/|YaBrowser|DuckDuckGo|Brave/i;

export function isIos(userAgent: string, maxTouchPoints = 0) {
  return /iPhone|iPad|iPod/i.test(userAgent) || (/Macintosh/i.test(userAgent) && maxTouchPoints > 1);
}

export function isAndroid(userAgent: string) {
  return /Android/i.test(userAgent);
}

export function detectInstallContext({ userAgent, standalone, hasPrompt, maxTouchPoints = 0 }: InstallEnvironment): InstallContext {
  if (standalone) return "installed";
  if (IN_APP.test(userAgent)) return "inAppBrowser";
  if (isIos(userAgent, maxTouchPoints)) {
    if (IOS_OTHER_BROWSER.test(userAgent)) return "iosOtherBrowser";
    // Safari always says "Safari" and "Version/"; app web views on iOS leave one of them out.
    return /Safari\//.test(userAgent) && /Version\//.test(userAgent) ? "iosSafari" : "inAppBrowser";
  }
  return hasPrompt ? "prompt" : "unsupported";
}

// ---------- Client store for the captured prompt ----------

export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice?: Promise<{ outcome: "accepted" | "dismissed"; platform?: string }>;
}

let capturedPrompt: BeforeInstallPromptEvent | null = null;
let installedThisSession = false;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((listener) => listener());

/** Called once on app start: keeps the browser's install prompt for the install card, and notes an install. */
export function listenForInstallPrompt() {
  if (typeof window === "undefined") return () => undefined;
  const onPrompt = (event: Event) => {
    event.preventDefault();
    capturedPrompt = event as BeforeInstallPromptEvent;
    notify();
  };
  const onInstalled = () => {
    capturedPrompt = null;
    installedThisSession = true;
    notify();
  };
  window.addEventListener("beforeinstallprompt", onPrompt);
  window.addEventListener("appinstalled", onInstalled);
  return () => {
    window.removeEventListener("beforeinstallprompt", onPrompt);
    window.removeEventListener("appinstalled", onInstalled);
  };
}

export function subscribeInstallPrompt(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** A number that changes whenever the prompt or install state changes (for useSyncExternalStore). */
let version = 0;
listeners.add(() => { version += 1; });
export const installPromptVersion = () => version;

export function getCapturedPrompt() {
  return capturedPrompt;
}

export function wasInstalledThisSession() {
  return installedThisSession;
}

/** Shows the browser's install dialog. The prompt can only be used once, so it is dropped afterwards. */
export async function showInstallPrompt() {
  const event = capturedPrompt;
  if (!event) return "unavailable" as const;
  capturedPrompt = null;
  notify();
  await event.prompt();
  const choice = await event.userChoice?.catch(() => undefined);
  if (choice?.outcome === "accepted") {
    installedThisSession = true;
    notify();
  }
  return choice?.outcome ?? ("shown" as const);
}

export function isRunningStandalone() {
  if (typeof window === "undefined") return false;
  const media = typeof window.matchMedia === "function" && window.matchMedia("(display-mode: standalone)").matches;
  return media || (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

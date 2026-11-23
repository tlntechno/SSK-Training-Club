/**
 * Sends errors the app runs into to the owner's admin console (2026-11-20). Best-effort and quiet: never throws,
 * never shows anything, and sends the same error at most once a minute per page.
 */
export type AppErrorKind = "crash" | "promise" | "ai" | "sync" | "api";

const recent = new Map<string, number>();
const appVersion = process.env.NEXT_PUBLIC_APP_VERSION ?? "dev";

/**
 * Noise from browsers and extensions, not from Spark. "Script error." is the browser's masked report of an error in a
 * script from another site (an extension, a content blocker): no message, no location, nothing to act on.
 */
const ignored = (message: string, detail = "") => /^script error\.?$/i.test(message.trim()) || /ResizeObserver loop|chrome-extension:|moz-extension:|safari-extension:|safari-web-extension:/i.test(`${message} ${detail}`);

export function reportAppError(kind: AppErrorKind, message: string, detail?: string) {
  if (typeof window === "undefined" || !message?.trim() || ignored(message, detail)) return;
  const id = `${kind}|${message}`;
  const now = Date.now();
  if ((recent.get(id) ?? 0) > now - 60_000) return;
  recent.set(id, now);
  try {
    void fetch("/api/training/errors", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind, message: message.slice(0, 300), detail: detail?.slice(0, 2000), route: window.location.pathname, appVersion }),
      keepalive: true
    }).catch(() => undefined);
  } catch {
    // Reporting must never cause an error of its own.
  }
}

/** Uncaught errors and unhandled promise rejections anywhere on the page. Returns a cleanup. */
export function installGlobalErrorReporting() {
  // The error's own message reads better than the event's "Uncaught Error: …".
  const onError = (event: ErrorEvent) => reportAppError("crash", (event.error instanceof Error ? event.error.message : event.message) || "Unknown error", [event.filename && `${event.filename}:${event.lineno}:${event.colno}`, event.error instanceof Error ? event.error.stack : undefined].filter(Boolean).join("\n"));
  const onRejection = (event: PromiseRejectionEvent) => {
    const reason = event.reason;
    reportAppError("promise", reason instanceof Error ? reason.message : String(reason ?? "Unhandled rejection"), reason instanceof Error ? reason.stack : undefined);
  };
  window.addEventListener("error", onError);
  window.addEventListener("unhandledrejection", onRejection);
  return () => {
    window.removeEventListener("error", onError);
    window.removeEventListener("unhandledrejection", onRejection);
  };
}

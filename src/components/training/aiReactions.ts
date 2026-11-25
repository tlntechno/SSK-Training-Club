/**
 * Reports how the user reacted to a suggestion (2026-11-25) for the admin AI-quality view: counts only, never content.
 * Fire-and-forget: never blocks or breaks the app. The calibration percentage says how well the coach knows the user.
 */
type Kind = "plan" | "nextSet" | "chat";
type Reaction = "applied" | "skipped" | "adjusted" | "good" | "tooLight" | "tooHeavy" | "choseAi" | "choseLocal" | "regenerated";

let calibrationPercent: number | undefined;
let signedIn = false;
/** Only signed-in users are counted (the endpoint needs an account). */
export function setReactionSignedIn(value: boolean) { signedIn = value; }
export function setReactionCalibration(percent: number | undefined) { calibrationPercent = percent; }

export function reportAiReaction(kind: Kind, source: "ai" | "rules", reaction: Reaction) {
  if (typeof window === "undefined" || !signedIn) return;
  try {
    void fetch("/api/training/ai-feedback", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind, source, reaction, calibrationPercent }),
      keepalive: true
    }).catch(() => undefined);
  } catch { /* best effort */ }
}

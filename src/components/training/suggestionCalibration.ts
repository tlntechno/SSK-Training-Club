/**
 * Thumbs feedback on next-set suggestions, kept on this device. Recent votes become a calibration bias:
 * > 0 = suggestions have felt too light (progress a bit more), < 0 = too heavy (progress less). The deterministic
 * suggestion scales its jumps by it and the AI receives it as context. Safety limits are never relaxed by it.
 */
export type SuggestionVerdict = "good" | "tooLight" | "tooHeavy";

export interface SuggestionVote {
  at: string;
  exerciseId: string;
  action: "applied" | "skipped";
  verdict: SuggestionVerdict;
}

const STORAGE_KEY = "ssk-training-suggestion-feedback";
const KEEP = 40;
const WINDOW = 12;

export function readSuggestionVotes(): SuggestionVote[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "[]");
    return Array.isArray(parsed) ? parsed.filter((vote) => vote && typeof vote.verdict === "string") : [];
  } catch {
    return [];
  }
}

export function recordSuggestionVote(vote: Omit<SuggestionVote, "at">) {
  try {
    const votes = [...readSuggestionVotes(), { ...vote, at: new Date().toISOString() }].slice(-KEEP);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(votes));
  } catch {
    // Storage unavailable: feedback is a nice-to-have.
  }
}

/** -3..3 from the last 12 votes: each "too light" +1, each "too heavy" -1, "good" pulls gently toward 0. */
export function computeSuggestionBias(votes: SuggestionVote[] = readSuggestionVotes()) {
  const recent = votes.slice(-WINDOW);
  const light = recent.filter((vote) => vote.verdict === "tooLight").length;
  const heavy = recent.filter((vote) => vote.verdict === "tooHeavy").length;
  const good = recent.filter((vote) => vote.verdict === "good").length;
  const raw = light - heavy;
  const damped = raw === 0 ? 0 : Math.sign(raw) * Math.max(0, Math.abs(raw) - Math.floor(good / 3));
  return Math.max(-3, Math.min(3, damped));
}

export function describeSuggestionBias(bias: number) {
  if (bias > 0) return `Recent next-set suggestions felt too light (${bias}/3): progress a bit more within the limits.`;
  if (bias < 0) return `Recent next-set suggestions felt too heavy (${Math.abs(bias)}/3): progress more conservatively.`;
  return "Recent next-set suggestions felt about right.";
}

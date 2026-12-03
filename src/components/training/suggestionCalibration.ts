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
  /** 2 for a clear miss (e.g. a cut followed by a breezy set), 1 otherwise. */
  weight?: number;
  /** "thumbs" when the user answered, "outcome" when it was read from the set they did with the suggestion. */
  source?: "thumbs" | "outcome";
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

/** Called once the votes have been moved onto their sets (synced data), so they are not counted twice. */
export function clearSuggestionVotes() {
  try { localStorage.removeItem(STORAGE_KEY); } catch { /* storage unavailable */ }
}

/** -3..3 from the last 12 votes: each "too light" +1, each "too heavy" -1, "good" pulls gently toward 0. */
export function computeSuggestionBias(votes: SuggestionVote[] = readSuggestionVotes()) {
  const recent = votes.slice(-WINDOW);
  const sum = (verdict: SuggestionVerdict) => recent.filter((vote) => vote.verdict === verdict).reduce((total, vote) => total + (vote.weight ?? 1), 0);
  const light = sum("tooLight");
  const heavy = sum("tooHeavy");
  const good = sum("good");
  const raw = light - heavy;
  const damped = raw === 0 ? 0 : Math.sign(raw) * Math.max(0, Math.abs(raw) - Math.floor(good / 3));
  return Math.max(-3, Math.min(3, damped));
}

export function describeSuggestionBias(bias: number) {
  if (bias > 0) return `Recent next-set suggestions felt too light (${bias}/3): progress a bit more within the limits.`;
  if (bias < 0) return `Recent next-set suggestions felt too heavy (${Math.abs(bias)}/3): progress more conservatively.`;
  return "Recent next-set suggestions felt about right.";
}

export interface SuggestionOutcomeInput {
  suggestedWeightKg?: number;
  suggestedReps?: number;
  weightKg?: number;
  reps: number;
  difficulty: number;
  direction: "up" | "down" | "hold";
}

/**
 * Reads how a suggestion worked from the set the user actually did with it. A clear miss becomes a weighted vote
 * on its own (a cut or hold that then felt breezy counts double: the coach was too cautious); when the user changed
 * the load a lot without an obvious verdict, `ask` says the coach should ask what was off.
 */
export function judgeSuggestionOutcome(input: SuggestionOutcomeInput): { verdict: SuggestionVerdict; weight: number } | { ask: true } | undefined {
  const { suggestedWeightKg, weightKg, difficulty, direction } = input;
  const change = typeof suggestedWeightKg === "number" && suggestedWeightKg > 0 && typeof weightKg === "number" ? (weightKg - suggestedWeightKg) / suggestedWeightKg : 0;
  const missedReps = typeof input.suggestedReps === "number" && input.reps < input.suggestedReps - 2;
  if (difficulty <= 2 && change >= -0.02) return { verdict: "tooLight", weight: direction === "up" && change < 0.1 ? 1 : 2 };
  if (difficulty >= 5 || (missedReps && change >= -0.02)) return { verdict: "tooHeavy", weight: direction === "up" ? 2 : 1 };
  if (change <= -0.1 && difficulty >= 3) return { verdict: "tooHeavy", weight: 1 };
  if (Math.abs(change) >= 0.1) return { ask: true };
  if (difficulty === 3 && Math.abs(change) < 0.05) return { verdict: "good", weight: 1 };
  return undefined;
}

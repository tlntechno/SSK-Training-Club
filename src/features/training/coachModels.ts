import type { CoachProviderMode } from "./types";

export const COACH_MODEL_LUNA = "gpt-6-luna";
export const COACH_MODEL_ASTRA = "gpt-6-astra";
export const COACH_MODEL_TERRA = COACH_MODEL_ASTRA;
export const COACH_MODEL_SOL = "gpt-6.1-sol";
/** Next-set suggestions always use Luna (2026-12-03): a small, bounded task (the server's safety band is the hard
 * limit) where answer time mid-workout matters more than depth. Sol took ~7 s per suggestion. */
export const NEXT_SET_MODEL = COACH_MODEL_LUNA;

export const COACH_MODELS = [
  { mode: "aiAssistCheap", id: COACH_MODEL_LUNA, label: "GPT-6 Luna", description: "Fast, economical coaching assistance.", inputUsdPerMillion: 0.10, cachedInputUsdPerMillion: 0.01, outputUsdPerMillion: 0.50, sourceUrl: "https://developers.openai.com/api/docs/models/gpt-6-luna", background: false },
  { mode: "aiAssistSol", id: COACH_MODEL_SOL, label: "GPT-6.1 Sol", description: "Balanced reasoning, speed, and cost for coaching.", inputUsdPerMillion: 2, cachedInputUsdPerMillion: 0.10, outputUsdPerMillion: 10, sourceUrl: "https://developers.openai.com/api/docs/models/gpt-6.1-sol", background: true },
  { mode: "aiAssistQuality", id: COACH_MODEL_ASTRA, label: "GPT-6 Astra", description: "Advanced reasoning for detailed coaching plans.", inputUsdPerMillion: 10, cachedInputUsdPerMillion: 1, outputUsdPerMillion: 50, sourceUrl: "https://developers.openai.com/api/docs/models/gpt-6-astra", background: true }
] as const;

export function normalizeCoachProviderMode(mode: unknown): CoachProviderMode {
  if (mode === "rulesOnly" || mode === "providerInterface") return "rulesOnly";
  return COACH_MODELS.find((option) => option.mode === mode)?.mode ?? "aiAssistCheap";
}

export function isBackgroundCoachMode(mode: unknown): boolean {
  return COACH_MODELS.find((option) => option.mode === mode)?.background ?? false;
}

export function getCoachModelForMode(mode?: unknown) {
  return COACH_MODELS.find((option) => option.mode === mode)?.id ?? COACH_MODEL_LUNA;
}

export function getCoachProviderName(mode?: CoachProviderMode) {
  const option = COACH_MODELS.find((option) => option.mode === mode);
  return option ? `AI assist: ${option.label}` : "Rules only";
}

export function getStoredCoachModel(mode?: CoachProviderMode) {
  return mode === "rulesOnly" || mode === "providerInterface" ? "rules" : getCoachModelForMode(mode);
}

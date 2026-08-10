import type { CoachProviderMode } from "./types";

export const COACH_MODEL_LUNA = "gpt-5.6-luna";
export const COACH_MODEL_TERRA = "gpt-5.6-terra";

export function getCoachModelForMode(mode?: CoachProviderMode) {
  return mode === "aiAssistQuality" ? COACH_MODEL_TERRA : COACH_MODEL_LUNA;
}

export function getCoachProviderName(mode?: CoachProviderMode) {
  if (mode === "aiAssistCheap") {
    return "AI assist: Luna";
  }
  if (mode === "aiAssistQuality") {
    return "AI assist: Terra";
  }
  return "Rules only";
}

export function getStoredCoachModel(mode?: CoachProviderMode) {
  return mode === "rulesOnly" || mode === "providerInterface" ? "rules" : getCoachModelForMode(mode);
}

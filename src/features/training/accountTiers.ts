/**
 * Account plans (user decision 2026-11-19): Free, Premium and Pro, assigned by an admin for now. Payment comes later;
 * prices are placeholders shown as "coming soon". Pure data, safe on client and server.
 *
 * Daily AI requests per model. A request for a model the plan doesn't include, or whose daily requests are used up,
 * steps down Astra -> Sol -> Luna. Limits can be overridden on the server with env vars (see tierModelLimits).
 */
export type AccountTier = "free" | "premium" | "pro";
export type TierModelMode = "aiAssistCheap" | "aiAssistSol" | "aiAssistQuality";
export type TierModelLimits = Record<TierModelMode, number>;

export const TIER_ORDER: AccountTier[] = ["free", "premium", "pro"];
/** Strongest model first: the order a request steps down in. */
export const TIER_MODEL_STEP_DOWN: TierModelMode[] = ["aiAssistQuality", "aiAssistSol", "aiAssistCheap"];
export const TIER_MODEL_LABELS: Record<TierModelMode, string> = { aiAssistCheap: "GPT-6 Luna", aiAssistSol: "GPT-6.1 Sol", aiAssistQuality: "GPT-6 Astra" };

export const ACCOUNT_TIERS: Record<AccountTier, { label: string; price: string; summary: string; features: string[]; limits: TierModelLimits }> = {
  free: {
    label: "Free",
    price: "Free",
    summary: "The full coach with its built-in rules, plus a few AI plans a day.",
    features: ["Daily plan, logging and progress", "3 AI requests a day with GPT-6 Luna", "Momentum quests and habits"],
    limits: { aiAssistCheap: 3, aiAssistSol: 0, aiAssistQuality: 0 }
  },
  premium: {
    label: "Premium",
    price: "59 kr / month",
    summary: "A sharper AI coach for every session.",
    features: ["Everything in Free", "10 AI requests a day with GPT-6.1 Sol", "20 a day with GPT-6 Luna"],
    limits: { aiAssistCheap: 20, aiAssistSol: 10, aiAssistQuality: 0 }
  },
  pro: {
    label: "Pro",
    price: "99 kr / month",
    summary: "The strongest model for long-term planning.",
    features: ["Everything in Premium", "3 AI requests a day with GPT-6 Astra"],
    limits: { aiAssistCheap: 20, aiAssistSol: 10, aiAssistQuality: 3 }
  }
};

/** An account's plan and today's AI use, as the server reports it (see aiAllowance in aiQuota.ts). */
export interface AccountAllowance {
  tier: AccountTier;
  baseTier: AccountTier;
  approved: boolean;
  tierUntil: string | null;
  rewardUntil: string | null;
  rewardEarned: boolean;
  limits: TierModelLimits;
  used: TierModelLimits;
  /** Totals over all models. */
  limit: number;
  usedToday: number;
  /** What gave the account its paid plan: a plan or a Premium week from the owner, or the calibration reward. */
  grant?: { id: string; kind: "plan" | "week" | "calibration"; tier: AccountTier; until: string | null; message?: string | null } | null;
}

export const CALIBRATION_REWARD_DAYS = 7;
export const CALIBRATION_REWARD_POINTS = 150;

export function isAccountTier(value: unknown): value is AccountTier {
  return value === "free" || value === "premium" || value === "pro";
}

export function higherTier(a: AccountTier, b: AccountTier): AccountTier {
  return TIER_ORDER.indexOf(a) >= TIER_ORDER.indexOf(b) ? a : b;
}

function envLimit(env: Record<string, string | undefined>, name: string, fallback: number) {
  const raw = env[name];
  const value = raw === undefined || raw.trim() === "" ? Number.NaN : Number(raw);
  return Number.isFinite(value) && value >= 0 ? Math.floor(value) : fallback;
}

/**
 * The daily requests per model for a plan. Server env overrides: TRAINING_AI_TRIAL_LIMIT (Free Luna),
 * TRAINING_AI_DAILY_LIMIT (Premium/Pro Luna), TRAINING_AI_SOL_LIMIT and TRAINING_AI_ASTRA_LIMIT.
 */
export function tierModelLimits(tier: AccountTier, env: Record<string, string | undefined> = {}): TierModelLimits {
  const base = ACCOUNT_TIERS[tier].limits;
  return {
    aiAssistCheap: envLimit(env, tier === "free" ? "TRAINING_AI_TRIAL_LIMIT" : "TRAINING_AI_DAILY_LIMIT", base.aiAssistCheap),
    aiAssistSol: base.aiAssistSol ? envLimit(env, "TRAINING_AI_SOL_LIMIT", base.aiAssistSol) : 0,
    aiAssistQuality: base.aiAssistQuality ? envLimit(env, "TRAINING_AI_ASTRA_LIMIT", base.aiAssistQuality) : 0
  };
}

/** The model a request runs on: the requested one if the plan has requests left on it, else the next one down. */
export function pickTierModel(requested: TierModelMode, limits: TierModelLimits, used: TierModelLimits): TierModelMode | null {
  const start = TIER_MODEL_STEP_DOWN.indexOf(requested);
  for (const mode of TIER_MODEL_STEP_DOWN.slice(start < 0 ? TIER_MODEL_STEP_DOWN.length - 1 : start)) {
    if (used[mode] < limits[mode]) return mode;
  }
  return null;
}

export function asTierModelMode(mode: unknown): TierModelMode {
  return mode === "aiAssistSol" || mode === "aiAssistQuality" ? mode : "aiAssistCheap";
}

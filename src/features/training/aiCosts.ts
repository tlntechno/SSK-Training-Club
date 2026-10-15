import { COACH_MODELS } from "./coachModels";
import type { CoachProviderMode } from "./types";

export const AI_PRICING_CHECKED_AT = "2026-10-15";

export const AI_COST_WORKLOADS = [
  { id: "workout", label: "Generated workout", inputTokens: [12000, 40000], outputTokens: [1500, 5000] },
  { id: "nextSet", label: "Next-set suggestion", inputTokens: [1000, 3500], outputTokens: [150, 450] },
  { id: "chat", label: "Coach chat reply", inputTokens: [12000, 42000], outputTokens: [250, 900] },
  { id: "exercise", label: "Library exercise draft", inputTokens: [2500, 9000], outputTokens: [500, 1300] }
] as const;

export type AiCostWorkload = typeof AI_COST_WORKLOADS[number]["id"];
export type AiSessionCounts = Record<AiCostWorkload, number>;

export function estimateAiCost(mode: CoachProviderMode, workload: AiCostWorkload) {
  if (mode === "rulesOnly" || mode === "providerInterface") return { low: 0, high: 0 };
  const model = COACH_MODELS.find((item) => item.mode === mode);
  if (!model) return undefined;
  const usage = AI_COST_WORKLOADS.find((item) => item.id === workload);
  if (!usage) return undefined;
  return {
    low: (usage.inputTokens[0] * model.inputUsdPerMillion + usage.outputTokens[0] * model.outputUsdPerMillion) / 1_000_000,
    high: (usage.inputTokens[1] * model.inputUsdPerMillion + usage.outputTokens[1] * model.outputUsdPerMillion) / 1_000_000
  };
}

export function estimateAiSessionCost(mode: CoachProviderMode, counts: AiSessionCounts) {
  return AI_COST_WORKLOADS.reduce((total, workload) => {
    const estimate = estimateAiCost(mode, workload.id);
    const count = Number.isFinite(counts[workload.id]) ? Math.max(0, Math.min(10000, Math.floor(counts[workload.id]))) : 0;
    return { low: total.low + (estimate?.low ?? 0) * count, high: total.high + (estimate?.high ?? 0) * count };
  }, { low: 0, high: 0 });
}

export function formatAiCostRange(estimate: { low: number; high: number } | undefined) {
  if (!estimate) return "Not priced";
  if (estimate.low === 0 && estimate.high === 0) return "$0";
  const format = (amount: number) => new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", minimumFractionDigits: amount < 0.01 ? 4 : 3, maximumFractionDigits: amount < 0.01 ? 5 : 3 }).format(amount);
  return `${format(estimate.low)} - ${format(estimate.high)}`;
}

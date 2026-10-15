"use client";

import { useState } from "react";
import { Calculator, ExternalLink } from "lucide-react";
import { COACH_MODELS } from "@/features/training/coachModels";
import { AI_COST_WORKLOADS, AI_PRICING_CHECKED_AT, estimateAiCost, estimateAiSessionCost, formatAiCostRange, type AiSessionCounts } from "@/features/training/aiCosts";
import type { CoachProviderMode } from "@/features/training/types";

export function AiCostSettings({ mode }: { mode: CoachProviderMode }) {
  const [counts, setCounts] = useState<AiSessionCounts>({ workout: 1, nextSet: 18, chat: 2, exercise: 0 });
  const selectedModel = COACH_MODELS.find((model) => model.mode === mode);
  const total = estimateAiSessionCost(mode, counts);
  return <section className="training-panel training-ai-costs" aria-label="AI cost estimates" data-testid="ai-cost-estimates">
    <div className="training-section-heading"><div><span className="training-label">AI costs</span><h3>What a session might cost</h3></div><Calculator size={22} /></div>
    <p>Estimates in USD for <strong>{selectedModel?.label ?? "local planning"}</strong>. Rates checked {AI_PRICING_CHECKED_AT}.</p>
    <dl className="training-ai-costs__workloads">{AI_COST_WORKLOADS.map((workload) => <div key={workload.id}><dt>{workload.label}</dt><dd>{formatAiCostRange(estimateAiCost(mode, workload.id))}</dd></div>)}</dl>
    <div className="training-ai-costs__session">
      <strong>Your sample session</strong>
      <div className="training-ai-costs__counts">{AI_COST_WORKLOADS.map((workload) => <label key={workload.id}><span>{workload.id === "chat" ? "Coach chat replies" : `${workload.label}s`}</span><input type="number" inputMode="numeric" min="0" max="10000" value={counts[workload.id]} aria-label={`${workload.label} count`} onChange={(event) => setCounts((current) => ({ ...current, [workload.id]: Math.max(0, Math.min(10000, Math.floor(Number(event.target.value) || 0))) }))} /></label>)}</div>
      <output aria-live="polite" aria-label="Estimated sample session cost">{formatAiCostRange(total)} <small>per session</small></output>
      <p>At 12 sessions a month: <strong>{formatAiCostRange({ low: total.low * 12, high: total.high * 12 })}</strong></p>
      <p>Assumes all these requests are allowed by your daily AI limit.</p>
    </div>
    <details className="training-inner-disclosure"><summary><span>Compare models</span><small>Same sample session</small></summary><div className="training-ai-costs__comparison">{COACH_MODELS.map((model) => <div key={model.id} data-selected={model.mode === mode}><span><strong>{model.label}</strong><small>{model.description}</small></span><b>{formatAiCostRange(estimateAiSessionCost(model.mode, counts))}</b></div>)}</div></details>
    <details className="training-inner-disclosure"><summary><span>Estimate assumptions</span><small>Token ranges and current prices</small></summary>
      <p>One request at standard API rates, without caching discounts. Input includes your training history and exercise library. Output includes reasoning tokens. Longer histories, retries, and model fallbacks can cost more; these ranges are planning estimates, not a spending limit.</p>
      <dl className="training-ai-costs__assumptions">{AI_COST_WORKLOADS.map((workload) => <div key={workload.id}><dt>{workload.label}</dt><dd>{workload.inputTokens.map((value) => value.toLocaleString("en-US")).join(" - ")} input / {workload.outputTokens.map((value) => value.toLocaleString("en-US")).join(" - ")} output tokens</dd></div>)}</dl>
      {selectedModel ? <p>Per million tokens: ${selectedModel.inputUsdPerMillion} input, ${selectedModel.outputUsdPerMillion} output.</p> : null}
      <p>Excludes tax, currency conversion, hosting, and any separately billed tools. This app uses standard text requests. Your API project&apos;s model access may vary.</p>
      <a href={selectedModel?.sourceUrl ?? "https://developers.openai.com/api/docs/pricing"} target="_blank" rel="noreferrer">OpenAI model pricing <ExternalLink size={14} /></a>
    </details>
  </section>;
}

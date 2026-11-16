import type { CoachProviderMode, NextSetCoachRequest, NextSetCoachResponse } from "../../features/training/types";

export type NextSetRouteResult = {
  ok: boolean;
  configured?: boolean;
  response?: NextSetCoachResponse;
  message?: string;
};

export type NextSetPublish = { busy: boolean; response: NextSetCoachResponse; message: string };

/**
 * Why a suggestion is requested. Saving a set only shows the free local suggestion: the provider is asked once
 * the user rates the set (debounced) or taps "Suggest next set". So Save -> Rate makes one provider request.
 */
export type NextSetTrigger = "save" | "rating" | "skip" | "manual";

export type NextSetDispatchOutcome = "local-only" | "rules-only" | "stop" | "daily-limit" | "shown" | "stale" | "fallback";

/**
 * Provider part of a next-set suggestion, with every side effect injected so the real dispatch boundary can be
 * exercised with a fake provider. Accounting: a response from a configured provider counts toward the daily
 * limit even when it arrives too late to be shown (that call was really made). A request aborted before any
 * response is not counted; the browser cannot tell whether the server had already called the provider.
 */
export async function dispatchNextSetSuggestion(deps: {
  trigger: NextSetTrigger;
  mode: CoachProviderMode;
  deterministic: NextSetCoachResponse;
  timeoutMs: number;
  dailyLimit: number;
  readDailyCount: () => number;
  incrementDailyCount: () => void;
  /** Sends the JSON body to the next-set route (the app passes the real fetch; tests pass a fake provider). */
  post: (body: string, signal: AbortSignal) => Promise<Pick<Response, "ok" | "json">>;
  signal: AbortSignal;
  buildRequest: () => NextSetCoachRequest;
  validate: (response: NextSetCoachResponse, deterministic: NextSetCoachResponse) => NextSetCoachResponse | null;
  isCurrent: (allowAborted?: boolean) => boolean;
  publish: (state: NextSetPublish) => void;
}): Promise<NextSetDispatchOutcome> {
  const { deterministic } = deps;
  if (deterministic.stopTraining) {
    deps.publish({ busy: false, response: deterministic, message: "Stop or change this movement." });
    return "stop";
  }
  if (deps.mode === "rulesOnly") {
    deps.publish({ busy: false, response: deterministic, message: "Offline suggestion ready." });
    return "rules-only";
  }
  if (deps.trigger === "save") {
    deps.publish({ busy: false, response: deterministic, message: "Rate the set to ask your coach, or tap Suggest next set." });
    return "local-only";
  }
  if (deps.readDailyCount() >= Math.max(1, deps.dailyLimit)) {
    deps.publish({ busy: false, response: deterministic, message: "Daily AI limit reached; offline suggestion shown." });
    return "daily-limit";
  }
  deps.publish({ busy: true, response: deterministic, message: "Checking next set..." });
  try {
    const response = await deps.post(JSON.stringify({ mode: deps.mode, timeoutMs: deps.timeoutMs, request: deps.buildRequest() }), deps.signal);
    const result = (await response.json()) as NextSetRouteResult;
    if (!response.ok || !result.ok || !result.response) throw new Error(result.message ?? "Next-set request failed.");
    // Count before the freshness check: a configured provider answered, so the call happened even if stale.
    if (result.configured) deps.incrementDailyCount();
    if (!deps.isCurrent()) return "stale";
    const validated = deps.validate(result.response, deterministic);
    const nextResponse = validated ? { ...validated, source: result.response.source } : deterministic;
    deps.publish({ busy: false, response: nextResponse, message: nextResponse.source === "ai" ? "AI next-set suggestion ready." : "Offline next-set suggestion ready." });
    return "shown";
  } catch {
    if (!deps.isCurrent(true)) return "stale";
    deps.publish({ busy: false, response: deterministic, message: "Offline next-set suggestion shown." });
    return "fallback";
  }
}

/**
 * After a request ended as "stale", remove only the busy placeholder it published itself (same context key, still
 * busy). A newer request's state (different key, or a newer request that superseded this one) is left alone.
 */
export function clearStaleBusySuggestion<T extends { contextKey?: string; busy: boolean }>(suggestions: Record<string, T>, entryId: string, contextKey: string): Record<string, T> {
  const current = suggestions[entryId];
  if (!current || current.contextKey !== contextKey || !current.busy) return suggestions;
  const next = { ...suggestions };
  delete next[entryId];
  return next;
}

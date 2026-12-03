export type EffortIntent = 1 | 2 | 3 | 4 | 5;

export interface EffortIntentOption {
  level: EffortIntent;
  label: string;
  caption: string;
  /** Instruction sent to the AI planner. Safety limits always win over this preference. */
  guidance: string;
}

export const DEFAULT_EFFORT_INTENT: EffortIntent = 3;

export const effortIntentOptions: readonly EffortIntentOption[] = [
  { level: 1, label: "Very light", caption: "Treat me gently today", guidance: "User asks for a very light session: easy intensity, 3+ reps in reserve, low volume, no heavy main-lift sets." },
  { level: 2, label: "Light", caption: "Easy does it", guidance: "User asks for a light session: mostly 2-3 reps in reserve, moderate volume, skip heavy top sets and hard conditioning." },
  { level: 3, label: "Moderate", caption: "Coach's call", guidance: "No effort preference: follow readiness, recent training and the current cycle." },
  { level: 4, label: "Hard", caption: "Ready to work", guidance: "User wants a hard session: prioritize strength work on muscles that are not protected, working sets at 1 rep in reserve with the last strength set taken to failure. A second session today works other muscle groups, still hard. Prefer strength over a cardio-only session when planningLimits allow it." },
  { level: 5, label: "Max", caption: "Bring the heavy iron", guidance: "User wants a max strength session: lead with a main lift for unprotected muscles at heavy intensity (lower reps, 1 rep in reserve, the last set to failure) within loadPolicy, and route around protected muscles instead of replacing the session with easy cardio. A low check-in does not make it lighter. Pain, illness, recovery and load limits still win." }
];

export function normalizeEffortIntent(value: unknown): EffortIntent {
  return typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= 5 ? value as EffortIntent : DEFAULT_EFFORT_INTENT;
}

export function getEffortIntentOption(value: unknown): EffortIntentOption {
  return effortIntentOptions[normalizeEffortIntent(value) - 1];
}

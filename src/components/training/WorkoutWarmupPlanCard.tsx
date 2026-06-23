import { Clock3 } from "lucide-react";
import type { ReactNode } from "react";
import type { WorkoutWarmupPlan } from "@/features/training/planner";

export function WorkoutWarmupPlanCard({
  plan,
  actions,
  guided = false,
  testId
}: {
  plan: WorkoutWarmupPlan;
  actions?: ReactNode;
  guided?: boolean;
  testId?: string;
}) {
  const firstStep = plan.steps[0];

  return (
    <section className={`training-warmup-card ${guided ? "training-warmup-card--guided" : ""}`} data-testid={testId}>
      <div className="training-warmup-card__heading">
        <Clock3 size={guided ? 20 : 18} />
        <div>
          <span className="training-label">{guided ? `Guided Warmup · ${plan.durationMin} min` : `Warmup · ${plan.durationMin} min`}</span>
          <strong>{plan.title}</strong>
          <p>{plan.summary}</p>
        </div>
      </div>
      <div className="training-warmup-body">
        {firstStep ? (
          <article className="training-warmup-current" data-tool={firstStep.tool}>
            <div>
              <span className="training-label">Start here</span>
              <small>{firstStep.tool} · {firstStep.dose}</small>
            </div>
            <strong>{firstStep.label}</strong>
            <p>{firstStep.cue}</p>
          </article>
        ) : null}
        <details className="training-warmup-details">
          <summary>
            <div>
              <span className="training-label">Full sequence</span>
              <strong>{plan.steps.length} warmup step{plan.steps.length === 1 ? "" : "s"}</strong>
            </div>
          </summary>
          <ol className="training-warmup-steps" aria-label="Suggested warmup steps">
            {plan.steps.map((step) => (
              <li key={step.id} className="training-warmup-step" data-tool={step.tool}>
                <small>
                  <span>{step.tool}</span>
                  {step.dose}
                </small>
                <strong>{step.label}</strong>
                <p>{step.cue}</p>
              </li>
            ))}
          </ol>
        </details>
      </div>
      {actions ? <div className="training-card-actions">{actions}</div> : null}
    </section>
  );
}

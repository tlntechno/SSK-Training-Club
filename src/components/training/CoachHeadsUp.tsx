"use client";

import { HeartHandshake } from "lucide-react";
import type { CoachHeadsUp as HeadsUp } from "@/features/training/types";
import "./coach-heads-up.css";

/**
 * The coach's one heads-up for today (2026-12-03): what it noticed (time away, a big earlier session, lifts that
 * dipped, a pain area) and what it would suggest, in a friendly no-blame tone. The user decides; nothing changes
 * until they pick "Take it a bit easier". Once answered it folds to one line with a way to change the answer.
 */
export function CoachHeadsUp({ headsUp, onAnswer }: { headsUp: HeadsUp; onAnswer: (answer: "easier" | "asPlanned") => void }) {
  if (headsUp.answer) {
    return (
      <div className="training-heads-up training-heads-up--answered" data-testid="coach-heads-up" data-answer={headsUp.answer}>
        <HeartHandshake size={16} aria-hidden="true" />
        <span>{headsUp.answer === "easier" ? "Taking it a bit easier today." : "Training as planned today."}</span>
        <button type="button" data-testid="heads-up-change" onClick={() => onAnswer(headsUp.answer === "easier" ? "asPlanned" : "easier")}>
          {headsUp.answer === "easier" ? "Train as planned instead" : "Take it easier instead"}
        </button>
      </div>
    );
  }
  return (
    <section className="training-heads-up" data-testid="coach-heads-up" aria-labelledby="coach-heads-up-title">
      <span className="training-label"><HeartHandshake size={14} aria-hidden="true" />Coach heads-up</span>
      <h3 id="coach-heads-up-title">{headsUp.title}</h3>
      <p>{headsUp.message}</p>
      <div className="training-heads-up__actions">
        <button type="button" className="training-heads-up__easier" data-testid="heads-up-easier" onClick={() => onAnswer("easier")}>Take it a bit easier</button>
        <button type="button" className="training-heads-up__planned" data-testid="heads-up-as-planned" onClick={() => onAnswer("asPlanned")}>Train as planned</button>
      </div>
    </section>
  );
}

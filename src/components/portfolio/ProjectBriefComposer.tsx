"use client";

import { useMemo, useState } from "react";
import { ArrowRight, Clipboard, CheckCircle2 } from "lucide-react";
import {
  portfolioBriefSignals,
  portfolioBriefTimelines,
  portfolioBriefTypes,
  portfolioContactEmail
} from "@/content/portfolio";

export function ProjectBriefComposer() {
  const [projectTypeId, setProjectTypeId] = useState(portfolioBriefTypes[0]?.id ?? "");
  const [timelineId, setTimelineId] = useState(portfolioBriefTimelines[0]?.id ?? "");
  const [signalId, setSignalId] = useState(portfolioBriefSignals[0]?.id ?? "");
  const [context, setContext] = useState("");
  const [copyState, setCopyState] = useState<"idle" | "copied" | "unavailable">("idle");

  const projectType = useMemo(
    () => portfolioBriefTypes.find((type) => type.id === projectTypeId) ?? portfolioBriefTypes[0],
    [projectTypeId]
  );
  const timeline = useMemo(
    () => portfolioBriefTimelines.find((option) => option.id === timelineId) ?? portfolioBriefTimelines[0],
    [timelineId]
  );
  const signal = useMemo(
    () => portfolioBriefSignals.find((option) => option.id === signalId) ?? portfolioBriefSignals[0],
    [signalId]
  );

  const trimmedContext = context.trim();
  const isReady = trimmedContext.length > 24;

  const briefText = useMemo(() => {
    if (!projectType || !timeline || !signal) {
      return "";
    }

    return [
      "Hi Pontus,",
      "",
      `I am interested in: ${projectType.value}.`,
      `Main friction: ${signal.value}`,
      `Timeline: ${timeline.value}.`,
      "",
      "Context:",
      trimmedContext || signal.prompt,
      "",
      "Useful starting point:",
      projectType.nextStep,
      "",
      "Best,"
    ].join("\n");
  }, [projectType, signal, timeline, trimmedContext]);

  if (!projectType || !timeline || !signal) {
    return null;
  }

  const mailtoHref = `mailto:${portfolioContactEmail}?subject=${encodeURIComponent(
    `Project brief: ${projectType.label}`
  )}&body=${encodeURIComponent(briefText)}`;

  async function handleCopyBrief() {
    if (!navigator.clipboard) {
      setCopyState("unavailable");
      return;
    }

    try {
      await navigator.clipboard.writeText(briefText);
      setCopyState("copied");
      window.setTimeout(() => setCopyState("idle"), 1400);
    } catch {
      setCopyState("unavailable");
    }
  }

  const copyLabel = copyState === "copied" ? "Copied" : copyState === "unavailable" ? "Copy unavailable" : "Copy brief";

  return (
    <div className="brief-composer" aria-label="Project brief composer">
      <div className="brief-composer__header">
        <p>Project brief</p>
        <h3>Shape the first message.</h3>
        <span>Choose the build, name the friction, then send Pontus a brief that already has structure.</span>
      </div>

      <fieldset>
        <legend>Build type</legend>
        <div className="brief-composer__options">
          {portfolioBriefTypes.map((type) => (
            <button
              type="button"
              key={type.id}
              data-brief-type={type.id}
              data-selected={type.id === projectType.id}
              aria-pressed={type.id === projectType.id}
              onClick={() => setProjectTypeId(type.id)}
            >
              <span>{type.label}</span>
              <small>{type.bestFor}</small>
            </button>
          ))}
        </div>
      </fieldset>

      <fieldset>
        <legend>Timeline</legend>
        <div className="brief-composer__options brief-composer__options--compact">
          {portfolioBriefTimelines.map((option) => (
            <button
              type="button"
              key={option.id}
              data-brief-timeline={option.id}
              data-selected={option.id === timeline.id}
              aria-pressed={option.id === timeline.id}
              onClick={() => setTimelineId(option.id)}
            >
              <span>{option.label}</span>
              <small>{option.note}</small>
            </button>
          ))}
        </div>
      </fieldset>

      <fieldset>
        <legend>Main friction</legend>
        <div className="brief-composer__options brief-composer__options--signals">
          {portfolioBriefSignals.map((option) => (
            <button
              type="button"
              key={option.id}
              data-brief-signal={option.id}
              data-selected={option.id === signal.id}
              aria-pressed={option.id === signal.id}
              onClick={() => setSignalId(option.id)}
            >
              <span>{option.label}</span>
              <small>{option.value}</small>
            </button>
          ))}
        </div>
      </fieldset>

      <label className="brief-composer__field">
        <span>Context</span>
        <textarea
          value={context}
          onChange={(event) => setContext(event.target.value)}
          rows={4}
          placeholder={signal.prompt}
        />
      </label>

      <div className="brief-composer__preview">
        <header>
          <span>Brief preview</span>
          <strong data-ready={isReady}>
            {isReady ? <CheckCircle2 size={15} /> : null}
            {isReady ? "Ready enough" : "Add context"}
          </strong>
        </header>
        <pre>{briefText}</pre>
      </div>

      <div className="brief-composer__next">
        <span>What Pontus will ask next</span>
        <ul>
          {projectType.questions.map((question) => (
            <li key={question}>{question}</li>
          ))}
        </ul>
      </div>

      <div className="brief-composer__summary">
        <span>{projectType.value}</span>
        <strong>{timeline.label}</strong>
      </div>

      <div className="brief-composer__actions">
        <button className="portfolio-button portfolio-button--ghost" type="button" onClick={handleCopyBrief}>
          {copyLabel} <Clipboard size={18} />
        </button>
        <a className="portfolio-button portfolio-button--accent brief-composer__cta" href={mailtoHref}>
          Send brief <ArrowRight size={18} />
        </a>
      </div>
    </div>
  );
}

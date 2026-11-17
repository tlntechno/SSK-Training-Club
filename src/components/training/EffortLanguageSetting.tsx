"use client";

import { effortLanguageOptions, setEffortLanguage, useEffortLanguage } from "./effortLanguage";

/** Profile setting: how effort targets and reps left are worded during a workout. */
export function EffortLanguageSetting() {
  const language = useEffortLanguage();
  const active = effortLanguageOptions.find((option) => option.id === language);
  return <div className="training-device-mode" data-testid="effort-language-setting">
    <span>Effort wording</span>
    <div role="group" aria-label="Effort wording">
      {effortLanguageOptions.map((option) => (
        <button key={option.id} type="button" className={language === option.id ? "is-active" : ""} aria-pressed={language === option.id} onClick={() => setEffortLanguage(option.id)}>{option.label}</button>
      ))}
    </div>
    <small>{active?.detail}</small>
  </div>;
}

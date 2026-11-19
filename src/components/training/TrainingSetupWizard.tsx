"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { ArrowLeft, ArrowRight, Check, Minus, Plus, X } from "lucide-react";
import {
  BLOCK_EXPLAINERS,
  DAY_OPTIONS,
  FOCUS_OPTIONS,
  LIMITATION_OPTIONS,
  LOCATION_OPTIONS,
  MAX_FOCUS,
  SESSION_MINUTE_OPTIONS,
  SPLIT_OPTIONS,
  VARIETY_OPTIONS,
  WEIGHT_OPTIONS,
  WHY_BLOCKS,
  answersFromProfile,
  blockWeeks,
  limitationLabels,
  suggestBlockForFocus,
  type TrainingSetupAnswers
} from "@/features/training/profileSetup";
import { REWARD_CATALOG, addCatalogReward, removeMomentumReward } from "@/features/training/gamification";
import { AssessmentIntroContent, closestAssessmentMinutes } from "./AssessmentIntro";
import type { AgeRange, GamificationState, TrainingBlockId, TrainingExperience, UserProfile } from "@/features/training/types";
import { HabitPicker } from "./Momentum";
import { InstallSparkCard, installCardApplies } from "./InstallSparkCard";
import "./setup-wizard.css";

type StepId = "basics" | "style" | "focus" | "weight" | "schedule" | "layout" | "location" | "extras" | "limits" | "variety" | "momentum" | "review" | "assessment";
const SETUP_STEPS: StepId[] = ["focus", "weight", "schedule", "layout", "location", "extras", "limits", "variety", "review"];
const ONBOARDING_STEPS: StepId[] = ["basics", "style", "focus", "weight", "schedule", "layout", "location", "extras", "limits", "variety", "momentum", "review", "assessment"];

const AGE_OPTIONS: { id: AgeRange; title: string }[] = [
  { id: "under25", title: "<25" },
  { id: "25to34", title: "25-34" },
  { id: "35to44", title: "35-44" },
  { id: "45to54", title: "45-54" },
  { id: "55plus", title: "55+" }
];
const EXPERIENCE_OPTIONS: { id: TrainingExperience; title: string; detail: string }[] = [
  { id: "new", title: "New to strength training", detail: "Less than a year, or a long break" },
  { id: "some", title: "Some experience", detail: "1-3 years of fairly regular training" },
  { id: "experienced", title: "Several years", detail: "You know the main lifts well" }
];

export interface OnboardingBasics { name: string; heightCm: number; weightKg: number; ageRange?: AgeRange; experience?: TrainingExperience }
export interface OnboardingResult { basics: OnboardingBasics; gamification: GamificationState; startAssessment: boolean; assessmentMinutes: number; ownTraining: boolean }

/** The first-login extras (accounts, user request 2026-11-19): basics, Momentum habits, and the starting point test. */
export interface OnboardingOptions {
  gamification: GamificationState;
  now: Date;
  onFinish: (answers: TrainingSetupAnswers, result: OnboardingResult) => void;
}

/** Steps with one choice: a tap moves on, so there is no Next button to tap twice (Grok round 1, 2026-11-19). */
const SINGLE_CHOICE_STEPS = new Set<StepId>(["style", "weight", "layout", "location", "variety"]);
const SETUP_DRAFT_KEY = "spark-setup-draft";

interface SetupDraft { answers: TrainingSetupAnswers; basics: OnboardingBasics; momentum: GamificationState | null; index: number; trainingStyle: "guided" | "logging"; testMinutes: number }
function readSetupDraft(): SetupDraft | null {
  try {
    const raw = localStorage.getItem(SETUP_DRAFT_KEY);
    return raw ? (JSON.parse(raw) as SetupDraft) : null;
  } catch { return null; }
}
function writeSetupDraft(draft: SetupDraft | null) {
  try {
    if (draft) localStorage.setItem(SETUP_DRAFT_KEY, JSON.stringify(draft));
    else localStorage.removeItem(SETUP_DRAFT_KEY);
  } catch { /* storage unavailable: setup still works, it just won't resume */ }
}

const validHeight = (value: number) => value >= 120 && value <= 240;
const validWeight = (value: number) => value >= 35 && value <= 300;

/**
 * Training setup wizard (user request 2026-11-18): full-screen, one question per step with tappable cards and a
 * progress bar. Nothing is saved until "Save my setup" on the last step; the block switch is only a suggestion.
 */
export function TrainingSetupWizard({ profile, activeBlockId, onClose, onSave, onboarding }: {
  profile: UserProfile;
  activeBlockId: TrainingBlockId;
  onClose: () => void;
  onSave: (answers: TrainingSetupAnswers) => void;
  /** First login: adds the basics, Momentum and starting point test steps, and finishes through onFinish. */
  onboarding?: OnboardingOptions;
}) {
  // "Mostly log my own sets" skips the starting point test step (user decision 2026-11-19).
  // First-time setup resumes where it was left after a reload or app switch (Grok round 1, 2026-11-19).
  const [draft] = useState(() => (onboarding ? readSetupDraft() : null));
  const [trainingStyle, setTrainingStyle] = useState<"guided" | "logging">(() => draft?.trainingStyle ?? "guided");
  const STEPS = onboarding ? ONBOARDING_STEPS.filter((id) => !(trainingStyle === "logging" && id === "assessment")) : SETUP_STEPS;
  const [answers, setAnswers] = useState<TrainingSetupAnswers>(() => {
    if (draft?.answers) return draft.answers;
    const initial = answersFromProfile(profile);
    // A new account picks its own focus (Grok round 2: "Move better" arrived pre-checked and led the plan).
    return onboarding && !profile.focusAreas?.length ? { ...initial, focus: [] } : initial;
  });
  const [basics, setBasics] = useState<OnboardingBasics>(() => draft?.basics ?? ({ name: profile.name ?? "", heightCm: profile.heightCm || 0, weightKg: profile.weightKg || 0, ageRange: profile.ageRange, experience: profile.experience }));
  const [momentum, setMomentum] = useState<GamificationState | null>(() => draft?.momentum ?? onboarding?.gamification ?? null);
  const [index, setIndex] = useState(() => Math.max(0, Math.min((draft?.index ?? 0), ONBOARDING_STEPS.length - 1)));
  const [direction, setDirection] = useState<"forward" | "back">("forward");
  const [returnToReview, setReturnToReview] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const advanceTimer = useRef<number | null>(null);
  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);
  useEffect(() => () => { if (advanceTimer.current) window.clearTimeout(advanceTimer.current); }, []);

  const step = STEPS[index];
  const update = (patch: Partial<TrainingSetupAnswers>) => setAnswers((current) => ({ ...current, ...patch }));
  const go = (next: number) => {
    if (advanceTimer.current) window.clearTimeout(advanceTimer.current);
    setDirection(next > index ? "forward" : "back");
    setIndex(Math.max(0, Math.min(STEPS.length - 1, next)));
    dialog.current?.scrollTo({ top: 0 });
  };
  const next = () => {
    if (returnToReview) {
      setReturnToReview(false);
      go(STEPS.indexOf("review"));
    } else {
      go(index + 1);
    }
  };
  const back = () => (index === 0 ? onClose() : go(index - 1));
  // Single-choice steps move on by themselves a moment after a tap (the choice stays visible first).
  const pickAndAdvance = (patch: Partial<TrainingSetupAnswers>, alsoDo?: () => void) => {
    update(patch);
    alsoDo?.();
    if (advanceTimer.current) window.clearTimeout(advanceTimer.current);
    advanceTimer.current = window.setTimeout(next, 320);
  };
  const edit = (target: StepId) => {
    setReturnToReview(true);
    go(STEPS.indexOf(target));
  };

  const suggested = suggestBlockForFocus(answers.focus, answers.weight);
  const basicsReady = validHeight(basics.heightCm) && validWeight(basics.weightKg);
  const canContinue = step === "focus" ? answers.focus.length > 0 : step === "basics" ? basicsReady : true;
  const [installStep, setInstallStep] = useState<boolean | null>(null);
  const [testMinutes, setTestMinutes] = useState(() => draft?.testMinutes ?? closestAssessmentMinutes(answersFromProfile(profile).sessionMin));
  useEffect(() => {
    if (onboarding) writeSetupDraft({ answers, basics, momentum, index, trainingStyle, testMinutes });
  }, [answers, basics, index, momentum, onboarding, testMinutes, trainingStyle]);
  const [ownTraining, setOwnTraining] = useState(false);
  const complete = (startAssessment: boolean, ownChoice = ownTraining) => {
    writeSetupDraft(null);
    onboarding?.onFinish(answers, { basics, gamification: momentum ?? onboarding.gamification, startAssessment, assessmentMinutes: testMinutes, ownTraining: ownChoice });
  };
  // Last step: put Spark on the home screen, when this device can (user request 2026-11-19).
  const finish = (startAssessment: boolean, ownChoice = false) => {
    setOwnTraining(ownChoice);
    if (installCardApplies()) setInstallStep(startAssessment);
    else complete(startAssessment, ownChoice);
  };
  const testProfile = { trainingLocation: answers.location, limitationAreas: answers.limitations, cardioPreferences: [...(answers.running ? ["running" as const] : []), ...(answers.crosstrainer ? ["crosstrainer" as const] : [])], runsPerWeek: answers.running ? answers.runsPerWeek : 0, preferredSessionMin: answers.sessionMin };
  const progress = (index + 1) / STEPS.length;

  return <dialog ref={dialog} className="training-setup-wizard" aria-labelledby="setup-question" data-testid={onboarding ? "onboarding" : "setup-wizard"} data-step={step} onCancel={(event) => { event.preventDefault(); onClose(); }}>
    <header className="training-setup-wizard__top">
      <button type="button" className="training-setup-wizard__icon" aria-label={index === 0 ? (onboarding ? "Finish setup later" : "Close the setup") : "Previous question"} onClick={back}>{index === 0 ? <X size={20} /> : <ArrowLeft size={20} />}</button>
      <div className="training-setup-wizard__progress" role="progressbar" aria-label="Setup progress" aria-valuemin={1} aria-valuemax={STEPS.length} aria-valuenow={index + 1} aria-valuetext={`Step ${index + 1} of ${STEPS.length}`}>
        <i style={{ transform: `scaleX(${installStep !== null ? 1 : progress})` }} />
      </div>
      <span className="training-setup-wizard__count">{installStep !== null ? "Done" : `${index + 1}/${STEPS.length}`}</span>
      {index > 0 ? <button type="button" className="training-setup-wizard__icon" aria-label={onboarding ? "Finish setup later" : "Close the setup"} onClick={onClose}><X size={20} /></button> : null}
    </header>

    {installStep !== null ? <div className="training-setup-wizard__body" data-testid="onboarding-install">
      <Question eyebrow="Last step" title="Keep Spark one tap away" hint="Add it to your home screen so it opens full screen at the gym, like an app.">
        <InstallSparkCard variant="onboarding" onDone={() => complete(installStep)} />
      </Question>
    </div> : null}
    {installStep === null ? <div key={step} className="training-setup-wizard__body" data-direction={direction}>
      {step === "basics" ? <Question eyebrow="Welcome to Spark" title="First, a little about you" hint="The coach uses this to pick starting weights and to read your progress. Only you can see it.">
        <div className="training-setup-basics">
          <label><span>Your name <small>optional</small></span><input value={basics.name} maxLength={60} autoComplete="given-name" onChange={(event) => setBasics({ ...basics, name: event.target.value })} placeholder="What should the coach call you?" /></label>
          <div className="training-setup-basics__pair">
            <label><span>Height (cm)</span><input inputMode="numeric" value={basics.heightCm || ""} onChange={(event) => setBasics({ ...basics, heightCm: Number(event.target.value.replace(/[^0-9]/g, "")) || 0 })} placeholder="180" aria-invalid={basics.heightCm > 0 && !validHeight(basics.heightCm)} /></label>
            <label><span>Weight (kg)</span><input inputMode="decimal" value={basics.weightKg || ""} onChange={(event) => setBasics({ ...basics, weightKg: Number(event.target.value.replace(",", ".").replace(/[^0-9.]/g, "")) || 0 })} placeholder="80" aria-invalid={basics.weightKg > 0 && !validWeight(basics.weightKg)} /></label>
          </div>
          {(basics.heightCm > 0 && !validHeight(basics.heightCm)) || (basics.weightKg > 0 && !validWeight(basics.weightKg)) ? <p className="training-setup-basics__error" role="alert">Check the numbers: height 120-240 cm, weight 35-300 kg.</p> : null}
        </div>
        <h3 className="training-setup-subquestion">Your age</h3>
        <div className="training-setup-chips" role="radiogroup" aria-label="Your age">
          {AGE_OPTIONS.map((option) => <button key={option.id} type="button" role="radio" aria-checked={basics.ageRange === option.id} onClick={() => setBasics({ ...basics, ageRange: option.id })}><strong>{option.title}</strong></button>)}
        </div>
        <h3 className="training-setup-subquestion">Training experience</h3>
        <div className="training-setup-cards">
          {EXPERIENCE_OPTIONS.map((option) => <Card key={option.id} radio title={option.title} detail={option.detail} selected={basics.experience === option.id} onClick={() => setBasics({ ...basics, experience: option.id })} />)}
        </div>
      </Question> : null}

      {step === "style" ? <Question eyebrow="Your way" title="How do you want to use Spark?" hint="You can change your mind later: the starting point test stays one tap away on Today.">
        <div className="training-setup-cards">
          <Card radio title="Guide me" detail="New to training, or want a plan. Spark starts with a short test so the coach learns your strength and fitness fast, then plans every session." selected={trainingStyle === "guided"} onClick={() => pickAndAdvance({}, () => setTrainingStyle("guided"))} />
          <Card radio title="Mostly log my own sets" detail="You follow your own program. The coach learns from what you log, which takes longer: usually a few weeks, depending on what you train." selected={trainingStyle === "logging"} onClick={() => pickAndAdvance({}, () => setTrainingStyle("logging"))} />
        </div>
      </Question> : null}

      {step === "focus" ? <Question eyebrow="Your focus" title="What's your main focus right now?" hint={`Pick up to ${MAX_FOCUS}. The first one leads.`}>
        <div className="training-setup-cards">
          {FOCUS_OPTIONS.map((option) => {
            const order = answers.focus.indexOf(option.id);
            const full = answers.focus.length >= MAX_FOCUS && order < 0;
            return <Card key={option.id} title={option.title} detail={option.detail} selected={order >= 0} badge={order >= 0 ? String(order + 1) : undefined} dimmed={full}
              onClick={() => update({ focus: order >= 0 ? answers.focus.filter((id) => id !== option.id) : full ? [answers.focus[0], option.id] : [...answers.focus, option.id] })} />;
          })}
        </div>
      </Question> : null}

      {step === "weight" ? <Question eyebrow="Body weight" title="What are you doing with your weight?" hint="This sets how hard the coach pushes volume and how much it protects recovery.">
        <div className="training-setup-cards">
          {WEIGHT_OPTIONS.map((option) => <Card key={option.id} radio title={option.title} detail={option.detail} selected={answers.weight === option.id} onClick={() => pickAndAdvance({ weight: option.id })} />)}
        </div>
      </Question> : null}

      {step === "schedule" ? <Question eyebrow="Schedule" title="How often can you realistically train?" hint="Count strength sessions. Runs and cardio come later.">
        <div className="training-setup-days" role="radiogroup" aria-label="Strength sessions per week">
          {DAY_OPTIONS.map((days) => <button key={days} type="button" role="radio" aria-checked={answers.daysPerWeek === days} onClick={() => update({ daysPerWeek: days })}><strong>{days}</strong><small>days a week</small></button>)}
        </div>
        <h3 className="training-setup-subquestion">How long is a normal session?</h3>
        <div className="training-setup-chips" role="radiogroup" aria-label="Normal session length">
          {SESSION_MINUTE_OPTIONS.map((minutes) => <button key={minutes} type="button" role="radio" aria-checked={answers.sessionMin === minutes} onClick={() => update({ sessionMin: minutes })}><strong>{minutes === 90 ? "90+" : minutes}</strong><small>min</small></button>)}
        </div>
        <Toggle label="Some days I train twice" detail="For example a morning run and an evening gym session. The second one is planned lighter." checked={answers.twoSessionDays} onChange={(value) => update({ twoSessionDays: value })} />
      </Question> : null}

      {step === "layout" ? <Question eyebrow="Your week" title="How do you like your week laid out?" hint="Not sure? Let the coach decide. It plans around soreness and what you trained last.">
        <div className="training-setup-cards">
          {SPLIT_OPTIONS.map((option) => <Card key={option.id} radio title={option.title} detail={option.detail} selected={answers.split === option.id} onClick={() => pickAndAdvance({ split: option.id })} />)}
        </div>
      </Question> : null}

      {step === "location" ? <Question eyebrow="Equipment" title="Where do you usually train?" hint="The coach only plans exercises you have the equipment for.">
        <div className="training-setup-cards">
          {LOCATION_OPTIONS.map((option) => <Card key={option.id} radio title={option.title} detail={option.detail} selected={answers.location === option.id} onClick={() => pickAndAdvance({ location: option.id })} />)}
        </div>
      </Question> : null}

      {step === "extras" ? <Question eyebrow="Around your training" title="What else do you do?" hint="Pick everything that's part of your week. The coach plans around it.">
        <div className="training-setup-cards">
          <Card title="Running" detail={answers.running ? `${answers.runsPerWeek} ${answers.runsPerWeek === 1 ? "run" : "runs"} a week` : "Easy runs, intervals or longer runs"} selected={answers.running} onClick={() => update({ running: !answers.running })} />
          {answers.running ? <div className="training-setup-stepper" role="group" aria-label="Runs per week">
            <span>Runs a week</span>
            <button type="button" aria-label="Fewer runs a week" disabled={answers.runsPerWeek <= 1} onClick={() => update({ runsPerWeek: answers.runsPerWeek - 1 })}><Minus size={18} /></button>
            <output aria-live="polite">{answers.runsPerWeek}</output>
            <button type="button" aria-label="More runs a week" disabled={answers.runsPerWeek >= 6} onClick={() => update({ runsPerWeek: answers.runsPerWeek + 1 })}><Plus size={18} /></button>
          </div> : null}
          <Card title="Crosstrainer after the gym" detail="Easy cardio to finish" selected={answers.crosstrainer} onClick={() => update({ crosstrainer: !answers.crosstrainer })} />
          <Card title="Kettlebell circuits" detail="AMRAPs and circuits now and then" selected={answers.kettlebellCircuits} onClick={() => update({ kettlebellCircuits: !answers.kettlebellCircuits })} />
          <Card title="Sauna" detail="After training" selected={answers.sauna} onClick={() => update({ sauna: !answers.sauna })} />
          <Card title="Cold shower or contrast" detail="Short and sometimes" selected={answers.cold} onClick={() => update({ cold: !answers.cold })} />
        </div>
      </Question> : null}

      {step === "limits" ? <Question eyebrow="Body care" title="Any old injuries or aches to go easy on?" hint="Tap the areas that need care, like an old knee injury or a cranky shoulder. The coach keeps the heaviest and riskiest moves for them out of your plans and picks gentler options. For pain today, use the daily check-in instead.">
        <div className="training-setup-areas" role="group" aria-label="Body areas to go easy on">
          {LIMITATION_OPTIONS.map((option) => <button key={option.id} type="button" aria-pressed={answers.limitations.includes(option.id)} onClick={() => update({ limitations: answers.limitations.includes(option.id) ? answers.limitations.filter((id) => id !== option.id) : [...answers.limitations, option.id] })}>{answers.limitations.includes(option.id) ? <Check size={16} aria-hidden="true" /> : null}{option.title}</button>)}
        </div>
        <label className="training-setup-note"><span>Anything the coach should know? <small>optional</small></span><textarea value={answers.limitationNote} maxLength={400} onChange={(event) => update({ limitationNote: event.target.value })} placeholder="For example: left knee clicks on deep squats." /></label>
      </Question> : null}

      {step === "variety" ? <Question eyebrow="Variety" title="How much variety do you want?" hint="Main lifts always stay so your strength can be tracked.">
        <div className="training-setup-cards">
          {VARIETY_OPTIONS.map((option) => <Card key={option.id} radio title={option.title} detail={option.detail} selected={answers.variety === option.id} onClick={() => pickAndAdvance({ variety: option.id })} />)}
        </div>
      </Question> : null}

      {step === "momentum" && momentum ? <Question eyebrow="Momentum" title="Want points for good days?" hint="Momentum gives points for check-ins, workouts, cardio and recovery. You can spend them on rewards you pick. Habits are optional: tick only the ones you want.">
        <Toggle label="Use Momentum" detail="Points and a small celebration when you finish things" checked={!momentum.preferences.momentumOff} onChange={(value) => setMomentum({ ...momentum, preferences: { ...momentum.preferences, momentumOff: !value } })} />
        {!momentum.preferences.momentumOff ? <>
          <h3 className="training-setup-subquestion">Daily habits <small>optional</small></h3>
          <HabitPicker state={momentum} now={onboarding?.now ?? new Date()} onChange={setMomentum} />
          <h3 className="training-setup-subquestion">Rewards to earn <small>optional</small></h3>
          <div className="training-setup-cards">
            {REWARD_CATALOG.map((reward) => {
              const on = momentum.rewards.some((item) => item.id === reward.id && item.enabled);
              return <Card key={reward.id} title={reward.title} detail={`${reward.cost} points${reward.repeatable ? "" : " · one time"}`} selected={on} onClick={() => setMomentum(on ? removeMomentumReward(momentum, reward.id) : addCatalogReward(momentum, reward.id, onboarding?.now))} />;
            })}
          </div>
        </> : null}
      </Question> : null}

      {step === "assessment" ? <Question eyebrow="Starting point test" title="How the starting point test works" hint="It lets the coach learn how strong and fit you are. Pick how long you have; what doesn't fit today continues next time.">
        <AssessmentIntroContent profile={testProfile} cardioNeeded continuing={false} minutes={testMinutes} onMinutes={setTestMinutes} />
        <div className="training-setup-own-training">
          <button type="button" className="training-setup-wizard__tertiary" data-testid="onboarding-own-training" onClick={() => finish(false, true)}>Skip the test, I&apos;ll follow my own training</button>
          <small className="training-setup-wizard__own-note">The coach then learns from the workouts you log. That takes longer: usually a few weeks, depending on what you train.</small>
        </div>
        <p className="training-setup-wizard__hint">After the test and a couple of normal sessions the coach knows your starting point. Get there for +150 Momentum points and a week of Premium coach.</p>
      </Question> : null}

      {step === "review" ? <Question eyebrow="Your setup" title="Here's how Spark will coach you" hint={onboarding ? "Tap Edit to change an answer. Your answers are kept on this phone until you finish." : "Tap Edit to change an answer. Nothing is saved until you save."}>
        <dl className="training-setup-summary">
          {onboarding ? <SummaryRow label="Your way" value={trainingStyle === "logging" ? "Mostly log my own sets" : "Guide me"} onEdit={() => edit("style")} /> : null}
          {onboarding ? <SummaryRow label="You" value={[basics.name, `${basics.heightCm} cm`, `${basics.weightKg} kg`, AGE_OPTIONS.find((option) => option.id === basics.ageRange)?.title, EXPERIENCE_OPTIONS.find((option) => option.id === basics.experience)?.title].filter(Boolean).join(" · ")} onEdit={() => edit("basics")} /> : null}
          <SummaryRow label="Focus" value={answers.focus.map((id) => FOCUS_OPTIONS.find((option) => option.id === id)?.title).join(", ") || "Not set"} onEdit={() => edit("focus")} />
          <SummaryRow label="Weight" value={WEIGHT_OPTIONS.find((option) => option.id === answers.weight)?.title ?? ""} onEdit={() => edit("weight")} />
          <SummaryRow label="Schedule" value={`${answers.daysPerWeek} days a week · ${answers.sessionMin === 90 ? "90+" : answers.sessionMin} min${answers.twoSessionDays ? " · some doubles" : ""}`} onEdit={() => edit("schedule")} />
          <SummaryRow label="Week" value={SPLIT_OPTIONS.find((option) => option.id === answers.split)?.title ?? ""} onEdit={() => edit("layout")} />
          <SummaryRow label="Where" value={LOCATION_OPTIONS.find((option) => option.id === answers.location)?.title ?? ""} onEdit={() => edit("location")} />
          <SummaryRow label="Also" value={[answers.running ? `running ${answers.runsPerWeek}×/week` : "", answers.crosstrainer ? "crosstrainer" : "", answers.kettlebellCircuits ? "kettlebell circuits" : "", answers.sauna ? "sauna" : "", answers.cold ? "cold showers" : ""].filter(Boolean).join(", ") || "Nothing else"} onEdit={() => edit("extras")} />
          <SummaryRow label="Go easy on" value={answers.limitations.map((id) => limitationLabels[id]).join(", ") || "Nothing"} onEdit={() => edit("limits")} />
          <SummaryRow label="Variety" value={VARIETY_OPTIONS.find((option) => option.id === answers.variety)?.title ?? ""} onEdit={() => edit("variety")} />
          {onboarding && momentum ? <SummaryRow label="Momentum" value={momentum.preferences.momentumOff ? "Off" : [`${momentum.quests.filter((quest) => quest.enabled && quest.category === "habit").length} habits`, `${momentum.rewards.filter((reward) => reward.enabled).length} rewards`].join(" · ")} onEdit={() => edit("momentum")} /> : null}
        </dl>

        <section className="training-setup-block" aria-label="Training block">
          {suggested === activeBlockId ? <>
            <h3>Your current block already fits</h3>
            <p>You&rsquo;re in <strong>{BLOCK_EXPLAINERS[activeBlockId].name}</strong>. {BLOCK_EXPLAINERS[activeBlockId].feel}</p>
          </> : <>
            <h3>Suggested: switch to {BLOCK_EXPLAINERS[suggested].name}</h3>
            <p>It matches your focus better. Compare the two:</p>
            <div className="training-setup-block__compare" role="radiogroup" aria-label="Training block">
              <BlockChoice blockId={suggested} days={answers.daysPerWeek} label={`Switch to ${BLOCK_EXPLAINERS[suggested].name}`} tag="Suggested" selected={answers.switchToBlock === suggested} onClick={() => update({ switchToBlock: suggested })} />
              <BlockChoice blockId={activeBlockId} days={answers.daysPerWeek} label={`Keep ${BLOCK_EXPLAINERS[activeBlockId].name}`} tag="Current" selected={answers.switchToBlock !== suggested} onClick={() => update({ switchToBlock: null })} />
            </div>
          </>}
          <details className="training-setup-why">
            <summary>Why train in blocks?</summary>
            <ul>{WHY_BLOCKS.map((line) => <li key={line}>{line}</li>)}</ul>
          </details>
        </section>
      </Question> : null}
    </div> : null}

    {installStep === null && SINGLE_CHOICE_STEPS.has(step) ? null : <footer className="training-setup-wizard__footer">
      {installStep !== null
        ? <button type="button" className="training-setup-wizard__primary" data-testid="onboarding-install-continue" onClick={() => complete(installStep)}>{installStep ? "Start the test" : "Done"}<ArrowRight size={20} /></button>
        : step === "assessment"
        ? <div className="training-setup-wizard__choices">
          <button type="button" className="training-setup-wizard__primary" data-testid="onboarding-start-test" onClick={() => finish(true)}><Check size={20} />Start the test now</button>
          <button type="button" className="training-setup-wizard__secondary" data-testid="onboarding-test-later" onClick={() => finish(false)}>Do it next time I train</button>
        </div>
        : step === "review" && onboarding && trainingStyle === "logging"
        ? <button type="button" className="training-setup-wizard__primary" data-testid="setup-next" onClick={() => finish(false, true)}><Check size={20} />Start using Spark</button>
        : step === "review" && onboarding
        ? <button type="button" className="training-setup-wizard__primary" data-testid="setup-next" onClick={() => go(index + 1)}>Looks good<ArrowRight size={20} /></button>
        : step === "review"
        ? <button type="button" className="training-setup-wizard__primary" data-testid="setup-save" onClick={() => onSave(answers)}><Check size={20} />Save my setup</button>
        : <button type="button" className="training-setup-wizard__primary" data-testid="setup-next" disabled={!canContinue} onClick={next}>
          {returnToReview ? "Back to summary" : step === "limits" && answers.limitations.length === 0 && !answers.limitationNote.trim() ? "Nothing to avoid" : "Continue"}<ArrowRight size={20} />
        </button>}
    </footer>}
  </dialog>;
}

function Question({ eyebrow, title, hint, children }: { eyebrow: string; title: string; hint: string; children: ReactNode }) {
  return <>
    <span className="training-setup-wizard__eyebrow">{eyebrow}</span>
    <h2 id="setup-question">{title}</h2>
    <p className="training-setup-wizard__hint">{hint}</p>
    {children}
  </>;
}

function Card({ title, detail, selected, onClick, badge, dimmed = false, radio = false }: { title: string; detail: string; selected: boolean; onClick: () => void; badge?: string; dimmed?: boolean; radio?: boolean }) {
  return <button type="button" className="training-setup-card" role={radio ? "radio" : undefined} aria-checked={radio ? selected : undefined} aria-pressed={radio ? undefined : selected} data-dimmed={dimmed || undefined} onClick={onClick}>
    <span><strong>{title}</strong><small>{detail}</small></span>
    <i aria-hidden="true">{selected ? badge ?? <Check size={17} strokeWidth={2.6} /> : null}</i>
  </button>;
}

function Toggle({ label, detail, checked, onChange }: { label: string; detail: string; checked: boolean; onChange: (value: boolean) => void }) {
  return <button type="button" className="training-setup-toggle" role="switch" aria-checked={checked} onClick={() => onChange(!checked)}>
    <span><strong>{label}</strong><small>{detail}</small></span>
    <i aria-hidden="true" />
  </button>;
}

function SummaryRow({ label, value, onEdit }: { label: string; value: string; onEdit: () => void }) {
  return <div>
    <dt>{label}</dt>
    <dd>{value}</dd>
    <button type="button" aria-label={`Edit ${label.toLowerCase()}`} onClick={onEdit}>Edit</button>
  </div>;
}

function BlockChoice({ blockId, days, label, tag, selected, onClick }: { blockId: TrainingBlockId; days: number; label: string; tag: string; selected: boolean; onClick: () => void }) {
  const block = BLOCK_EXPLAINERS[blockId];
  const weeks = blockWeeks(blockId, days);
  return <button type="button" role="radio" aria-checked={selected} aria-label={label} className="training-setup-block__choice" onClick={onClick}>
    <em>{tag}</em>
    <strong>{block.name}</strong>
    <span>{block.feel}</span>
    <small>{block.reps}</small>
    <small>About {weeks} {weeks === 1 ? "week" : "weeks"} at {days} days a week</small>
  </button>;
}

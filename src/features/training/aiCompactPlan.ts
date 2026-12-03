import { buildCoachPlanningLimits, collectWorkoutDraftIssues } from "./aiCoach";
import { CARDIO_AT_END_WHY, estimateWorkoutDuration } from "./planner";
import { getExercise } from "./seed";
import type { AmrapFinisher, CoachDraftRequest, CoachExerciseCatalogItem, CompactPlanCandidate, ExerciseEntry, RecentMuscleRecoverySummary, SessionType, TrainingContext, TrainingFocus, WorkoutSession } from "./types";

/**
 * Compact AI plan format (2026-12-03): the AI decides (which exercises, their order, what each is for today, a set
 * nudge, the session's name and the why) and the rules dose (sets, reps, reserve, load, rest), looked up from the
 * client's candidate table. Output drops from ~2,700 tokens to a few hundred, and loads can't be wrong by construction.
 */
export const COMPACT_FOCUSES: TrainingFocus[] = ["strength", "hypertrophy", "explosive", "endurance", "prehab", "recovery"];
const SESSION_TYPES: SessionType[] = ["upper strength", "lower strength", "full body", "upper volume", "lower volume", "cardio", "recovery"];
const MAX_CANDIDATES = 60;
const MAX_EXERCISES = 8;

/** The static part of the compact prompt: the same for every user and day, so it stays in OpenAI's prompt cache. */
export const COMPACT_PLAN_SYSTEM_PROMPT = [
  "You are an AI-first personal training planner for one known user. Build today's session by choosing exercises from `candidates` only.",
  "You decide: which exercises, their order (the first is the anchor), what each is for today (`focus`, one of that candidate's `focus` options), a set nudge (`setsDelta` -1, 0 or +1; +1 only where `addSet` is true), the session title and type, and a short why per exercise.",
  "You do not write sets, reps, loads, reserve or rest: the coach's rules dose every exercise from the user's full history for the focus you choose, and safety limits are applied locally.",
  "Build a coherent session: lead with a main lift when `strengthExposure` is true and the day allows it, cover `gapMuscles`, keep `protectedMuscles` light (prehab or endurance focus, never strength), and avoid repeating yesterday's main lift. Use `coachPlan` as a sensible baseline, not a whitelist: rotate suitable accessories for variety around the user's goals and the current cycle, while keeping main-lift practice stable.",
  "Match the session to `effortIntent` (1 very light ... 5 max) and `userRequest` as far as the limits allow; when a limit blocks part of the request, say so in warnings. The user's request wins over a cautious read of the data: a low check-in with a hard or max request still gets a hard session. On an easier or recovery day the user chose, during illness or re-entry, choose fewer and easier exercises.",
  "Strength focus is max strength: sets close to the limit (brutal is the target, not a problem). Hypertrophy goes to failure. A later session the same day is not lighter by default: it works muscle groups not trained earlier that day at normal effort, and is lighter only when the user chose to take it easier.",
  "Time: each candidate's `min` is its minutes as the coach doses it (cardio is its whole duration). Choose so the minutes add up to 75-100% of `timeBudgetMin` (never more) and the sets to no more than `maxTotalSets`; prefer fewer exercises done well over many, and only name extras in the title that fit.",
  "Keep the core of `coachPlan` (its cardio on a cardio day, its anchor lift on a strength day) unless today's data gives a reason not to; build around it rather than replacing it with a short accessory session.",
  "When `userPicked` is set the user chose today's session types: build that (the AMRAP in `coachPlan.thenAmrap`, if any, is already set and runs after your exercises). When `amrapFinisherOption` is offered you decide `amrapFinisher`: true adds that AMRAP after the lifts (its minutes come off `timeBudgetMin`), good when it works other muscles than today's lifting (an upper-body AMRAP after a leg day, and the other way round) or the user wants variety; false keeps a plain lifting session.",
  "Return 2-8 exercises (0 only for rest-only illness days, then say so in note). Never invent completed sets. Keep the note and each why short and practical, in a personal-trainer tone."
].join("\n");

type CompactSelection = {
  title: string;
  sessionType: string;
  note: string;
  explanation: string[];
  warnings: string[];
  exercises: Array<{ exerciseId: string; focus: string; setsDelta: number; why: string }>;
};

/** The structured-output schema, built per request so exercise ids can only be today's candidates. */
export function buildCompactPlanSchema(candidates: CompactPlanCandidate[], offerFinisher = false) {
  const ids = candidates.map((candidate) => candidate.exerciseId);
  return {
    type: "object",
    additionalProperties: false,
    required: ["title", "sessionType", "note", "explanation", "warnings", "exercises", ...(offerFinisher ? ["amrapFinisher"] : [])],
    properties: {
      ...(offerFinisher ? { amrapFinisher: { type: "boolean" } } : {}),
      title: { type: "string" },
      sessionType: { type: "string", enum: SESSION_TYPES },
      note: { type: "string" },
      explanation: { type: "array", items: { type: "string" } },
      warnings: { type: "array", items: { type: "string" } },
      exercises: {
        type: "array",
        items: {
          type: "object",
          additionalProperties: false,
          required: ["exerciseId", "focus", "setsDelta", "why"],
          properties: {
            exerciseId: { type: "string", enum: ids.length ? ids : ["none"] },
            focus: { type: "string", enum: COMPACT_FOCUSES },
            setsDelta: { type: "integer", enum: [-1, 0, 1] },
            why: { type: "string" }
          }
        }
      }
    }
  };
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);

/** Bounds the client's candidate table: known exercises only, each dose an unlogged entry for that exercise. */
export function sanitizeCompactCandidates(value: unknown, catalogIds: Set<string>): CompactPlanCandidate[] {
  if (!Array.isArray(value)) return [];
  const out: CompactPlanCandidate[] = [];
  for (const item of value.slice(0, MAX_CANDIDATES)) {
    if (!isRecord(item) || typeof item.exerciseId !== "string" || !catalogIds.has(item.exerciseId) || !isRecord(item.doses)) continue;
    const doses: CompactPlanCandidate["doses"] = {};
    for (const focus of COMPACT_FOCUSES) {
      const dose = (item.doses as Record<string, unknown>)[focus];
      if (isRecord(dose) && dose.exerciseId === item.exerciseId && Number.isInteger(dose.plannedSets) && Array.isArray(dose.targetRepRange)) {
        doses[focus] = { ...(dose as unknown as ExerciseEntry), sets: [] };
      }
    }
    const rulesFocus = COMPACT_FOCUSES.includes(item.rulesFocus as TrainingFocus) && doses[item.rulesFocus as TrainingFocus] ? item.rulesFocus as TrainingFocus : (Object.keys(doses)[0] as TrainingFocus | undefined);
    if (!rulesFocus || out.some((candidate) => candidate.exerciseId === item.exerciseId)) continue;
    const anchorSets: NonNullable<CompactPlanCandidate["anchorSets"]> = {};
    if (isRecord(item.anchorSets)) for (const [focus, sets] of Object.entries(item.anchorSets)) if (doses[focus as TrainingFocus] && Number.isInteger(sets)) anchorSets[focus as TrainingFocus] = Math.max(1, Math.min(5, sets as number));
    out.push({ exerciseId: item.exerciseId, rulesFocus, doses, ...(Object.keys(anchorSets).length ? { anchorSets } : {}), canAddSet: item.canAddSet === true });
  }
  return out;
}

type VetContext = { deterministicDraft: WorkoutSession; catalog?: CoachExerciseCatalogItem[]; recovery?: RecentMuscleRecoverySummary; trainingContext?: TrainingContext; loadContext?: Parameters<typeof collectWorkoutDraftIssues>[5] };

/** A lighter version of a dose: at least 3 in reserve, never heavy, no estimated load (only exact history keeps one). */
function soften(dose: ExerciseEntry, level: 1 | 2 | 3 = 1): ExerciseEntry {
  const keepLoad = dose.loadSource === "history" || dose.loadSource === undefined && typeof dose.recommendedWeightKg !== "number";
  const floor = level === 1 ? 3 : level === 2 ? 4 : 5;
  const rir = Math.max(dose.targetRir ?? floor, floor);
  return {
    ...dose,
    targetRir: rir,
    targetRpe: Math.min(dose.targetRpe ?? 10 - rir, 10 - rir),
    intensityZone: level === 3 ? "recovery" : level === 2 ? (dose.intensityZone === "recovery" ? "recovery" : "easy") : dose.intensityZone === "heavy" ? "moderate" : dose.intensityZone,
    ...(keepLoad ? {} : { recommendedWeightKg: undefined, recommendedPerHandKg: undefined, loadSource: undefined, weightReason: "Pick a weight you could lift for a few more reps; log it and the coach learns your level." })
  };
}

/**
 * Vets every candidate dose against the same safety checks the finished plan must pass (2026-12-03: the checks refused
 * the coach's own plan in 5 of 8 benchmark scenarios: learning limits, low days, estimated loads, pain). A failing
 * dose is softened (more in reserve, no heavy zone, no estimated load); if it still fails it is removed, and a
 * candidate with no dose left is removed. So every single choice the model can make passes on its own.
 */
export function vetCompactCandidates(candidates: CompactPlanCandidate[], context: VetContext) {
  const passes = (dose: ExerciseEntry) => !collectWorkoutDraftIssues({ ...context.deterministicDraft, exercises: [dose] }, context.deterministicDraft, context.catalog, context.recovery, context.trainingContext, context.loadContext).some((issue) => issue.exerciseId);
  let softened = 0;
  let removed = 0;
  const vetted: CompactPlanCandidate[] = [];
  for (const candidate of candidates) {
    const doses: CompactPlanCandidate["doses"] = {};
    for (const [focus, dose] of Object.entries(candidate.doses) as Array<[TrainingFocus, ExerciseEntry]>) {
      const options = [dose, soften(dose, 1), soften(dose, 2), soften(dose, 3)];
      const passing = options.find(passes);
      if (passing) { doses[focus] = passing; if (passing !== dose) softened += 1; } else removed += 1;
    }
    const focuses = Object.keys(doses) as TrainingFocus[];
    if (!focuses.length) continue;
    const rulesFocus = doses[candidate.rulesFocus] ? candidate.rulesFocus : focuses[0];
    const anchorSets: NonNullable<CompactPlanCandidate["anchorSets"]> = {};
    for (const [focus, sets] of Object.entries(candidate.anchorSets ?? {}) as Array<[TrainingFocus, number]>) {
      const dose = doses[focus];
      if (dose && passes({ ...dose, plannedSets: sets })) anchorSets[focus] = sets;
    }
    const base = doses[rulesFocus] as ExerciseEntry;
    vetted.push({ ...candidate, doses, rulesFocus, ...(Object.keys(anchorSets).length ? { anchorSets } : { anchorSets: undefined }), canAddSet: candidate.canAddSet && passes({ ...base, plannedSets: base.plannedSets + 1 }) });
  }
  return { candidates: vetted, softened, removed };
}

/**
 * What the model sees: candidates without their doses (the rules own those), today's limits and context, ordered
 * stable to dynamic for the prompt cache. The long history comes from the training ledger.
 */
export function buildCompactPlanInput(request: CoachDraftRequest, candidates: CompactPlanCandidate[], offer?: AmrapFinisher) {
  const draft = request.deterministicDraft;
  const context = request.recentSummary?.trainingContext ?? request.localDecision?.trainingContext;
  const recovery = request.recentSummary?.recentMuscleRecovery ?? request.localDecision?.recentMuscleRecovery;
  return {
    candidates: candidates.map((candidate) => {
      const exercise = getExercise(candidate.exerciseId);
      return {
        id: candidate.exerciseId,
        name: exercise?.name ?? candidate.exerciseId,
        pattern: exercise?.movementPattern,
        primary: exercise?.primaryMuscles,
        main: exercise?.mainLift === true,
        focus: Object.keys(candidate.doses),
        coachFocus: candidate.rulesFocus,
        // Minutes for the coach's dose (sets, rest, set-up), so the model can fill the time budget itself.
        min: candidate.doses[candidate.rulesFocus] && draft ? estimateWorkoutDuration({ ...draft, exercises: [candidate.doses[candidate.rulesFocus] as ExerciseEntry] }) : undefined,
        addSet: candidate.canAddSet
      };
    }),
    ...(request.trainingLedger ? { trainingLedger: request.trainingLedger } : {}),
    goals: request.profile.primaryGoals,
    cycle: request.currentCycle ? { name: request.currentCycle.name, guidance: request.currentCycle.guidance } : undefined,
    coachingNotes: request.coachingNotes?.slice(0, 5).map((note) => note.body.slice(0, 400)),
    today: {
      readinessScore: request.todayState?.readinessScore,
      effortIntent: request.readiness.effortIntent ?? 3,
      pain: request.readiness.pain,
      painAreas: request.readiness.painAreas,
      note: request.readiness.note?.slice(0, 300),
      timeBudgetMin: draft?.timeBudgetMin ?? request.readiness.timeAvailableMin,
      maxTotalSets: draft ? buildCoachPlanningLimits(draft).maxTotalSets : undefined,
      completedSessionsToday: request.todayState?.completedSessionsToday ?? 0,
      sameDayExercises: (request.sameDaySessions ?? []).flatMap((session) => session.exercises.map((entry) => entry.exerciseId)).slice(0, 20),
      lowDay: draft?.sessionType === "recovery" || draft?.exercises.every((entry) => entry.intensityZone === "easy" || entry.intensityZone === "recovery") === true,
      strengthExposure: draft?.exercises.some((entry) => entry.trainingFocus === "strength") === true,
      protectedMuscles: Array.from(new Set([...(recovery?.protectedMuscles ?? []), ...(context?.pain.protectedMuscles ?? [])])),
      gapMuscles: request.recentSummary?.underTargetMuscles,
      returnRamp: context?.returnRamp.active === true,
      illnessLevel: draft?.illnessLevel ?? context?.illness?.level ?? 0
    },
    coachPlan: draft ? { title: draft.title, sessionType: draft.sessionType, exercises: draft.exercises.map((entry) => ({ id: entry.exerciseId, focus: entry.trainingFocus, sets: entry.plannedSets })), ...(draft.finisher ? { thenAmrap: { title: draft.finisher.title, minutes: draft.finisher.durationMin, region: draft.finisher.region } } : {}) } : undefined,
    ...(request.readiness.sessionKinds?.length ? { userPicked: request.readiness.sessionKinds } : {}),
    ...(offer ? { amrapFinisherOption: { title: offer.title, minutes: offer.durationMin, region: offer.region, stations: offer.items.map((item) => getExercise(item.exerciseId)?.name ?? item.exerciseId), why: offer.reason } } : {}),
    userRequest: request.userRequest?.slice(0, 1200)
  };
}

const text = (value: unknown, max: number) => (typeof value === "string" ? value.trim().slice(0, max) : "");
const texts = (value: unknown, count: number, max: number) => (Array.isArray(value) ? value.map((item) => text(item, max)).filter(Boolean).slice(0, count) : []);

/**
 * Builds the full workout from the AI's choices and the rules' doses, fixing what can be fixed without loosening any
 * safety limit: unknown or repeated exercises are dropped, a focus or extra set today's limits don't allow falls back
 * to the coach's, and sets are trimmed to the time budget. Each fix is listed for the user (never silent).
 */
export function assembleCompactDraft(selection: unknown, candidates: CompactPlanCandidate[], deterministicDraft: WorkoutSession, offer?: AmrapFinisher): { workoutDraft: WorkoutSession; repairs: string[]; selection: CompactSelection } | null {
  if (!isRecord(selection) || !Array.isArray(selection.exercises)) return null;
  const byId = new Map(candidates.map((candidate) => [candidate.exerciseId, candidate]));
  const repairs: string[] = [];
  const seen = new Set<string>();
  const entries: ExerciseEntry[] = [];
  const picks = selection.exercises.filter(isRecord);
  for (const pick of picks) {
    if (entries.length >= MAX_EXERCISES) { repairs.push(`Kept the first ${MAX_EXERCISES} exercises.`); break; }
    const id = typeof pick.exerciseId === "string" ? pick.exerciseId : "";
    const candidate = byId.get(id);
    const name = getExercise(id)?.name ?? id;
    if (!candidate) { repairs.push("Left out an exercise that isn't among today's options."); continue; }
    if (seen.has(id)) { repairs.push(`Left out a repeat of ${name}.`); continue; }
    seen.add(id);
    let focus = pick.focus as TrainingFocus;
    if (!candidate.doses[focus]) {
      repairs.push(`${name}: kept the coach's ${candidate.rulesFocus} focus (${String(pick.focus)} isn't allowed today).`);
      focus = candidate.rulesFocus;
    }
    const dose = candidate.doses[focus];
    if (!dose) continue;
    const entry: ExerciseEntry = { ...dose, id: `${dose.id}-${entries.length}`, sets: [] };
    const base = entries.length === 0 && candidate.anchorSets?.[focus] ? candidate.anchorSets[focus] as number : dose.plannedSets;
    let delta = Math.max(-1, Math.min(1, Math.round(Number(pick.setsDelta) || 0)));
    if (delta > 0 && !candidate.canAddSet) { repairs.push(`${name}: no extra set while it's being kept light.`); delta = 0; }
    entry.plannedSets = Math.max(1, Math.min(base + 1, base + delta));
    const why = text(pick.why, 160);
    if (why) entry.whyIncluded = why;
    entry.notes = [`Focus: ${focus}.`, entry.whyIncluded, entry.whyReduced].filter(Boolean).join(" ");
    entries.push(entry);
  }
  if (!entries.length && picks.length) return null;

  // Cardio the user asked for at the end of lifting stays, whatever the AI picked (2026-12-03).
  for (const end of deterministicDraft.exercises.filter((item) => item.whyIncluded === CARDIO_AT_END_WHY && deterministicDraft.sessionType !== "cardio")) {
    if (!entries.some((item) => item.exerciseId === end.exerciseId)) entries.push({ ...end, sets: [] });
  }
  const sessionType = SESSION_TYPES.includes(selection.sessionType as SessionType) ? selection.sessionType as SessionType : deterministicDraft.sessionType;
  // The AMRAP the coach offered, when the AI chose to add it: the rules' stations and load, never the model's.
  const addFinisher = Boolean(offer && selection.amrapFinisher === true && !deterministicDraft.finisher);
  const workoutDraft: WorkoutSession = {
    ...deterministicDraft,
    title: text(selection.title, 80) || deterministicDraft.title,
    sessionType,
    completed: false,
    exercises: entries,
    ...(addFinisher && offer ? { finisher: offer, notes: [deterministicDraft.notes, `Then: ${offer.title}.`].filter(Boolean).join(" ") } : {})
  };
  const fit = () => { const minutes = estimateWorkoutDuration(workoutDraft); workoutDraft.durationMin = minutes; workoutDraft.estimatedDurationMin = minutes; return minutes; };
  const cap = typeof deterministicDraft.timeBudgetMin === "number" && addFinisher && offer ? Math.max(20, deterministicDraft.timeBudgetMin - offer.durationMin) : deterministicDraft.timeBudgetMin;
  if (typeof cap === "number" && cap > 0 && fit() > cap + 2) {
    // Take a set off the last accessories first, then drop the last exercise, never the anchor.
    while (fit() > cap + 2) {
      const trimmable = [...workoutDraft.exercises].slice(1).reverse().find((item) => item.plannedSets > 1);
      if (trimmable) { trimmable.plannedSets -= 1; continue; }
      if (workoutDraft.exercises.length <= 1) break;
      workoutDraft.exercises = workoutDraft.exercises.slice(0, -1);
    }
    repairs.push(`Trimmed sets to fit ${cap} minutes.`);
  }
  // Today's volume cap (lower on low days): take sets off the last accessories, never the anchor.
  const maxSets = buildCoachPlanningLimits(deterministicDraft).maxTotalSets;
  const totalSets = () => workoutDraft.exercises.reduce((total, item) => total + item.plannedSets, 0);
  if (totalSets() > maxSets) {
    while (totalSets() > maxSets) {
      const trimmable = [...workoutDraft.exercises].slice(1).reverse().find((item) => item.plannedSets > 1);
      if (trimmable) { trimmable.plannedSets -= 1; continue; }
      if (workoutDraft.exercises.length <= 1) break;
      workoutDraft.exercises = workoutDraft.exercises.slice(0, -1);
    }
    repairs.push(`Trimmed to ${maxSets} sets, today's volume limit.`);
  }
  fit();
  return {
    workoutDraft,
    repairs: Array.from(new Set(repairs)).slice(0, 6),
    selection: { title: text(selection.title, 80), sessionType, note: text(selection.note, 600), explanation: texts(selection.explanation, 6, 240), warnings: texts(selection.warnings, 6, 240), exercises: [] }
  };
}

/** The full response shape the existing validators and screens expect, from a compact plan. */
export function compactPlanResponse(assembled: NonNullable<ReturnType<typeof assembleCompactDraft>>) {
  const { selection, workoutDraft } = assembled;
  const explanation = selection.explanation.length ? selection.explanation : ["Built from your check-in, recent training and the current cycle."];
  return {
    source: "ai" as const,
    confidence: 0.8,
    note: selection.note || undefined,
    explanation,
    warnings: selection.warnings,
    unchangedRuleAcknowledgements: [],
    substitutions: [],
    proposal: {
      summary: selection.note || workoutDraft.title || "Today's session",
      confidence: "medium" as const,
      recommendedAction: workoutDraft.exercises.length ? "start_plan" as const : "rest" as const,
      planEdits: [],
      alternativeOptions: [],
      explanation,
      cautions: selection.warnings,
      motivation: "",
      followUpQuestion: null,
      shouldApplyAutomatically: false as const
    },
    workoutDraft
  };
}

/**
 * Feedback for the one re-run: what was wrong, per exercise, with what today allows, so the model fixes exactly that.
 */
export function compactRetryFeedback(issues: Array<{ exerciseId?: string; issue: string }>, candidates: CompactPlanCandidate[], describe: (issue: string) => string, previous: unknown) {
  const byId = new Map(candidates.map((candidate) => [candidate.exerciseId, candidate]));
  const lines = issues.slice(0, 8).map(({ exerciseId, issue }) => {
    if (!exerciseId) return `- The session as a whole: ${describe(issue)} (${issue}).`;
    const candidate = byId.get(exerciseId);
    const name = getExercise(exerciseId)?.name ?? exerciseId;
    const allowed = candidate ? ` Allowed focus for it today: ${Object.keys(candidate.doses).join(", ")}.` : "";
    return `- ${name} (${exerciseId}): ${describe(issue)} (${issue}).${allowed}`;
  });
  const previousIds = isRecord(previous) && Array.isArray(previous.exercises) ? previous.exercises.filter(isRecord).map((pick) => `${String(pick.exerciseId)}:${String(pick.focus)}:${String(pick.setsDelta)}`).join(", ") : "";
  return [
    "Your previous plan failed the coach's safety checks:",
    ...lines,
    previousIds ? `Your previous choices (id:focus:setsDelta): ${previousIds}.` : "",
    "Return a corrected plan. Change only what failed: replace or lighten those exercises (another candidate, a lighter allowed focus, or fewer sets), and keep the rest of your plan."
  ].filter(Boolean).join("\n");
}

/** Bounds a client-sent AMRAP (offer or finisher): known exercises, sane reps, bell and minutes; undefined otherwise. */
export function sanitizeAmrapFinisher(value: unknown, catalogIds: Set<string>): AmrapFinisher | undefined {
  if (!isRecord(value) || !Array.isArray(value.items)) return undefined;
  const items = value.items.filter(isRecord).slice(0, 10).flatMap((item) => {
    if (typeof item.exerciseId !== "string" || !catalogIds.has(item.exerciseId)) return [];
    const reps = Math.round(Number(item.reps));
    if (!Number.isFinite(reps) || reps < 1 || reps > 60) return [];
    const weightKg = typeof item.weightKg === "number" && Number.isFinite(item.weightKg) && item.weightKg > 0 && item.weightKg <= 64 ? item.weightKg : undefined;
    return [{ exerciseId: item.exerciseId, reps, ...(weightKg !== undefined ? { weightKg } : {}), ...(typeof item.note === "string" ? { note: item.note.slice(0, 40) } : {}) }];
  });
  const durationMin = Math.round(Number(value.durationMin));
  if (items.length < 2 || !Number.isFinite(durationMin) || durationMin < 5 || durationMin > 40) return undefined;
  const region = value.region === "upper" || value.region === "lower" ? value.region : "full";
  const source = value.source === "last" || value.source === "template" ? value.source : "coach";
  return { title: text(value.title, 60) || `${durationMin}-min AMRAP`, durationMin, region, items, ...(text(value.reason, 200) ? { reason: text(value.reason, 200) } : {}), source };
}

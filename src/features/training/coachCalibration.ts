/**
 * "Coach is learning you" (user request 2026-11-19): how much the coach knows about a user's strength in every movement
 * pattern and their fitness, as a percent, a checklist, and an estimate of how many workouts are left. About a week of
 * normal training (the starting point test plus a couple of sessions) gets a new user to 100%. Pure: runs in the app and
 * on the server (the calibration reward is checked there).
 */
import { assessmentPatternLabels, assessmentPatterns } from "./assessment";
import { ASSESSMENT_PATTERNS, CALIBRATION_WINDOW_DAYS, ratedPatternDays } from "./calibrationBasics";
import type { CardioSession, Exercise, MovementPattern, ReadinessCheckIn, SetEntry, UserProfile, WorkoutSession } from "./types";

export { CALIBRATION_WINDOW_DAYS, isRatedSet } from "./calibrationBasics";
export const CALIBRATION_CHECK_INS = 3;
/** The main patterns that need a second rated exposure on another day before their level counts as confirmed. */
export const CONFIRM_PATTERNS: MovementPattern[] = ["squat", "hinge", "horizontalPush", "horizontalPull"];
/** A normal session covers about this many patterns. */
const PATTERNS_PER_SESSION = 4;
/** A self-chosen session isn't built to fill gaps, so it measures fewer new patterns. */
const OWN_TRAINING_PATTERNS_PER_SESSION = 2;

export type CalibrationItemId = "assessment" | "strength" | "confirmed" | "fitness" | "basics";

export interface CalibrationItem {
  id: CalibrationItemId;
  label: string;
  weight: number;
  /** 0-1. */
  progress: number;
  done: boolean;
  detail: string;
}

export interface CoachCalibration {
  percent: number;
  level: "learning" | "calibrated";
  workoutsLeft: number;
  items: CalibrationItem[];
  nextStep: string;
  /** Patterns the coach has no rated set for yet, and main patterns still waiting for a second day. */
  unmappedPatterns: MovementPattern[];
  unconfirmedPatterns: MovementPattern[];
  assessmentDone: boolean;
  /** At least one starting point test session is done; the rest of the test continues with `testPatternsLeft`. */
  assessmentStarted: boolean;
  testPatternsLeft: MovementPattern[];
  fitnessDone: boolean;
  /** Learning only from the user's own training (no starting point test). */
  ownTraining: boolean;
}

export interface CalibrationInput {
  profile: Pick<UserProfile, "heightCm" | "weightKg" | "trainingLocation" | "limitationAreas" | "preferredSessionMin" | "calibrationMode">;
  workouts: WorkoutSession[];
  cardio: CardioSession[];
  readiness: ReadinessCheckIn[];
}

const isRatedCardioSet = (set: SetEntry) => Boolean((set.durationMin ?? 0) > 0 && (set.distanceMeters || set.watts) && (typeof set.effort === "number" || typeof set.rpe === "number"));
const isRatedCardioSession = (session: CardioSession) => Boolean(session.durationMin > 0 && session.rpe > 0 && (session.distanceMeters || session.distanceKm || session.watts || session.paceMinPerKm));

export function getCoachCalibration(input: CalibrationInput, catalog: Exercise[], now = new Date()): CoachCalibration {
  const byId = new Map(catalog.map((exercise) => [exercise.id, exercise]));
  const since = now.getTime() - CALIBRATION_WINDOW_DAYS * 86_400_000;
  const recent = (iso: string) => {
    const time = Date.parse(iso);
    return Number.isFinite(time) && time >= since && time <= now.getTime() + 86_400_000;
  };
  const completed = input.workouts.filter((workout) => workout.completed);
  const assessmentStarted = completed.some((workout) => workout.purpose === "assessment");

  const daysByPattern = ratedPatternDays(completed, byId, now);
  const workoutCardio = completed.some((workout) => workout.exercises.some((entry) => byId.get(entry.exerciseId)?.category === "cardio" && entry.sets.some((set) => recent(set.completedAt ?? workout.completedAt ?? workout.date) && isRatedCardioSet(set))));

  const testable = assessmentPatterns(input.profile, catalog);
  const patterns = testable.length ? testable : ASSESSMENT_PATTERNS;
  const unmappedPatterns = patterns.filter((pattern) => !daysByPattern.get(pattern)?.size);
  const mainPatterns = CONFIRM_PATTERNS.filter((pattern) => patterns.includes(pattern));
  const unconfirmedPatterns = mainPatterns.filter((pattern) => (daysByPattern.get(pattern)?.size ?? 0) < 2);
  // The test can be split over several sessions (design feedback 2026-11-19): it is done once every pattern is
  // measured. A training history that already measures and confirms every pattern counts as done too.
  const assessmentDone = unmappedPatterns.length === 0 && (assessmentStarted || unconfirmedPatterns.length === 0);
  const fitnessDone = workoutCardio || input.cardio.some((session) => recent(session.date) && isRatedCardioSession(session));
  const checkIns = input.readiness.filter((checkIn) => recent(checkIn.date)).length;
  const basicsDone = input.profile.heightCm > 0 && input.profile.weightKg > 0;

  // Own training (user decision 2026-11-19): no starting point test, the coach learns only from logged workouts. The
  // test item drops out and its weight moves to strength, confirmation and fitness. Skipping a test that was already
  // started keeps what it measured (2026-11-20: people who have trained for years shouldn't need the test).
  const ownTraining = input.profile.calibrationMode === "ownTraining";
  const mappedShare = (patterns.length - unmappedPatterns.length) / patterns.length;
  const confirmedShare = mainPatterns.length ? (mainPatterns.length - unconfirmedPatterns.length) / mainPatterns.length : 1;
  const checkInShare = Math.min(checkIns, CALIBRATION_CHECK_INS) / CALIBRATION_CHECK_INS;
  const allItems: CalibrationItem[] = [
    {
      id: "assessment", label: "Starting point test", weight: 25, progress: assessmentDone ? 1 : assessmentStarted ? mappedShare : 0, done: assessmentDone,
      detail: assessmentDone
        ? assessmentStarted ? "Done" : "Covered by your training history"
        : assessmentStarted
          ? `${unmappedPatterns.length} of ${patterns.length} movements left. It continues next time you train`
          : "One full-body session, or split over a few shorter ones"
    },
    {
      id: "strength", label: "Strength in every muscle group", weight: ownTraining ? 50 : 35, progress: mappedShare, done: unmappedPatterns.length === 0,
      detail: unmappedPatterns.length ? `${patterns.length - unmappedPatterns.length} of ${patterns.length} measured. Still to log: ${unmappedPatterns.map((pattern) => assessmentPatternLabels[pattern].split(" (")[0].toLowerCase()).join(", ")}` : `All ${patterns.length} movement patterns measured`
    },
    {
      id: "confirmed", label: "Strength confirmed on a second day", weight: ownTraining ? 20 : 15, progress: confirmedShare, done: unconfirmedPatterns.length === 0,
      detail: unconfirmedPatterns.length ? `${mainPatterns.length - unconfirmedPatterns.length} of ${mainPatterns.length} confirmed: ${unconfirmedPatterns.map((pattern) => assessmentPatternLabels[pattern].split(" (")[0].toLowerCase()).join(", ")} need another day` : "Squat, hinge, press and row confirmed"
    },
    { id: "fitness", label: "Fitness level", weight: ownTraining ? 20 : 15, progress: fitnessDone ? 1 : 0, done: fitnessDone, detail: fitnessDone ? "Measured" : "A steady cardio piece with time, distance or watts, and effort" },
    {
      id: "basics", label: "Body basics and check-ins", weight: 10, progress: (basicsDone ? 0.4 : 0) + 0.6 * checkInShare, done: basicsDone && checkIns >= CALIBRATION_CHECK_INS,
      detail: [basicsDone ? "Height and weight added" : "Add your height and weight", `${Math.min(checkIns, CALIBRATION_CHECK_INS)} of ${CALIBRATION_CHECK_INS} check-ins`].join(" · ")
    }
  ];
  const items = allItems.filter((item) => !(ownTraining && item.id === "assessment"));
  const percent = Math.min(100, Math.round(items.reduce((total, item) => total + item.weight * item.progress, 0)));
  const allDone = items.every((item) => item.done);

  // One workout ticks off several items at once, so the estimate is the largest need, not the sum.
  // The test's remaining movements take as many sessions as the user's usual session length allows (about 6 minutes
  // a lift after an 8-minute warm-up); the main patterns then need one more day to confirm.
  const testPerSession = Math.max(1, Math.floor(((input.profile.preferredSessionMin ?? 60) - 8) / 6));
  const confirmNeed = Math.ceil(unconfirmedPatterns.length / PATTERNS_PER_SESSION);
  // Without the test, a normal session covers fewer of the missing patterns, so the estimate is longer.
  const trainingNeed = ownTraining
    ? Math.max(Math.ceil(unmappedPatterns.length / OWN_TRAINING_PATTERNS_PER_SESSION), confirmNeed + (unmappedPatterns.length ? 1 : 0))
    : assessmentDone
    ? Math.max(Math.ceil(unmappedPatterns.length / PATTERNS_PER_SESSION), confirmNeed)
    : Math.max(1, Math.ceil(unmappedPatterns.length / testPerSession)) + (confirmNeed > 0 ? 1 : 0);
  const checkInNeed = Math.max(0, CALIBRATION_CHECK_INS - checkIns);
  const workoutsLeft = allDone ? 0 : Math.max(trainingNeed, checkInNeed, fitnessDone ? 0 : 1);

  const nextStep = allDone
    ? "The coach knows your starting point. Plans and weights now build on your own numbers."
    : ownTraining && !basicsDone
      ? "Add your height and weight in Profile."
      : ownTraining && unmappedPatterns.length
      ? `Train as usual and log weight, reps and reps left. Still to learn: ${unmappedPatterns.slice(0, 3).map((pattern) => assessmentPatternLabels[pattern].split(" (")[0].toLowerCase()).join(", ")}${unmappedPatterns.length > 3 ? " and more" : ""}.`
      : !assessmentDone && !ownTraining
      ? assessmentStarted
        ? `Continue the starting point test: ${unmappedPatterns.length} ${unmappedPatterns.length === 1 ? "movement" : "movements"} left.`
        : "Do the starting point test next time you train."
      : !basicsDone
        ? "Add your height and weight in Profile."
        : unmappedPatterns.length
          ? `Log a rated set of ${unmappedPatterns.slice(0, 3).map((pattern) => assessmentPatternLabels[pattern].split(" (")[0].toLowerCase()).join(", ")}.`
          : unconfirmedPatterns.length
            ? `Train ${unconfirmedPatterns.map((pattern) => assessmentPatternLabels[pattern].split(" (")[0].toLowerCase()).join(", ")} again on another day.`
            : !fitnessDone
              ? "Log a steady cardio piece with time, distance or watts, and effort."
              : "Do a check-in before your next workout.";

  return { percent: allDone ? 100 : Math.min(percent, 99), level: allDone ? "calibrated" : "learning", workoutsLeft, items, nextStep, unmappedPatterns, unconfirmedPatterns, assessmentDone, assessmentStarted, testPatternsLeft: assessmentDone ? [] : unmappedPatterns, fitnessDone, ownTraining };
}

export function workoutsLeftLabel(calibration: Pick<CoachCalibration, "workoutsLeft" | "level">) {
  if (calibration.level === "calibrated") return "Coach calibrated";
  if (calibration.workoutsLeft === 0) return "Almost there";
  return calibration.workoutsLeft === 1 ? "1 workout left" : `About ${calibration.workoutsLeft} workouts left`;
}

/**
 * Two copies of one account's training log become one (2026-11-20: a workout logged on the phone never reached the
 * computer because the app stopped syncing whenever the two copies differed, and every push replaced the server copy
 * wholesale). Records are kept by id from both sides; when both have the same record, the more complete or newer one
 * wins. Pure, so the server and the app merge the same way.
 *
 * `primary` is the copy being written (the device, or the incoming push); `server` is the stored copy.
 * A "Delete my data" reset starts a new epoch: a copy from before the newest reset loses entirely, so deleted training
 * doesn't come back from a device that was offline during the reset.
 */
import type { CoachNote, CoachProviderConfig, GamificationState, PersonalExerciseDefinition, TrainingBackup, UserProfile, WorkoutSession } from "./types";

type WithId = { id: string };

/** Records from both sides by id: `pick` decides when both have one. Primary order first, then the server's extras. */
function mergeById<T extends WithId>(primary: T[] = [], server: T[] = [], pick: (a: T, b: T) => T = (a) => a): T[] {
  const serverById = new Map(server.map((item) => [item.id, item]));
  const seen = new Set<string>();
  const merged: T[] = [];
  for (const item of primary) {
    if (seen.has(item.id)) continue;
    seen.add(item.id);
    const other = serverById.get(item.id);
    merged.push(other ? pick(item, other) : item);
  }
  for (const item of server) {
    if (seen.has(item.id)) continue;
    seen.add(item.id);
    merged.push(item);
  }
  return merged;
}

const time = (value: string | undefined) => {
  const parsed = value ? Date.parse(value) : NaN;
  return Number.isFinite(parsed) ? parsed : 0;
};

const newer = <T extends { updatedAt?: string }>(a: T, b: T) => (time(b.updatedAt) > time(a.updatedAt) ? b : a);

/** The fuller workout wins: a finished one over a draft, then more logged sets, then the later finish. */
function pickWorkout(a: WorkoutSession, b: WorkoutSession) {
  if (Boolean(a.completed) !== Boolean(b.completed)) return a.completed ? a : b;
  const logged = (workout: WorkoutSession) => workout.exercises.reduce((total, entry) => total + entry.sets.filter((set) => set.completedAt).length, 0);
  if (logged(a) !== logged(b)) return logged(a) > logged(b) ? a : b;
  return time(b.completedAt ?? b.date) > time(a.completedAt ?? a.date) ? b : a;
}

function mergeGamification(primary: GamificationState, server: GamificationState): GamificationState {
  if (!server) return primary;
  if (!primary) return server;
  const activated = [primary.activatedAt, server.activatedAt].filter(Boolean).sort()[0] ?? primary.activatedAt;
  return {
    ...primary,
    activatedAt: activated,
    quests: mergeById(primary.quests, server.quests),
    completions: mergeById(primary.completions, server.completions),
    rewards: mergeById(primary.rewards, server.rewards),
    redemptions: mergeById(primary.redemptions, server.redemptions)
  };
}

/**
 * Personal exercise definitions already have a revision check: edits made on top of the server's revision win;
 * otherwise the server's definitions (and revision) are kept, so the push never conflicts.
 */
function mergePersonalDefinitions(primary: TrainingBackup, server: TrainingBackup): Pick<TrainingBackup, "personalExerciseDefinitions" | "personalExerciseDefinitionsRevision"> {
  const serverRevision = server.personalExerciseDefinitionsRevision ?? null;
  const primaryRevision = primary.personalExerciseDefinitionsRevision ?? null;
  if (server.personalExerciseDefinitions === undefined) {
    return { personalExerciseDefinitions: primary.personalExerciseDefinitions, personalExerciseDefinitionsRevision: primaryRevision };
  }
  if (primaryRevision === serverRevision && primary.personalExerciseDefinitions !== undefined) {
    return { personalExerciseDefinitions: primary.personalExerciseDefinitions as PersonalExerciseDefinition[], personalExerciseDefinitionsRevision: serverRevision };
  }
  return { personalExerciseDefinitions: server.personalExerciseDefinitions, personalExerciseDefinitionsRevision: serverRevision };
}

export function mergeTrainingBackups(primary: TrainingBackup, server: TrainingBackup | null | undefined): TrainingBackup {
  if (!server) return primary;
  const primaryEpoch = primary.resetEpoch ?? "";
  const serverEpoch = server.resetEpoch ?? "";
  // A reset on one side wipes what the other side had before it.
  if (serverEpoch > primaryEpoch) return server;
  if (primaryEpoch > serverEpoch) return primary;

  return {
    ...primary,
    profile: newer<UserProfile>(primary.profile, server.profile),
    coachProviderConfig: newer<CoachProviderConfig>(primary.coachProviderConfig, server.coachProviderConfig),
    workouts: mergeById(primary.workouts, server.workouts, pickWorkout),
    cardio: mergeById(primary.cardio, server.cardio),
    recovery: mergeById(primary.recovery, server.recovery),
    metrics: mergeById(primary.metrics, server.metrics),
    readiness: mergeById(primary.readiness, server.readiness),
    coachNotes: mergeById<CoachNote>(primary.coachNotes, server.coachNotes, newer),
    customExercises: mergeById(primary.customExercises, server.customExercises),
    gamification: mergeGamification(primary.gamification, server.gamification),
    ...mergePersonalDefinitions(primary, server)
  };
}

"use client";

import { createDefaultCoachProviderConfig, normalizeTrainingBackup } from "./adaptiveCoach";
import { assertPersonalExerciseDefinitions } from "./exerciseOverrides";
import { assertTrainingBackup } from "./backupValidation";
import { createDefaultGamificationState } from "./gamification";
import { getCoachProviderName, getStoredCoachModel, normalizeCoachProviderMode } from "./coachModels";
import { createDemoData } from "./seed";
import { AI_TIMEOUT_DEFAULT_MS, AI_TIMEOUT_MAX_MS, AI_TIMEOUT_MIN_MS } from "./types";
import type { BodyMetric, CardioSession, CoachNote, CoachProviderConfig, Exercise, GamificationState, ReadinessCheckIn, RecoverySession, TrainingBackup, PersonalExerciseDefinition, UserProfile, WorkoutSession } from "./types";

const DB_NAME = "ssk-training-companion";
const DB_VERSION = 5;
const PROFILE_KEY = "local-user";
const STORE_NAMES = ["profile", "workouts", "cardio", "recovery", "metrics", "readiness", "coachNotes", "coachProvider", "customExercises", "gamification", "personalExerciseDefinitions"] as const;
type StoreName = (typeof STORE_NAMES)[number];
type PersonalExerciseSyncMetadata = { id: "__personal_exercise_sync__"; revision: string | null };
const PERSONAL_EXERCISE_SYNC_ID = "__personal_exercise_sync__";
type StoreRecord = UserProfile | WorkoutSession | CardioSession | RecoverySession | BodyMetric | ReadinessCheckIn | CoachNote | CoachProviderConfig | Exercise | GamificationState | PersonalExerciseDefinition | PersonalExerciseSyncMetadata;

function requestToPromise<T>(request: IDBRequest<T>) {
  return new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function transactionDone(transaction: IDBTransaction) {
  return new Promise<void>((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error);
    transaction.onabort = () => reject(transaction.error);
  });
}

async function openDatabase() {
  if (typeof indexedDB === "undefined") {
    throw new Error("IndexedDB is not available in this browser context.");
  }

  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    const timeout = window.setTimeout(() => {
      reject(new Error("IndexedDB open timed out."));
    }, 2500);

    request.onupgradeneeded = () => {
      const db = request.result;
      for (const store of STORE_NAMES) {
        if (!db.objectStoreNames.contains(store)) {
          db.createObjectStore(store, { keyPath: "id" });
        }
      }
    };

    request.onsuccess = () => {
      window.clearTimeout(timeout);
      resolve(request.result);
    };
    request.onerror = () => {
      window.clearTimeout(timeout);
      reject(request.error);
    };
    request.onblocked = () => {
      window.clearTimeout(timeout);
      reject(new Error("IndexedDB upgrade is blocked by another open tab."));
    };
  });
}

async function putMany(db: IDBDatabase, storeName: StoreName, records: StoreRecord[]) {
  const transaction = db.transaction(storeName, "readwrite");
  const store = transaction.objectStore(storeName);
  for (const record of records) {
    store.put(record);
  }
  await transactionDone(transaction);
}

async function getAll<T>(db: IDBDatabase, storeName: StoreName) {
  const transaction = db.transaction(storeName, "readonly");
  const records = await requestToPromise<T[]>(transaction.objectStore(storeName).getAll());
  db.close();
  return records;
}

async function getProfile(db: IDBDatabase) {
  const transaction = db.transaction("profile", "readonly");
  const profiles = await requestToPromise<UserProfile[]>(transaction.objectStore("profile").getAll());
  return profiles.find((profile) => profile.id === PROFILE_KEY) ?? profiles[0];
}

function withStorageProfileId(profile: UserProfile): UserProfile {
  return { ...profile, id: PROFILE_KEY };
}

export function createFreshTrainingData(now = new Date()): TrainingBackup {
  return {
    version: 3,
    exportedAt: now.toISOString(),
    profile: {
      id: PROFILE_KEY,
      name: "",
      heightCm: 0,
      weightKg: 0,
      estimatedBodyFatRange: "",
      primaryGoals: ["strength", "health"],
      bodyCompMode: "maintenance",
      weeklyTrainingAvailability: 3,
      preferredTrainingSplit: "3-day full body",
      cardioPreferences: ["crosstrainer", "walking"],
      recoveryPreferences: ["rest days"],
      injuryNotes: "",
      updatedAt: now.toISOString()
    },
    workouts: [],
    cardio: [],
    recovery: [],
    metrics: [],
    readiness: [],
    coachNotes: [],
    coachProviderConfig: createDefaultCoachProviderConfig(now),
    customExercises: [],
    personalExerciseDefinitions: [],
    personalExerciseDefinitionsRevision: null,
    gamification: createDefaultGamificationState(now)
  };
}

async function clearStores(db: IDBDatabase) {
  for (const storeName of STORE_NAMES) {
    const transaction = db.transaction(storeName, "readwrite");
    transaction.objectStore(storeName).clear();
    await transactionDone(transaction);
  }
}

export async function ensureTrainingDataReady() {
  const db = await openDatabase();
  const profile = await getProfile(db);
  if (profile) {
    const coachProvider = await requestToPromise<CoachProviderConfig | undefined>(db.transaction("coachProvider", "readonly").objectStore("coachProvider").get("coach-provider"));
    const gamification = await requestToPromise<GamificationState | undefined>(db.transaction("gamification", "readonly").objectStore("gamification").get("gamification"));

    if (!coachProvider) {
      await putMany(db, "coachProvider", [createDefaultCoachProviderConfig()]);
    }
    if (!gamification) {
      await putMany(db, "gamification", [createDefaultGamificationState()]);
    }

    db.close();
    return;
  }

  const data = createFreshTrainingData();
  await putMany(db, "profile", [data.profile]);
  await putMany(db, "coachProvider", [data.coachProviderConfig]);
  await putMany(db, "gamification", [data.gamification]);
  db.close();
}

export async function loadTrainingData(): Promise<TrainingBackup> {
  await ensureTrainingDataReady();
  const profileDb = await openDatabase();
  const profile = await getProfile(profileDb);
  profileDb.close();

  const workouts = await getAll<WorkoutSession>(await openDatabase(), "workouts");
  const cardio = await getAll<CardioSession>(await openDatabase(), "cardio");
  const recovery = await getAll<RecoverySession>(await openDatabase(), "recovery");
  const metrics = await getAll<BodyMetric>(await openDatabase(), "metrics");
  const readiness = await getAll<ReadinessCheckIn>(await openDatabase(), "readiness");
  const coachNotes = await getAll<CoachNote>(await openDatabase(), "coachNotes");
  const coachProvider = await getAll<CoachProviderConfig>(await openDatabase(), "coachProvider");
  const customExercises = await getAll<Exercise>(await openDatabase(), "customExercises");
  const personalRows = await getAll<PersonalExerciseDefinition | PersonalExerciseSyncMetadata>(await openDatabase(), "personalExerciseDefinitions");
  const personalExerciseDefinitions = personalRows.filter((row): row is PersonalExerciseDefinition => row.id !== PERSONAL_EXERCISE_SYNC_ID);
  const syncMetadata = personalRows.find((row) => row.id === PERSONAL_EXERCISE_SYNC_ID) as PersonalExerciseSyncMetadata | undefined;
  const gamification = await getAll<GamificationState>(await openDatabase(), "gamification");

  return normalizeTrainingBackup({
    version: 3,
    exportedAt: new Date().toISOString(),
    profile: profile ?? createFreshTrainingData().profile,
    workouts: workouts.sort((a, b) => b.date.localeCompare(a.date)),
    cardio: cardio.sort((a, b) => b.date.localeCompare(a.date)),
    recovery: recovery.sort((a, b) => b.date.localeCompare(a.date)),
    metrics: metrics.sort((a, b) => a.date.localeCompare(b.date)),
    readiness: readiness.sort((a, b) => b.date.localeCompare(a.date)),
    coachNotes: coachNotes.sort((a, b) => b.date.localeCompare(a.date)),
    coachProviderConfig: coachProvider[0],
    personalExerciseDefinitions,
    personalExerciseDefinitionsRevision: syncMetadata?.revision ?? null,
    customExercises: customExercises.sort((a, b) => a.name.localeCompare(b.name)),
    gamification: gamification[0]
  });
}

export async function saveProfile(profile: UserProfile) {
  const db = await openDatabase();
  await putMany(db, "profile", [{ ...withStorageProfileId(profile), updatedAt: new Date().toISOString() }]);
  db.close();
}

export async function saveWorkout(workout: WorkoutSession) {
  const db = await openDatabase();
  await putMany(db, "workouts", [workout]);
  db.close();
}

export async function saveCardio(session: CardioSession) {
  const db = await openDatabase();
  await putMany(db, "cardio", [session]);
  db.close();
}

export async function saveRecovery(session: RecoverySession) {
  const db = await openDatabase();
  await putMany(db, "recovery", [session]);
  db.close();
}

export async function saveBodyMetric(metric: BodyMetric) {
  const db = await openDatabase();
  await putMany(db, "metrics", [metric]);
  db.close();
}

export async function saveReadinessCheckIn(checkIn: ReadinessCheckIn) {
  const db = await openDatabase();
  await putMany(db, "readiness", [checkIn]);
  db.close();
}

export async function saveCoachNote(note: CoachNote) {
  const db = await openDatabase();
  await putMany(db, "coachNotes", [note]);
  db.close();
}

export async function saveCoachProviderConfig(config: CoachProviderConfig) {
  const mode = normalizeCoachProviderMode(config.mode);
  const providerName = getCoachProviderName(mode);
  const model = getStoredCoachModel(mode);
  const requestedDailyLimit = config.dailyRequestLimit && config.dailyRequestLimit > 0 ? config.dailyRequestLimit : 3;
  const requestedTimeoutMs = config.timeoutMs && config.timeoutMs >= AI_TIMEOUT_MIN_MS ? config.timeoutMs : AI_TIMEOUT_DEFAULT_MS;
  const db = await openDatabase();
  await putMany(db, "coachProvider", [
    {
      ...config,
      id: "coach-provider",
      mode,
      enabled: mode !== "rulesOnly",
      providerName,
      model,
      dailyRequestLimit: mode === "rulesOnly" ? 0 : Math.max(1, Math.min(20, requestedDailyLimit)),
      timeoutMs: mode === "rulesOnly" ? 0 : Math.max(AI_TIMEOUT_MIN_MS, Math.min(AI_TIMEOUT_MAX_MS, requestedTimeoutMs)),
      updatedAt: new Date().toISOString()
    }
  ]);
  db.close();
}

export async function saveCustomExercise(exercise: Exercise) {
  const db = await openDatabase();
  await putMany(db, "customExercises", [exercise]);
  db.close();
}

export async function savePersonalExerciseDefinition(definition: PersonalExerciseDefinition | null, exerciseId: string) {
  if (definition) {
    assertPersonalExerciseDefinitions([definition]);
    if (definition.id !== exerciseId) throw new Error("Exercise identity cannot change.");
  }
  const db = await openDatabase();
  try {
    const transaction = db.transaction("personalExerciseDefinitions", "readwrite");
    const done = transactionDone(transaction);
    const store = transaction.objectStore("personalExerciseDefinitions");
    if (definition) store.put(definition); else store.delete(exerciseId);
    await done;
  } finally { db.close(); }
}

export async function savePersonalExerciseSyncRevision(revision: string | null) {
  const db = await openDatabase();
  try { await putMany(db, "personalExerciseDefinitions", [{ id: PERSONAL_EXERCISE_SYNC_ID, revision }]); }
  finally { db.close(); }
}

export async function saveGamification(state: GamificationState) {
  const db = await openDatabase();
  await putMany(db, "gamification", [state]);
  db.close();
}

export async function importTrainingBackup(backup: Parameters<typeof normalizeTrainingBackup>[0]) {
  assertTrainingBackup(backup);
  const normalized = normalizeTrainingBackup(backup);
  const db = await openDatabase();
  const transaction = db.transaction([...STORE_NAMES], "readwrite");
  const done = transactionDone(transaction);
  try {
    const records = { profile: [withStorageProfileId(normalized.profile)], workouts: normalized.workouts, cardio: normalized.cardio, recovery: normalized.recovery, metrics: normalized.metrics, readiness: normalized.readiness, coachNotes: normalized.coachNotes, coachProvider: [normalized.coachProviderConfig], customExercises: normalized.customExercises, gamification: [normalized.gamification], personalExerciseDefinitions: [...(normalized.personalExerciseDefinitions ?? []), { id: PERSONAL_EXERCISE_SYNC_ID, revision: normalized.personalExerciseDefinitionsRevision ?? null } as PersonalExerciseSyncMetadata] };
    for (const name of STORE_NAMES) {
      const store = transaction.objectStore(name);
      store.clear();
      for (const row of records[name]) store.put(row);
    }
    await done;
  } catch (error) {
    try { transaction.abort(); } catch { /* The transaction may already have aborted. */ }
    await done.catch(() => undefined);
    throw error;
  } finally { db.close(); }
}

export async function resetTrainingData() {
  const fresh = createFreshTrainingData();
  const db = await openDatabase();
  await clearStores(db);
  await putMany(db, "profile", [fresh.profile]);
  await putMany(db, "coachProvider", [fresh.coachProviderConfig]);
  await putMany(db, "gamification", [fresh.gamification]);
  db.close();
  return fresh;
}

export async function loadDemoTrainingData() {
  const demo = normalizeTrainingBackup(createDemoData());
  const db = await openDatabase();
  await clearStores(db);
  await putMany(db, "profile", [withStorageProfileId(demo.profile)]);
  await putMany(db, "workouts", demo.workouts);
  await putMany(db, "cardio", demo.cardio);
  await putMany(db, "recovery", demo.recovery);
  await putMany(db, "metrics", demo.metrics);
  await putMany(db, "readiness", demo.readiness);
  await putMany(db, "coachNotes", demo.coachNotes);
  await putMany(db, "coachProvider", [demo.coachProviderConfig]);
  await putMany(db, "customExercises", demo.customExercises);
  await putMany(db, "gamification", [demo.gamification]);
  db.close();
  return { ...demo, profile: withStorageProfileId(demo.profile) };
}

export async function deleteTrainingDatabase() {
  if (typeof indexedDB === "undefined") {
    throw new Error("IndexedDB is not available in this browser context.");
  }

  await new Promise<void>((resolve, reject) => {
    const request = indexedDB.deleteDatabase(DB_NAME);
    const timeout = window.setTimeout(() => {
      reject(new Error("IndexedDB delete timed out."));
    }, 2500);

    request.onsuccess = () => {
      window.clearTimeout(timeout);
      resolve();
    };
    request.onerror = () => {
      window.clearTimeout(timeout);
      reject(request.error);
    };
    request.onblocked = () => {
      window.clearTimeout(timeout);
      reject(new Error("IndexedDB delete is blocked by another open tab."));
    };
  });
}

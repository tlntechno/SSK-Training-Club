"use client";

import { createDefaultCoachNote, createDefaultCoachProviderConfig, createDefaultReadinessCheckIn, normalizeTrainingBackup } from "./adaptiveCoach";
import { createDemoData } from "./seed";
import type { BodyMetric, CardioSession, CoachNote, CoachProviderConfig, ReadinessCheckIn, RecoverySession, TrainingBackup, UserProfile, WorkoutSession } from "./types";

const DB_NAME = "ssk-training-companion";
const DB_VERSION = 2;
const PROFILE_KEY = "demo-user";

type StoreName = "profile" | "workouts" | "cardio" | "recovery" | "metrics" | "readiness" | "coachNotes" | "coachProvider";
type StoreRecord = UserProfile | WorkoutSession | CardioSession | RecoverySession | BodyMetric | ReadinessCheckIn | CoachNote | CoachProviderConfig;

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
      for (const store of ["profile", "workouts", "cardio", "recovery", "metrics", "readiness", "coachNotes", "coachProvider"] as StoreName[]) {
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
  return requestToPromise<UserProfile | undefined>(transaction.objectStore("profile").get(PROFILE_KEY));
}

export async function ensureTrainingSeeded() {
  const db = await openDatabase();
  const profile = await getProfile(db);
  if (profile) {
    const readiness = await requestToPromise<ReadinessCheckIn[]>(db.transaction("readiness", "readonly").objectStore("readiness").getAll());
    const coachNotes = await requestToPromise<CoachNote[]>(db.transaction("coachNotes", "readonly").objectStore("coachNotes").getAll());
    const coachProvider = await requestToPromise<CoachProviderConfig | undefined>(db.transaction("coachProvider", "readonly").objectStore("coachProvider").get("coach-provider"));

    if (readiness.length === 0) {
      await putMany(db, "readiness", [createDefaultReadinessCheckIn()]);
    }

    if (coachNotes.length === 0) {
      await putMany(db, "coachNotes", [createDefaultCoachNote()]);
    }

    if (!coachProvider) {
      await putMany(db, "coachProvider", [createDefaultCoachProviderConfig()]);
    }

    db.close();
    return;
  }

  const data = createDemoData();
  await putMany(db, "profile", [data.profile]);
  await putMany(db, "workouts", data.workouts);
  await putMany(db, "cardio", data.cardio);
  await putMany(db, "recovery", data.recovery);
  await putMany(db, "metrics", data.metrics);
  await putMany(db, "readiness", data.readiness);
  await putMany(db, "coachNotes", data.coachNotes);
  await putMany(db, "coachProvider", [data.coachProviderConfig]);
  db.close();
}

export async function loadTrainingData(): Promise<TrainingBackup> {
  await ensureTrainingSeeded();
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

  return normalizeTrainingBackup({
    version: 2,
    exportedAt: new Date().toISOString(),
    profile: profile ?? createDemoData().profile,
    workouts: workouts.sort((a, b) => b.date.localeCompare(a.date)),
    cardio: cardio.sort((a, b) => b.date.localeCompare(a.date)),
    recovery: recovery.sort((a, b) => b.date.localeCompare(a.date)),
    metrics: metrics.sort((a, b) => a.date.localeCompare(b.date)),
    readiness: readiness.sort((a, b) => b.date.localeCompare(a.date)),
    coachNotes: coachNotes.sort((a, b) => b.date.localeCompare(a.date)),
    coachProviderConfig: coachProvider[0]
  });
}

export async function saveProfile(profile: UserProfile) {
  const db = await openDatabase();
  await putMany(db, "profile", [{ ...profile, id: PROFILE_KEY, updatedAt: new Date().toISOString() }]);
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
  const db = await openDatabase();
  await putMany(db, "coachProvider", [{ ...config, id: "coach-provider", enabled: false, updatedAt: new Date().toISOString() }]);
  db.close();
}

export async function importTrainingBackup(backup: TrainingBackup) {
  const normalized = normalizeTrainingBackup(backup);
  const db = await openDatabase();
  for (const storeName of ["profile", "workouts", "cardio", "recovery", "metrics", "readiness", "coachNotes", "coachProvider"] as StoreName[]) {
    const transaction = db.transaction(storeName, "readwrite");
    transaction.objectStore(storeName).clear();
    await transactionDone(transaction);
  }

  await putMany(db, "profile", [normalized.profile]);
  await putMany(db, "workouts", normalized.workouts);
  await putMany(db, "cardio", normalized.cardio);
  await putMany(db, "recovery", normalized.recovery);
  await putMany(db, "metrics", normalized.metrics);
  await putMany(db, "readiness", normalized.readiness);
  await putMany(db, "coachNotes", normalized.coachNotes);
  await putMany(db, "coachProvider", [normalized.coachProviderConfig]);
  db.close();
}

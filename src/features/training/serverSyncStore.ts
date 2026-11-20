import { randomUUID } from "node:crypto";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { normalizeTrainingBackup } from "./adaptiveCoach";
import { assertTrainingBackup } from "./backupValidation";
import { PersonalExerciseSyncConflict, reconcilePersonalExerciseSync } from "./personalExerciseSync";
import { mergeTrainingBackups } from "./syncMerge";
import type { TrainingBackup } from "./types";

const STORE_NAME = "training-companion-sync";
/** The original single-user record; it stays the owner's. Other accounts get "user-<id>" (see trainingStoreKey). */
export const OWNER_STORE_KEY = "primary-user";
const localName = (key: string) => key === OWNER_STORE_KEY ? "training-sync.json" : `training-sync-${key.replace(/[^a-zA-Z0-9-]/g, "")}.json`;

export interface TrainingSyncRecord {
  updatedAt: string;
  backup: TrainingBackup;
}

async function readLocalRecord(key: string): Promise<TrainingSyncRecord | null> {
  try { return JSON.parse(await readFile(join(process.cwd(), ".next", localName(key)), "utf8")) as TrainingSyncRecord; }
  catch (error) { if ((error as NodeJS.ErrnoException).code === "ENOENT") return null; throw error; }
}

async function writeLocalRecord(key: string, record: TrainingSyncRecord) {
  const directory = join(process.cwd(), ".next");
  await mkdir(directory, { recursive: true });
  const temporary = join(directory, `training-sync-${randomUUID()}.tmp`);
  await writeFile(temporary, JSON.stringify(record, null, 2), "utf8");
  await rename(temporary, join(directory, localName(key)));
}

async function getNetlifyStore() {
  if (!process.env.NETLIFY && !process.env.NETLIFY_BLOBS_CONTEXT) return null;
  const { getStore } = await import("@netlify/blobs");
  return getStore({ name: STORE_NAME, consistency: "strong" });
}

export async function readTrainingSyncRecord(key = OWNER_STORE_KEY): Promise<TrainingSyncRecord | null> {
  const store = await getNetlifyStore();
  if (!store) return readLocalRecord(key);
  return await store.get(key, { type: "json", consistency: "strong" }) as TrainingSyncRecord | null;
}

// The local development fallback is a single Node process; Netlify uses its ETag CAS below.
let localWriteQueue: Promise<unknown> = Promise.resolve();

/**
 * `merge`: keep what the server already has and add the incoming copy (normal sync from a device). Without it the
 * incoming copy replaces the server copy (reset, restore from a backup).
 */
export async function writeTrainingSyncRecord(backup: TrainingBackup, key = OWNER_STORE_KEY, options: { merge?: boolean } = {}): Promise<TrainingSyncRecord> {
  assertTrainingBackup(backup);
  const prepare = (previous: TrainingSyncRecord | null): TrainingSyncRecord => {
    const updatedAt = new Date().toISOString();
    const incoming = normalizeTrainingBackup({ ...backup, exportedAt: updatedAt });
    const base = options.merge && previous ? mergeTrainingBackups(incoming, previous.backup) : incoming;
    return { updatedAt, backup: reconcilePersonalExerciseSync({ ...base, exportedAt: updatedAt }, previous?.backup, randomUUID) };
  };
  const store = await getNetlifyStore();
  if (!store) {
    const result = localWriteQueue.then(async () => {
      const record = prepare(await readLocalRecord(key));
      await writeLocalRecord(key, record);
      return record;
    });
    localWriteQueue = result.catch(() => undefined);
    return result;
  }
  // A merge that raced another device's write is simply redone on top of the newer copy.
  for (let attempt = 0; ; attempt += 1) {
    const previous = await store.getWithMetadata(key, { type: "json", consistency: "strong" });
    const record = prepare(previous?.data as TrainingSyncRecord | null);
    const condition = previous ? { onlyIfMatch: previous.etag } : { onlyIfNew: true as const };
    if (previous && !previous.etag) throw new Error("The server copy could not be versioned. Your data was not changed.");
    const result = await store.setJSON(key, record, condition);
    if (result.modified) return record;
    if (!options.merge || attempt >= 2) throw new PersonalExerciseSyncConflict();
  }
}

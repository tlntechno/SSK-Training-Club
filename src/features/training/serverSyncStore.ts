import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { normalizeTrainingBackup } from "./adaptiveCoach";
import { assertTrainingBackup } from "./backupValidation";
import type { TrainingBackup } from "./types";

const STORE_NAME = "training-companion-sync";
const STORE_KEY = "primary-user";

export interface TrainingSyncRecord {
  updatedAt: string;
  backup: TrainingBackup;
}

async function readLocalRecord(): Promise<TrainingSyncRecord | null> {
  try {
    const raw = await readFile(join(process.cwd(), ".next", "training-sync.json"), "utf8");
    return JSON.parse(raw) as TrainingSyncRecord;
  } catch {
    return null;
  }
}

async function writeLocalRecord(record: TrainingSyncRecord) {
  const directory = join(process.cwd(), ".next");
  await mkdir(directory, { recursive: true });
  await writeFile(join(directory, "training-sync.json"), JSON.stringify(record, null, 2), "utf8");
}

async function getNetlifyStore() {
  if (!process.env.NETLIFY && !process.env.NETLIFY_BLOBS_CONTEXT) {
    return null;
  }

  const { getStore } = await import("@netlify/blobs");
  return getStore(STORE_NAME);
}

export async function readTrainingSyncRecord(): Promise<TrainingSyncRecord | null> {
  const store = await getNetlifyStore();
  if (!store) {
    return readLocalRecord();
  }

  const record = await store.get(STORE_KEY, { type: "json" });
  return record ? (record as TrainingSyncRecord) : null;
}

export async function writeTrainingSyncRecord(backup: TrainingBackup): Promise<TrainingSyncRecord> {
  assertTrainingBackup(backup);
  const updatedAt = new Date().toISOString();
  const record: TrainingSyncRecord = {
    updatedAt,
    backup: normalizeTrainingBackup({ ...backup, exportedAt: updatedAt })
  };
  const store = await getNetlifyStore();

  if (!store) {
    await writeLocalRecord(record);
    return record;
  }

  await store.setJSON(STORE_KEY, record);
  return record;
}

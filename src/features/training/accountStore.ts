import { createHash, randomUUID } from "node:crypto";
import { mkdir, readdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";

/**
 * A tiny JSON key-value store for accounts (users, linked sign-in accounts, email tokens, AI quotas). Netlify Blobs
 * in production; a folder under .next in local development (one Node process). Keys are opaque strings.
 */
const STORE_NAME = "spark-accounts";

async function netlifyStore() {
  if (!process.env.NETLIFY && !process.env.NETLIFY_BLOBS_CONTEXT) return null;
  const { getStore } = await import("@netlify/blobs");
  return getStore({ name: STORE_NAME, consistency: "strong" });
}

const localDir = () => join(process.cwd(), ".next", "spark-accounts");
// Keys can contain ":" and "@"; hash them into safe file names locally.
const localFile = (key: string) => join(localDir(), `${createHash("sha256").update(key).digest("hex")}.json`);
// Local only: the hashed file names hide the keys, so each value gets a sidecar file holding its key (no shared index
// to race on when requests write in parallel).
const localKeyFile = (key: string) => localFile(key).replace(/\.json$/, ".key");

export async function readAccountValue<T>(key: string): Promise<T | null> {
  const store = await netlifyStore();
  if (store) return (await store.get(key, { type: "json", consistency: "strong" })) as T | null;
  try {
    return JSON.parse(await readFile(localFile(key), "utf8")) as T;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw error;
  }
}

export async function writeAccountValue<T>(key: string, value: T): Promise<void> {
  const store = await netlifyStore();
  if (store) {
    await store.setJSON(key, value);
    return;
  }
  await mkdir(localDir(), { recursive: true });
  const temporary = join(localDir(), `${randomUUID()}.tmp`);
  await writeFile(temporary, JSON.stringify(value), "utf8");
  await rename(temporary, localFile(key));
  await writeFile(localKeyFile(key), key, "utf8");
}

export async function deleteAccountValue(key: string): Promise<void> {
  const store = await netlifyStore();
  if (store) {
    await store.delete(key);
    return;
  }
  await rm(localFile(key), { force: true });
  await rm(localKeyFile(key), { force: true });
}

export async function listAccountKeys(prefix: string): Promise<string[]> {
  const store = await netlifyStore();
  if (store) return (await store.list({ prefix })).blobs.map((blob) => blob.key);
  const files = await readdir(localDir()).catch(() => [] as string[]);
  const keys = await Promise.all(files.filter((file) => file.endsWith(".key")).map((file) => readFile(join(localDir(), file), "utf8").catch(() => "")));
  return keys.filter((key) => key.startsWith(prefix));
}

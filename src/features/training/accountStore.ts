import { createHash, randomUUID } from "node:crypto";
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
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
}

export async function deleteAccountValue(key: string): Promise<void> {
  const store = await netlifyStore();
  if (store) {
    await store.delete(key);
    return;
  }
  await rm(localFile(key), { force: true });
}

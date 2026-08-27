import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";

const STORE_NAME = "training-rest-alerts";
const SUBSCRIPTION_KEY = "primary-subscription";

export type StoredPushSubscription = {
  endpoint: string;
  expirationTime?: number | null;
  keys: { p256dh: string; auth: string };
  updatedAt: string;
};

export type StoredRestAlert = {
  id: string;
  dueAt: string;
  title: string;
  body: string;
  active: boolean;
  visibility: "hidden" | "visible";
  lastVisibleAt?: string;
  updatedAt: string;
};

async function getNetlifyStore() {
  if (!process.env.NETLIFY && !process.env.NETLIFY_BLOBS_CONTEXT) return null;
  const { getStore } = await import("@netlify/blobs");
  return getStore(STORE_NAME);
}

async function readLocalState() {
  try {
    return JSON.parse(await readFile(join(process.cwd(), ".next", "training-rest-alerts.json"), "utf8")) as {
      subscription?: StoredPushSubscription;
      alerts?: Record<string, StoredRestAlert>;
    };
  } catch {
    return { alerts: {} };
  }
}

async function writeLocalState(state: { subscription?: StoredPushSubscription; alerts?: Record<string, StoredRestAlert> }) {
  await mkdir(join(process.cwd(), ".next"), { recursive: true });
  await writeFile(join(process.cwd(), ".next", "training-rest-alerts.json"), JSON.stringify(state, null, 2), "utf8");
}

export async function savePushSubscription(subscription: Omit<StoredPushSubscription, "updatedAt">) {
  const record = { ...subscription, updatedAt: new Date().toISOString() };
  const store = await getNetlifyStore();
  if (store) await store.setJSON(SUBSCRIPTION_KEY, record);
  else {
    const state = await readLocalState();
    await writeLocalState({ ...state, subscription: record });
  }
  return record;
}

export async function saveRestAlert(alert: Omit<StoredRestAlert, "updatedAt">) {
  const record = { ...alert, updatedAt: new Date().toISOString() };
  const store = await getNetlifyStore();
  if (store) await store.setJSON(`alert-${record.id}`, record);
  else {
    const state = await readLocalState();
    await writeLocalState({ ...state, alerts: { ...state.alerts, [record.id]: record } });
  }
  return record;
}

export async function cancelRestAlert(id: string) {
  const store = await getNetlifyStore();
  if (store) {
    const current = await store.get(`alert-${id}`, { type: "json" }) as StoredRestAlert | null;
    if (current) await store.setJSON(`alert-${id}`, { ...current, active: false, visibility: "visible", updatedAt: new Date().toISOString() });
    return;
  }
  const state = await readLocalState();
  const current = state.alerts?.[id];
  if (current) await writeLocalState({ ...state, alerts: { ...state.alerts, [id]: { ...current, active: false, visibility: "visible", updatedAt: new Date().toISOString() } } });
}

export async function updateRestAlertVisibility(id: string, visibility: StoredRestAlert["visibility"]) {
  const store = await getNetlifyStore();
  if (store) {
    const current = await store.get(`alert-${id}`, { type: "json" }) as StoredRestAlert | null;
    if (current) {
      const now = new Date().toISOString();
      await store.setJSON(`alert-${id}`, { ...current, visibility, lastVisibleAt: visibility === "visible" ? now : current.lastVisibleAt, updatedAt: now });
    }
    return;
  }
  const state = await readLocalState();
  const current = state.alerts?.[id];
  if (current) {
    const now = new Date().toISOString();
    await writeLocalState({ ...state, alerts: { ...state.alerts, [id]: { ...current, visibility, lastVisibleAt: visibility === "visible" ? now : current.lastVisibleAt, updatedAt: now } } });
  }
}

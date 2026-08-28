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
  timerKey: string;
  dueAt: string;
  title: string;
  body: string;
  active: boolean;
  visibility: "hidden" | "visible";
  lastVisibleAt?: string;
  updatedAt: string;
};

type StoredRestAlertPointer = { id: string | null; updatedAt: string };
type LocalRestAlertState = {
  subscription?: StoredPushSubscription;
  alerts?: Record<string, StoredRestAlert>;
  currentAlerts?: Record<string, string | null>;
};

async function getNetlifyStore() {
  if (!process.env.NETLIFY && !process.env.NETLIFY_BLOBS_CONTEXT) return null;
  const { getStore } = await import("@netlify/blobs");
  return getStore(STORE_NAME);
}

async function readLocalState() {
  try {
    return JSON.parse(await readFile(join(process.cwd(), ".next", "training-rest-alerts.json"), "utf8")) as LocalRestAlertState;
  } catch {
    return { alerts: {} };
  }
}

async function writeLocalState(state: LocalRestAlertState) {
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
  if (store) {
    await Promise.all([
      store.setJSON(`alert-${record.id}`, record),
      store.setJSON(`current-${record.timerKey}`, { id: record.id, updatedAt: record.updatedAt } satisfies StoredRestAlertPointer)
    ]);
  } else {
    const state = await readLocalState();
    await writeLocalState({
      ...state,
      alerts: { ...state.alerts, [record.id]: record },
      currentAlerts: { ...state.currentAlerts, [record.timerKey]: record.id }
    });
  }
  return record;
}

export async function getRestAlert(id: string) {
  const store = await getNetlifyStore();
  if (store) return await store.get(`alert-${id}`, { type: "json" }) as StoredRestAlert | null;
  const state = await readLocalState();
  return state.alerts?.[id] ?? null;
}

export async function cancelRestAlert(id: string, timerKey?: string) {
  const store = await getNetlifyStore();
  if (store) {
    const current = await store.get(`alert-${id}`, { type: "json" }) as StoredRestAlert | null;
    if (current) await store.setJSON(`alert-${id}`, { ...current, active: false, visibility: "visible", updatedAt: new Date().toISOString() });
    const pointerKey = timerKey ?? current?.timerKey;
    if (pointerKey) {
      const pointer = await store.get(`current-${pointerKey}`, { type: "json" }) as StoredRestAlertPointer | null;
      if (pointer?.id === id) await store.setJSON(`current-${pointerKey}`, { id: null, updatedAt: new Date().toISOString() } satisfies StoredRestAlertPointer);
    }
    return;
  }
  const state = await readLocalState();
  const current = state.alerts?.[id];
  const pointerKey = timerKey ?? current?.timerKey;
  if (current || (pointerKey && state.currentAlerts?.[pointerKey] === id)) {
    await writeLocalState({
      ...state,
      alerts: current ? { ...state.alerts, [id]: { ...current, active: false, visibility: "visible", updatedAt: new Date().toISOString() } } : state.alerts,
      currentAlerts: pointerKey && state.currentAlerts?.[pointerKey] === id ? { ...state.currentAlerts, [pointerKey]: null } : state.currentAlerts
    });
  }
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

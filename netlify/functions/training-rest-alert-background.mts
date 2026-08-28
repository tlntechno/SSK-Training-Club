import { getStore } from "@netlify/blobs";
import webpush from "web-push";

export const config = { background: true };

const wait = (milliseconds: number) => new Promise((resolve) => setTimeout(resolve, milliseconds));

async function deliverRestAlert(request: Request) {
  if (!process.env.TRAINING_AUTH_SECRET || request.headers.get("x-training-rest-secret") !== process.env.TRAINING_AUTH_SECRET) {
    return new Response("Unauthorized", { status: 401 });
  }
  const body = await request.json().catch(() => null) as { id?: string; timerKey?: string; dueAt?: string } | null;
  if (!body?.id || !body.timerKey || !body.dueAt) return new Response("Invalid", { status: 400 });

  const delayMs = Math.max(0, Math.min(Date.parse(body.dueAt) - Date.now(), 15 * 60 * 1000));
  await wait(delayMs);

  const store = getStore("training-rest-alerts");
  const alert = await store.get(`alert-${body.id}`, { type: "json" }) as { active?: boolean; timerKey?: string; dueAt?: string; visibility?: string; title?: string; body?: string } | null;
  const current = await store.get(`current-${body.timerKey}`, { type: "json" }) as { id?: string | null } | null;
  const subscription = await store.get("primary-subscription", { type: "json" }) as webpush.PushSubscription | null;
  if (!alert?.active || alert.visibility !== "hidden" || alert.timerKey !== body.timerKey || alert.dueAt !== body.dueAt || current?.id !== body.id || !subscription) {
    return new Response(null, { status: 204 });
  }

  const publicKey = process.env.TRAINING_VAPID_PUBLIC_KEY;
  const privateKey = process.env.TRAINING_VAPID_PRIVATE_KEY;
  const subject = process.env.TRAINING_VAPID_SUBJECT || "mailto:admin@example.com";
  if (!publicKey || !privateKey) return new Response("VAPID unavailable", { status: 503 });

  webpush.setVapidDetails(subject, publicKey, privateKey);
  await webpush.sendNotification(subscription, JSON.stringify({
    title: alert.title || "Rest complete",
    body: alert.body || "Start the next set when ready.",
    tag: `training-rest-${body.id}`
  }));
  await store.setJSON(`alert-${body.id}`, { ...alert, active: false, updatedAt: new Date().toISOString() });
  return new Response(null, { status: 204 });
}

export default deliverRestAlert;

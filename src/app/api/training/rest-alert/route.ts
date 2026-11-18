import { NextResponse, type NextRequest } from "next/server";
import { cancelRestAlert, getRestAlert, savePushSubscription, saveRestAlert, updateRestAlertVisibility } from "@/features/training/restAlertStore";
import { authNotConfiguredResponse, getTrainingUser, trainingAuthConfigured, unauthorizedTrainingResponse } from "@/features/training/serverAuth";

export const runtime = "nodejs";

async function requireAuth(request: NextRequest) {
  if (!trainingAuthConfigured()) return authNotConfiguredResponse();
  if (!(await getTrainingUser(request))) return unauthorizedTrainingResponse("Sign in to enable locked-screen rest alerts.");
  return null;
}

export async function GET(request: NextRequest) {
  const denied = await requireAuth(request);
  if (denied) return denied;
  const publicKey = process.env.TRAINING_VAPID_PUBLIC_KEY ?? "";
  return NextResponse.json({ ok: true, supported: Boolean(publicKey), publicKey });
}

export async function POST(request: NextRequest) {
  const denied = await requireAuth(request);
  if (denied) return denied;
  const body = await request.json().catch(() => null) as Record<string, unknown> | null;
  if (!body || typeof body.action !== "string") return NextResponse.json({ ok: false, message: "Invalid rest alert request." }, { status: 400 });

  if (body.action === "subscribe") {
    const subscription = body.subscription as { endpoint?: unknown; expirationTime?: unknown; keys?: { p256dh?: unknown; auth?: unknown } } | undefined;
    if (!subscription || typeof subscription.endpoint !== "string" || typeof subscription.keys?.p256dh !== "string" || typeof subscription.keys.auth !== "string") {
      return NextResponse.json({ ok: false, message: "Invalid push subscription." }, { status: 400 });
    }
    await savePushSubscription({
      endpoint: subscription.endpoint,
      expirationTime: typeof subscription.expirationTime === "number" ? subscription.expirationTime : null,
      keys: { p256dh: subscription.keys.p256dh, auth: subscription.keys.auth }
    });
    return NextResponse.json({ ok: true });
  }

  const id = typeof body.id === "string" ? body.id : "";
  if (!id) return NextResponse.json({ ok: false, message: "Missing rest alert ID." }, { status: 400 });

  if (body.action === "cancel") {
    await cancelRestAlert(id, typeof body.timerKey === "string" ? body.timerKey : undefined);
    return NextResponse.json({ ok: true });
  }
  if (body.action === "visibility" && (body.visibility === "visible" || body.visibility === "hidden")) {
    await updateRestAlertVisibility(id, body.visibility);
    return NextResponse.json({ ok: true });
  }

  if (body.action !== "schedule" || typeof body.dueAt !== "string") {
    return NextResponse.json({ ok: false, message: "Invalid rest alert action." }, { status: 400 });
  }

  const existing = await getRestAlert(id);
  if (existing?.active && existing.dueAt === body.dueAt) {
    return NextResponse.json({ ok: true, queued: true, reused: true });
  }

  const timerKey = typeof body.timerKey === "string" && body.timerKey ? body.timerKey : id;

  const alert = await saveRestAlert({
    id,
    timerKey,
    dueAt: body.dueAt,
    title: typeof body.title === "string" ? body.title.slice(0, 80) : "Rest complete",
    body: typeof body.body === "string" ? body.body.slice(0, 180) : "Start the next set when ready.",
    active: true,
    visibility: body.visibility === "hidden" ? "hidden" : "visible",
    lastVisibleAt: body.visibility === "hidden" ? undefined : new Date().toISOString()
  });

  let queued = false;
  if (process.env.NETLIFY) {
    const origin = process.env.URL || request.nextUrl.origin;
    try {
      const response = await fetch(`${origin}/.netlify/functions/training-rest-alert-background`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-training-rest-secret": process.env.TRAINING_AUTH_SECRET ?? "" },
        body: JSON.stringify({ id: alert.id, timerKey: alert.timerKey, dueAt: alert.dueAt })
      });
      queued = response.ok;
    } catch {
      queued = false;
    }
  }
  return NextResponse.json({ ok: true, queued });
}

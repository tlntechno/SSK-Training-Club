import { NextResponse, type NextRequest } from "next/server";
import { ERROR_KINDS, recordErrorSafely, type ErrorKind } from "@/features/training/errorLog";
import { getTrainingUser } from "@/features/training/serverAuth";

export const runtime = "nodejs";

/**
 * The app reports an error it ran into (2026-11-20: errors show up in the owner's admin console). Open to everyone,
 * signed in or not, so a broken sign-in can be reported too; each distinct error is one record, so repeats only count.
 */
const APP_KINDS = new Set<ErrorKind>(ERROR_KINDS.filter((kind) => kind !== "server"));

export async function POST(request: NextRequest) {
  const body = (await request.json().catch(() => null)) as { kind?: unknown; message?: unknown; detail?: unknown; route?: unknown; appVersion?: unknown } | null;
  if (!body || typeof body.message !== "string" || !body.message.trim() || typeof body.kind !== "string" || !APP_KINDS.has(body.kind as ErrorKind)) {
    return NextResponse.json({ ok: false, message: "Send a kind and a message." }, { status: 400 });
  }
  const user = await getTrainingUser(request).catch(() => null);
  await recordErrorSafely({
    kind: body.kind as ErrorKind,
    source: "app",
    message: body.message,
    detail: typeof body.detail === "string" ? body.detail : undefined,
    route: typeof body.route === "string" ? body.route : undefined,
    appVersion: typeof body.appVersion === "string" ? body.appVersion : undefined,
    userId: user?.id ?? null,
    userAgent: request.headers.get("user-agent")
  });
  return NextResponse.json({ ok: true });
}

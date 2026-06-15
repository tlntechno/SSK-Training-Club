import { NextResponse } from "next/server";
import { createTrainingSessionCookie, setTrainingSessionCookie, trainingAuthConfigured, verifyTrainingAccessCode } from "@/features/training/serverAuth";

export const runtime = "nodejs";

export async function POST(request: Request) {
  if (!trainingAuthConfigured()) {
    return NextResponse.json({ ok: false, configured: false, authenticated: false, message: "Training auth is not configured on the server." }, { status: 503 });
  }

  let body: { code?: unknown };
  try {
    body = (await request.json()) as { code?: unknown };
  } catch {
    return NextResponse.json({ ok: false, authenticated: false, message: "Invalid sign-in request." }, { status: 400 });
  }

  if (typeof body.code !== "string" || !verifyTrainingAccessCode(body.code)) {
    return NextResponse.json({ ok: false, authenticated: false, message: "Wrong training access code." }, { status: 401 });
  }

  const response = NextResponse.json({ ok: true, configured: true, authenticated: true });
  setTrainingSessionCookie(response, createTrainingSessionCookie());
  return response;
}

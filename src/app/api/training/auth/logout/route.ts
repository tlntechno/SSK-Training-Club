import { NextResponse } from "next/server";
import { clearTrainingSessionCookie } from "@/features/training/serverAuth";

export const runtime = "nodejs";

export async function POST() {
  const response = NextResponse.json({ ok: true, authenticated: false });
  clearTrainingSessionCookie(response);
  return response;
}

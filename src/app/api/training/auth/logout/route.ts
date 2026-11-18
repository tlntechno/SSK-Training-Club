import { NextResponse } from "next/server";
import { clearTrainingSessionCookie } from "@/features/training/serverAuth";

export const runtime = "nodejs";

/** Signs out of both the account session (Auth.js) and the owner's access-code session. */
export async function POST() {
  const response = NextResponse.json({ ok: true, authenticated: false });
  clearTrainingSessionCookie(response);
  for (const name of ["authjs.session-token", "__Secure-authjs.session-token"]) {
    response.cookies.set({ name, value: "", path: "/", maxAge: 0, httpOnly: true, sameSite: "lax", secure: name.startsWith("__Secure-") });
  }
  return response;
}

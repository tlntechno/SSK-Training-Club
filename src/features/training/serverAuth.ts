import { timingSafeEqual, createHmac, randomBytes } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";

const COOKIE_NAME = "ssk_training_session";
const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 30;

function authSecret() {
  return process.env.TRAINING_AUTH_SECRET || process.env.NEXTAUTH_SECRET || "";
}

function accessCode() {
  return process.env.TRAINING_ACCESS_CODE || "";
}

function sign(value: string) {
  return createHmac("sha256", authSecret()).update(value).digest("base64url");
}

function safeEqual(a: string, b: string) {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

export function trainingAuthConfigured() {
  return Boolean(accessCode() && authSecret());
}

export function verifyTrainingAccessCode(code: string) {
  const expected = accessCode();
  return Boolean(expected && safeEqual(code, expected));
}

export function createTrainingSessionCookie() {
  const issuedAt = Date.now();
  const nonce = randomBytes(16).toString("base64url");
  const payload = `${issuedAt}.${nonce}`;
  return `${payload}.${sign(payload)}`;
}

export function isTrainingSessionValid(request: NextRequest) {
  if (!trainingAuthConfigured()) {
    return false;
  }

  const cookie = request.cookies.get(COOKIE_NAME)?.value;
  if (!cookie) {
    return false;
  }

  const parts = cookie.split(".");
  if (parts.length !== 3) return false;
  const [issuedAt, nonce, signature] = parts;
  if (!issuedAt || !nonce || !signature) {
    return false;
  }

  const issuedAtMs = Number(issuedAt);
  if (!Number.isFinite(issuedAtMs) || issuedAtMs > Date.now() || Date.now() - issuedAtMs > SESSION_MAX_AGE_SECONDS * 1000) {
    return false;
  }

  return safeEqual(signature, sign(`${issuedAt}.${nonce}`));
}

export function unauthorizedTrainingResponse(message = "Sign in to use this training service.") {
  return NextResponse.json({ ok: false, authenticated: false, message }, { status: 401 });
}

export function authNotConfiguredResponse() {
  return NextResponse.json({ ok: false, authenticated: false, configured: false, message: "Training auth is not configured on the server." }, { status: 503 });
}

export function setTrainingSessionCookie(response: NextResponse, value: string) {
  response.cookies.set({
    name: COOKIE_NAME,
    value,
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_MAX_AGE_SECONDS
  });
}

export function clearTrainingSessionCookie(response: NextResponse) {
  response.cookies.set({
    name: COOKIE_NAME,
    value: "",
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0
  });
}

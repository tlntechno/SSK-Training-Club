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

/** The owner's private access code (legacy sign-in, kept as the owner's fallback). */
export function accessCodeConfigured() {
  return Boolean(accessCode() && authSecret());
}

/** Accounts (Auth.js) need AUTH_SECRET in production; development runs with a local secret. */
export function accountsConfigured() {
  return Boolean(process.env.AUTH_SECRET) || process.env.NODE_ENV !== "production";
}

export function trainingAuthConfigured() {
  return accessCodeConfigured() || accountsConfigured();
}

export interface TrainingUser {
  id: string;
  email?: string;
  name?: string;
  image?: string;
  /** The app's owner: the access code, or the account whose email is TRAINING_OWNER_EMAIL. */
  owner: boolean;
  /** Can change AI limits and approve accounts: the owner, or an account with the admin flag in the accounts store. */
  admin: boolean;
  via: "account" | "accessCode";
}

/** Where a user's synced training data lives. The owner keeps the original single-user record. */
export function trainingStoreKey(user: TrainingUser) {
  return user.owner ? "primary-user" : `user-${user.id}`;
}

/** The signed-in user for an API request: an account session first, then the owner's access-code cookie. */
export async function getTrainingUser(request: NextRequest): Promise<TrainingUser | null> {
  if (accountsConfigured()) {
    const { auth } = await import("@/auth");
    const session = await auth();
    const id = session?.user?.id;
    if (id) {
      const email = session.user?.email?.toLowerCase() ?? undefined;
      const ownerEmail = process.env.TRAINING_OWNER_EMAIL?.trim().toLowerCase();
      const owner = Boolean(ownerEmail && email === ownerEmail);
      const admin = owner || (await (await import("./aiQuota")).isAccountAdmin(id));
      return { id, email, name: session.user?.name ?? undefined, image: session.user?.image ?? undefined, owner, admin, via: "account" };
    }
  }
  return isTrainingSessionValid(request) ? { id: "owner", owner: true, admin: true, via: "accessCode" } : null;
}

/**
 * The app owner, for server components (no request object): the account whose email is TRAINING_OWNER_EMAIL, or the
 * access-code session. Null for everyone else, admins included.
 */
export async function getTrainingOwnerFromCookies(): Promise<TrainingUser | null> {
  if (accountsConfigured()) {
    const { auth } = await import("@/auth");
    const session = await auth();
    const email = session?.user?.email?.toLowerCase();
    const ownerEmail = process.env.TRAINING_OWNER_EMAIL?.trim().toLowerCase();
    if (session?.user?.id && email && ownerEmail && email === ownerEmail) {
      return { id: session.user.id, email, name: session.user.name ?? undefined, owner: true, admin: true, via: "account" };
    }
  }
  const { cookies } = await import("next/headers");
  return isTrainingSessionCookieValid((await cookies()).get(COOKIE_NAME)?.value) ? { id: "owner", owner: true, admin: true, via: "accessCode" } : null;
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
  return isTrainingSessionCookieValid(request.cookies.get(COOKIE_NAME)?.value);
}

/** The owner's access-code session cookie, checked by value (also used where only next/headers cookies exist). */
export function isTrainingSessionCookieValid(cookie: string | undefined) {
  if (!accessCodeConfigured()) {
    return false;
  }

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

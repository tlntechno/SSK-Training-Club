import NextAuth from "next-auth";
import Google from "next-auth/providers/google";
import Credentials from "next-auth/providers/credentials";
import type { EmailConfig } from "next-auth/providers/email";
import { sparkAuthAdapter } from "@/features/training/authAdapter";

/**
 * Spark accounts (user decision 2026-11-18): Auth.js, self-hosted, with Google and email sign-in links. Anyone with
 * the link can create an account; sessions are signed JWT cookies, users live in the account store.
 *
 * Environment:
 * - AUTH_SECRET: signs sessions (required for accounts).
 * - AUTH_GOOGLE_ID / AUTH_GOOGLE_SECRET: Google sign-in (callback: <site>/api/auth/callback/google).
 * - AUTH_RESEND_KEY and AUTH_EMAIL_FROM: send sign-in links through Resend. Without a key, development prints the
 *   link to the server log; production then has no email sign-in.
 */
const googleConfigured = Boolean(process.env.AUTH_GOOGLE_ID && process.env.AUTH_GOOGLE_SECRET);
const resendConfigured = Boolean(process.env.AUTH_RESEND_KEY);
const devEmail = process.env.NODE_ENV !== "production" && !resendConfigured;

export const authProviders = { google: googleConfigured, email: resendConfigured || devEmail };

/**
 * Local development only (user request 2026-11-19): "New test account" signs in as a brand-new account in one tap, so
 * the first-login setup can be tried again and again. Never registered in production builds (Netlify included).
 */
const devAccounts = process.env.NODE_ENV !== "production";
const devAccountProvider = Credentials({
  id: "dev-account",
  name: "New test account",
  credentials: {},
  async authorize() {
    const stamp = new Date();
    const user = await sparkAuthAdapter().createUser!({
      id: "",
      email: `dev-${stamp.getTime()}@spark.local`,
      name: `Test ${stamp.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", second: "2-digit" })}`,
      emailVerified: stamp
    });
    return { id: user.id, email: user.email, name: user.name };
  }
});

function signInEmail(url: string) {
  return {
    subject: "Your Spark sign-in link",
    text: `Sign in to Spark:\n${url}\n\nThe link works once and expires in 24 hours. If you did not ask for it, ignore this email.`,
    html: `<div style="font-family:Inter,Arial,sans-serif;background:#110f0d;color:#f2ece4;padding:32px"><p style="font-size:22px;font-weight:700;margin:0 0 16px">Sign in to Spark</p><p style="margin:0 0 24px;color:#aaa095">Tap the button to sign in. The link works once and expires in 24 hours.</p><a href="${url}" style="display:inline-block;background:#f59a5c;color:#241004;font-weight:700;padding:14px 22px;border-radius:14px;text-decoration:none">Sign in</a><p style="margin:24px 0 0;color:#82796f;font-size:12px">If you did not ask for this, you can ignore it.</p></div>`
  };
}

const emailProvider: EmailConfig = {
  id: "email",
  type: "email",
  name: "Email",
  from: process.env.AUTH_EMAIL_FROM ?? "Spark <onboarding@resend.dev>",
  maxAge: 24 * 60 * 60,
  options: {},
  async sendVerificationRequest({ identifier, url, provider }) {
    if (!resendConfigured) {
      // Local development without an email service: the link goes to the server log instead.
      console.info(`[spark] Sign-in link for ${identifier}: ${url}`);
      // Also kept in a local file so the flow can be tested end to end without an inbox.
      const { appendFile, mkdir } = await import("node:fs/promises");
      const { join } = await import("node:path");
      await mkdir(join(process.cwd(), ".next"), { recursive: true });
      await appendFile(join(process.cwd(), ".next", "spark-dev-sign-in-links.log"), `${new Date().toISOString()} ${identifier} ${url}\n`);
      return;
    }
    const message = signInEmail(url);
    await sendWithResend({ from: provider.from, to: identifier, subject: message.subject, text: message.text, html: message.html }, url);
  }
};

/** One sign-in link = one email: the idempotency key makes retries safe. Retries network errors, 429 and 5xx. */
async function sendWithResend(email: Record<string, string | undefined>, url: string) {
  const { createHash } = await import("node:crypto");
  const idempotencyKey = `spark-sign-in/${createHash("sha256").update(url).digest("hex").slice(0, 40)}`;
  const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    let response: Response;
    try {
      response = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${process.env.AUTH_RESEND_KEY}`, "Content-Type": "application/json", "Idempotency-Key": idempotencyKey },
        body: JSON.stringify(email)
      });
    } catch (error) {
      if (attempt === 3) throw error;
      await wait(500 * 2 ** attempt);
      continue;
    }
    if (response.ok) {
      const { id } = (await response.json().catch(() => ({}))) as { id?: string };
      console.info(`[spark] Sign-in email sent${id ? ` (${id})` : ""}.`);
      return;
    }
    const retryable = response.status === 429 || response.status >= 500;
    if (!retryable || attempt === 3) throw new Error(`Email could not be sent (${response.status}).`);
    const retryAfter = Number(response.headers.get("retry-after")) || 0;
    await wait(Math.min(retryAfter * 1000 || 500 * 2 ** attempt, 5000));
  }
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  adapter: sparkAuthAdapter(),
  // Development works without configuration; production must set AUTH_SECRET.
  secret: process.env.AUTH_SECRET ?? (process.env.NODE_ENV !== "production" ? "spark-local-development-secret" : undefined),
  session: { strategy: "jwt", maxAge: 60 * 60 * 24 * 30 },
  trustHost: true,
  providers: [
    ...(googleConfigured ? [Google] : []),
    ...(authProviders.email ? [emailProvider] : []),
    ...(devAccounts ? [devAccountProvider] : [])
  ],
  pages: { signIn: "/training/sign-in", verifyRequest: "/training/sign-in?check=email", error: "/training/sign-in" },
  callbacks: {
    jwt({ token, user }) {
      if (user?.id) token.uid = user.id;
      return token;
    },
    session({ session, token }) {
      if (typeof token.uid === "string") session.user.id = token.uid;
      return session;
    }
  }
});

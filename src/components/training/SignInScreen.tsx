"use client";

import { useState, type FormEvent, type ReactNode } from "react";
import Image from "next/image";
import { AlertTriangle, ArrowRight, Eye, EyeOff, KeyRound, MailCheck, WifiOff } from "lucide-react";
import { SparkLogo } from "./SparkLogo";
// The app's base styles first, so the standalone sign-in route looks exactly like the in-app screen.
import "./palette.css";
import "./training-premium.css";
import "./glass.css";
import "./sign-in.css";

export interface SignInProviders {
  google: boolean;
  email: boolean;
  accessCode: boolean;
}

/**
 * Sign-in for Spark accounts (user decision 2026-11-18: Google and email links, anyone can sign up). Signing in the
 * first time creates the account. The owner's private access code stays available as a small option.
 */
export function SignInScreen({ providers, unconfigured = false, message, checkEmail, onGoogle, onEmail, onAccessCode, onContinueOffline, footer }: {
  providers: SignInProviders;
  /** The server has no sign-in configured at all. */
  unconfigured?: boolean;
  message?: string;
  /** Show the "check your inbox" state (after an email link was requested, or on the verify page). */
  checkEmail?: string | boolean;
  onGoogle?: () => Promise<void> | void;
  onEmail?: (email: string) => Promise<void>;
  onAccessCode?: (code: string) => Promise<void>;
  onContinueOffline?: () => void;
  footer?: ReactNode;
}) {
  const [email, setEmail] = useState("");
  const [sentTo, setSentTo] = useState<string | boolean | undefined>(checkEmail);
  const [codeOpen, setCodeOpen] = useState(!providers.google && !providers.email && providers.accessCode);
  const [code, setCode] = useState("");
  const [showSecret, setShowSecret] = useState(false);
  const [busy, setBusy] = useState<"" | "google" | "email" | "code">("");
  const [status, setStatus] = useState<{ tone: "info" | "error"; text: string } | null>(message ? { tone: "info", text: message } : null);

  const run = async (kind: "google" | "email" | "code", action: () => Promise<void> | void, event?: FormEvent) => {
    event?.preventDefault();
    setBusy(kind);
    setStatus(null);
    try {
      await action();
    } catch (error) {
      setStatus({ tone: "error", text: error instanceof Error ? error.message : "Something went wrong. Try again." });
    } finally {
      setBusy("");
    }
  };
  const emailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
  const statusLine = status ? <p className="training-signin__status" data-tone={status.tone} role={status.tone === "error" ? "alert" : "status"}>{status.text}</p> : null;
  const accounts = providers.google || providers.email;

  return <main id="main-content" tabIndex={-1} className="training-app training-premium training-glass training-signin" data-testid="sign-in-screen">
    <div className="training-signin__backdrop" aria-hidden="true">
      <Image src="/images/hero-gym.png" alt="" fill sizes="100vw" priority />
    </div>
    <header className="training-signin__top">
      <SparkLogo />
    </header>

    <div className="training-signin__layout">
      <section className="training-signin__intro">
        <h1>Train smart.<br /><span>Feel strong.</span></h1>
        <p>Your AI coach for strength, conditioning and recovery. It plans around how you feel today.</p>
      </section>

      <section className="training-signin__card" aria-label="Sign in to Spark">
        {unconfigured ? <div className="training-signin__warning" role="alert">
          <AlertTriangle size={18} />
          <span>Sign-in is not set up on the server yet. Add <code>AUTH_SECRET</code> and a sign-in option (Google or email) to the server environment and redeploy.</span>
        </div> : sentTo ? <div className="training-signin__sent" role="status" data-testid="sign-in-check-email">
          <MailCheck size={28} aria-hidden="true" />
          <h2>Check your inbox</h2>
          <p>{typeof sentTo === "string" ? <>We sent a sign-in link to <strong>{sentTo}</strong>.</> : "We sent you a sign-in link."} Open it on this device to continue. It works once and expires in 24 hours.</p>
          <button type="button" className="training-signin__link" onClick={() => setSentTo(undefined)}>Use a different email</button>
        </div> : <>
          <h2>{accounts ? "Sign in or create an account" : "Welcome back"}</h2>
          <p className="training-signin__hint">Your training syncs between your devices and the AI coach is unlocked.</p>
          {providers.google ? <button type="button" className="training-signin__google" data-testid="sign-in-google" disabled={Boolean(busy)} onClick={() => run("google", () => onGoogle?.())}>
            <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path fill="#4285F4" d="M22.6 12.3c0-.8-.1-1.5-.2-2.3H12v4.3h5.9a5 5 0 0 1-2.2 3.3v2.7h3.6c2.1-1.9 3.3-4.8 3.3-8z" /><path fill="#34A853" d="M12 23c3 0 5.5-1 7.3-2.7l-3.6-2.7c-1 .7-2.2 1-3.7 1-2.9 0-5.3-1.9-6.2-4.5H2.1v2.8A11 11 0 0 0 12 23z" /><path fill="#FBBC05" d="M5.8 14.1a6.6 6.6 0 0 1 0-4.2V7.1H2.1a11 11 0 0 0 0 9.8l3.7-2.8z" /><path fill="#EA4335" d="M12 5.4c1.6 0 3.1.6 4.2 1.7l3.2-3.2A11 11 0 0 0 2.1 7.1l3.7 2.8C6.7 7.3 9.1 5.4 12 5.4z" /></svg>
            {busy === "google" ? "Opening Google…" : "Continue with Google"}
          </button> : null}
          {providers.google && providers.email ? <div className="training-signin__divider"><span>or</span></div> : null}
          {providers.email ? <form className="training-signin__form" noValidate onSubmit={(event) => run("email", async () => {
            if (!emailValid) throw new Error("Enter your email address.");
            await onEmail?.(email.trim());
            setSentTo(email.trim());
          }, event)}>
            <label className="training-signin__field"><span>Email</span><input type="email" autoComplete="email" inputMode="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@example.com" /></label>
            <button type="submit" className="training-signin__primary" disabled={Boolean(busy)}>{busy === "email" ? "Sending…" : "Email me a sign-in link"}<ArrowRight size={19} /></button>
          </form> : null}
          {accounts ? <p className="training-signin__soon">No password needed. The first sign-in creates your account.</p> : null}
          {statusLine}

          {providers.accessCode ? codeOpen ? <form className="training-signin__form training-signin__code" onSubmit={(event) => run("code", async () => { setStatus({ tone: "info", text: "Checking access…" }); await onAccessCode?.(code); }, event)}>
            <label className="training-signin__field"><span>Access code</span><div className="training-signin__secret"><input type={showSecret ? "text" : "password"} autoComplete="current-password" aria-label="Training access code" value={code} onChange={(event) => setCode(event.target.value)} placeholder="Your private code" /><button type="button" className="training-signin__reveal" aria-label={showSecret ? "Hide password" : "Show password"} aria-pressed={showSecret} onClick={() => setShowSecret((value) => !value)}>{showSecret ? <EyeOff size={18} /> : <Eye size={18} />}</button></div></label>
            <button type="submit" className={accounts ? "training-signin__secondary" : "training-signin__primary"} disabled={Boolean(busy) || !code.trim()}><KeyRound size={18} />{busy === "code" ? "Signing in…" : "Sign in with code"}</button>
          </form> : <button type="button" className="training-signin__link training-signin__code-toggle" onClick={() => setCodeOpen(true)}>Have an access code?</button> : null}
        </>}

        {onContinueOffline ? <button type="button" className="training-signin__offline" onClick={onContinueOffline}><WifiOff size={16} />Continue offline</button> : null}
        {footer}
      </section>
    </div>
    <p className="training-signin__fineprint">Your training log stays on this device until you sign in.</p>
  </main>;
}

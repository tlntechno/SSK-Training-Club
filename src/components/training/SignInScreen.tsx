"use client";

import { useState, type FormEvent, type ReactNode } from "react";
import Image from "next/image";
import { AlertTriangle, ArrowRight, Eye, EyeOff, KeyRound, Sparkles, WifiOff } from "lucide-react";
// The app's base styles first, so the preview route (/training/sign-in) looks exactly like the in-app screen.
import "./palette.css";
import "./training-premium.css";
import "./glass.css";
import "./sign-in.css";

/**
 * Sign-in screen. "accessCode" is what the app uses today (one private access code). "accounts" is the prepared
 * design for sharing Spark with friends (email + password, create account with an invite code, Apple/Google);
 * its submit handlers are optional, and without them the screen says plainly that accounts are not connected yet.
 */
export function SignInScreen({ variant, preview = false, unconfigured = false, message, onAccessCode, onSignIn, onCreateAccount, onContinueOffline, footer }: {
  variant: "accessCode" | "accounts";
  /** Marks the screen as a design preview (accounts not wired). */
  preview?: boolean;
  /** Access-code variant: the server has no auth configured. */
  unconfigured?: boolean;
  message?: string;
  onAccessCode?: (code: string) => Promise<void>;
  onSignIn?: (details: { email: string; password: string }) => Promise<void>;
  onCreateAccount?: (details: { name: string; email: string; password: string; inviteCode: string }) => Promise<void>;
  onContinueOffline?: () => void;
  footer?: ReactNode;
}) {
  const [mode, setMode] = useState<"signIn" | "create">("signIn");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [inviteCode, setInviteCode] = useState("");
  const [code, setCode] = useState("");
  const [showSecret, setShowSecret] = useState(false);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<{ tone: "info" | "error"; text: string } | null>(message ? { tone: "info", text: message } : null);

  const run = async (event: FormEvent, action: () => Promise<void>) => {
    event.preventDefault();
    setBusy(true);
    setStatus(null);
    try {
      await action();
    } catch (error) {
      setStatus({ tone: "error", text: error instanceof Error ? error.message : "Something went wrong. Try again." });
    } finally {
      setBusy(false);
    }
  };
  const notConnected = () => setStatus({ tone: "info", text: "Accounts are not connected yet. This is a preview of the sign-in screen; use your access code for now." });
  const emailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
  const passwordValid = password.length >= 8;
  // Right under the form, next to the button that caused it.
  const statusLine = status ? <p className="training-signin__status" data-tone={status.tone} role={status.tone === "error" ? "alert" : "status"}>{status.text}</p> : null;
  const secretToggle = <button type="button" className="training-signin__reveal" aria-label={showSecret ? "Hide password" : "Show password"} aria-pressed={showSecret} onClick={() => setShowSecret((value) => !value)}>{showSecret ? <EyeOff size={18} /> : <Eye size={18} />}</button>;

  return <main id="main-content" tabIndex={-1} className="training-app training-premium training-glass training-signin" data-testid="sign-in-screen" data-variant={variant}>
    <div className="training-signin__backdrop" aria-hidden="true">
      <Image src="/images/hero-gym.png" alt="" fill sizes="100vw" priority />
    </div>
    <header className="training-signin__top">
      <span className="training-signin__wordmark" aria-label="Spark">spark<Sparkles size={18} aria-hidden="true" /></span>
      {preview ? <span className="training-signin__badge">Preview · accounts not connected</span> : null}
    </header>

    <div className="training-signin__layout">
      <section className="training-signin__intro">
        <h1>Train smart.<br /><span>Feel strong.</span></h1>
        <p>Your AI coach for strength, conditioning and recovery. It plans around how you feel today.</p>
      </section>

      <section className="training-signin__card" aria-label={variant === "accounts" ? (mode === "signIn" ? "Sign in" : "Create an account") : "Sign in with your access code"}>
        {variant === "accounts" ? <>
          <div className="training-signin__tabs" role="tablist" aria-label="Sign in or create an account" data-mode={mode}>
            <i aria-hidden="true" />
            <button type="button" role="tab" aria-selected={mode === "signIn"} onClick={() => { setMode("signIn"); setStatus(null); }}>Sign in</button>
            <button type="button" role="tab" aria-selected={mode === "create"} onClick={() => { setMode("create"); setStatus(null); }}>Create account</button>
          </div>

          {mode === "signIn" ? <form key="signIn" className="training-signin__form" noValidate onSubmit={(event) => run(event, async () => { if (!emailValid || !passwordValid) throw new Error("Enter your email and a password of at least 8 characters."); if (onSignIn) await onSignIn({ email: email.trim(), password }); else notConnected(); })}>
            <label className="training-signin__field"><span>Email</span><input type="email" autoComplete="email" inputMode="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@example.com" /></label>
            <label className="training-signin__field"><span>Password</span><div className="training-signin__secret"><input type={showSecret ? "text" : "password"} autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Your password" />{secretToggle}</div></label>
            <button type="button" className="training-signin__link" onClick={notConnected}>Forgot password?</button>
            <button type="submit" className="training-signin__primary" disabled={busy}>{busy ? "Signing in…" : "Sign in"}<ArrowRight size={19} /></button>
          </form> : <form key="create" className="training-signin__form" noValidate onSubmit={(event) => run(event, async () => { if (!name.trim() || !emailValid || !passwordValid) throw new Error("Add your name, an email and a password of at least 8 characters."); if (onCreateAccount) await onCreateAccount({ name: name.trim(), email: email.trim(), password, inviteCode: inviteCode.trim() }); else notConnected(); })}>
            <label className="training-signin__field"><span>Name</span><input autoComplete="name" value={name} onChange={(event) => setName(event.target.value)} placeholder="What friends call you" /></label>
            <label className="training-signin__field"><span>Email</span><input type="email" autoComplete="email" inputMode="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@example.com" /></label>
            <label className="training-signin__field"><span>Password <small>at least 8 characters</small></span><div className="training-signin__secret"><input type={showSecret ? "text" : "password"} autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Choose a password" />{secretToggle}</div></label>
            <label className="training-signin__field"><span>Invite code <small>from a friend</small></span><input autoComplete="off" autoCapitalize="characters" value={inviteCode} onChange={(event) => setInviteCode(event.target.value)} placeholder="e.g. SPARK-7Q2" /></label>
            <button type="submit" className="training-signin__primary" disabled={busy}>{busy ? "Creating…" : "Create account"}<ArrowRight size={19} /></button>
          </form>}

          {statusLine}
          <div className="training-signin__divider"><span>or</span></div>
          <div className="training-signin__providers">
            <button type="button" onClick={notConnected}>Continue with Apple</button>
            <button type="button" onClick={notConnected}>Continue with Google</button>
          </div>
        </> : unconfigured ? <div className="training-signin__warning" role="alert">
          <AlertTriangle size={18} />
          <span>Sign-in is not set up on the server yet. Add <code>TRAINING_ACCESS_CODE</code> and <code>TRAINING_AUTH_SECRET</code> to the server environment and redeploy.</span>
        </div> : <form className="training-signin__form" onSubmit={(event) => run(event, async () => { setStatus({ tone: "info", text: "Checking access…" }); await onAccessCode?.(code); })}>
          <h2>Welcome back</h2>
          <p className="training-signin__hint">Sign in to sync between devices and use the AI coach.</p>
          <label className="training-signin__field"><span>Access code</span><div className="training-signin__secret"><input type={showSecret ? "text" : "password"} autoComplete="current-password" aria-label="Training access code" value={code} onChange={(event) => setCode(event.target.value)} placeholder="Your private code" />{secretToggle}</div></label>
          <button type="submit" className="training-signin__primary" disabled={busy || !code.trim()}><KeyRound size={18} />{busy ? "Signing in…" : "Sign in"}</button>
          <p className="training-signin__soon">Accounts for friends are on the way.</p>
        </form>}

        {variant === "accessCode" ? statusLine : null}
        {onContinueOffline ? <button type="button" className="training-signin__offline" onClick={onContinueOffline}><WifiOff size={16} />Continue offline</button> : null}
        {footer}
      </section>
    </div>
    <p className="training-signin__fineprint">Your training log stays on this device until you sign in.</p>
  </main>;
}

"use client";

import Link from "next/link";
import { signIn } from "next-auth/react";
import { SignInScreen, type SignInProviders } from "./SignInScreen";

/** /training/sign-in: where Auth.js sends people (check your inbox, errors) and a direct link to sign in. */
export function SignInPageClient({ providers, checkEmail, error, unconfigured }: { providers: SignInProviders; checkEmail: boolean; error?: string; unconfigured: boolean }) {
  return <SignInScreen
    providers={providers}
    unconfigured={unconfigured}
    checkEmail={checkEmail || undefined}
    message={error}
    onGoogle={() => signIn("google", { redirectTo: "/training" })}
    onEmail={async (email) => {
      const result = await signIn("email", { email, redirect: false, redirectTo: "/training" });
      if (result?.error) throw new Error("The sign-in link could not be sent. Check the address and try again.");
    }}
    onAccessCode={async (code) => {
      const response = await fetch("/api/training/auth/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code }) });
      const body = (await response.json()) as { authenticated?: boolean; message?: string };
      if (!response.ok || !body.authenticated) throw new Error(body.message ?? "Sign-in failed.");
      // A full load on purpose: the app reads the new session cookie on start, so no client-side route change here.
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      window.location.assign("/training");
    }}
    footer={<Link className="training-signin__offline" href="/training">Back to Spark</Link>}
  />;
}

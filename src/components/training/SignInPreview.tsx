"use client";

import Link from "next/link";
import { SignInScreen } from "./SignInScreen";

/** /training/sign-in: the accounts version of the sign-in screen, for review before accounts are wired. */
export function SignInPreview() {
  return <SignInScreen
    variant="accounts"
    preview
    footer={<Link className="training-signin__offline" href="/training">Back to Spark</Link>}
  />;
}

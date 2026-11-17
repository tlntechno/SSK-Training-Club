import type { Metadata } from "next";
import { SignInPreview } from "@/components/training/SignInPreview";

// Design preview of the accounts sign-in screen (accounts are not connected yet).
export const metadata: Metadata = {
  title: "Sign in · Spark",
  robots: { index: false, follow: false }
};

export default function SignInPreviewPage() {
  return <SignInPreview />;
}

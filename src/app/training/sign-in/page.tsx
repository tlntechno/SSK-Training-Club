import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { auth, authProviders } from "@/auth";
import { SignInPageClient } from "@/components/training/SignInPageClient";
import { describeSignInError } from "@/components/training/signInErrors";
import { accessCodeConfigured, accountsConfigured, trainingAuthConfigured } from "@/features/training/serverAuth";

export const metadata: Metadata = {
  title: "Sign in · Spark",
  robots: { index: false, follow: false }
};

export const dynamic = "force-dynamic";

export default async function SignInPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  if (accountsConfigured() && (await auth())?.user) redirect("/training");
  const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);
  return <SignInPageClient
    providers={{ google: accountsConfigured() && authProviders.google, email: accountsConfigured() && authProviders.email, accessCode: accessCodeConfigured() }}
    checkEmail={one(params.check) === "email"}
    error={describeSignInError(one(params.error))}
    unconfigured={!trainingAuthConfigured()}
  />;
}

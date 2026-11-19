import { NextResponse, type NextRequest } from "next/server";
import { authProviders } from "@/auth";
import { aiAllowance, tierInterest } from "@/features/training/aiQuota";
import { recordAccountSeen } from "@/features/training/adminStats";
import { accessCodeConfigured, accountsConfigured, getTrainingUser, trainingAuthConfigured } from "@/features/training/serverAuth";

export const runtime = "nodejs";

/**
 * Who is signed in, and which sign-in options this server offers (Google, email link, the owner's access code).
 * Non-admins also get their server AI allowance: that is their daily limit in the app, which only admins can change.
 */
export async function GET(request: NextRequest) {
  const user = await getTrainingUser(request);
  // When accounts last opened the app, for the owner's admin console. Never blocks sign-in.
  if (user) await recordAccountSeen(user.id).catch(() => undefined);
  return NextResponse.json({
    ok: true,
    configured: trainingAuthConfigured(),
    authenticated: Boolean(user),
    user: user
      ? { id: user.id, email: user.email, name: user.name, image: user.image, owner: user.owner, admin: user.admin, via: user.via, ...(user.admin ? {} : { ai: await aiAllowance(user.id), interest: await tierInterest(user.id) }) }
      : null,
    providers: {
      google: accountsConfigured() && authProviders.google,
      email: accountsConfigured() && authProviders.email,
      accessCode: accessCodeConfigured()
    }
  });
}

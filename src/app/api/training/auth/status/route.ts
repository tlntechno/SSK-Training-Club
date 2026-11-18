import { NextResponse, type NextRequest } from "next/server";
import { authProviders } from "@/auth";
import { accessCodeConfigured, accountsConfigured, getTrainingUser, trainingAuthConfigured } from "@/features/training/serverAuth";

export const runtime = "nodejs";

/** Who is signed in, and which sign-in options this server offers (Google, email link, the owner's access code). */
export async function GET(request: NextRequest) {
  const user = await getTrainingUser(request);
  return NextResponse.json({
    ok: true,
    configured: trainingAuthConfigured(),
    authenticated: Boolean(user),
    user: user ? { id: user.id, email: user.email, name: user.name, image: user.image, owner: user.owner, via: user.via } : null,
    providers: {
      google: accountsConfigured() && authProviders.google,
      email: accountsConfigured() && authProviders.email,
      accessCode: accessCodeConfigured()
    }
  });
}

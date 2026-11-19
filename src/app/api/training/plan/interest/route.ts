import { NextResponse, type NextRequest } from "next/server";
import { setTierInterest, tierInterest } from "@/features/training/aiQuota";
import { isAccountTier } from "@/features/training/accountTiers";
import { authNotConfiguredResponse, getTrainingUser, trainingAuthConfigured, unauthorizedTrainingResponse } from "@/features/training/serverAuth";

export const runtime = "nodejs";

/** Paid plans aren't on sale yet: a signed-in account can say it wants Premium or Pro (or take that back). */
export async function POST(request: NextRequest) {
  if (!trainingAuthConfigured()) return authNotConfiguredResponse();
  const user = await getTrainingUser(request);
  if (!user || user.via !== "account") return unauthorizedTrainingResponse("Sign in with an account to choose a plan.");
  const body = (await request.json().catch(() => null)) as { tier?: unknown } | null;
  const tier = body?.tier === null ? null : isAccountTier(body?.tier) && body.tier !== "free" ? body.tier : undefined;
  if (tier === undefined) return NextResponse.json({ ok: false, message: "Choose Premium or Pro." }, { status: 400 });
  await setTierInterest(user.id, tier);
  return NextResponse.json({ ok: true, interest: await tierInterest(user.id) });
}

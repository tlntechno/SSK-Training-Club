import { NextResponse, type NextRequest } from "next/server";
import { aiAllowance, aiDailyLimit, aiTrialLimit, isAccountAdmin, setAccountAdmin, setAccountTier, tierInterest } from "@/features/training/aiQuota";
import { isAccountTier } from "@/features/training/accountTiers";
import { listSparkAccounts, sparkAccountExists } from "@/features/training/authAdapter";
import { authNotConfiguredResponse, getTrainingUser, trainingAuthConfigured, unauthorizedTrainingResponse } from "@/features/training/serverAuth";

export const runtime = "nodejs";

/**
 * Plans and AI access per account. Everyone gets their own plan and allowance; admins (the owner, or accounts with the
 * admin flag) also get every other account with its plan, interest in upgrading and admin status.
 */
export async function GET(request: NextRequest) {
  if (!trainingAuthConfigured()) return authNotConfiguredResponse();
  const user = await getTrainingUser(request);
  if (!user) return unauthorizedTrainingResponse();
  const limits = { trial: aiTrialLimit(), approved: aiDailyLimit() };
  if (!user.admin) return NextResponse.json({ ok: true, admin: false, limits, ai: await aiAllowance(user.id) });

  const ownerEmail = process.env.TRAINING_OWNER_EMAIL?.trim().toLowerCase();
  const accounts = await Promise.all(
    (await listSparkAccounts())
      .filter((account) => account.id !== user.id && account.email !== ownerEmail)
      .map(async (account) => ({ ...account, ...(await aiAllowance(account.id)), admin: await isAccountAdmin(account.id), interest: await tierInterest(account.id) }))
  );
  return NextResponse.json({ ok: true, admin: true, limits, accounts });
}

/**
 * Admins only: set an account's plan (optionally until a date), and grant or remove admin. Not for yourself.
 * `approved` is the older form: true means Premium, false means Free.
 */
export async function POST(request: NextRequest) {
  if (!trainingAuthConfigured()) return authNotConfiguredResponse();
  const user = await getTrainingUser(request);
  if (!user) return unauthorizedTrainingResponse();
  if (!user.admin) return NextResponse.json({ ok: false, message: "Only an admin can change plans and AI access." }, { status: 403 });

  const body = (await request.json().catch(() => null)) as { userId?: unknown; approved?: unknown; tier?: unknown; until?: unknown; admin?: unknown } | null;
  const tier = isAccountTier(body?.tier) ? body.tier : typeof body?.approved === "boolean" ? (body.approved ? "premium" : "free") : undefined;
  const until = typeof body?.until === "string" && !Number.isNaN(Date.parse(body.until)) ? new Date(body.until).toISOString() : undefined;
  const admin = typeof body?.admin === "boolean" ? body.admin : undefined;
  if (typeof body?.userId !== "string" || (tier === undefined && admin === undefined)) {
    return NextResponse.json({ ok: false, message: "Send userId and a plan or admin." }, { status: 400 });
  }
  if (body.userId === user.id) return NextResponse.json({ ok: false, message: "You can't change your own access." }, { status: 403 });
  if (!(await sparkAccountExists(body.userId))) return NextResponse.json({ ok: false, message: "No such account." }, { status: 404 });
  if (tier !== undefined) await setAccountTier(body.userId, tier, { grantedBy: user.email ?? user.id, until });
  if (admin !== undefined) await setAccountAdmin(body.userId, admin);
  return NextResponse.json({ ok: true, ai: await aiAllowance(body.userId), admin: await isAccountAdmin(body.userId) });
}

import { NextResponse, type NextRequest } from "next/server";
import { aiAllowance, aiDailyLimit, aiTrialLimit, isAccountAdmin, setAccountAdmin, setAccountApproved } from "@/features/training/aiQuota";
import { listSparkAccounts, sparkAccountExists } from "@/features/training/authAdapter";
import { authNotConfiguredResponse, getTrainingUser, trainingAuthConfigured, unauthorizedTrainingResponse } from "@/features/training/serverAuth";

export const runtime = "nodejs";

/**
 * AI access per account. Everyone gets their own allowance; admins (the owner, or accounts with the admin flag) also
 * get every other account with its approval and admin status. Approved accounts get the full daily AI limit, new
 * ones a small trial limit; admins set their own limit in the app.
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
      .map(async (account) => ({ ...account, ...(await aiAllowance(account.id)), admin: await isAccountAdmin(account.id) }))
  );
  return NextResponse.json({ ok: true, admin: true, limits, accounts });
}

/** Admins only: approve an account (or move it back to the trial limit), and grant or remove admin. Not for yourself. */
export async function POST(request: NextRequest) {
  if (!trainingAuthConfigured()) return authNotConfiguredResponse();
  const user = await getTrainingUser(request);
  if (!user) return unauthorizedTrainingResponse();
  if (!user.admin) return NextResponse.json({ ok: false, message: "Only an admin can change AI access." }, { status: 403 });

  const body = (await request.json().catch(() => null)) as { userId?: unknown; approved?: unknown; admin?: unknown } | null;
  const approved = typeof body?.approved === "boolean" ? body.approved : undefined;
  const admin = typeof body?.admin === "boolean" ? body.admin : undefined;
  if (typeof body?.userId !== "string" || (approved === undefined && admin === undefined)) {
    return NextResponse.json({ ok: false, message: "Send userId and approved or admin." }, { status: 400 });
  }
  if (body.userId === user.id) return NextResponse.json({ ok: false, message: "You can't change your own access." }, { status: 403 });
  if (!(await sparkAccountExists(body.userId))) return NextResponse.json({ ok: false, message: "No such account." }, { status: 404 });
  if (approved !== undefined) await setAccountApproved(body.userId, approved);
  if (admin !== undefined) await setAccountAdmin(body.userId, admin);
  return NextResponse.json({ ok: true, ai: await aiAllowance(body.userId), admin: await isAccountAdmin(body.userId) });
}

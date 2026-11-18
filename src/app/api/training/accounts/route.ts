import { NextResponse, type NextRequest } from "next/server";
import { aiAllowance, aiDailyLimit, aiTrialLimit, setAccountApproved } from "@/features/training/aiQuota";
import { listSparkAccounts, sparkAccountExists } from "@/features/training/authAdapter";
import { authNotConfiguredResponse, getTrainingUser, trainingAuthConfigured, unauthorizedTrainingResponse } from "@/features/training/serverAuth";

export const runtime = "nodejs";

/**
 * AI access per account. Everyone gets their own allowance; the owner also gets every account with its approval
 * status (approved accounts get the full daily AI limit, new ones a small trial limit).
 */
export async function GET(request: NextRequest) {
  if (!trainingAuthConfigured()) return authNotConfiguredResponse();
  const user = await getTrainingUser(request);
  if (!user) return unauthorizedTrainingResponse();
  const limits = { trial: aiTrialLimit(), approved: aiDailyLimit() };
  if (!user.owner) return NextResponse.json({ ok: true, owner: false, limits, ai: await aiAllowance(user.id) });

  const ownerEmail = process.env.TRAINING_OWNER_EMAIL?.trim().toLowerCase();
  const accounts = await Promise.all(
    (await listSparkAccounts())
      .filter((account) => account.email !== ownerEmail)
      .map(async (account) => ({ ...account, ...(await aiAllowance(account.id)) }))
  );
  return NextResponse.json({ ok: true, owner: true, limits, accounts });
}

/** Owner only: approve an account for the full AI limit, or move it back to the trial limit. */
export async function POST(request: NextRequest) {
  if (!trainingAuthConfigured()) return authNotConfiguredResponse();
  const user = await getTrainingUser(request);
  if (!user) return unauthorizedTrainingResponse();
  if (!user.owner) return NextResponse.json({ ok: false, message: "Only the owner can approve accounts." }, { status: 403 });

  const body = (await request.json().catch(() => null)) as { userId?: unknown; approved?: unknown } | null;
  if (typeof body?.userId !== "string" || typeof body.approved !== "boolean") {
    return NextResponse.json({ ok: false, message: "Send userId and approved." }, { status: 400 });
  }
  if (!(await sparkAccountExists(body.userId))) return NextResponse.json({ ok: false, message: "No such account." }, { status: 404 });
  await setAccountApproved(body.userId, body.approved);
  return NextResponse.json({ ok: true, ai: await aiAllowance(body.userId) });
}

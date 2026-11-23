import { NextResponse, type NextRequest } from "next/server";
import { buildAdminOverview } from "@/features/training/adminConsole";
import { giveRewardWeek, setAccountAdmin, setAccountTier, setTierInterest } from "@/features/training/aiQuota";
import { isAccountTier } from "@/features/training/accountTiers";
import { sparkAccountExists } from "@/features/training/authAdapter";
import { getTrainingUser } from "@/features/training/serverAuth";

export const runtime = "nodejs";

/**
 * The owner's admin console (user request 2026-11-19). Only the owner (TRAINING_OWNER_EMAIL or the access code) gets
 * in; everyone else, admins included, gets a plain 404 so the console isn't discoverable.
 */
const notFound = () => NextResponse.json({ ok: false, message: "Not found." }, { status: 404 });

export async function GET(request: NextRequest) {
  const user = await getTrainingUser(request);
  if (!user?.owner) return notFound();
  return NextResponse.json({ ok: true, overview: await buildAdminOverview() }, { headers: { "Cache-Control": "no-store" } });
}

type Action =
  | { action: "setTier"; userId: string; tier: unknown; until?: unknown; message?: unknown }
  | { action: "setAdmin"; userId: string; admin: unknown }
  | { action: "giveRewardWeek"; userId: string; message?: unknown }
  | { action: "clearInterest"; userId: string };

export async function POST(request: NextRequest) {
  const user = await getTrainingUser(request);
  if (!user?.owner) return notFound();
  const body = (await request.json().catch(() => null)) as Action | null;
  if (!body || typeof body.userId !== "string") return NextResponse.json({ ok: false, message: "Send an action and userId." }, { status: 400 });
  if (body.userId === user.id) return NextResponse.json({ ok: false, message: "You can't change your own account here." }, { status: 403 });
  if (!(await sparkAccountExists(body.userId))) return NextResponse.json({ ok: false, message: "No such account." }, { status: 404 });

  // An optional note from the owner, shown in the user's upgrade welcome.
  const note = "message" in body && typeof body.message === "string" && body.message.trim() ? body.message.trim().slice(0, 280) : undefined;
  switch (body.action) {
    case "setTier": {
      if (!isAccountTier(body.tier)) return NextResponse.json({ ok: false, message: "Choose Free, Premium or Pro." }, { status: 400 });
      const until = typeof body.until === "string" && body.until && !Number.isNaN(Date.parse(body.until)) ? new Date(body.until).toISOString() : undefined;
      await setAccountTier(body.userId, body.tier, { grantedBy: user.email ?? "owner", until, message: note });
      break;
    }
    case "setAdmin":
      if (typeof body.admin !== "boolean") return NextResponse.json({ ok: false, message: "Send admin true or false." }, { status: 400 });
      await setAccountAdmin(body.userId, body.admin);
      break;
    case "giveRewardWeek":
      await giveRewardWeek(body.userId, new Date(), note);
      break;
    case "clearInterest":
      await setTierInterest(body.userId, null);
      break;
    default:
      return NextResponse.json({ ok: false, message: "Unknown action." }, { status: 400 });
  }
  return NextResponse.json({ ok: true, overview: await buildAdminOverview() });
}

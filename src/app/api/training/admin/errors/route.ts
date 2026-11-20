import { NextResponse, type NextRequest } from "next/server";
import { listSparkAccounts } from "@/features/training/authAdapter";
import { deleteResolvedErrors, listErrors, setErrorResolved } from "@/features/training/errorLog";
import { getTrainingUser } from "@/features/training/serverAuth";

export const runtime = "nodejs";

/** The error log for the owner's admin console; everyone else gets a 404, like the rest of the console. */
const notFound = () => NextResponse.json({ ok: false, message: "Not found." }, { status: 404 });

async function errorsWithAccounts() {
  const [errors, accounts] = await Promise.all([listErrors(), listSparkAccounts().catch(() => [])]);
  const emailById = new Map(accounts.map((account) => [account.id, account.email]));
  return errors.map((error) => ({ ...error, accounts: error.userIds.map((id) => emailById.get(id) ?? "Removed account") }));
}

export async function GET(request: NextRequest) {
  const user = await getTrainingUser(request);
  if (!user?.owner) return notFound();
  return NextResponse.json({ ok: true, errors: await errorsWithAccounts() }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: NextRequest) {
  const user = await getTrainingUser(request);
  if (!user?.owner) return notFound();
  const body = (await request.json().catch(() => null)) as { action?: unknown; fingerprint?: unknown } | null;
  if (body?.action === "clearResolved") {
    await deleteResolvedErrors();
  } else if ((body?.action === "resolve" || body?.action === "reopen") && typeof body.fingerprint === "string") {
    if (!(await setErrorResolved(body.fingerprint, body.action === "resolve"))) return NextResponse.json({ ok: false, message: "No such error." }, { status: 404 });
  } else {
    return NextResponse.json({ ok: false, message: "Unknown action." }, { status: 400 });
  }
  return NextResponse.json({ ok: true, errors: await errorsWithAccounts() });
}

import { NextResponse, type NextRequest } from "next/server";
import { sparkAccountExists, sparkAccountOwner } from "@/features/training/authAdapter";
import { assertTrainingBackup } from "@/features/training/backupValidation";
import { getTrainingUser } from "@/features/training/serverAuth";
import { OWNER_STORE_KEY, readTrainingSyncRecord, writeTrainingSyncRecord } from "@/features/training/serverSyncStore";
import type { TrainingBackup } from "@/features/training/types";

export const runtime = "nodejs";

/**
 * Backups from the owner's admin console (2026-11-19: JSON export/import moved out of the app). Download an account's
 * synced training data, or replace it from a backup file. Only the owner gets in; everyone else gets a 404.
 */
const notFound = () => NextResponse.json({ ok: false, message: "Not found." }, { status: 404 });

async function storeKeyFor(userId: string) {
  if (!(await sparkAccountExists(userId))) return null;
  return (await sparkAccountOwner(userId)) ? OWNER_STORE_KEY : `user-${userId}`;
}

export async function GET(request: NextRequest) {
  const user = await getTrainingUser(request);
  if (!user?.owner) return notFound();
  const userId = request.nextUrl.searchParams.get("userId") ?? "";
  const key = await storeKeyFor(userId);
  if (!key) return NextResponse.json({ ok: false, message: "No such account." }, { status: 404 });
  const record = await readTrainingSyncRecord(key);
  if (!record) return NextResponse.json({ ok: false, message: "This account has no synced training data yet." }, { status: 404 });
  const day = record.updatedAt.slice(0, 10);
  return new NextResponse(JSON.stringify(record.backup, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="spark-backup-${day}.json"`,
      "Cache-Control": "no-store"
    }
  });
}

export async function POST(request: NextRequest) {
  const user = await getTrainingUser(request);
  if (!user?.owner) return notFound();
  const body = (await request.json().catch(() => null)) as { userId?: unknown; backup?: unknown } | null;
  if (!body || typeof body.userId !== "string") return NextResponse.json({ ok: false, message: "Send a userId and a backup." }, { status: 400 });
  const key = await storeKeyFor(body.userId);
  if (!key) return NextResponse.json({ ok: false, message: "No such account." }, { status: 404 });
  try {
    assertTrainingBackup(body.backup);
  } catch (error) {
    return NextResponse.json({ ok: false, message: `That file is not a valid Spark backup. ${error instanceof Error ? error.message : ""}`.trim() }, { status: 400 });
  }
  // A restore replaces the account's copy everywhere: a new epoch makes devices take it instead of merging their
  // older copies back in.
  const record = await writeTrainingSyncRecord({ ...(body.backup as TrainingBackup), resetEpoch: new Date().toISOString() }, key);
  return NextResponse.json({ ok: true, updatedAt: record.updatedAt, workouts: record.backup.workouts.length });
}

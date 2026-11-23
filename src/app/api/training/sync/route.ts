import { PersonalExerciseSyncConflict } from "@/features/training/personalExerciseSync";
import { NextResponse, type NextRequest } from "next/server";
import { authNotConfiguredResponse, getTrainingUser, trainingAuthConfigured, trainingStoreKey, unauthorizedTrainingResponse } from "@/features/training/serverAuth";
import { readTrainingSyncRecord, writeTrainingSyncRecord } from "@/features/training/serverSyncStore";
import { noteWorkoutsSeen } from "@/features/training/workoutsSeenStore";
import type { TrainingBackup } from "@/features/training/types";
import { assertTrainingBackup } from "@/features/training/backupValidation";

export const runtime = "nodejs";

/** Each account syncs its own record; the owner keeps the original one. */
async function requireSyncUser(request: NextRequest) {
  if (!trainingAuthConfigured()) {
    return { error: authNotConfiguredResponse() };
  }
  const user = await getTrainingUser(request);
  if (!user) {
    return { error: unauthorizedTrainingResponse("Sign in to sync training data.") };
  }
  return { key: trainingStoreKey(user) };
}

export async function GET(request: NextRequest) {
  const auth = await requireSyncUser(request);
  if ("error" in auth) {
    return auth.error;
  }

  const record = await readTrainingSyncRecord(auth.key);
  return NextResponse.json({ ok: true, authenticated: true, record });
}

export async function POST(request: NextRequest) {
  const auth = await requireSyncUser(request);
  if ("error" in auth) {
    return auth.error;
  }

  let body: { backup?: unknown; merge?: unknown };
  try {
    body = (await request.json()) as { backup?: unknown; merge?: unknown };
  } catch {
    return NextResponse.json({ ok: false, message: "Invalid sync payload." }, { status: 400 });
  }

  if (typeof body.backup !== "object" || body.backup === null || Array.isArray(body.backup)) {
    return NextResponse.json({ ok: false, message: "Missing training backup payload." }, { status: 400 });
  }

  try { assertTrainingBackup(body.backup); } catch {
    return NextResponse.json({ ok: false, message: "Invalid training backup. The server copy was not changed." }, { status: 400 });
  }
  try {
    // Devices merge into the server copy; only a reset or a restore replaces it.
    const record = await writeTrainingSyncRecord(body.backup as TrainingBackup, auth.key, { merge: body.merge === true });
    // The server's own record of when each workout first arrived (for the calibration reward's checks).
    await noteWorkoutsSeen(auth.key, record.backup).catch(() => undefined);
    return NextResponse.json({ ok: true, authenticated: true, record });
  } catch (error) {
    if (error instanceof PersonalExerciseSyncConflict) return NextResponse.json({ ok: false, message: error.message }, { status: 409 });
    throw error;
  }
}

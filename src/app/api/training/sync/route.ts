import { PersonalExerciseSyncConflict } from "@/features/training/personalExerciseSync";
import { NextResponse, type NextRequest } from "next/server";
import { authNotConfiguredResponse, isTrainingSessionValid, trainingAuthConfigured, unauthorizedTrainingResponse } from "@/features/training/serverAuth";
import { readTrainingSyncRecord, writeTrainingSyncRecord } from "@/features/training/serverSyncStore";
import type { TrainingBackup } from "@/features/training/types";
import { assertTrainingBackup } from "@/features/training/backupValidation";

export const runtime = "nodejs";

function requireSyncAuth(request: NextRequest) {
  if (!trainingAuthConfigured()) {
    return authNotConfiguredResponse();
  }

  if (!isTrainingSessionValid(request)) {
    return unauthorizedTrainingResponse("Sign in to sync training data.");
  }

  return null;
}

export async function GET(request: NextRequest) {
  const authError = requireSyncAuth(request);
  if (authError) {
    return authError;
  }

  const record = await readTrainingSyncRecord();
  return NextResponse.json({ ok: true, authenticated: true, record });
}

export async function POST(request: NextRequest) {
  const authError = requireSyncAuth(request);
  if (authError) {
    return authError;
  }

  let body: { backup?: unknown };
  try {
    body = (await request.json()) as { backup?: unknown };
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
    const record = await writeTrainingSyncRecord(body.backup as TrainingBackup);
    return NextResponse.json({ ok: true, authenticated: true, record });
  } catch (error) {
    if (error instanceof PersonalExerciseSyncConflict) return NextResponse.json({ ok: false, message: error.message }, { status: 409 });
    throw error;
  }
}

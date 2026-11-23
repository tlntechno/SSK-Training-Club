import { NextResponse, type NextRequest } from "next/server";
import { aiAllowance, grantCalibrationReward } from "@/features/training/aiQuota";
import { getCoachCalibration } from "@/features/training/coachCalibration";
import { exercises } from "@/features/training/seed";
import { authNotConfiguredResponse, getTrainingUser, trainingAuthConfigured, trainingStoreKey, unauthorizedTrainingResponse } from "@/features/training/serverAuth";
import { readTrainingSyncRecord } from "@/features/training/serverSyncStore";
import { calibrationRewardEligibility } from "@/features/training/calibrationRewardRules";
import { readWorkoutsSeen } from "@/features/training/workoutsSeenStore";

export const runtime = "nodejs";

/**
 * The reward for calibrating the coach (user request 2026-11-19): 7 days of Premium, once per account. The server
 * checks the account's own synced training log, so the app can't grant it by itself. Admins already have full access.
 */
export async function POST(request: NextRequest) {
  if (!trainingAuthConfigured()) return authNotConfiguredResponse();
  const user = await getTrainingUser(request);
  if (!user || user.via !== "account") return unauthorizedTrainingResponse("Sign in with an account to get the reward.");
  if (user.admin) return NextResponse.json({ ok: true, granted: false, fullAccess: true });

  const record = await readTrainingSyncRecord(trainingStoreKey(user));
  if (!record) return NextResponse.json({ ok: false, message: "Your training log hasn't synced yet. Try again in a moment." }, { status: 409 });
  const { backup } = record;
  const catalog = [...exercises, ...(backup.customExercises ?? [])];
  const calibration = getCoachCalibration(backup, catalog);
  if (calibration.level !== "calibrated") {
    return NextResponse.json({ ok: false, percent: calibration.percent, message: `The coach is at ${calibration.percent}%. ${calibration.nextStep}` }, { status: 409 });
  }
  // 100% is enough for the coach; the Premium week also needs real training on a few different days.
  const eligibility = calibrationRewardEligibility(backup, catalog, await readWorkoutsSeen(trainingStoreKey(user)));
  if (!eligibility.ok) return NextResponse.json({ ok: false, waiting: true, trainingDays: eligibility.trainingDays, message: eligibility.message }, { status: 409 });
  const { reward, granted } = await grantCalibrationReward(user.id);
  return NextResponse.json({ ok: true, granted, reward, ai: await aiAllowance(user.id) });
}

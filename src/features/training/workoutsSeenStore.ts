import { readAccountValue, writeAccountValue } from "./accountStore";
import { updateWorkoutsSeen, type WorkoutsSeen } from "./calibrationRewardRules";
import type { TrainingBackup } from "./types";

/** When the server first saw each completed workout of an account (see calibrationRewardRules.ts). */
const key = (storeKey: string) => `workouts-seen:${storeKey}`;

export async function readWorkoutsSeen(storeKey: string): Promise<WorkoutsSeen> {
  return (await readAccountValue<WorkoutsSeen>(key(storeKey))) ?? {};
}

export async function noteWorkoutsSeen(storeKey: string, backup: Pick<TrainingBackup, "workouts">, now = new Date()) {
  const seen = await readWorkoutsSeen(storeKey);
  const next = updateWorkoutsSeen(seen, backup, now);
  if (Object.keys(next).length !== Object.keys(seen).length) await writeAccountValue(key(storeKey), next);
}

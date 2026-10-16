import type { ExercisePreference, UserProfile } from "./types";

export const exercisePreferenceOptions: { value: ExercisePreference; label: string }[] = [{ value: "avoid", label: "Avoid" }, { value: "neutral", label: "Neutral" }, { value: "like", label: "Like" }, { value: "love", label: "Love" }];

export function normalizeExercisePreferences(profile: UserProfile): UserProfile {
  const preferences = Object.fromEntries(Object.entries(profile.exercisePreferences ?? {}).filter(([id, value]) => id.length <= 120 && exercisePreferenceOptions.some((option) => option.value === value)));
  const raw = profile.exerciseVarietyPct;
  return { ...profile, exercisePreferences: preferences, exerciseVarietyPct: typeof raw === "number" && Number.isFinite(raw) ? Math.max(0, Math.min(40, Math.round(raw / 10) * 10)) : 20 };
}

export function exercisePreferenceScore(profile: UserProfile, exerciseId: string) {
  const preference = profile.exercisePreferences?.[exerciseId] ?? "neutral";
  if (preference === "avoid") return -10000;
  return preference === "love" ? 6 : preference === "like" ? 3 : 0;
}

export function isExplorationSlot(profile: UserProfile, seed: string, slot: number) {
  const hash = [...`${seed}:${slot}`].reduce((value, char) => ((value * 31 + char.charCodeAt(0)) >>> 0), 0);
  return hash % 100 < (profile.exerciseVarietyPct ?? 20);
}

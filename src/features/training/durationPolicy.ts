export interface TrainingDurationPolicy {
  preferredMin: number;
  minimumMin: number;
  maximumMin: number;
  toleranceMin: number;
}

const clamp = (value: number, minimum: number, maximum: number) => Math.max(minimum, Math.min(maximum, value));

export function buildTrainingDurationPolicy(preferredMin: number | undefined, fallbackMin = 60): TrainingDurationPolicy {
  const preferred = clamp(Math.round(typeof preferredMin === "number" && preferredMin >= 15 ? preferredMin : fallbackMin), 20, 180);
  const tolerance = preferred <= 45 ? 5 : 10;
  return {
    preferredMin: preferred,
    minimumMin: Math.max(10, preferred - tolerance),
    maximumMin: preferred + tolerance,
    toleranceMin: tolerance
  };
}

export function durationFitsPreference(durationMin: number, policy: TrainingDurationPolicy) {
  return durationMin >= policy.minimumMin && durationMin <= policy.maximumMin;
}

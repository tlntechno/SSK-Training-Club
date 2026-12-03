const weakExerciseNameTokens = new Set(["and", "or", "the", "with", "machine", "barbell", "dumbbell", "cable", "bodyweight"]);

export const freeExerciseDbExerciseIdByLocalId: Record<string, string> = {
  "back-squat": "Barbell_Squat",
  "front-squat": "Front_Squat_Clean_Grip",
  "leg-press": "Leg_Press",
  "hack-squat": "Hack_Squat",
  "trap-bar-deadlift": "Trap_Bar_Deadlift",
  "conventional-deadlift": "Barbell_Deadlift",
  "romanian-deadlift": "Romanian_Deadlift",
  "bench-press": "Barbell_Bench_Press_-_Medium_Grip",
  "incline-dumbbell-press": "Incline_Dumbbell_Press",
  "overhead-press": "Standing_Military_Press",
  "barbell-row": "Bent_Over_Barbell_Row",
  "chest-supported-row": "Straight_Bar_Bench_Mid_Rows",
  "pull-up": "Pullups",
  "chin-up": "Chin-Up",
  "lat-pulldown": "Wide-Grip_Lat_Pulldown",
  "hip-thrust": "Barbell_Hip_Thrust",
  "split-squat": "Split_Squat_with_Dumbbells",
  "cable-row": "Seated_Cable_Rows",
  "single-arm-cable-row": "Seated_One-arm_Cable_Pulley_Rows",
  "kneeling-high-pulley-row": "Kneeling_High_Pulley_Row",
  "straight-arm-pulldown": "Straight-Arm_Pulldown",
  "leg-extension": "Leg_Extensions",
  "lying-seated-leg-curl": "Lying_Leg_Curls",
  "cable-fly": "Flat_Bench_Cable_Flyes",
  "standing-cable-fly": "Cable_Crossover",
  "high-to-low-cable-fly": "Cable_Crossover",
  "low-to-high-cable-fly": "Low_Cable_Crossover",
  "pec-deck": "Butterfly",
  "lateral-raise": "Side_Lateral_Raise",
  "rear-delt-fly": "Reverse_Flyes",
  "face-pull": "Face_Pull",
  "biceps-curl": "Seated_Dumbbell_Curl",
  "hammer-curl": "Hammer_Curls",
  "reverse-curl": "Reverse_Barbell_Curl",
  "triceps-pushdown": "Triceps_Pushdown",
  "overhead-triceps-extension": "Cable_Rope_Overhead_Triceps_Extension",
  "calf-raise": "Standing_Calf_Raises",
  "cable-crunch": "Cable_Crunch",
  "ab-crunch-machine": "Ab_Crunch_Machine",
  "exercise-ball-crunch": "Exercise_Ball_Crunch",
  "pallof-press": "Pallof_Press",
  "spiderman-crawl": "Spider_Crawl",
  "mountain-climber": "Mountain_Climbers",
  "farmer-s-walk": "Farmers_Walk",
  "reverse-wrist-curl": "Palms-Down_Wrist_Curl_Over_A_Bench",
  "wrist-roller": "Wrist_Roller",
  "band-external-rotation": "External_Rotation_with_Band",
  "cable-external-rotation": "External_Rotation_with_Cable",
  "band-pull-apart": "Band_Pull_Apart",
  "crosstrainer-easy": "Elliptical_Trainer",
  "crosstrainer-intervals": "Elliptical_Trainer",
  "easy-run": "Jogging_Treadmill",
  "tempo-run": "Running_Treadmill",
  "run-intervals": "Running_Treadmill",
  "walk": "Walking_Treadmill"
};

/**
 * Exercises shown with their own technique cues only (2026-12-02): the external libraries have no close match, and a
 * name-based near match would show a different movement (the lying pullover + triceps extension matched a standing
 * overhead extension).
 */
export const LOCAL_PREVIEW_ONLY = new Set([
  "kettlebell-pullover-triceps-extension",
  "kettlebell-curl-press-out",
  "kettlebell-crush-curl-to-press",
  "kettlebell-upright-row",
  "kettlebell-halo"
]);

export function getFreeExerciseDbExerciseId(localExerciseId: string) {
  return freeExerciseDbExerciseIdByLocalId[localExerciseId];
}

export function normalizeExercisePreviewText(value = "") {
  return value
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function uniqueTokens(value = "") {
  return Array.from(new Set(normalizeExercisePreviewText(value).split(/\s+/).filter(Boolean)));
}

function meaningfulTokens(value = "") {
  return uniqueTokens(value).filter((token) => token.length > 2 && !weakExerciseNameTokens.has(token));
}

export function tokenSet(value = "") {
  return new Set(uniqueTokens(value));
}

export function tokenOverlapScore(a: Set<string>, b: Set<string>) {
  let score = 0;
  for (const token of a) {
    if (b.has(token)) {
      score += token.length > 3 ? 2 : 1;
    }
  }
  return score;
}

export function hasTrustedExternalExerciseNameMatch(localName: string, externalName: string) {
  const local = normalizeExercisePreviewText(localName);
  const external = normalizeExercisePreviewText(externalName);
  if (!local || !external) {
    return false;
  }

  if (local === external) {
    return true;
  }

  if (local.length >= 5 && external.length >= 5 && (local.includes(external) || external.includes(local))) {
    return true;
  }

  const localTokens = meaningfulTokens(localName);
  const externalTokenSet = new Set(meaningfulTokens(externalName));
  if (localTokens.length === 0 || externalTokenSet.size === 0) {
    return false;
  }

  const overlapCount = localTokens.filter((token) => externalTokenSet.has(token)).length;
  if (localTokens.length <= 2) {
    return overlapCount === localTokens.length;
  }

  return overlapCount >= Math.max(2, localTokens.length - 1);
}

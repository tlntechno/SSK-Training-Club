const weakExerciseNameTokens = new Set(["and", "or", "the", "with", "machine", "barbell", "dumbbell", "cable", "bodyweight"]);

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

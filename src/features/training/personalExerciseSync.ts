import type { PersonalExerciseDefinition, TrainingBackup } from "./types";

export class PersonalExerciseSyncConflict extends Error {
  constructor() { super("Personal exercises changed on another device. Both copies are safe. Choose Use server copy or Sync now in Profile > Tools."); }
}

export function personalExerciseDefinitionsContent(definitions: PersonalExerciseDefinition[] = []) {
  return JSON.stringify([...definitions].sort((a, b) => a.id.localeCompare(b.id)).map((definition) => ({
    id: definition.id, name: definition.name, techniqueCues: definition.techniqueCues, loggingNotes: definition.loggingNotes,
    guidance: definition.guidance ? { setup: definition.guidance.setup, execution: definition.guidance.execution, breathing: definition.guidance.breathing, mistakes: definition.guidance.mistakes, tips: definition.guidance.tips } : undefined
  })));
}

/** Missing field is a legacy client, whereas [] is an explicit, versioned empty snapshot. */
export function reconcilePersonalExerciseSync(incoming: TrainingBackup, previous: TrainingBackup | undefined, createRevision: () => string): TrainingBackup {
  if (incoming.personalExerciseDefinitions === undefined) {
    if (previous?.personalExerciseDefinitions === undefined) return incoming;
    return { ...incoming, personalExerciseDefinitions: previous.personalExerciseDefinitions, personalExerciseDefinitionsRevision: previous.personalExerciseDefinitionsRevision ?? null };
  }
  const currentRevision = previous?.personalExerciseDefinitionsRevision ?? null;
  const changed = personalExerciseDefinitionsContent(incoming.personalExerciseDefinitions) !== personalExerciseDefinitionsContent(previous?.personalExerciseDefinitions);
  if (changed && currentRevision !== null && (incoming.personalExerciseDefinitionsRevision ?? null) !== currentRevision) throw new PersonalExerciseSyncConflict();
  return { ...incoming, personalExerciseDefinitionsRevision: changed ? createRevision() : currentRevision };
}

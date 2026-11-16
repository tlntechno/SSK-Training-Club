# Follow-up review of the final R1–R7 tree

Read-only check after Claude's worker_done. No product source was edited. No Safari, no browser, no provider call, no user data. HEAD remains `bb22261d282b1ebba6f39d107aa89454378957c3`. The first pass is `REVIEW.md`. This file is the list to re-check after the next edit.

The repro is `docs/pwa-fixes-20261116/grok/repro-followup.mjs`. It compiles the cited modules to a temp directory, prints the results below, and deletes that directory.

## Hashes at this read (sha256)

| File | sha256 |
| --- | --- |
| `src/features/training/planner.ts` | `940b795db5864cec34d9b2fdbaa842f5f7f10e0cf3d0e2d298210fa2ba0f7848` |
| `src/features/training/personalExerciseSync.ts` | `9df7a8ed4400000871bd97f3013218e36d5e01738122d477c5fec4cb0fc736b9` |
| `src/features/training/exerciseOverrides.ts` | `0b6a2c61a3ec5588d93c93c3ac82f52184cebd5b38205204faeeceefba5436f2` |
| `src/components/training/TrainingApp.tsx` | `4ec766218fffd9edd77ff874cd68408462e26e231d9958916a30a01c9b8f204e` |
| `src/components/training/GuidedWorkoutScreen.tsx` | `46aad2866b4cfdae19c0c3bad691f87db3f4dbbe3a08addd61bdf1ddade95ecd` |
| `src/components/training/workoutDraftFlow.ts` | `c5de62100d0a71bf5e1f11e89f4cc49753010ad80b1ac0f62d87990491f8ae98` |
| `src/components/training/autoNextSet.ts` | `3d3203660ec928582b789d2496e33711ace9cb4f80a7617605b2abbeaaa59afd` |
| `src/components/training/WorkoutNextActions.tsx` | `e52a595b62b63136009ef8cd3a70bd303371b79ee4a5a384bfdf7d19edc1dc12` |
| `src/components/training/setFeedback.css` | `0461c65d976b9c9af196e11b1500bc2789f59c594f4fabb8d4a811c7c1bf691a` |
| `src/components/training/training-premium.css` | `1f8735863debf17d27edfcc44738daebf4ff6ef67e1da0406b4c179f02437025` |
| `scripts/pwa-fixes-tests.mjs` | `e5d1a260083ecc57da2135b17625976897e898b3e5b99c579516c3047f1a2ed4` |

## What the 25 tests actually prove

The suite was run in the first pass (25 passed). It was not run again here. From reading `scripts/pwa-fixes-tests.mjs`:

Behavior tests call the functions or render markup with `react-dom/server`: check-in key and draft restore, Set 1 ghost-id and draft rules, `validLoggedSet`, the 1200 ms scheduler (one call, latest rating, cancel on exercise/workout/unmount, manual suggest wins), suggestion numbers for an easy set, the sore-floor sentence plus a rendered panel with no "Progress next time", Add set visibility and the illness/pain/stop disable, assisted progression direction, `applyLoadSetupToDraftSets`, and `resolveSetLoadBasis`.

Source-string tests do not execute layout or a save: R6 matches the float CSS and that the dock prop has no `<RestTimer>`. R7 matches the dark `:has(.training-app)` rule, the safe-area strip, `backdrop-filter: none`, and the scroll-margin. Two R2 lines match that the composer source calls `resolveSetLoadBasis` and hides the mode buttons when `completedAt` is set. Those strings match this tree. They do not measure the timer, the keyboard, or the status bar.

The suite does not drive `TrainingApp.requestNextSetSuggestion`, so it does not see the save-time fetch.

## Closed in this tree

- A saved 40 kg `weightKg` set stays that object when Assisted is turned on. The repro printed `savedWeight: 40`, `savedSameObject: true`, and edit basis `{ loadMode: "load", perSide: false }` while the entry mode became `assistance`. `resolveSetLoadBasis` (`workoutDraftFlow.ts:68-72`) uses the completed set's own fields. The mode buttons are omitted when `set.completedAt` is set (`GuidedWorkoutScreen.tsx:664`).
- Explicit Per hand on a draft still converts with `perHandKg * 2` and `weightKg / 2` (`GuidedWorkoutScreen.tsx:649`, `671-673`), and the hint shows the combined kilograms. That is the user's explicit paired-dumbbell control. It is not the one-arm setting. One-arm sets `supportsPerHandLogging` false and does not halve. Do not remove that conversion as if it were the unilateral bug.
- Very sore chest plus difficulty 1 now keeps the stop. The repro printed `stop: true`, no kilogram, reason "Do not load this movement while pain or very high soreness overlaps its working muscles.", `invitesStep: false`. The guard is `if (feedback && !stopTraining)` at `planner.ts:863`. Illness still returns before this block.
- The separate "Progress next time" paragraph is still absent from `WorkoutNextActions.tsx` (hash unchanged from the first report). A sore, non-blocked set can still carry both the floor sentence and the easy sentence in one `reason`. That is the copy the suite locks in. It does not bypass the stop.

## Still open

### 1. Save, then rate, dispatches two provider calls

`startRest` calls `requestNextSetSuggestion` for every non-warmup set that can take a suggestion (`TrainingApp.tsx:1928-1929`). That function reaches `fetch("/api/training/next-set")` at line 1812 unless mode is `rulesOnly`, the deterministic result says stop, or the daily cap is already hit (`1788-1799`). The rating path then waits 1200 ms and calls the same function (`GuidedWorkoutScreen.tsx:301-303`, `autoNextSet.ts:7`). `nextSetContextKey` is the whole entry (`workoutIntegrity.ts:44-46`), so the rating is a new context and a new request is legitimate. The unrated save call is the extra one.

`updateSet` clears the suggestion (`TrainingApp.tsx:1757-1758`), so the scheduler's `hasSuggestion` guard does not suppress the second call.

The repro models that order with a fake provider and the real scheduler:

- Slow response: save dispatches, the rating at 1200 ms aborts that controller, then dispatches and completes. Result: 2 dispatches, 1 local count. The aborted dispatch is not counted.
- Fast response: the unrated call completes, then the rating call completes. Result: 2 local counts. The completed unrated response stays counted after the next call aborts its controller. That matches the source: `incrementDailyAiRequestCount` runs after a configured response and before `contextIsCurrent()` (`TrainingApp.tsx:1828-1832`), so a stale completed response is counted and then discarded. Keep that. Do not move the increment to after `contextIsCurrent()`.
- A return before `fetch` (rules only, stop, cap) counts nothing. The repro logged `no-dispatch` and count 0.

An abort after `fetch` can still be billed by the provider. The local counter does not include it. Do not describe that call as free.

Smallest fix: in `startRest`, do not fetch when the saved set has no feedback. The deterministic suggestion can still be shown locally. The 1200 ms scheduler is the one fetch after the rating settles. A later rating change is one new fetch because the context changed; the debounce already collapses changes inside the 1200 ms. Count a call when `fetch` is invoked, once, including when the response is later stale or aborted, and do not count a return that never fetches.

### 2. Assisted / one-arm flags are outside the sync fingerprint

`personalExerciseDefinitionsContent` hashes id, name, cues, notes, and guidance only (`personalExerciseSync.ts:7-11`). The repro printed `fingerprintIgnoresFlag: true`. A same-revision incoming backup that omits `assisted` reconciled to `keptAssisted: false` and revision `rev-1`, with no `PersonalExerciseSyncConflict`. Turning the flag on does not by itself change that fingerprint, so two current clients can also miss the toggle until some other field changes.

HEAD's allowlist is `id`, `name`, `techniqueCues`, `guidance`, `loggingNotes` (`git diff` of `exerciseOverrides.ts`). The current allowlist adds `assisted` and `unilateral` (`exerciseOverrides.ts:3`). The repro reconstructed the HEAD check: `headAllowlistRejects: true`, while `isPersonalExerciseDefinition` on this tree accepts the flagged definition. An old cached bundle therefore ignores the setup in `applyPersonalExerciseDefinition` (invalid definition returns the base exercise) and `assertTrainingBackup` throws before `importTrainingBackup` clears any store (`backupValidation.ts:15`, `storage.ts:298-299`). IndexedDB load does not run that assert (`storage.ts:177-178`), so opening the app does not wipe workouts. The loss path is a stale bundle that writes the definition back without the new keys, or a same-revision sync of that stripped object. Logged sets are not rewritten by the allowlist. This does not require a deploy before local use. Reload onto this bundle before relying on the toggles across devices.

Smallest fix: include `assisted` and `unilateral` in `personalExerciseDefinitionsContent`. The writer only emits a key when it is true, so absence means off for a current client. A stale same-revision push can still replace a flagged definition under the current reconcile rule (`personalExerciseSync.ts:21-23` throws only when the revision differs).

### 3. Phone focus still hides the timer and the bottom nav

`setFeedback.css:181-183` sets `display: none` on `.training-rest-float` and `.training-navigation__main` while a text field is focused, at `max-width: 899px`. Skip and the nav tabs are not in the layout while typing. Read from CSS only. Not run on a device.

The float itself is `position: fixed` with reserved `--rest-float-height` (`setFeedback.css:173-176`). The navigator rule at `training-premium.css:315` sets an opaque background and `backdrop-filter: none`. R6 and R7 tests only match those strings. Safari is still required before calling the timer placement or the top wash accepted.

## Re-check list

1. Save a working set with no rating, with provider mode not `rulesOnly`. One local deterministic suggestion, zero `fetch` calls. Then set a rating and wait 1200 ms. One `fetch`. Change the rating after that suggestion has settled. One more `fetch`. Two taps inside 1200 ms. One `fetch`.
2. A configured response that loses `contextIsCurrent` still increments the daily count. A return before `fetch` does not. An abort after `fetch` is not reported as free.
3. Toggle Assisted on an exercise that has a saved 40 kg `weightKg` set. The saved set is still 40 kg total after edit and save. A new draft uses assistance. Per hand on a dumbbell draft still shows the combined total. One-arm does not halve.
4. `personalExerciseDefinitionsContent` changes when only `assisted` or `unilateral` changes.
5. On a phone, focusing the load field leaves Skip and the bottom nav reachable, and the timer stays fixed. Not claimed from this review.

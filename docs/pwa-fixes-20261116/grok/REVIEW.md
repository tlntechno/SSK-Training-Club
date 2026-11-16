# PWA review R1–R7

Independent read of the working tree on 2026-11-16. This is a technical review of the current uncommitted builder changes. It is not an implemented product change and not a device acceptance pass.

HEAD is `bb22261d282b1ebba6f39d107aa89454378957c3`. Product sources below are the builder's uncommitted WIP. This review writes only this file. `docs/ios-product-backlog.md`, `docs/ios-approved-requirement-changes-20261111.md`, and `docs/CONTEXT.md` were not modified.

An early status named three items. The tree moved after that note. The saved-set assistance field and the extra "Progress next time" paragraph are closed in the hashes below. The sticky-navigator blur rule was added after that note. This report follows the later tree.

## Source hashes (sha256)

| File | sha256 |
| --- | --- |
| `src/features/training/planner.ts` | `d9f791a0aad240a7b4e15ac161e77afdd4aa93a1b397c68e08e737773a4bfd07` |
| `src/features/training/loadPrescription.ts` | `6942c64c3738d7ae2540cfd2452aeace4e45ea91ef920fafb3603c3f06aabbaa` |
| `src/components/training/TrainingApp.tsx` | `a7f3d41ef772e7b185a967fe3a72fd58c1a1bff164c02f1ff4cdbe7c98b2c604` |
| `src/components/training/GuidedWorkoutScreen.tsx` | `401aa26f1ebb76fe797dfcad62f4ef5ffd3de6222ce78fac82bbf1b5bea3c931` |
| `src/components/training/WorkoutNextActions.tsx` | `e52a595b62b63136009ef8cd3a70bd303371b79ee4a5a384bfdf7d19edc1dc12` |
| `src/components/training/workoutDraftFlow.ts` | `c5de62100d0a71bf5e1f11e89f4cc49753010ad80b1ac0f62d87990491f8ae98` |
| `src/components/training/autoNextSet.ts` | `3d3203660ec928582b789d2496e33711ace9cb4f80a7617605b2abbeaaa59afd` |
| `src/components/training/checkInDraft.ts` | `237a0bbde12360e6bc5bb2059e26330e12f8ceda8b823a8f09153e6de2762984` |
| `src/components/training/extraSet.ts` | `1f40229d613ac41cb1eb89defbb49eb2f686fc2bbfffb9c28aa9dcf1e8152dd8` |
| `src/components/training/setFeedback.css` | `1221e1c386976f4f3322933c7b3988630ec36d2f7f2d6dff789245ba12094168` |
| `src/components/training/training-premium.css` | `1f8735863debf17d27edfcc44738daebf4ff6ef67e1da0406b4c179f02437025` |
| `src/app/globals.css` | `c5ac02a7dcc7af4037b3b0c547e89efc7a22279c2850bfe74b6e3cec52000b3c` |
| `src/app/training/layout.tsx` | `a9829caa064b0af3ce9fe50adfa5d885739ce2dcc88494f010d5e673a36cdfd3` |
| `scripts/pwa-fixes-tests.mjs` | `7352ec37c1f4a4d6c6ba88129e8d79be7f14bf7743159758d439e1fe6b77a6c9` |

## What was actually run

No Safari, no keyboard, no standalone PWA, no browser, no provider call, no user data, no database reset.

1. Ran the builder's `node scripts/pwa-fixes-tests.mjs`. It compiles the cited modules to a temporary cache, exercises them with synthetic fixtures and `react-dom/server`, then deletes that cache. Result: **25 passed, 0 failed.** That covers the remount key, check-in draft restore, Set 1 ghost-id drafting, the 1200 ms rating debounce, Add set markup, the rest-timer float selector, the scoped dark page background, assisted/unilateral setup, and saved-set load basis.
2. Compiled `planner.ts`, `adaptiveCoach.ts`, `checkInDraft.ts`, and `autoNextSet.ts` to a temp directory outside the repo and printed the domain results below. That directory was removed. Those prints are the image-8 and check-in-key evidence.

## Acceptance matrix

| Req | Verdict | Evidence |
| --- | --- | --- |
| R1 Check-in stays until an explicit end, and unsaved input survives an ordinary refresh | Addressed in this tree. Key stability and draft restore were executed. The dialog was not opened in Safari. | `readinessRemountKey` returns only `readiness.id` (`checkInDraft.ts:8`). A default check-in's `date` is `now` (`adaptiveCoach.ts:100-115`) and used to be part of the dashboard key, so the 30 s wall clock (mean wait about 15 s) remounted Today and closed the dialog. Printed keys at 0 s, 15 s, and 30 s were all `readiness-2026-11-16` while `date` changed. The builder suite also rendered `WorkoutCheckIn` and found the restored note and step. |
| R2 Assisted and one-side settings, inverse assistance, old history kept | Addressed for the checkboxes, new drafts, and saved history. One draft control still doubles. | Editor checkboxes: Assisted (kg is help) and One arm or leg (`PersonalExerciseEditor.tsx:29-34`). A Russian dip with the assisted flag and no entry mode resolves to `assistance`. A clean assisted set progressed by lowering assistance; a missed set raised it (builder suite). `resolveSetLoadBasis` (`workoutDraftFlow.ts:68-72`) shows a saved 40 kg `weightKg` set as total load after Assisted is turned on. The suite asserts that. Illness still stops an assisted suggestion. |
| R3 Set 1 draft is ready, is not a logged set, and is not duplicated | Addressed in this tree and in the suite. Not clicked in a browser. | `resolveOpenSetId` ignores a ghost id. `shouldAutoDraftFirstSet` creates one draft only for an empty exercise, once per entry while mounted (`workoutDraftFlow.ts:7-27`). `validLoggedSet` is false without `completedAt` (suite). |
| R4 Rating schedules one next-set suggestion after 1200 ms, bound to the set on screen | Debounce, cancel, and same-exercise feedback are in this tree and were executed. Two residuals below. | `AUTO_NEXT_SET_DELAY_MS` is 1200 (`autoNextSet.ts:7`). Two schedules 800 ms apart produced one call, and the call saw difficulty 3, the rating at fire time. Feedback in the dock is limited to the active unit (`GuidedWorkoutScreen.tsx:241-244`). Manual Suggest cancels the timer first (`GuidedWorkoutScreen.tsx:1023`). Apply stays explicit (`shouldApplyAutomatically: false`; the panel button is the only apply). |
| R5 Visible Add set after the planned sets, including the last exercise | Addressed in markup. The label is English "Add set". Not tapped on a device. | The button is rendered when logged sets have reached the plan, next to Next exercise or Post-session check, and it is absent while a set is open (suite). `getExtraSetBlockReason` disables it for an active illness policy, a completed set with pain, or `suggestion.stopTraining` (`extraSet.ts:7-16`). The handler adds an editable draft. |
| R6 Rest timer fixed at the bottom, independent of scroll and exercise | The float is in this tree. Safari and the keyboard were not used. One CSS residual below. | `RestTimer` is a sibling `.training-rest-float` (`GuidedWorkoutScreen.tsx:1041-1054`), not a child of the dock. CSS pins it `position: fixed` above a 78 px nav allowance (`setFeedback.css:176`). The dock is `position: static` (`setFeedback.css:173-174`). A `ResizeObserver` writes `--rest-float-height` onto the screen so the flow padding tracks the timer. The timer is not keyed by exercise, so expand/collapse state survives an exercise change. |
| R7 Gray wash over the top of the workout | The app-caused wash has a scoped CSS answer in this tree. A physical iPhone was not opened, so this is not device acceptance. | Site `body` uses `--paper: #ffffff` (`globals.css:8`, `globals.css:7623`). Training layout sets `appleWebApp.statusBarStyle: "black-translucent"` and `viewportFit: "cover"` (`layout.tsx:10`, `layout.tsx:25`). That combination lets the white page tint the status-bar glass. Current CSS, scoped with `:has(.training-app)`, sets the page to `#101211` and paints an opaque strip of height `env(safe-area-inset-top)` with `pointer-events: none` (`training-premium.css:311-312`). The sticky navigator's blur is turned off for this app (`training-premium.css:315`), overriding `globals.css:2888-2899`. The active exercise heading has `scroll-margin-top: calc(max(6px, env(safe-area-inset-top)) + 88px)` (`training-premium.css:316`), which wins over the older 90 px rule because the heading sits on `.training-exercise-card--active`. The OS clock and Dynamic Island are not something the app can remove. |

## Image 8 ("too easy")

The frame is Machine chest press, difficulty 1 Easy, and a suggestion reading 55 kg, 8 reps, 4 RIR, plus "The set felt easy and your logged RIR agrees…" and "Progress next time: add the smallest jump or 1-2 reps."

That second sentence was `recommendProgression`, drawn under every rules suggestion. It ignores the difficulty rating and, when every working set is at the top of the rep range with RIR at least 1, says to add the smallest jump. The suggestion panel no longer renders that paragraph (`WorkoutNextActions.tsx` shows the suggestion reason, rest reason, and caution). The builder suite asserts the progress sentence is absent. This review ran that assertion and it passed.

The 4 RIR and 8 reps are the suggestion target, not another exercise's rating. Machine chest press is 8–12 reps. A sore chest (not very sore) on a top set printed: **50 kg, 8 reps, 4 RIR, stop false**, reason starting with the sore-muscle cap and then "The set felt easy and your logged RIR agrees. Use at most one small load step…". The exact 55 kg from the photo was not reproduced. A neutral easy top set with no soreness stayed at the last load, RIR 2, and only the easy sentence. The easy path caps the load at last load plus at most one small step (`planner.ts:876`); it does not invent a larger jump.

Very sore chest is a different result, and it is the remaining contradiction. `getSorenessLoadAdjustment` blocks a very sore primary muscle (`loadPrescription.ts:195`). The suggestion then sets `stopTraining` and the reason "Do not load this movement…" (`planner.ts:839-846`). The feedback block runs afterwards. Difficulty 1 replaces that reason with the floor sentence plus the easy/small-step sentence (`planner.ts:874-880`). Printed result: **stop true, no kilogram, 8 reps, 4 RIR**, reason "Very sore muscles cap today's load and progression. Keep at least 4 reps in reserve. The set felt easy and your logged RIR agrees. Use at most one small load step within today's target." The panel headline for `stopTraining` is "Rest today", with that sentence under it. Illness does not take this path: it returns before the feedback block, and the printed illness reason stayed "Rest now. Your illness check-in does not allow another training set."

Smallest fix: when `stopTraining` is already true, leave the stop reason. Do not append the easy sentence. Leave the illness return and the pain block as they are. The sore-but-not-blocked case, which keeps both the floor sentence and one feedback sentence, is what the builder's new test locks in. That is a copy choice, not a wrong-exercise binding.

## Remaining defects

### 1. Easy feedback replaces a very-sore stop reason

File: `src/features/training/planner.ts:839-846` then `874-880`.

Reproduction: Machine chest press, one saved working set, difficulty 1, RIR 4, reps at the top of 8–12, readiness `muscleSoreness: [{ muscle: "chest", severity: "verySore" }]`. Executed in the temp compile. `stopTraining` stays true and the kilogram is cleared, and the reason no longer says "Do not load".

Risk: the card says rest and, in the same card, tells the user the set felt easy and that one small load step is available.

Fix: skip the difficulty ≤ 2 reason assignment when `stopTraining` is already true. Do not lower the soreness block and do not change the illness early return.

### 2. Saving a set and then rating it can reserve two AI calls

Files: `src/components/training/TrainingApp.tsx:1928-1929` and `1828-1832`.

`startRest` requests a next-set suggestion as soon as a working set is saved, before a rating exists. The rating path then waits 1200 ms and requests again: `updateSet` clears the suggestion, so the scheduler's `hasSuggestion` guard is false and the timer fires. One rating tap itself is debounced to one call (executed). The extra reservation is the save that happened first.

`incrementDailyAiRequestCount` runs before `contextIsCurrent()`. A response that belongs to an aborted or superseded request still consumes a daily slot, and the function then returns without showing it.

Fix: call `incrementDailyAiRequestCount` only after `contextIsCurrent()` is true. Skip the immediate request in `startRest` when the saved set has no feedback yet, and let the 1200 ms scheduler be the one request. Manual Suggest already cancels that timer before it requests.

### 3. On a phone, focusing a text field hides the rest timer and the bottom nav

File: `src/components/training/setFeedback.css:181-183`.

At `max-width: 899px`, a focused text input, textarea, or select sets `display: none` on both `.training-rest-float` and `.training-navigation__main`. Skip, +30, and the four nav tabs are not on screen while the user is typing a load or a note. This was read from CSS. It was not exercised on a device.

Fix, still under `.training-app`: keep the bottom nav available, and move the timer with the visual viewport (or `interactive-widget`) so it sits above the keyboard. Leave the timer `position: fixed` and out of the document flow. The 78 px offset and z-index 74 (nav is 75) were not measured on a device; check them in the same pass.

## Notes that are not open failures

- Dumbbell drafts still have an explicit Per hand control that stores `weightKg = perHandKg * 2` (`GuidedWorkoutScreen.tsx:649` and `671-673`). The suggestion does the same (`planner.ts:889-890`). The one-arm checkbox does not use that control: `supportsPerHandLogging` is false when `unilateral` is set, and a per-hand 20 kg draft becomes 20 kg per side (suite). The hint under Per hand states the combined total. Leave saved sets on `resolveSetLoadBasis`. Do not migrate old 40 kg notes into `assistanceKg`.
- Check-in draft day keys use the local calendar in the dashboard. The default readiness id uses the UTC date (`adaptiveCoach.ts:60`). Around local midnight those can disagree for one hour. That is not the 15-second disappearance.
- R7 top padding on `.training-app.training-premium` is still 0 (`training-premium.css:17`). The in-flow top bar pads itself with the safe-area inset. The status strip height is 0 when `safe-area-inset-top` is 0, which is normal browser Safari rather than a standalone home-screen icon. Confirm the wordmark and the exercise title on a phone before calling R7 accepted. Do not change portfolio CSS outside `.training-app` and `:has(.training-app)`.

## Still not tested

Physical Safari, the iOS keyboard, standalone `black-translucent` status bar, scroll under the navigator, and a real refresh of the open check-in dialog. No logged user sets were read or rewritten.

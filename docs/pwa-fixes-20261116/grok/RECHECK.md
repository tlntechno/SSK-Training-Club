# Recheck after the follow-up edits

The mailbox had no new unread text. The three review notes on this dispatch were already answered in `FOLLOWUP.md`. The tree then changed, so this pass re-reads the three open items. No product source was edited. No Safari, no browser, no real provider, no user data.

`node scripts/pwa-fixes-tests.mjs` was run in this pass: **36 passed, 0 failed.** The new cases call the real dispatch helper, scheduler, planner, sync fingerprint, and keyboard-inset math with a fake provider. The wiring checks that `TrainingApp` passes `"save"` and that the screen requests `"rating"` are source-string matches. R6 and R7 remain source-string matches. They do not paint a phone.

## Hashes (sha256)

| File | sha256 |
| --- | --- |
| `src/components/training/nextSetDispatch.ts` | `143e981dc76b3f8ccf9f6afed5e0c04d73e9ce1096b1d2dba6d501491165b794` |
| `src/components/training/keyboardInset.ts` | `283932440fb5022dc6c43708609e5bfd31842b0ad69662146e2d26cd8e983288` |
| `src/features/training/personalExerciseSync.ts` | `221ed9ac9c03870b4c34106d70287d26996d5723286c442d603a2d61b772c490` |
| `src/components/training/TrainingApp.tsx` | `6e3b112a5021fd2add7625cdb4c05707c300e2ec816caee0b9f5fe0ee32fd0e2` |
| `src/components/training/GuidedWorkoutScreen.tsx` | `46aad2866b4cfdae19c0c3bad691f87db3f4dbbe3a08addd61bdf1ddade95ecd` |
| `src/components/training/setFeedback.css` | `0461c65d976b9c9af196e11b1500bc2789f59c594f4fabb8d4a811c7c1bf691a` |
| `scripts/pwa-fixes-tests.mjs` | `06293dbaefc06ef63034c3bee4b0c519826be648c1e6a37d060ec246c2c510ca` |

`GuidedWorkoutScreen.tsx` and `setFeedback.css` have the same hashes as `FOLLOWUP.md`. At this content the focus rule that set `display: none` on the timer and the bottom nav is not in the file. `FOLLOWUP.md` described that rule from an earlier read. This recheck supersedes that item.

## Closed

Save then rate makes one provider call. `dispatchNextSetSuggestion` returns `"local-only"` when `trigger === "save"` and does not call `post` (`nextSetDispatch.ts:51-53`). `startRest` passes `"save"` (`TrainingApp.tsx:1884`). The scheduler calls `request(entry, "rating")` (`GuidedWorkoutScreen.tsx:297`). The suite's fake provider saw 0 calls on save and 1 call 1200 ms after the last rating, carrying difficulty 2. A manual tap during the delay stays one call. A configured reply that arrives after the workout id changes increments the daily count and is not shown (`nextSetDispatch.ts:64-66`). Rules-only, stop, and a full daily cap do not call `post`.

The sync fingerprint includes `assisted: true` and `unilateral: true` only when those flags are on (`personalExerciseSync.ts:12-13`). A definition without them keeps the old fingerprint. Turning Assisted on against the same revision becomes `rev-2` in the suite. `false` does not invent a revision.

The keyboard path sets `--training-keyboard-inset` and `data-keyboard="open"` from the visual viewport (`keyboardInset.ts:9-11`, `GuidedWorkoutScreen.tsx:326`). CSS lifts `.training-rest-float` by that inset and adds it to the flow padding (`setFeedback.css:184-185`). The suite's fake viewport opened at 344 px, scrolled to 244 px, and cleanup removed the attribute and the listeners. A gap under 80 px stays 0.

## Still not a device pass

An abort after `post` and before a reply does not increment the count. The suite states that call may still have been charged. It is not a second save-time request.

`reconcilePersonalExerciseSync` still accepts an incoming backup when the revision is equal and the fingerprint differs (`personalExerciseSync.ts:25-26`). A stale client that drops `assisted` and sends the same revision can replace the flagged definition. Two current clients do bump the revision when the flag turns on. Logged sets are not rewritten. This does not block a local `test` branch.

Safari, the iOS keyboard, and standalone status-bar layout were not opened.

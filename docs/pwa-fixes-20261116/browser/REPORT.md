# Browser review · 2026-11-16

Read-only check of the local Training Club PWA in Orca’s built-in browser. No product source was edited. Playwright was not run. Domain tests were not re-run. Physical iPhone Safari, standalone, and Dynamic Island were not tested.

## Environment

| Item | Value |
| --- | --- |
| Engine | Chrome 150.0.7871.250, Macintosh, AppleWebKit 537.36 (Orca browser page) |
| Origin | `http://127.0.0.1:3176/training` |
| Page | `15a73d70-36d5-4714-bf97-7f1c38681342` (this review’s tab only) |
| Git HEAD | `831c6931711a947ee761e0a3279a1545ef64e026` |
| Server | Next dev, bind `127.0.0.1:3176`. Provider and training-auth env names were set empty in the server child. No Netlify call and no deploy. |
| AI | In-page `fetch` stub. `/api/training/next-set` never left the page. Other same-origin calls were not stubbed. |
| Data | Synthetic workout on this origin only. IndexedDB `ssk-training-companion`. |

Source hashes (sha256, first 12 hex) of the files cited below:

| Hash | File |
| --- | --- |
| `237a0bbde123` | `src/components/training/checkInDraft.ts` |
| `3d3203660ec9` | `src/components/training/autoNextSet.ts` |
| `143e981dc76b` | `src/components/training/nextSetDispatch.ts` |
| `e52a595b62b6` | `src/components/training/WorkoutNextActions.tsx` |
| `1f40229d613a` | `src/components/training/extraSet.ts` |
| `940b795db586` | `src/features/training/planner.ts` |
| `283932440fb5` | `src/components/training/keyboardInset.ts` |
| `0461c65d976b` | `src/components/training/setFeedback.css` |
| `1f8735863deb` | `src/components/training/training-premium.css` |

Viewports actually set: the page’s own tall webview (676×1276), then 390×844 mobile, 1280×900, and 844×390 landscape. `devicePixelRatio` stayed 1. `env(safe-area-inset-top)` computed to a 0px strip (`training-premium.css` `::before`). That does not prove iPhone Safari.

Mocked next-set posts, in order, all `mode: aiAssistCheap`, exercise `overhead-press`, set `set-cb4ba58c-c0db-4581-8857-c89ebdb295e3`, `loadMode: load`:

1. Rating **2** after Easy then Moderate (debounce).
2. Rating **2** again from a same-tick Hard + Suggest.
3. Rating **4** from Very hard, then Suggest about 200 ms later.

No fourth post. These three do not appear in the browser network log because the stub answered them locally.

## How to read a verdict

**Browser** means a click, type, wait, or reload in this tab. **Screenshot** means the PNG was opened and looked at. A code reading is named as such and is not a pass.

## R1 · Check-in draft across the 30s clock

**PASS** (browser), with one untested edge.

Steps: opened Check in, moved sleep 3→5, stepped to session setup, set 45 minutes, Evening, note `browser-r1-draft`. Waited past 35s (about 58s elapsed). The dialog stayed on “Make it fit your day.” with the same values, and `ssk-training-checkin-draft` kept the same `date`. A synthetic `visibilitychange` while the document stayed `visible` left the dialog in place. Reload reopened the dialog on step 2 with 45, Evening, the note, and sleep 5. Close check-in cleared the draft. A later save (`browser-r1-saved`, 50 min, sleep 3, afternoon) closed the dialog, cleared the draft, wrote readiness `readiness-a2f962e6-1032-4860-9861-81e5f66f2940`, and a reload did not reopen the dialog.

**UNTESTED:** a real `document.hidden` transition. Opening another Orca tab did not hide this document.

Screenshots: `screenshots/r1-checkin-before-wait.png`, `screenshots/r1-checkin-restored-after-reload.png`.

## R2 · Assisted and one-arm loads

**PASS** (browser + inspected localStorage, separate from the label).

Deadlift: Edit exercise, Assisted on, save. The saved set’s editor still said “Total load · kg” and kept 40. RIR was changed 2→3 and saved. Stored set: `weightKg 40`, `assistanceKg null`, `rir 3`, completed. The new draft’s field was “Assistance · kg” and stored `weightKg null`. After later assistance sets were logged, that first set was still `weightKg 40`, `rir 3`, assistance empty.

Overhead press: one arm/leg on. The Total/Per hand pair was gone. The form said “Load per side · kg” and “Reps per side”. Saving 20 stored `weightKg 20`, `perSide true`, `perHandKg null` (not 10 and not 40). UI: “20 kg x 6 per side · 2 RIR”. Reload kept both definitions and both labels.

Screenshots: `screenshots/r2-saved-set-total-load-40.png`, `screenshots/r2-new-draft-assistance-kg.png`.

## R3 · First set without Suggest

**PASS** (browser), plus a display bug that is not a false log.

Deadlift with no logged set showed Set 1 (reps 6, RIR 2, Save) without Suggest. Saving 40 created one completed set. Overhead press and barbell row, each with no logged set, showed Set 1 immediately. Switching and a reload did not add a second logged set or mark an empty draft completed. Opening a never-visited exercise created one draft only when its form was shown.

**Display bug:** an empty draft is summarized as “bodyweight x 6 · 2 RIR” when `weightKg` is null. Seen on the assisted deadlift draft and, later, on barbell-row drafts in `screenshots/r6-timer-expanded.png`. Fallback is `workoutUiUtils.ts` line 102. The stored set stayed incomplete.

Screenshot `screenshots/r3-set1-ready-deadlift.png` was taken while 40 was being entered, so the file can show an empty load field. The later stored set is the evidence that 40 was saved.

## R4 · One provider call, then stop text

Coach mode was set in the UI to GPT-6 Luna (`aiAssistCheap`, daily limit 3, timeout 45000) and checked in IndexedDB. The stub was installed before the ratings.

| Step | Expected | Actual | Verdict |
| --- | --- | --- | --- |
| Save a set while a provider mode is on | Local suggestion, no post | First deadlift save, while mode was still rules-only, showed a local card and 0 stub posts. Later saves under `aiAssistCheap` also added 0 posts. | PASS |
| Easy, then Moderate within 1200 ms | One post with rating 2 | One post, rating `[2]`, that set id. The in-flight “0 calls before 1200 ms” sample was not taken; the settled log is one call. | PASS |
| Hard and Suggest in the same turn | One call for the new rating | One extra post, but rating stayed `[2]`. UI then showed Hard pressed. The panel stayed “Checking...” with the old “easy feeling” reason and source `rules`. A later wait did not add another post. | FAIL |
| Very hard, then Suggest after ~200 ms | One call, rating 4, no second call after the delay | Post 3 arrived on the Suggest click with rating `[4]`. 1.6 s later the log was still 3. Panel resolved to “19 kg · 3 reps · 3 RIR”, source `ai`. | PASS |
| Switch exercise | Old feedback and suggestion stay behind | Barbell row had no feedback block and no suggestion panel. Overhead text was gone. | PASS |
| Pain flag on the saved set, then Suggest | Stop, no progression text, Apply does not log | “Rest today”. No Apply button. Logged sets stayed 1, weight 20. Stub count stayed 3. Reason text was still “Pain was flagged, so reduce load and keep the next set clearly easy.” | FAIL on the progression sentence. PASS on Apply / no auto-log. |
| Front delts set to Very sore in check-in, pain flag cleared, then Suggest | Stop, no load step, Apply does not log | “Rest today”. Reason: “Do not load this movement while pain or very high soreness overlaps its working muscles.” Caution: “Very sore muscles cap today's load and progression.” No Apply. Set stayed one logged row at 20 kg. Stub count stayed 3. | PASS |

The same-tick failure matches the code: Suggest cancels the 1200 ms timer (`GuidedWorkoutScreen.tsx` around the `onSuggestNext` handler; `autoNextSet.ts` `cancel`), and the request is built from the entry rendered before the rating `setState` commits. When the rating then commits, `isCurrent` fails and `nextSetDispatch.ts` returns `"stale"` after `publish({ busy: true })` without a later `busy: false` (the `isCurrent` return around lines 64–66). The panel can sit on “Checking...”.

The pain sentence is written in `planner.ts` around lines 768–774 while `stopTraining` is already true from `lastSet.pain` (around line 726). The feedback block below is skipped for a stop, but this pain branch has already set a reduce-load reason.

Screenshots: `screenshots/r4-pain-stop-rest-today.png` (card under the nav before scroll), `screenshots/r4-pain-stop-cleared.png`, `screenshots/r4-verysore-stop.png`.

## R5 · Add set

**PASS** for the click and the pain block. **Gap** for very-sore after the last planned set.

Overhead press planned 3. After three logged sets of 20 kg per side, the dock showed “Next exercise”, the name Barbell row, and Add set. Very sore front delts did **not** disable Add set, because a finished planned count clears the suggestion (`canSuggestNextSetForEntry` in `workoutUiUtils.ts` returns false once logged sets reach `plannedSets`, and the request path clears that entry’s suggestion). `getExtraSetBlockReason` only sees `stopTraining` when a suggestion object is still there (`extraSet.ts`).

Flagging pain on overhead set 3, then saving, disabled Add set and showed “Pain was flagged on this exercise, so no extra sets today.” The button stayed next to Next exercise. Screenshot: `screenshots/r5-add-set-blocked-pain.png`.

Barbell row: three sets saved at 50 kg. Add set was enabled. The click added a new incomplete set (`set-a86ccf6c-e4ea-4b3c-b0fa-d13433542e66`), opened “Set 5 load in kg” empty, left the heading on Barbell row, and did not change the logged count.

Face pull, after every exercise had its planned logged count: the dock showed “Post-session check” and Add set, with no next-exercise name. The click added an incomplete draft, opened “Set 4 load in kg”, stayed on Face pull, and did not open post-session. Logged count stayed 2. That draft was not saved.

Illness was not used as a second block. The pain reason above is the block that was shown.

## R6 · Rest timer

**PASS** for a fixed running timer. **FAIL** when the timer is expanded on a short viewport.

A save and “Rest last” started a real countdown (overhead set 1 at 3:30, matching the on-screen “rest 210 sec”; later “Rest last” on set 3 again started at 3:30). Scroll moved the heading (495 → 39, then `scrollY` 0 → 443) while the float stayed at top 1123 / bottom 1186 in the 1276-tall view, 8 px above the nav (`z-index` 74, `position: fixed`, `setFeedback.css`). Switching to barbell row left the label “Overhead press set 3” and the clock ran 3:11 → 3:09. Skip was the hit target. Expand showed Pause, Add 30 sec, and Done, each hit as itself, and the panel grew upward (top 942) without crossing the nav.

On 390×844 with the panel expanded, Save’s box sat at y 825–873 under the nav (nav top 762). The hit at y 829 was the nav, not Save. Scrolling (`scrollY` 900) moved Save to y 425–473, above the timer, and the hit was Save. So Save is reachable, and it is covered if it sits in the nav band.

Focus: “Set 2 load in kg” took focus and kept value 50. Opening Set options and typing produced note `browser-r6` on that test set. `visualViewport` height stayed equal to `innerHeight` (1276, later 844). `.training-app` did not get `data-keyboard` or `--training-keyboard-inset`. This webview did not open a software keyboard. That is not a physical iPhone keyboard result. `keyboardInset.ts` only sets the attribute when the visual viewport is at least 80 px shorter than the layout height.

Screenshot: `screenshots/r6-timer-expanded.png`. The expanded card covers the lower part of Post-session / Add set on the tall phone-width view. “Rest alerts off.” sits on the timer’s bottom edge.

## R7 · Header, status, nav

**PASS** for the top bar on a tall or desktop layout. **FAIL** for the expanded timer on a short landscape screen. Physical Safari remains **UNTESTED**.

390×844 at `scrollY` 0: header “ssk COACH” is in normal flow (`position: static`, background `rgba(0,0,0,0)`, height 82). The safe-area strip is 0 px. “Do planned Full Body” sat at y 156, below the header. Bottom nav was fixed, `rgba(37, 43, 39, 0.93)`, y 762–832, and its Today button was the hit target. After scrolling to `scrollY` 500 the header’s top was -500, so it is not a sticky cover. The exercise title scrolled off. The expanded timer occupied y 510–754 and covered the middle of the set card. Screenshot pair: `screenshots/r7-mobile-390x844-top.png`, `screenshots/r7-mobile-390x844-scrolled.png`.

1280×900: the section nav moves to the top beside the logo. The title and “Barbell row” were clear of that bar. The expanded timer floated over the lower set card; “Rest alerts off.” was clipped at the bottom of the 900 px viewport. A later hit-test, after the timer had been restarted, found the RIR input to the right of the timer rather than under it. Screenshot: `screenshots/r7-desktop-1280x900.png`.

844×390 landscape: the expanded timer covered “Do planned Full Body” and sat on top of the bottom nav. “Rest alerts off.” overlapped the nav labels. Screenshot: `screenshots/r7-landscape-844x390.png`.

None of these viewports show Safari’s black translucent status bar, Dynamic Island, or a standalone home-screen window.

## Console and network

Console buffer at the end: React DevTools notice and `[HMR] connected` only. No console error in that buffer.

Network window (last 40 entries): only `POST http://127.0.0.1:3176/api/training/rest-alert` → **503**. No other host. The 503 is `authNotConfiguredResponse` in `src/features/training/serverAuth.ts` (status 503, “Training auth is not configured”), because this server was started with training auth empty. The on-screen timer still counted down, and the expanded panel said “Rest alerts off.” The stub did not block this route. No OpenAI or other external call was recorded.

## Live provider · Save, then Rate

A later mandate allowed a few real next-set calls through the existing route. The first test server had been started with provider env names forced empty. That process group was stopped and replaced with `next dev` on the same `127.0.0.1:3176`, loading `.env.local`. No key was printed. A `rulesOnly` probe returned `configured: true` and did not call the model (server log `rules_fallback`). An empty login returned 401, so training auth is configured. The test tab signed in through `/api/training/auth/login`; the status check was authenticated. The in-page stub was gone after reload.

The stubbed session had stored `training-ai-requests-2026-11-16 = 3`. Those three were fake `configured: true` answers, not provider calls. The synthetic origin counter was set back to 0 so the real limit of 3 could apply to real calls. The limit itself was not raised.

Rating barbell row set 4 did not call the provider. That exercise already had its planned sets logged, and `canSuggestNextSetForEntry` returns false in that case, so the debounced request is dropped before `fetch`.

Biceps curl was added from the library (planned 2, no sets). Set 1 was saved at 15 kg × 15. That save made no next-set post. Moderate was then clicked once. After the debounce, one real response came back:

| Field | Value |
| --- | --- |
| Browser calls | 1 `POST /api/training/next-set` |
| HTTP | 200, `ok: true`, `configured: true` |
| `source` | `ai` |
| `modelUsed` | `gpt-6-luna` (mode `aiAssistCheap`) |
| Exercise / set / rating | `biceps-curl`, `set-403205e0-5d09-4c0c-beaa-ec5458ef8d76`, difficulty 2 |
| Daily count after | 1 of 3 |
| Server log | `openai_request_start` then `success`, `durationMs` 5468, `usedFallback: false`, `currentSetCount: 1` |
| UI | “15 kg · 8 reps · 2 RIR”, reason about holding 15 kg, Apply visible |

Apply was not clicked. The exercise still has one logged set at 15 kg. This is a live AI pass for Save → Rate → one next-set response. No second Suggest call was made. No token or cost figure is estimated here.

Screenshot: `screenshots/r4-live-next-set.png`.

## Left running

The replacement dev server is still bound to `127.0.0.1:3176` (node pid 60721 when checked). This review’s browser tab is still open on that origin and holds the synthetic workout, now signed in on this origin only. The other tab (`localhost:3000`, connection refused) was not touched. `next-env.d.ts` was rewritten by the dev server and restored to HEAD. User iOS doc edits were not touched.

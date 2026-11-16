# PWA fixes 2026-11-16 · Claude builder report

Auth: this worker ran on the user's own Claude subscription (`claude auth status`: claude.ai, firstParty,
pro). `ANTHROPIC_API_KEY` was not set and no API fallback was used. Nothing was deployed or pushed by this worker. Per the user's mandate (2026-11-16), Root creates and pushes Git branch `test`; this worker makes no Git changes.
`docs/DESIGN.md` does not exist; no general design direction was written.
Grok findings: msg_5f0bd72a4318 (working-copy findings on R2/R4/R7 and the AI count) are handled in the section "Grok findings" below.

Source state at final verification (sha256, first 12 characters): GuidedWorkoutScreen.tsx 401aa26f1ebb, WorkoutNextActions.tsx e52a595b62b6,
TrainingApp.tsx a7f3d41ef772, workoutDraftFlow.ts c5de62100d0a, planner.ts d9f791a0aad2, setFeedback.css 1221e1c38697,
training-premium.css 1f8735863deb.

## R1 · Check-in closes after ~15 s
- **Cause:** `TrainingApp.tsx` keyed `TrainingCoachDashboard` with `${todaysReadiness.id}-${todaysReadiness.date}`.
  With no check-in today, `getTodaysReadiness` returns a default whose `date` is `now`. The wall clock refreshes
  every 30 s and on `visibilitychange`, so the key changed, the dashboard remounted, and its local `checkInOpen`
  state and the dialog's input were lost. That explains "random, about 15 s" (0–30 s).
- **Fix:** the key is `readinessRemountKey()` = check-in id (`checkInDraft.ts`). Unsaved input and step are kept
  per local day in localStorage and restored on reload; the dashboard reopens the dialog while such a draft
  exists. Save or explicit close clears it.
- **Test:** the key stays the same at 0/15/25/30/60/90 s, and the old key changing after 30 s is shown as the
  repro. Save and a new day still change the key. Draft read/write/day-roll/clear/corrupt. Server-rendered
  `WorkoutCheckIn` shows the restored note, minutes and step.
- **Limit:** real dialog behaviour across a full iOS app kill is not verified on a device.

## R2 · Edit exercise: assisted / single hand
- **Existing contract:** `LoadMode` load/assistance/perHand; assistance only for named pull-ups/chin-ups;
  per hand meant paired dumbbells (stored as ×2 total). Personal definitions held only name/cues/notes.
- **Fix:** explicit checkboxes in `PersonalExerciseEditor` → `assisted` / `unilateral` on the definition
  (strict allowlist with boolean checks; old definitions stay valid) → `Exercise.personalLoadSetup`.
  `resolveEntryLoadMode`, `supportsAssistanceLogging`, `supportsPerHandLogging` (off for one-arm work) and
  `logsPerSide` live in `planner.ts`. In assisted mode the field reads "Assistance · kg". The deterministic
  suggestion never returns a total-load kg (the old 47 kg is not offered) and progression lowers assistance.
  In one-arm mode the labels read "Load per side · kg" / "Reps per side", new sets get `perSide: true`, and
  nothing is converted. Changing the setup only rewrites unsaved draft sets (`applyLoadSetupToDraftSets`).
  Saved history is untouched. The AI next-set request carries `loadMode` and `perSide`, plus one guidance line
  on load meaning, and stays locally validated.
- **Test:** persistence (backup, JSON round trip, allowlist), assisted progression up/down, first set without
  load kg, illness stop unchanged, old `weightKg: 47` set untouched, per-hand 20 kg → 20 kg per side (not 10/40),
  a native pull-up keeps assistance, AI sanitizer.
- **Limit:** an older cached client with the old strict allowlist rejects definitions with the new flags (see
  `docs/decisions.md` #3). A history set logged as total load before the toggle still reads as load.

## R3 · Set 1 not ready on a new exercise
- **Cause:** `flow.expandedSetId` (persisted) could point at a set that no longer exists in the active exercise.
  This happens after Change exercise (`replaceWorkoutExercise` drops drafts), AI edits or a reload. The ghost id
  blocked the auto-draft effect and made the dock think a set was open, which put the old feedback in the page
  flow (images 2/3).
- **Fix:** `resolveOpenSetId` / `shouldAutoDraftFirstSet` (`workoutDraftFlow.ts`). Only a set in the active
  exercise counts as open. Set 1 is drafted from plan/history defaults (`createSet`) without AI, once per
  entry/exercise.
- **Test:** ghost id → draft, exercise swap → fresh Set 1, no duplicates on rerender/back/reload, draft is not
  a logged set.

## R4 · Rating → automatic next-set suggestion
- **Cause:** a suggestion was only requested on Save, before any rating. Rating called `updateSet`, which
  cleared that suggestion, and nothing requested a new one. The after-set feedback card followed a global
  `feedbackTarget`, so a previous exercise's set stayed on screen after switching (images 2/3/6).
- **Fix:** `autoNextSet.ts`: debounce 1200 ms (no earlier value existed). When the timer fires it reads the live
  workout and active exercise through a ref, not a closure. It cancels on exercise/workout/phase change,
  unmount, delete, edit, re-save and manual request. It skips when the set is unsaved, rating cleared, a newer
  saved set exists, or a suggestion/request already exists, so one rating gives one reserved call. The result is
  only shown. The after-set card shows only for the exercise (or superset) on screen.
- **Test (fake timers):** debounce, latest rating used, idempotent, cancel on exercise/workout change and
  unmount, delete/un-save/clear/newer set, manual request wins.
- **Image 8 ("too easy"):** not a binding bug. That suggestion came from a manual request after rating and used
  the current set. It is conservative by design. Easy + RIR ≥ 3 allows at most one small load step. The
  readiness ceiling (`getContextualLoadCeiling`) aims at the top of the rep range at the target RIR, which can
  lower kg while raising reps. Target RIR is floored by the plan and soreness. The "Progress next time…" line
  under it is the separate `recommendProgression` hint. No progression rule or illness/pain guard was changed.
  If the user wants bolder within-session jumps, that is a product decision for later.

## R5 · Add set after the planned sets
- **Fix:** `WorkoutNextActions` shows "Add set" next to Next exercise / Post-session check (last exercise
  included) once the planned sets are done. It creates an editable draft in the same exercise and does not log
  or navigate. It is disabled with a visible reason for illness, pain on this exercise, or a stop decision
  (`extraSet.ts`). Not offered for cardio, before the plan is done, or while a set is open.
- **Test:** server-rendered markup for each of these states, plus the block reasons.

## R6 · Floating rest timer
- **Cause:** while a set was open, the dock (`.training-workout-dock--editing`, `position: static`) carried the
  `RestTimer` into the page flow (images 4/7). When it was fixed instead, the dock with Set N + timer + feedback
  could cover Apply (image 8).
- **Fix:** `RestTimer` is rendered once at screen level in `.training-rest-float`: fixed above the nav and safe
  area (`bottom: max(12px, safe) + 78px`; at ≥900 px, near the bottom), outside the exercise card. Its time,
  Skip and expand/collapse state survive exercise changes, and feedback cannot move it. The dock is in the
  flow. `--rest-float-height` (ResizeObserver) reserves exactly the timer's height under the content. On phones
  the float and nav hide while a text field/select has focus.
- **Test:** structural source/CSS checks only. No transform/filter ancestor that would break `fixed` was found
  above `.training-screen`.
- **Limit:** real iOS keyboard and standalone behaviour are not verified. The `:has()` focus rule needs iOS 15.4+.

## R7 · Light/blurred band under the status bar
- **Cause:** the app's own surface. Site-wide `body { background: #fff }` also applies on `/training`. With
  `statusBarStyle: black-translucent`, the iOS top edge effect samples that light page background, giving a
  light grey blur over the header and navigator. No app element covered the status-bar inset either. The
  clock, battery and the system edge effect itself belong to iOS, and the app cannot control them.
- **Fix:** `html:has(.training-app), body:has(.training-app)` get a dark background (scoped; portfolio pages
  unaffected). A fixed opaque strip with the height of `safe-area-inset-top` and `pointer-events: none` sits
  below the status bar, so it cannot take taps. The sticky navigator already starts below the inset.
- **Test:** structural CSS check (scoped, no unscoped html/body rule). Not verified on a device.

## Grok findings (msg_5f0bd72a4318) · fixed or assessed
- **R2 saved-set basis (data risk): fixed.** The composer now binds a saved set to the basis it was recorded with
  (`resolveSetLoadBasis`: own `assistanceKg` / `perHandKg` / `weightKg` / `perSide`); only drafts follow the new
  setup. The load-mode switch is no longer offered on saved sets. So an old 40 kg `weightKg` set stays
  "Total load 40 kg" after turning on Assisted, and editing or saving it cannot clear `weightKg`. No migration is
  based on the note "Assisted". Test: "R2 (Grok)". The existing paired-dumbbell per-hand ×2 contract is unchanged
  for new paired sets; the one-arm setup disables it.
- **R4 reason/hint: fixed.** The feedback branch no longer overwrites the protective explanation. When the
  soreness floor or load ceiling applies, the reason reads `<protective limit> Keep at least N reps in reserve.
  <one feedback sentence>`. The rules-only "Progress next time…" line was removed from the next-set panel.
  Pain/illness branches are unchanged. Test: "R4 (Grok)" (using "sore"; "very sore" blocks the movement entirely).
- **AI daily count: assessed, no code change.** `incrementDailyAiRequestCount` runs only after the route returned
  `ok` with `configured: true`, meaning a provider call really happened. It is counted even when the answer
  arrives stale, which is correct because the call was paid. Requests that never go out (limit reached, rules
  only, stop decision) are not counted. Remaining gap: a request the client aborts (for example the save-time
  request that a rating supersedes) is not counted, although the server may already have called the provider.
  Auto-suggest can therefore cause a save-time call plus one per settled rating. Not tested against a fake
  provider: that would need the request logic extracted from `TrainingApp`.
- **R7 navigator/offset: fixed.** The sticky navigator is opaque (`var(--training-bg)`, no `backdrop-filter`).
  The active heading scrolls to `safe-area-inset-top + 88px`. On devices without an inset the strip height is
  0, which is intended there.

## Follow-up after Grok's final review (Root task task_3d884e7b2632)
Each fix has a regression test that fails against the previous code (checked by temporarily restoring the old
line/rule: exit 1) and passes now.
1. **Very sore + easy rating rewrote the stop: fixed.** `planner.ts` skips the feedback branch when a stop already
   applies (very-sore/pain block or pain on the set). The stop reason ("Do not load…" / "Pain was flagged…") and
   the no-load result are kept, with no progression text. Sore (no stop), illness and the pain load reduction are
   unchanged. Test: "Follow-up 1".
2. **Save -> Rate made two provider requests: fixed.** Saving now shows only the free local suggestion
   (`trigger: "save"`). The provider is asked once, after the settled rating (`"rating"`, 1200 ms) or on
   **Suggest next set** (`"manual"`, still works without a rating). The dispatch moved into
   `nextSetDispatch.ts`, with the route call (`fetch("/api/training/next-set")`) injected from `TrainingApp`.
   A fake-provider integration test (real planner, scheduler, dispatch and validator; harness mirrors
   `TrainingApp`'s clear/abort) shows:
   - Save -> Rate -> corrected rating gives 1 request, built from the latest rating.
   - Manual during the delay gives 1 request; manual without a rating works.
   - A session switch cancels the pending request.
   - A stale configured reply is counted but not shown.
   - Daily limit and rules-only never dispatch.
   Accounting is kept as Root required: a configured provider's reply counts even when stale.
   **Remaining limit:** a request aborted before any reply (for example the rating changes while a request is in
   flight) is not counted. The server may already have called the provider, so that call may have been charged
   without counting toward the daily limit. Tests: "Follow-up 2".
3. **Focus hid the timer and navigation: fixed.** The `display: none` focus rule is gone. `keyboardInset.ts`
   watches `visualViewport` resize/scroll and sets `data-keyboard="open"` and `--training-keyboard-inset` on the
   training app root only. The rest timer, with Skip and its controls, is lifted just above the keyboard; content
   gets the same extra space; focused fields scroll clear of the timer. Navigation is never hidden; it may sit
   behind the keyboard while typing. Synthetic tests cover the calculation, resize/scroll and cleanup. Not
   verified on physical Safari. Test: "Follow-up 3".
4. **Sync fingerprint ignored the new flags: fixed.** `personalExerciseDefinitionsContent` includes `assisted` /
   `unilateral` when true. Definitions without them, or with `false`, keep their exact previous fingerprint, so
   no spurious revision or conflict. Turning a flag on creates a new revision and syncs. Test: "Follow-up 4".

Commands (after the follow-up, each exit 0): `npm run typecheck`, `npm run lint`, `git diff --check`; `node scripts/`
domain-tests, production-tests, coach-model-tests, load-prescription-tests, illness-domain-tests,
set-feedback-tests, personal-exercise-tests, training-reset-tests, pwa-fixes-tests (36);
`env -u OPENAI_API_KEY -u ANTHROPIC_API_KEY node scripts/smoke-routes.mjs` (98 pages); `npm run build` with keys
unset (run before fix 4, which only changed a pure function; the generated `next-env.d.ts` was restored).
Source state: planner.ts 940b795db586, personalExerciseSync.ts 221ed9ac9c03, TrainingApp.tsx 6e3b112a5021,
GuidedWorkoutScreen.tsx 46aad2866b4c, nextSetDispatch.ts 143e981dc76b, keyboardInset.ts 283932440fb5,
setFeedback.css 0461c65d976b, pwa-fixes-tests.mjs 06293dbaefc0.

## Verification (2026-11-16, local)
- `npm run typecheck` exit 0 · `npm run lint` exit 0 · `git diff --check` exit 0.
- Unit suites, each exit 0: domain, production, coach-model, load-prescription, illness-domain, set-feedback,
  personal-exercise, training-reset, **pwa-fixes (25 tests)**. All rerun after the Grok fixes.
- `smoke-routes` (local Next server, provider keys unset) passed: 98 pages, 5 source checks, 8 redirects.
- `npm run build` exit 0 (keys unset). It rewrote the generated `next-env.d.ts`, which was restored afterwards.
- Not run: Playwright e2e (no browser start allowed). No baseline failures were seen.
- **Not verified:** physical iPhone Safari/standalone, keyboard, real touch GUI. Nothing here claims the app
  works on the user's phone or has been deployed. Publishing to branch `test` does not wait for Safari acceptance.

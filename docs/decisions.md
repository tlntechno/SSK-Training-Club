# Decision log

## 2026-11-18 · Spark identity proposal

- User requested a powerful, masculine, clean premium identity with a BAM icon, tied to Spark as a kick.
- Proposed direction: **Controlled Impact**, a compact angular impact mark and heavy SPARK wordmark using the app's
  current Carbon/Chalk/Ember palette. See `brand/spark-impact-20261118/IDENTITY.md` and the generated board there.
- Follow-up: user approved the visual direction (”Snyggt!”) and requested vector originals replacing everything in
  `public/brand/spark`. Delivered outlined symbol/wordmark/logo SVGs, app icons and PNG/favicons; prior 153 files archived
  under the brand documentation, removed from the public folder. Canonical geometry is maintained in
  `scripts/brand/generate-spark-impact.mjs`. No app wiring or deployment requested or performed.
- Alignment correction after user screenshot: lower the symbol by 20.56 vector units in all combined logos,
  centring its visible bounds on the wordmark. Expand viewBox height to 272 for balanced margins. Symbol shape,
  lettering and standalone assets are unchanged; refreshed preview checked on light and dark backgrounds.
- User then requested app implementation. Use the aligned chalk lockup as one image in navigation, sign-in and
  loading states; Carbon app icon for installation and notifications, Ember favicon for tabs. Use PNG for Apple.
  Worker cache v4 warms the brand assets. Local browser and focused checks passed; no deployment or physical iPhone proof.

## 2026-11-16 · PWA fix batch R1–R7 (Claude builder)

1. **Auto next-set delay: 1200 ms.** No earlier delay existed. A rating on the latest saved set requests one
   suggestion after 1200 ms without further changes. A manual "Suggest next set" cancels the pending automatic
   request. The suggestion is only shown; it is never applied or saved without the user choosing to.
   Follow-up: Save itself makes no provider call (local suggestion only), so Save -> Rate is one request. A
   configured provider's reply counts toward the daily limit even when stale (Root decision). A request aborted
   before any reply is not counted; this is a known limitation.
2. **Only the rest timer floats.** The rest timer is fixed above the bottom navigation and safe area. The action
   dock (next action + after-set feedback) moved back into the page flow. Before, the fixed dock could cover
   Save/Apply (image 8). It was also put in the flow while a set was open, which carried the timer with it
   (images 4/7). Space under the content matches the timer's measured height. Follow-up: nothing is hidden on
   focus; with the keyboard open the timer is lifted above it (visualViewport inset) and content space grows.
3. **Exercise setup is explicit and personal.** `assisted` and `unilateral` are optional booleans in
   `PersonalExerciseDefinition` (strict allowlist extended). Assisted means kg = assistance, so less is harder.
   Unilateral means kg and reps are per side; values are never halved or doubled, and per-hand ×2 is disabled.
   New sets are marked `perSide`. Saved sets keep their recorded meaning. Older clients with the old strict
   allowlist would reject definitions that use the new flags. Client and server ship together, but a stale
   cached PWA build should be refreshed after a future deploy.
4. **Extra sets are the user's own choice (user decision, 2026-11-16).** "Add set" appears once the planned sets
   are done, including on the last exercise, and is always visible and clickable. It has no block, warning or
   explanation for pain, soreness, illness or an AI stop ("ha knappen där i alla fall … behöver inte ha nån
   förklaring"). It only creates an editable draft and never logs or navigates. The AI's own next-set safety
   answers are unchanged and separate.
5. **Pain on the last set is a stop with no load.** This replaces the earlier 0.9× reduction, so the stop reason
   is unambiguous.
6. **Design feedback (user, 2026-11-16).** Rounded-rectangle rating buttons; dock with a shadow and no border;
   Coach chat in Tools; saved-set feedback edited inside the set; fluid Set options grid.

## 2026-11-16 · Testing ownership (user standard, all projects)
7. **The builder runs the browser tests on its own changes; no separate app-checking agents.** The builder drives
   the browser (Orca built-in webview, synthetic data, stubbed AI routes), reviews the screenshots, fixes what it
   finds, re-runs, and records results honestly. Physical-device checks stay explicit gaps until someone does them
   on a device.
8. **An explicit editor-opening action reveals Save.** Edit, Set N, Add set, Duplicate and Apply scroll Save clear
   of the bottom nav and floating timer. The automatic Set 1 draft on entering an exercise does not, so the
   heading focus stays. A stop card shows no rest advice.
9. **Training header and skip link (2026-11-16).** The status-bar inset is added on top of the header row
   (`--training-safe-top`), never taken out of it. On the training route only, the site-wide skip link is hidden
   inside the page until focused (not parked above the document) and `html` scrolling is not smooth. The global
   portfolio rules stay unchanged.
10. **Next-set suggestion only after rating or Skip rating (user, 2026-11-16).** Save never requests or shows a
    suggestion. A rating (1200 ms debounce, latest wins) or the explicit "Skip rating" button asks once; "Skip rest"
    on the timer never skips feedback.
11. **Suggestion replaces the rating in the floating rest panel (user design feedback, 2026-11-16).** A collapsed
    card (target + Apply, cautions/stops visible, reason under "Why"), bound to the saved set it came from. The float
    stays compact; short landscape uses two columns.
12. **Full-width exercise navigator; mobile only (user, 2026-11-16).** The stuck navigator spans the screen width on
    phones. Desktop styles are not a target and need no checking.

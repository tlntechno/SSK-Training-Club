# Live recheck · final browser pass · 2026-11-16

Retest of the checkpoint on the preserved tab `15a73d70-36d5-4714-bf97-7f1c38681342` at `http://127.0.0.1:3176/training`. Chrome 150.0.7871.250. The page was reloaded before the clicks. Hashes matched the checkpoint at the start and again at the end. HEAD remains `831c6931711a947ee761e0a3279a1545ef64e026`; the working tree is the checkpoint. No product file was edited. Physical iPhone Safari and a real OS keyboard were not used.

Checkpoint sha256 prefixes: GuidedWorkoutScreen `0868cf72e75c`, TrainingApp `9c37a0e7308b`, planner `db3272f2837b`, workoutIntegrity `f0738b9cf4dc`, autoNextSet `30799157dbb0`, nextSetDispatch `9783cc10ee59`, restFloatPlacement `a5a077409170`, workoutUiUtils `3b74039276fe`, setFeedback.css `ecb614023109`, training-premium.css `7e7fee256b5d`.

## Provider calls

Two real `POST /api/training/next-set` responses, both HTTP 200, `configured: true`, `source: ai`, model `gpt-6-luna`, mode `aiAssistCheap`. The server log has two `openai_request_start` lines and two `success` lines (`usedFallback: false`). The earlier `rules_fallback` line is the rules-only probe, not an AI pass.

| # | When | Exercise / set / rating | Notes |
| --- | --- | --- | --- |
| 1 | Earlier Save → Rate | `biceps-curl` / `set-403205e0-5d09-4c0c-beaa-ec5458ef8d76` / 2 | Already recorded. Not repeated. |
| 2 | This retest, same-turn Hard + Suggest | `biceps-curl` / `set-134e7621-6eb4-48fe-9bcc-1bb6ad618ebd` / 3 | New set saved at 12 kg × 15 first. The post carried rating 3, not an older value. |

Daily count on this origin went from 1 to 2. Limit stayed 3. No stub answered either call. A pass-through recorder was installed only for call 2, after a clean reload had cleared the old stub (`window.__sskMockInstalled` was false). The pain-stop Suggest that followed did not add a third post.

## Same-turn rating + Suggest

**PASS.** Opened Edit on the new biceps set. The visible rating group is inside that editor (a second group in the DOM had height 0). Hard and Suggest were clicked in one page turn. The panel resolved to “12 kg · 8 reps · 2 RIR” with source `ai` and an Apply button. It did not stay on “Checking...”. Apply was not clicked. The set stayed one logged row.

## Pain stop copy

**PASS.** Pain was flagged on that same synthetic set, then Suggest. No new provider call. The panel said “Rest today” and “Pain was flagged on this set. Stop this movement for today; do not load it again.” Apply was absent. The logged weight stayed 12 kg. There is no “reduce load” sentence. A rest line remains: “Isolation/accessory set: shorter rest is enough.” Screenshot: `screenshots/recheck-pain-stop.png`.

## Add set

**PASS** for the new contract on the cases clicked. Add set is visible and not disabled. No block reason and no warning text.

Overhead press already had pain on set 3 and very-sore front delts from the synthetic check-in, with 3 of 3 sets logged. Add set was enabled. The click added one incomplete draft, left the logged count at 3, and stayed on Overhead press with Save open. It did not navigate.

Barbell row, with no pain, showed “Next exercise”, “Biceps curl”, and an enabled Add set.

Illness was not given its own check-in in this pass. The button no longer has a warning or disabled state to show for that case.

## Empty draft label

**PASS.** Barbell row drafts with no kg read “DRAFT load not set x 6 · 2 RIR”. The deadlift draft reads “DRAFT assistance not set x 6 · 2 RIR”. Spiderman crawl still reads “bodyweight”, which matches that movement. Screenshot `screenshots/recheck-load-not-set.png` shows the barbell draft line “load not set”.

## Rest timer

**PASS** on the three viewports. Skip was the hit target in each. Collapse on 390×844 shrank the float from 260 px to 79 px, kept an 8 px gap above the nav, and left Skip hittable. Expanding again restored the controls. The clock kept running (about 2:05 down through 1:09).

| Viewport | Float | Nav | Result |
| --- | --- | --- | --- |
| 390×844 | y 494–754, height 260, `--rest-float-bottom: 90px` | bottom bar y 762–832 | 8 px gap, no overlap. Title y 149–180, not covered. `screenshots/recheck-timer-390x844.png` |
| 844×390 | y 121–300, height 179, max 179 px | bottom bar y 308–378 | 8 px gap, no overlap. Title ended at y 106, above the float. `screenshots/recheck-timer-844x390.png` |
| 1280×900 | y 631–810, height 179 | top bar, not overlapping the float | Title not covered. Skip hittable. After scrolling, 0 Edit buttons sat under the float and 4 sat above it. `screenshots/recheck-timer-1280x900.png` |

On 1280×900 the float still uses a 90 px bottom inset while the section nav is the top bar. It does not cover that nav. It does cover the lower draft row until the page is scrolled.

## Not tested

Physical Safari, standalone, Dynamic Island, and a real iOS keyboard. This webview did not open a software keyboard, so `data-keyboard` was not asserted. No illness-only check-in. No third provider call.

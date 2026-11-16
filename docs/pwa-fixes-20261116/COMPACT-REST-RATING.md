# Compact rest float: rating → next-set suggestion · 2026-11-16 (builder)

Branch `test`, local only (root publishes). Mobile only, per the user ("only going to be used on mobile").

## What changed
1. **Top safe zone.** `--training-safe-top` = status-bar inset + up to 14 px extra (only when an inset exists,
   OS untouched). The sticky exercise navigator stops below it.
2. **Save never shows or asks for a suggestion.** Root cause: `startRest` (run by Save) requested the next-set
   suggestion. Now it only clears/aborts any in-flight request. A request is made only by
   - a rating (1200 ms debounce, latest rating wins), or
   - the explicit **Skip rating** button (immediately, without a rating).
3. **Skip rating ≠ Skip rest.** The timer button is now "Skip rest" and never skips feedback.
4. **Rating and suggestion live in the floating rest panel.** User design feedback replaced the "panel under the
   set card" idea: the suggestion is a collapsed card (Next set · target · Apply; caution/stop always visible,
   reason/rest inside "Why") that **replaces the rating** in the float. It is bound to the latest saved set it was
   built from (`data-set-id`); a newer save, edit or exercise switch clears it and stale replies are dropped.
5. **Compact float.** Collapsed timer + rating 148 px, timer + suggestion 140 px, suggestion alone 82 px, rating
   alone 90 px (390×844). Short landscape: two columns (timer | rating/suggestion).
6. **Full-width navigator.** The stuck exercise navigator spans the whole screen width on phones (root cause of the
   first attempt staying 350 px: base `max-width: 100%`).
7. Re-saving a set whose rating was skipped shows its rating again.

Preserved: manual Add set (draft only, no gating), assisted/unilateral logging, saved history, single-flight
requests, pain/illness stops in AI advice, no provider call on Save, final planned set asks nothing.

## Browser result (Orca webview, own `next start` :3191, synthetic fixture, in-page fetch stub, no real AI)
| Check (390×844 unless noted) | Result |
| --- | --- |
| Save set 1 (Bench) | rating only, **0 calls**, no card |
| Rate 3 | no call at 0.6 s; 1 call after debounce; card in float replaces rating, bound to set 1 |
| Apply | draft Set 2 (unsaved) prefilled, card gone |
| Save set 2, rate 2 with reply held | "Checking…" card in float bound to set 2; on release one AI card |
| Set 3 = final planned set, rate 2→4 within 400 ms | 0 calls (final set) |
| Switch to Barbell row | rating gone, timer kept, 0 calls |
| Save, **Skip rating** with reply held | 1 call with no rating, card bound to that set |
| Edit + re-save while held, then release | stale reply dropped, no card, rating back, 0 new calls |
| **Skip rest** | timer gone, rating stays (90 px) |
| Rate 3 without timer | 1 call, card alone in float (82 px); "Why" opened 115 px, Apply hittable |
| 375×667, 430×932, 390×844 | all float buttons hit-tested OK; navigator left 0, width = viewport; `scrollWidth` = viewport |
| 375×667 timer expanded | Pause/Add 30 sec/Done/ratings/Skip rating all hittable |
| 844×390 | two-column float (380+380), all buttons hittable, navigator full-width strip |

## Automated
- `tsc`, eslint (src/e2e/scripts), `scripts/pwa-fixes-tests.mjs` (46) pass.
- Mobile Playwright: 67 passed, 6 failed in areas this change does not touch: IndexedDB helper opens v4 vs app v5
  (`training.spec.ts:140/154/178`), delete-all-data landing (`training-personal-exercise.spec.ts:128`), coach-chat
  label in workout heading (`:995` strict-mode, so its sticky part is not reached) and coach chat (`:1717`).
- Updated specs for the new design: compact spec, `training-ux`, `training-personal-exercise` (feedback flow),
  `training.spec` next-set stale/timeout, final planned set, set feedback.

## Gaps
- **No new screenshots:** screenshot capture was denied by Assisted Permissions during this run. Files 01–08 in
  `compact-rest-rating-screens/` show the superseded under-card design (deleting them was also denied).
- Keyboard: the float's keyboard lift is driven by `visualViewport` in JS (unchanged here); faking
  `data-keyboard` does not move it, so keyboard geometry was not re-proven.
- Physical iPhone (Safari/standalone/OS keyboard) **not verified**.
- No real AI call (integration unchanged; stubs only). Desktop not checked (mobile-only by user decision).
- While a request is in flight the rating is replaced by "Checking…"; changing a rating after the debounce is done
  via Edit on the saved set.

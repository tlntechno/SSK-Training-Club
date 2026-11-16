# Builder browser pass · 2026-11-16 (Claude builder)

User standard from today: the builder runs browser tests on its own changes; no separate app-checking agents.
Grok's earlier evidence (`browser/REPORT.md`, `LIVE-RECHECK.md`, `HANDOVER.md`) is reused, not repeated: its two
real GPT-6 Luna calls (Save→Rate rating 2; same-turn Hard 3) and "no automatic Apply" stand. I made **no**
provider calls.

## Setup
- Orca built-in browser, page `15a73d70-36d5-4714-bf97-7f1c38681342` on `http://127.0.0.1:3176/training`. URL was
  checked before every mutation (`--expect-url`). Other tabs (3176 #2, 3177, other apps) were not touched.
- Server: `next dev` pid 60721 (parent 60704), cwd = this project, so it serves current source (hot reload).
- Synthetic data only (Grok's origin). Each reload installed an in-page stub for `/api/training/{next-set,coach,
  coach-chat,library-exercise}` that returns `configured: false`, so there are no provider calls and the daily
  counter is unchanged. The stub recorded **0** calls throughout.
- Viewports were set with `orca viewport` (mobile + touch for 390×844 and 844×390). Screenshots use scale 1: at
  scale 3 the capture tiles 3×3, a capture artifact and not the app.
- Screenshots (reviewed): `builder-screens/01…08*.png`.

## Observed (each step done by me)
| Step | Result |
| --- | --- |
| Check-in: Sleep 5, step 2, note typed, **35 s wait** (past a 30 s clock tick) | Dialog stayed open with its input. |
| Reload with the check-in open | Reopened on step 2/3; note `builder-draft-1` and Sleep 5 kept (01). Explicit Close cleared the draft. |
| Saved set, compact row | No "More feedback" block. **Edit** shows "More feedback" inside the set, with rating buttons (02). |
| Empty draft load | Row reads "load not set x 6 · 2 RIR" (not "bodyweight"). |
| Pain flag on Barbell row set 2 → **Add set** | Enabled, with no reason text or dialog. One editable draft (Set 6), logged count unchanged (3), stayed on Barbell row (03). |
| Pain on Biceps set 1, re-save (local suggestion) | "Rest today" · "Pain was flagged on this set. Stop this movement for today; do not load it again." plus caution. **No Apply**, 0 provider calls (04). |
| Exercise switch with timer running | Timer label and countdown kept; Barbell row feedback card did not follow onto Biceps curl. |
| Rating | "Hard" is a rounded rectangle; dock has a shadow, no border (04). |
| Timer expanded **390×844** | Float at y 514–754, vars bottom 90 / max 388; nav at 762–832, no overlap. Fixed through a real 400 px scroll. Hits: collapse, Skip, Pause, Add 30 sec, Done and nav are each their own target. "Rest alerts off." inside (05). |
| Timer expanded **844×390** | Float at y 121–300, max 179 (scrolls inside 189/179); nav 308–378, no overlap. Three-column controls; every hit lands on its own target; title not covered (06). |
| Timer expanded **1280×900** | Float at y 644–884 (bottom 16, max 414); "Rest alerts off." fully inside (earlier clipping fixed). Top nav scrolls with the page by design (07). |
| Collapse, then Skip | Collapsed height 79 = reserved space. Skip removed the float, the reserve and the stored timer. |

## Found and fixed in this pass
1. **Save under the bottom nav after Edit.** Seen: Save at y 769–817 under the nav (762); the tap hit the nav.
   Grok saw the same.

   Fix: `computeRevealScroll` (`restFloatPlacement.ts`) plus an effect in `GuidedWorkoutScreen`. After an explicit
   Edit, Set N, Add set, Duplicate or Apply, the page scrolls just enough that Save clears the nav and timer. The
   set header stays at ≥72 px, and the automatic Set 1 draft on entering an exercise keeps the heading focus.

   Browser re-run: Save at 619–667, 8 px above the timer, hit = Save (08).
2. **Rest advice on a stop card.** "Isolation/accessory set: shorter rest is enough." showed under "Rest today".
   It is now hidden when `stopTraining`. Browser re-run confirmed.

Regression tests: two new tests in `scripts/pwa-fixes-tests.mjs`; each fails with the HEAD version of its file
and passes now (46 total).

## Playwright (fake/stubbed AI routes, separate origin `next start` :3190, keys unset)
The new UX needed these existing test changes:
- `e2e/training.spec.ts:1544` already clicks Edit first, so it is unchanged.
- `e2e/training-personal-exercise.spec.ts`:
  - Line 51: no saved-feedback block under the compact row (`toHaveCount(0)`).
  - Line ~85: Edit before opening the in-set feedback.
  - Delete step: the set is already open.
  - "multiple More feedback disclosures": rewritten to one editor at a time, same intent (no duplicate or
    retargeted lower panel, cleanup on editor switch).
  - The "lower panel on another exercise" lines asserted the replaced behaviour (R4: feedback belongs to the
    exercise on screen). They failed at HEAD `ba8a2b0`, and now check that the panel is hidden on Bench and bound
    to the cable set on return.
  - Delete step, mobile: R3 then prepares an empty unsaved Set 1 draft. The test now checks that the deleted id is
    gone, nothing logged remains, and at most one unsaved draft without feedback exists.
- Command: `env -u OPENAI_API_KEY -u ANTHROPIC_API_KEY E2E_PORT=3190 npx playwright test
  e2e/training-personal-exercise.spec.ts e2e/training.spec.ts -g "saved feedback stays collapsed|multiple More
  feedback disclosures|set feedback stays compact, reaches the next-set coach"` → **6 passed** (mobile + desktop),
  exit 0. The full e2e suite was not run.

## Checks (exit 0)
- `npm run typecheck`
- `npx eslint src scripts e2e/training-personal-exercise.spec.ts`
- `git diff --check`
- `node scripts/{domain,set-feedback,personal-exercise,pwa-fixes}-tests.mjs`

`next-env.d.ts` (rewritten by the e2e build) was restored. No Git index changes.

Source state (sha256, first 12 characters):
- GuidedWorkoutScreen.tsx 2c7797b21002
- WorkoutNextActions.tsx 0c7d87446155
- restFloatPlacement.ts e3a47fc0604f
- pwa-fixes-tests.mjs 60b91fcb399b
- e2e/training-personal-exercise.spec.ts 270a6b12383b
- e2e/training.spec.ts e13531e32da0 (unchanged)

## Not proven
- Physical iPhone Safari, standalone home-screen mode, Dynamic Island/status bar and the real on-screen keyboard.
  This was a webview viewport, so none of these are PASS.
- `visualViewport` never shrank in this webview, so keyboard placement is only unit-tested.
- I changed the synthetic data in this origin: pain flags on Barbell row set 2 and Biceps set 1, plus an unsaved
  Set 6 draft.

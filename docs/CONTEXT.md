# Context: Training Club PWA (owner: Jarvis after builder checkpoint, 2026-11-16)

Read order: `AGENTS.md` → this file → `docs/DESIGN.md` (**missing**: no general design direction exists;
none was invented) → topic files. Decisions: `docs/decisions.md`.

## Current stage
- PWA work resumed 2026-11-16; native iOS is paused this stage. No deploy, Netlify contact, hosting or
  migration. User mandate 2026-11-16: Root publishes these changes to Git branch `test`; workers make no Git
  changes. AI: the user's own Claude subscription and Grok; no Copilot, no
  paid API fallback. Tests never call real AI providers.
- User-owned edits that stay untouched: `docs/ios-product-backlog.md`,
  `docs/ios-approved-requirement-changes-20261111.md`.
- Claude checkpoint and Grok recheck are complete. `docs/pwa-fixes-20261116/grok/RECHECK.md` confirms
  36 tests; Save → Rate dispatches once. Branch `test` contains this batch; no deployment was performed.

## Fix batch R1–R7 (2026-11-16): implemented locally, not deployed
Report: `docs/pwa-fixes-20261116/CLAUDE-REPORT.md`. Regressions: `scripts/pwa-fixes-tests.mjs`
(part of `npm test`).
- R1 check-in: dashboard key no longer includes the default check-in's `date` (`now`, refreshed every 30 s);
  unsaved input is kept per day in localStorage (`checkInDraft.ts`).
- R2 Edit exercise: `assisted` / `unilateral` flags in the personal definition → `Exercise.personalLoadSetup`,
  `resolveEntryLoadMode`, `SetEntry.perSide`; saved sets keep their own basis; flags are in the sync fingerprint.
- R3 Set 1: ghost `expandedSetId` ignored (`workoutDraftFlow.ts`).
- R4: Save shows a local suggestion only; a settled rating (1200 ms, `autoNextSet.ts`) or Suggest next set asks
  the provider once (`nextSetDispatch.ts`). A stop is never rewritten by feedback.
- R5: "Add set" after planned sets (`extraSet.ts`), blocked by illness/pain/stop.
- R6: rest timer in a fixed `.training-rest-float` above the nav, lifted above the keyboard (`keyboardInset.ts`);
  nothing is hidden on focus; action dock is in page flow.
- R7: training-scoped dark html/body + opaque status-bar strip (`training-premium.css`).

## Not verified
Physical iPhone Safari/standalone, on-screen keyboard and real GUI interaction. Playwright e2e was not run
(no browser start allowed this stage).

Known limits: an aborted provider call may be charged without a local count; an old client sending
a same-revision definition can drop setup flags. Saved workout sets are not rewritten.

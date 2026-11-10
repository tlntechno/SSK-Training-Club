# Training Club: resumed coaching UX

## Completion transition follow-up (2026-11-03)

Read `docs/training-ux-rereview.md`: the independent review found one P2,
completion scroll, and no other blocker in its bounded scope. Reproduced it
before changing code: the receipt existed but had viewport ratio zero immediately
after Finish (the old acceptance checked only after reload).

Fix: `TrainingApp` marks only a successful finish transition for one-time focus
and instant scroll after Today has rendered. `TrainingCoachDashboard` makes the
receipt programmatically focusable without adding a normal Tab stop. The marker
is consumed immediately; normal Today updates do not trigger it. No training
values, storage schema, set data, or persistence behavior changed.

Focused regression: **2 passed**, mobile 390x844 and desktop 1280x844. Both start
from a scrolled workout, save/finish, assert the entire receipt is visible and
focused before reload, then confirm ordinary Today interactions do not reset
scroll and that the saved receipt survives reload.

Measured immediately after Finish, before reload:
- Mobile: scrollY 0, receipt y126..240.75, focused true.
- Desktop: scrollY 0, receipt y140..254.75, focused true.
- Ordinary Today check-in open/cancel: scrollY 400 -> 400 in both projects;
  focus is not pulled back to the receipt.

Actual immediate-completion images inspected for both projects:
`artifacts/training-completion-fix/training-ux-active-set-has-b6588-nd-completion-stays-visible-{mobile,desktop}-chrome/completed-immediately.png`.
The same directories contain `completed-today.png` after reload. The red repro
is retained separately in `artifacts/training-completion-before/`. Geometry is
attached to the Playwright HTML report as `completion-transition.json` and
`ordinary-today-scroll.json` (the report can be overwritten by subsequent runs).

`npm run typecheck`, `npm run lint`, `git diff --check`: passed. Initial checks
caught a transient lint issue already corrected by the reviewer and unsupported
top-level `reducedMotion` in the review harness. Moved only that config value to
Playwright's typed `contextOptions.reducedMotion`; no review assertions changed.
No full suite/build rerun was needed for this transition-only fix. No physical
iOS, real providers, publication, commit, or push performed in this stage.

Independent confirmation of this remaining finding is routed by Jarvis before
authorized publication. Suggested commit:
`fix(training): reveal completion receipt after finishing a session`

## Implemented UX review batch (2026-11-03)

This section supersedes the earlier pending-design list below. The five items
in `docs/training-ux-review.md` have now been implemented, plus two direct user
comments received during the batch. Independent visual re-review is requested;
this is not a claim that the whole app has completed a production audit.

- Active exercise heading receives focus and scrolls into view after warmup,
  exercise switching, and Continue. The active header is smaller, technique and
  preference controls are collapsed, and the first set's fields and Save fit
  together at 390x844. Pain is now directly visible outside Set options.
- AI review removes the repeated gym photo from generated/rejected drafts,
  places Choose directly after identity/summary and warnings, and puts secondary
  regeneration after the preview. Existing reserve targets and effective rest
  targets are shown using the same rest helper as the workout, not new rules.
  Read-only rejection and explicit tradeoff overrides remain unchanged.
- A persisted-data-derived completion receipt appears at the top of Today and
  survives reload; completed sessions precede Momentum/chat support panels.
  The next-session CTA says Plan another session and still opens check-in.
- Library search clears stale selection. Details appear only for an explicitly
  selected matching result; selection focuses/scrolls the correct details.
  Search precedes the AI builder and filters have their own disclosure.
- Each muscle has a native explicit Fresh/Mild/Sore/Very sore/Pain select,
  retaining existing soreness/pain values and local unsaved cancellation.
- Direct user feedback: set difficulty is shown only after a set has been saved,
  including when editing saved sets; feedback still updates the existing set
  and invalidates the prior next-set suggestion through the existing handler.
- Direct user feedback: the workout exercise picker has a bounded scrollable
  result list, category/equipment filters, and no arbitrary 80-result truncation.

No readiness/load/pain computation, schemas, sync rules, or AI validation changed.
Earlier uncommitted work and the independent review report remain preserved.

### Verification and evidence

- **24 passed**: focused mobile + desktop regressions for check-in, warmup
  resume, explicit AI choice, pain exclusion, Library preferences, preview/swap,
  feedback-to-next-set context and reload, plus the new UX acceptance cases.
- **6 passed** after final preview spacing/rest-copy changes: new acceptance
  suite in `e2e/training-ux.spec.ts`, with durable screenshots below.
- **4 passed** separately: manually selectable tradeoff drafts and safety-blocked
  review-only drafts (both browser projects).
- `npm run typecheck`, `npm run lint`, `npm run build`, `git diff --check`: passed.
  Build emitted only Node's experimental JSON-module warning.
- No full browser/unit rerun claimed; training calculations are untouched.
  Tests use isolated fixture contexts and mocked AI endpoints, not the user's
  active session. No real provider consumption or production sync was tested.
- Checked 390x844 active set and AI choice placement, 320/375px reachability and
  horizontal overflow, desktop 1280px, focus after Continue/Library selection,
  cancellation/save of explicit muscle values, and picker list scroll bounds.
  Screenshots were actually inspected; this is not physical-iPhone certification.

Evidence root: `artifacts/training-ux-implementation/`
- `training-ux-active-set-has-b6588-nd-completion-stays-visible-mobile-chrome/`:
  `active-set.png`, `active-set-320.png`, `active-set-375.png`, `completed-today.png`.
- `training-ux-active-set-has-b6588-nd-completion-stays-visible-desktop-chrome/`:
  `active-set.png`, `completed-today.png`.
- `training-ux-AI-review-offe-293b4-picker-scrolls-with-filters-mobile-chrome/`:
  `ai-review.png`, `picker-filtered.png`; equivalent desktop directory exists.
- `training-ux-library-select-8974c-re-explicit-and-cancellable-mobile-chrome/`:
  `explicit-muscle-pain.png`, `library-320.png`, `library-375.png`, `library-390.png`.
Guard evidence: `artifacts/training-ux-guards/`.

Initial screenshots caught the AI arrival animation and a transient celebration;
final AI/Library captures disable finite animations/dismiss the celebration so
contrast and selection can be evaluated in their settled state.

Changed ownership in this batch: `AiWorkoutStudio.tsx`, `GuidedWorkoutScreen.tsx`,
`ExercisePickerModal.tsx`, `LibraryScreen.tsx`, `TrainingCoachDashboard.tsx`,
`WorkoutCheckIn.tsx`, `training-premium.css`, `e2e/helpers/training.ts`,
`e2e/training.spec.ts`, new `e2e/training-ux.spec.ts`, and this handover.

Remaining: independent Michelangelo visual re-review; physical iOS keyboard,
audio/PWA and live-provider behavior remain outside this bounded batch.
No commits, publication, migration, or user-data reset performed.

Suggested commit (not executed):
`feat(training): focus workout logging and clarify AI plan review`

## Earlier resumed batch

## Assignment and baseline

Resumed 2026-11-03 in the existing checkout, HEAD
`3b30e328d3abca571e845927070a8dd6a0a1ec36`.
The extensive dirty tree is the earlier implementation and user work; nothing
has been reset, staged, committed, published, or deployed.

Approved direction: personal, low-friction mobile training; AI-first planning;
Today -> check-in -> review -> choose -> train/log -> adapt.
Existing pain/illness/load safeguards and explicit AI acceptance remain intact.

VALT: one source-code owner (project coordinator), isolated browser acceptance,
and Michelangelo's read-only UI review before the next visual batch.
SKIPPAT: new backend, migrations, enterprise security audit, training-rule changes,
and a new broad feature pipeline; none are needed for this UX continuation.
No Training Club-specific workflow exists in the hub workflow index.

## Current runtime

- Port 3000 was stopped on resumption; Next 16.4.3 dev preview restarted at
  `http://localhost:3000/training`.
- Browser tests use independent Playwright contexts and fixture data, not the
  user's open browser, local storage, active session, or authenticated profile.
- All tested AI endpoints are intercepted; no real provider calls were made.
- The previous `test-results/.last-run.json` said passed but represents a focused
  rerun, not proof of a full post-fix regression run.

## Delivered in this resumed batch

1. Check-in no longer traps backward navigation when session time is invalid.
   Saving an invalid time from another step reveals and focuses the relevant
   field instead of trying to validate a hidden input; invalid data cannot save.
2. Today recognizes a started warmup as an active workout before any sets are
   saved, so Continue workout resumes the same session, including after reload.
   Existing workout flow storage is reused; no new data model or persisted key.
3. The check-in footer now follows content in normal flow, instead of covering
   the illness fields while Continue was already clickable. This narrowly scoped
   layout fix was authorized by Jarvis from Michelangelo's initial mobile finding.

Files changed in this batch:
- `src/components/training/WorkoutCheckIn.tsx`
- `src/components/training/TrainingApp.tsx`
- `src/components/training/training-premium.css` (check-in footer only)
- `e2e/training-checkin.spec.ts` (new, three acceptance cases)
- this handover

## Verification

2026-11-03, against the restarted dev preview:

`PLAYWRIGHT_BASE_URL=http://localhost:3000 npm run test:e2e -- --grep 'invalid session time|Start workout leads|Today resumes the same warmup' --workers=2`

Result: **6 passed** (mobile and desktop for three flows).
- Invalid time, backward navigation, hidden-field validation, correction, save.
- Warmup -> Today -> Continue -> reload preserves the same flow and session.
- Start -> all three check-in steps -> mocked AI review -> explicit choice -> gym flow.

Additional footer acceptance: **2 passed**, mobile 390x844 and desktop, then a
480px-tall viewport with a focused note input. Assertions check the illness field
fits the visible viewport, its slider is hit-testable, and the footer is below
the field rather than overlapping it. A 0.39 CSS-pixel browser rounding difference
was handled with a one-pixel viewport tolerance; the no-footer-overlap assertion
remains strict. Screenshots were visually inspected after the passing run.
This simulates constrained keyboard space, not the physical iOS keyboard.

`npm run typecheck`, `npm run lint`, and `git diff --check`: passed.
No fresh full production build/full regression suite is claimed for this batch.
The earlier implementation had 113 passing browser cases plus six corrected
cases passing on focused rerun, with one intentional skip; do not describe that
as a new full-suite execution.

Current visual evidence (test outputs may be overwritten by a later test run):
- `test-results/training-checkin-check-in--bb0a4--fields-in-a-short-viewport-mobile-chrome/illness-uncovered.png`
- `test-results/training-checkin-check-in--bb0a4--fields-in-a-short-viewport-mobile-chrome/focused-note-short-viewport.png`
Earlier Today/AI-preview captures were inspected before the focused rerun replaced
test-results; those are observations, not currently retained screenshots.

## Remaining decisions, not completed claims

Await `docs/training-ux-review.md` from Michelangelo before shared styling changes.
Current code/rendering suggests these bounded priorities for that decision:
- AI review places regeneration above the session; choosing the generated plan
  sits below the preview and may require substantial scrolling on a phone.
- The Workout navigation item can open the prebuilt draft directly, bypassing
  the new Today/check-in/AI-first entry path; determine intended navigation for
  no chosen session versus an already chosen or started session.
- A chosen but not started session has no dedicated selection marker; the
  delivered Continue fix intentionally covers started warmup/saved activity only.
- Development time controls remain in the local preview; distinguish dev-only
  clutter from production UX when reviewing screenshots.
- Screenshot animations/point celebrations can temporarily dim or obscure the
  plan; use a settled rendering for final visual acceptance.

No broad visual changes, unsafe AI overrides, data reset, or unrelated refactor
are authorized by these observations alone.

Suggested commit for this focused batch (not executed):
`fix(training): keep check-in unobstructed and resume active warmups`

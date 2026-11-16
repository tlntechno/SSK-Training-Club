# Decision log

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
4. **Extra sets are an explicit choice.** "Add set" appears once the planned sets are done, including on the last
   exercise. It creates an editable draft and does not log or navigate anything. It is disabled with a reason
   when there is an illness check-in, pain on this exercise, or a stop decision.

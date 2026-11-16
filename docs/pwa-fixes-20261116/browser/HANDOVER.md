# Handover · 2026-11-16

Browser and AI checks from this worker stop here. The synthetic tab and server are left running for the product builder. No further checks were made after this note. Untested items below are not passes.

## Ownership

| Item | Value |
| --- | --- |
| Page | `15a73d70-36d5-4714-bf97-7f1c38681342` |
| Origin | `http://127.0.0.1:3176/training` |
| Server | This review’s Next dev. Listening process is `next-server` pid **60721**, parent pid **60704** (`/tmp/ssk-training-3176.pid`). Bound to `127.0.0.1:3176`. Leave both. Do not stop other processes. |
| Other tab | `localhost:3000` was not touched. Do not close it. |
| Git HEAD | `831c6931711a947ee761e0a3279a1545ef64e026`. Working tree was dirty on purpose. This note did not change product files or git. |

Source hashes just read, same as the retest checkpoint: GuidedWorkoutScreen `0868cf72e75c`, TrainingApp `9c37a0e7308b`, planner `db3272f2837b`, workoutIntegrity `f0738b9cf4dc`, autoNextSet `30799157dbb0`, nextSetDispatch `9783cc10ee59`, restFloatPlacement `a5a077409170`, workoutUiUtils `3b74039276fe`, setFeedback.css `ecb614023109`, training-premium.css `7e7fee256b5d`, pwa-fixes-tests `855c0cdfef0a`.

## Last observed test state

Synthetic workout `workout-f3fb847a-e513-4a5d-87b5-b272ef33d44d` on this origin only. The tab had been signed in here. Daily AI count was 2 of 3. A pass-through `fetch` recorder may still be installed in that page from the retest; reload before trusting a clean network log. The rest timer was last seen counting on barbell row set 5 and was not checked again. Last viewport left on the tab was 1280×900.

## Already observed

Detail is in `LIVE-RECHECK.md` and `REPORT.md`. Two real next-set calls returned `source: ai`, model `gpt-6-luna`. On the checkpoint, same-turn Hard + Suggest sent rating 3 and did not stick on Checking; the pain stop had no reduce-load text; Add set with existing pain only created a draft; empty barbell/deadlift drafts said “load not set” / “assistance not set”; the expanded timer stayed off the nav at 390×844, 844×390, and 1280×900, with a 90 px bottom inset still used at 1280×900.

## Not done

Physical Safari, standalone, Dynamic Island, and a real OS keyboard. No separate illness check-in. No third provider call. Those are not passes.

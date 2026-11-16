# Live browser probe · 2026-11-16

Handover. One live `/api/training/next-set` probe was completed on this origin, then this dispatch was stopped. The four-finding retest was not run. No product source was edited.

## Environment

| Item | Value |
| --- | --- |
| Engine | Chrome 150.0.7871.250, Macintosh, AppleWebKit 537.36 (Orca browser page) |
| Origin | `http://127.0.0.1:3177/training` |
| Page | `d7878f62-c250-412c-bf3b-8f01158d678e` |
| Viewport | 1280×900, `devicePixelRatio` 1, mobile flag off. Emulator viewport, not Safari and not a physical keyboard. |
| Git HEAD | `831c6931711a947ee761e0a3279a1545ef64e026` on `test` |
| Server | `next start` (webpack production build), bind `127.0.0.1:3177`, pid 73491. App dir `artifacts/live-app-3177` (gitignored). `src` and `public` are symlinks to the repo. Own `.next`. |
| Build snapshot | `2026-11-16T13:45:13Z`. Probe time `2026-11-16T13:50:20Z` (rating click) through `13:50:41Z` (response observed). |
| Why not `next dev` | Next 16 refuses a second dev server on the repo `.next` lock held by pid 60721 on `127.0.0.1:3176`. A dev server with a separate dist dir printed Ready, accepted TCP, and never finished request-handler setup. This probe uses the production snapshot instead. It does not follow later edits until a rebuild. |
| Provider env | Loaded from the project `.env.local`. Not emptied. `OPENAI_API_KEY` present (boolean only). No key, code, or cookie value is recorded. |
| Auth | `GET /api/training/auth/status` → **200**, `configured: true`, `authenticated: true`. The session cookie is httpOnly, so `document.cookie` is empty. It was already on host `127.0.0.1` (cookies are not scoped to the port). Sign out was not used. |
| Sync | Local file only: `artifacts/live-app-3177/.next/training-sync.json`. `NETLIFY` and `NETLIFY_BLOBS_CONTEXT` unset. The repo `.next/training-sync.json` stayed at mtime `2026-11-16T13:44:18Z`. |
| AI stub | Off. `window.fetch` is native. |
| Data | Synthetic session on this origin only. IndexedDB `ssk-training-companion`. Check-in note `live-probe-synthetic`, 45 min, afternoon, no pain, no muscle flags. Prebuilt plan. `Generate AI plan` was not used. |

Source hashes below are the production snapshot `2026-11-16T13:45:13Z`. Rechecked at `2026-11-16T13:55:30Z`, after the server was stopped: every listed file still had the same hash. There is no newer Claude revision to separate from that snapshot. `extraSet.ts` was already missing. `training-premium.css` was in the build and is still `7e7fee256b5d` (mtime `2026-11-16T13:38:25Z`). These hashes are not a later browser retest and not final acceptance.

| Hash | File |
| --- | --- |
| `1afec078321e` | `src/app/api/training/next-set/route.ts` |
| `9783cc10ee59` | `src/components/training/nextSetDispatch.ts` |
| `0868cf72e75c` | `src/components/training/GuidedWorkoutScreen.tsx` |
| `9c37a0e7308b` | `src/components/training/TrainingApp.tsx` |
| `30799157dbb0` | `src/components/training/autoNextSet.ts` |
| `eb8d46693c37` | `src/components/training/WorkoutNextActions.tsx` |
| `db3272f2837b` | `src/features/training/planner.ts` |
| `3b74039276fe` | `src/components/training/workoutUiUtils.ts` |
| `ecb614023109` | `src/components/training/setFeedback.css` |
| `283932440fb5` | `src/components/training/keyboardInset.ts` |
| `a5a077409170` | `src/components/training/restFloatPlacement.ts` |
| missing | `src/components/training/extraSet.ts` |

Coach engine saved in this origin before the set: mode `aiAssistCheap`, name `AI assist: GPT-6 Luna`, daily limit 3, timeout 45000 ms, enabled.

## Live next-set

Workout `workout-b46aed5c-b06f-42c6-982f-59783e767b38`, title `Do planned Full Body`. Entry `v3-conventional-deadlift-e4fd82ca-d85b-43c4-9482-604ee27e290b`, exercise `conventional-deadlift`. Set `set-760e889d-5f78-4ab5-8b85-6e2a7e69368d`.

| Step | Expected | Actual | Verdict |
| --- | --- | --- | --- |
| Save 40 kg × 6, RIR 2, no rating | Local suggestion, no provider POST | One completed set. Panel `data-source="rules"`, text “40 kg · 6 reps · 2 RIR” and the large-jump reason. Network had no `/api/training/next-set`. | PASS |
| Rate Moderate (2), then wait | One real provider call after the delay | One `POST /api/training/next-set` → **200**. Server log: `openai_request_start` model `gpt-6-luna`, exercise `conventional-deadlift`, `currentSetCount: 1`, `timeoutMs: 45000`, then `success` `durationMs: 4078`, `usedFallback: false`. Panel `data-source="ai"`. Not stuck on Checking. | PASS |
| Explicit Apply, no auto-log | Suggestion stays unapplied | Apply was visible and not clicked. Completed sets stayed 1. Draft sets stayed 0. Logged line stayed `40 kg x 6 · 2 RIR · 2/5 Moderate`. | PASS |

UI suggestion text after the call: “40 kg · 6 reps · 2 RIR. Hold at 40 kg: you completed 6 reps at the target 2 RIR, so there is no clear reserve-based reason to increase the load. Rest 210 seconds to help maintain force output for this heavy strength set.”

Call count:

- UI provider calls: **1** (`POST /api/training/next-set`, 200, source `ai`, fallback not used).
- A separate preflight `POST` from this worker, without the session cookie, returned **401** `unauthorized` and did not start an OpenAI request. It is not part of the UI count.
- No manual Suggest. No `/api/training/coach` call.
- `POST /api/training/rest-alert` returned **200** (auth is configured on this server).

Screenshots, opened and read: `screenshots/live-next-set-moderate.png` (rating 2 selected, suggestion only at the bottom edge), `screenshots/live-next-set-ai-panel.png` (full suggestion and Apply after scroll).

## Latest acceptance (not retested here)

User decision after this probe, newest last:

- Manual Add set stays visible and clickable after the planned sets in every case, including soreness, pain, illness, and an AI stop. No warning, explanation, confirm, or disabled tooltip. The click adds an editable draft on the same exercise. It does not log a set and it does not advance. Availability of Add set is not a failure.
- AI pain and stop recommendations stay a separate check. They are not the Add set control.
- A separate Grok probe on `127.0.0.1:3176` already recorded one live Save → Rate call (`configured: true`, source `ai`, model `gpt-6-luna`, rating 2). That origin was not repeated here.
- Root then assigned the final browser retest to that existing 3176 session. This dispatch stops at the handover. No further browser or AI checks.

## Not done

Same-tick Hard + Suggest, pain-stop copy, expanded rest timer at 390×844 / 844×390 / 1280×900, and the bodyweight draft label were **not** retested. No physical iPhone, Simulator, or OS keyboard was used. No product or Git write.

## Closed

- Stopped only pid 73491. `127.0.0.1:3177` is no longer listening.
- Closed only tab `d7878f62-c250-412c-bf3b-8f01158d678e`.
- Still up, untouched: pid 60721 on `127.0.0.1:3176`, tabs `15a73d70-36d5-4714-bf97-7f1c38681342` and `5698b8d0-915e-4383-92ca-55aaebe69da8`.
- Build files remain under gitignored `artifacts/live-app-3177`. The report and screenshots in this folder stay.

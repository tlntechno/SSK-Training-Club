# Top of screen + "Skip to content" in the PWA · 2026-11-16 (Claude builder)

User report on branch `test` (HEAD `2bd6d17`), iPhone standalone PWA:
- Image 1: at rest, the ssk/COACH header sits partly under the status bar.
- Image 2: pulling down past the top shows a large empty band with a yellow "Skip to content" button, then the
  whole header. On release, the page bounces back to image 1.

## Root causes (reproduced)
1. **Header squeezed into the status-bar inset** (`training-premium.css`). The header rule was
   `.training-navigation__top { height: 96px; padding-top: env(safe-area-inset-top) }` (82 px on phones), with
   `box-sizing: border-box`. The inset was taken *out of* the fixed height. With the ~59 px iPhone inset (black-
   translucent standalone), the 44 px controls had 23 px of room. They were pushed up under the opaque status
   strip and spilled out of the header.

   Reproduced in the local browser at 390×844 by putting 59 px where `env()` is used: controls at y 49–93, i.e.
   10 px under the strip (0–59) and 11 px below the header bottom (82). See
   `top-scroll-screens/before-390x844-inset59-emulated.png`.
2. **Skip link above the document** (root layout `globals.css` `.skip-link`, global for the portfolio). It is
   `position: absolute; top: 14px; transform: translateY(calc(-100% - 22px))`, so its document top is −52 px,
   outside the page. iOS rubber-band overscroll paints exactly that area, hence the yellow button in image 2.
   Measured locally (−52 px) and on the branch deploy's sign-in screen (−52 px).
3. **Contributing:** the portfolio's global `html { scroll-behavior: smooth }` also applies on `/training`. On HEAD a
   programmatic `scrollTo(0, 0)` was still animating when read (`scrollY` 710 in the e2e before-run). The app
   always passes its own `behavior`, so this only matters for a race. I saw one such reading by hand (scrollY 50
   after a Today tap) that did not reproduce in 7 repeats.

Ruled out:
- Scroll position at load: 0 with body focus after load/reload.
- Completed-receipt focus: it uses `preventScroll` and then scrolls to 0.
- Today navigation: lands at 0.
- `html`/`body` overflow: visible.
- `history.scrollRestoration` stays at its default.
- The sign-in wall is border-box with page height = viewport, so it has no extra scroll.

## Fix (training route only)
- `training-premium.css`:
  - `--training-safe-top: env(safe-area-inset-top, 0px)` on the app.
  - The header is `height: calc(<82|96px row> + inset)` with `padding-top: inset`, so the row keeps its full
    height below the status bar.
  - The status strip uses the same variable.
  - `html:has(.training-app) { scroll-behavior: auto }`.
  - The skip link, under `body:has(.training-app)`, is visually hidden inside the page while unfocused: 1×1 px,
    clipped, no transform, no layout space, nothing above the document. On focus it is shown fixed at
    inset + 10 px.
- `TrainingApp.tsx`: the four training `<main id="main-content">` elements get `tabIndex={-1}`, so Enter on the
  skip link actually moves focus into the app (before, focus stayed on `body`).
- `globals.css` and `layout.tsx` are untouched. The portfolio skip link and smooth scrolling are unchanged
  (checked on `/`: transform −66 px, 160×44, `smooth`, white body).

## Verified (Orca built-in browser, local `next dev` 3176, synthetic data, AI routes stubbed: 0 provider calls)
| Case | After |
| --- | --- |
| 390×844, emulated 59 px inset, Today with completed receipt (after a real synthetic Finish) | Header 0–141, controls 78–122 (below the 59 px strip), receipt at 185. |
| Same, after reload | Same geometry, scrollY 0. |
| Same, Workout → scroll → Today tap | scrollY 0, header fully visible. |
| 430×932, emulated 59 px inset | Header 0–141, controls 78–122. |
| 375×667, no inset | Header 0–82, controls 19–63, unchanged from before. |
| Skip link, unfocused | Document top 0, 1×1 px clipped, at every size. |
| Keyboard: Tab on load | Skip link visible at y 10–54, on top, `:focus-visible`. |
| Keyboard: Enter | Focus moves to `#main-content`, scrollY 0, link hidden again; the next Tab reaches "SSK Coach home". |

Screenshots are in `top-scroll-screens/` and were reviewed. Emulation note: Chromium has no safe-area insets, so
59 px was set through the app's own `--training-safe-top` (after) or an equivalent override (before). That
emulates iOS; it is not a device result.

## Regression tests
- `e2e/training-top-scroll.spec.ts` (Chromium, separate origin `:3190`, AI routes fulfilled locally, provider
  keys unset). It checks:
  - load at scrollY 0 with focus on body;
  - header controls below the strip and inside the header with and without the 59 px inset;
  - skip link at document top ≥ 0 with area ≤ 1 px;
  - `scroll-behavior: auto`;
  - Tab shows the link on top, Enter focuses `#main-content`;
  - Today tap from a scrolled workout lands at 0;
  - portfolio `/` unchanged.

  After: **4 passed** (mobile + desktop). Before (HEAD files swapped in): fails, with skip link top −52; the
  header check can only be emulated on HEAD by hand, as above.
- `e2e/training-ux.spec.ts` "…completion stays visible": 2 passed (checks focus/scroll after Finish with the new
  `tabIndex`).
- `scripts/pwa-fixes-tests.mjs`: the strip assertion was updated to the shared variable and header assertions
  were added; 46 passed.

Commands (exit 0):
- `npm run typecheck`
- `npx eslint src/components/training e2e/training-top-scroll.spec.ts scripts/pwa-fixes-tests.mjs`
- `git diff --check`
- `node scripts/pwa-fixes-tests.mjs`
- `node scripts/domain-tests.mjs`
- `env -u OPENAI_API_KEY -u ANTHROPIC_API_KEY E2E_PORT=3190 npx playwright test e2e/training-top-scroll.spec.ts`
- the same with `e2e/training-ux.spec.ts -g "completion stays visible"`

`next-env.d.ts` was restored after the e2e builds.

Source state (sha256, first 12 characters):
- training-premium.css d4cd09e7536d
- TrainingApp.tsx 8b9d51be6208
- e2e/training-top-scroll.spec.ts c04750139781
- scripts/pwa-fixes-tests.mjs 9a96dc703f0c
- globals.css c5ac02a7dcc7 (unchanged)
- layout.tsx 751b1401ddf0 (unchanged)

## Not proven
- Physical iPhone Safari/standalone (real inset, Dynamic Island, rubber-band painting) is untested. WebKit is not
  installed locally and was not downloaded.
- I did not see the sign-in wall locally, because the local server reports signed in. It was checked read-only on
  the branch deploy (old build): border-box, page height = viewport, skip link −52 px. The fixed rule covers it.
- A click on empty app space now focuses `main` (no outline) instead of `body`.

No Git, deploy or settings changes.

## Remote delivery check (branch deploy, read-only, 2026-11-16)
Commit `6d2098f` on `test`, Netlify deploy `6afb1c8f0420323a426773b3` (branch-deploy; IDs from Root). Checked in my
own new Orca browser tab on `https://test--pontusthelin.netlify.app/training`, reloaded and then closed. No sign-in,
no offline mode, no data, no AI.

- **Served CSS** (re-fetched with `cache: "no-store"`; HTML 200, `max-age=0, must-revalidate`) contains:
  - `--training-safe-top: env(safe-area-inset-top, 0px)`;
  - header `height: calc(var(--training-header-row) + var(--training-safe-top))`;
  - strip `height: var(--training-safe-top)`;
  - `body:has(.training-app) .skip-link:not(:focus)` (hidden) and `:focus` (fixed at inset + 10 px);
  - `html:has(.training-app) { scroll-behavior: auto }`.

  The global portfolio `.skip-link` rule is intact.
- **Sign-in view, 390×844 mobile/touch:**
  - Skip link at document top 0, 1×1, `clip-path: inset(50%)`, no transform. Before this fix it was −52 px.
  - Page height = viewport (844), scrollY 0, `main` has `tabindex="-1"`.
  - Rendering is unchanged and correct (`top-scroll-screens/remote-6afb1c8f-login-390x844.png`).
  - Console 0 entries; all requests 200.
- **Keyboard:** the first Tab focuses the skip link; Enter moves focus to `#main-content` (URL `#main-content`,
  scrollY 0); the next Tab reaches the access-code field.
- **Gap:** the *visible* focused skip link could not be shown on remote. This background tab has
  `document.hasFocus() === false`, so Chromium does not match `:focus`, and changing OS/window focus was out of
  scope. That state was verified locally in a focused tab. Physical iPhone Safari/standalone (real inset,
  rubber-band) is still not proven, and the signed-in remote flow was not exercised.

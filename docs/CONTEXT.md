# Training Club PWA — context

Brand identity 2026-11-18: user liked Controlled Impact and authorized vector originals replacing all previous
`public/brand/spark` contents. The folder now contains outlined SVG symbol, wordmark and logo in Carbon/Chalk/Ember,
square app icons and PNG/favicon exports; see its README. Canonical geometry: `scripts/brand/generate-spark-impact.mjs`.
Generated identity board, prompts, visually checked vector-preview.png and archived previous experiments live in
`docs/brand/spark-impact-20261118/`. The older `generate-spark-brand.mjs` recreates retired experiments; do not run it.
Brand implemented locally after user request: shared `SparkLogo` uses the aligned chalk vector in navigation,
sign-in and both loading states. Training metadata/manifest now reference Spark favicon and Carbon app icons;
Apple uses the 180px PNG. Legacy `/training/icon.svg` matches Carbon. Worker v4 precaches the new assets and
uses them for notification icon/badge. No deployment. See `docs/brand/spark-impact-20261118/IMPLEMENTATION.md`.
Logo alignment follow-up: user found the symbol too high. All three `spark-logo-*.svg` variants now centre the
symbol vertically on the letter bounds (lowered 20.56 vector units); viewBox height is 272 to retain padding.
Generator and vector-preview.png updated; light/dark renders visually checked.

Updated2026-11-16. Owner: Jarvis after builder checkpoint. Read AGENTS, this file,
relevant topic files; docs/DESIGN.md is missing. Decisions: docs/decisions.md.

PWA is the current priority; native iOS is paused. Work on branch test, Root owns
commit/push. User authorized a Netlify test branch deploy; production stays untouched. Preserve user edits in
"docs/ios-product-backlog.md" and "docs/ios-approved-requirement-changes-20261111.md".

User standard: the implementing builder also owns browser/visual verification and
fixes/retests its own findings. No separate app-checking agents unless explicitly
requested later. Own Claude Pro built and browser-tested; prior Grok evidence is kept.

R1–R7 implemented: stable check-in with draft restore; assisted/unilateral settings
with saved per-set load meaning; Set1 drafts ready;1200ms rated next-set request with
latest pending feedback and stale-busy cleanup; manual Add set always clickable,
no block/warning/explanation, draft only; measured floating timer with short-screen
height cap; training-scoped opaque top surfaces. AI pain/very-sore stops stay separate
from manual draft creation. Feedback is inside Edit; rounded ratings, Coach in Tools.

Builder observed real webview clicks/scroll/hits/screenshots at390x844/844x390/1280x900.
Found and fixed Save under nav after Edit and rest advice on a stop card.46 focused
tests, typecheck, scoped lint and6 affected Playwright runs pass. Real GPT-6 Luna
next-set route was exercised previously; builder reused that proof without extra calls.
Evidence: docs/pwa-fixes-20261116/BUILDER-BROWSER.md and CLAUDE-REPORT.md.

Not proven: physical iPhone Safari/standalone/OS keyboard; full E2E suite not run.
Known limits: aborted provider request may be charged without a local count; old
same-revision clients may drop new setup flags. Full lint hits ignored .netlify build
output; source lint passes. Local3176 is synthetic test data, not real training data.

Branch deploy: https://test--pontusthelin.netlify.app/training, Netlify Git build
of2bd6d17, deploy6afb0eaab67a22e5685497b3. HTML/JS/CSS200; builder mobile/desktop
login rendering PASS,0consoleerrors. Authenticated remote workout flow UNTESTED.
Production deploy6af300fe4ee19cc146a986dd unchanged. See BRANCH-DEPLOY-VIEW.md.

Top-of-screen fix (after test deploy, local, not yet published): the header row now keeps its height below the
iPhone status-bar inset (`--training-safe-top`). On the training route the global "Skip to content" link is hidden
inside the page until keyboard focus (no overscroll artifact), scrolling is not smooth, and `<main>` is the
focusable skip target. Portfolio unchanged. See TOP-SCROLL-FIX.md; physical Safari untested.
Top fix published: `6d2098f` on `test`, deploy `6afb1c8f0420323a426773b3`. Remote check: CSS fix served, skip link at
doc top 0 (1×1, hidden), Tab→Enter focuses main, 0 console errors. Visible focus not shown remotely (background tab
without window focus). Physical Safari unproven.

Compact rest float (local, not yet published): Save never asks for or shows a next-set suggestion. A rating in the
floating rest panel (1200 ms debounce) or the separate "Skip rating" button asks once; the timer's "Skip rest" never
skips feedback. The suggestion is a collapsed card with Apply that replaces the rating in the float, bound to the
saved set it came from (stale replies dropped). The stuck exercise navigator spans the full phone width; the top safe
zone has up to 14 px extra above the inset. Mobile only. Browser-verified in the Orca webview with stubs (no new
screenshots: capture denied); 6 untouched-area mobile e2e failures remain. Physical iPhone unverified. See
pwa-fixes-20261116/COMPACT-REST-RATING.md.

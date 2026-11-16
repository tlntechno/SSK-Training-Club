# Branch deploy view · 2026-11-16 (Claude builder, read-only)

- URL: `https://test--pontusthelin.netlify.app/training`. Deploy `6afb0eaab67a22e5685497b3`, context
  `branch-deploy`, built by Netlify from HEAD `2bd6d17` (the IDs are from Root's preflight; I did not query
  Netlify).
- Engine: Orca built-in browser (Chromium 150 webview), in a new tab of my own (`fb606e53…`), closed afterwards.
  I did not use the user's other tabs.
- Reload: `orca reload` on the exact URL. Freshness check: a `fetch(location.href, {cache: "no-store"})` returned
  200 with `cache-control: public,max-age=0,must-revalidate`. The chunk list in that HTML matches the loaded chunks
  (one lazy chunk not yet requested). The served CSS contains this batch's rules: `--rest-float-max`,
  `data-keyboard`, rounded rating buttons, and the safe-area strip. It has no focus-hiding rule.

## Observed
| Viewport | Result |
| --- | --- |
| 390×844, mobile/touch (`pointer: coarse`) | The training app's sign-in wall ("Sign in to sync and use AI") renders with dark theme styles, no overflow and readable controls (`branch-screens/branch-390x844.png`). |
| 1280×900 | Same wall, centred card, no horizontal overflow (`branch-screens/branch-1280x900.png`). |

- Network: all requests 200: HTML, 2 CSS, 11 JS chunks and `/api/training/auth/status`, plus my own no-store
  re-fetches. There were no 4xx/5xx responses and no failed asset loads.
- Console: 0 entries (no errors or warnings).

## Not exercised (by instruction)
I did not sign in or use "Continue offline", and I did not touch IndexedDB, fixtures, sync or AI. So the
signed-in training flow on this deploy is **UNTESTED**; the earlier local builder pass (`BUILDER-BROWSER.md`)
covers it on the local origin. No production domain, Netlify settings/env or publish actions. Physical iPhone
Safari and standalone mode are untested.

**Verdict: PASS** for loading and rendering the branch deploy (styles, JS and assets, no console errors) at
390×844 and 1280×900. **UNTESTED** for the signed-in workout flow on remote.

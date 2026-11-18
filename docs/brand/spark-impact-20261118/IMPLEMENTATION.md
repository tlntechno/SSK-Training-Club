# Spark identity in the app

Implemented locally 2026-11-18 on user request. No deployment.

The shared SparkLogo component loads the aligned chalk SVG lockup at 151 × 34 CSS pixels, preserving its aspect
ratio. Navigation keeps its accessible “Spark home” button and 44px hit target, with the enclosed image decorative.
Sign-in and both loading headings expose the image name “Spark”. Old text-plus-sparkle branding styles were removed.
Existing action icons, training logic, user data and the portfolio branding remain unchanged.

Training metadata uses the absolute title “Spark” (without the portfolio suffix), Ember SVG/32px favicon and Carbon 180px Apple PNG. The manifest includes Carbon
SVG plus 192/512px PNGs, with the 512px icon also marked maskable. The old training/icon.svg URL serves the new
Carbon artwork. Worker v4 precaches the brand assets and uses Carbon 192px for notification icons and the transparent
48px mark for badges. Existing push delivery behaviour is unchanged.

## Verification

- `npm run typecheck`: passed.
- ESLint on SparkLogo, TrainingNavigation, SignInScreen, TrainingApp, training/layout and training-sw.js: passed.
- `node scripts/production-tests.mjs`: passed, including v3→v4 cache cleanup, preserving unrelated/current caches,
  warming the logo and all manifest icon paths, and checking install assets exist.
- `git diff --check`: passed before documentation receipt.
- Actual Orca browser at local 3176 with existing synthetic training data: workout header at 390×844 visually
  inspected, image loaded at 151×34, no horizontal overflow. The original render at 425×812 also loaded the logo.
- Clicked Spark home after returning to the app: Today became the current page. Hit test resolves to the logo image
  inside the 151×44 button. An earlier click during HMR did not change tabs; fresh post-navigation click passed.
- Shared sign-in component inspected via accounts preview at 390×844 and 1280×900: loaded logo, good alignment;
  mobile DOM check reports no horizontal overflow. Actual access-code login was not exercised or changed.
- Manifest icon URLs fetched from the browser: all three HTTP 200; head links reference the new brand.
- Browser console inspection after navigation: no error entries (HMR logs only).
- Screenshots: app-screens/workout-390.png, sign-in-390.png, sign-in-1280.png.

No live AI calls, login submission, production build/deploy, physical iPhone installation or real notification
delivery were tested. Offline cache evidence is the focused worker test, not an installed offline-device run.

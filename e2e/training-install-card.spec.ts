import { expect, test, type Page } from "@playwright/test";
import { allowInstallSheet, importBackup } from "./helpers/training";

// Install Spark on the home screen (user requests 2026-11-19): a bottom sheet with the steps for the browser in use,
// offered once after the first completed workout, only when Spark isn't installed. The browser's own install prompt
// is simulated (Playwright can't trigger a real one). No real AI calls: AI routes are stubbed.
const UA = {
  iphoneSafari: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1",
  iphoneChrome: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0.6778.73 Mobile/15E148 Safari/604.1",
  iphoneFirefox: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) FxiOS/133.0 Mobile/15E148 Safari/605.1.15",
  androidChrome: "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36",
  samsung: "Mozilla/5.0 (Linux; Android 14; SM-S921B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/26.0 Chrome/122.0.0.0 Mobile Safari/537.36",
  desktopEdge: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0",
  desktopFirefox: "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:133.0) Gecko/20100101 Firefox/133.0",
  instagram: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 357.0.0.25.101 (iPhone14,5; iOS 18_1; en_US)"
};

async function stubAi(page: Page) {
  await page.route(/\/api\/training\/(coach|coach-chat|next-set|library-exercise)(?:\?|$)/, (route) => route.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ ok: false }) }));
}

/** On every page load, the browser "offers" its install prompt; window.__promptCalls counts prompt() calls. */
async function browserOffersInstall(page: Page, outcome: "accepted" | "dismissed" = "accepted") {
  await page.addInitScript((choice) => {
    const target = window as unknown as { __promptCalls: number; __defaultPrevented?: boolean };
    target.__promptCalls = 0;
    window.addEventListener("load", () => setTimeout(() => {
      const event = new Event("beforeinstallprompt", { cancelable: true }) as Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };
      event.prompt = async () => { target.__promptCalls += 1; };
      event.userChoice = Promise.resolve({ outcome: choice });
      window.dispatchEvent(event);
      target.__defaultPrevented = event.defaultPrevented;
    }, 300));
  }, outcome);
}

const sheet = (page: Page) => page.getByTestId("install-spark-sheet");
const banner = (page: Page) => page.getByTestId("install-spark-banner");

test.beforeEach(async ({ page }) => {
  await allowInstallSheet(page);
  await stubAi(page);
  await page.setViewportSize({ width: 390, height: 844 });
});

test("a quiet banner after the first workout opens the sheet, and Install Spark opens the browser's install dialog", async ({ page }) => {
  await browserOffersInstall(page);
  await importBackup(page, "fresh-user");
  await page.waitForTimeout(1500);
  await expect(banner(page)).toHaveCount(0);

  await importBackup(page, "demo-strength-ready-user");
  // Nothing pops up by itself: a slim banner on Today, and the sheet only on tap.
  await expect(banner(page)).toContainText("For the best experience, add Spark to your Home Screen", { timeout: 10_000 });
  await page.waitForTimeout(1500);
  await expect(sheet(page)).toHaveCount(0);
  await banner(page).getByTestId("install-banner-open").click();
  await expect(sheet(page)).toBeVisible();
  expect(await page.evaluate(() => (window as unknown as { __defaultPrevented: boolean }).__defaultPrevented)).toBe(true);
  await expect(sheet(page)).toHaveAttribute("data-context", "prompt");
  await expect(sheet(page).getByRole("heading", { name: "Install Spark" })).toBeVisible();
  await sheet(page).getByTestId("install-spark-button").click();
  await expect.poll(() => page.evaluate(() => (window as unknown as { __promptCalls: number }).__promptCalls)).toBe(1);
  await expect(sheet(page)).toHaveCount(0);
});

test("the sheet closes when the app gets installed", async ({ page }) => {
  await browserOffersInstall(page, "dismissed");
  await importBackup(page, "demo-strength-ready-user");
  await banner(page).getByTestId("install-banner-open").click({ timeout: 10_000 });
  await expect(sheet(page)).toBeVisible();
  await page.evaluate(() => window.dispatchEvent(new Event("appinstalled")));
  await expect(sheet(page)).toHaveCount(0);
  await expect(banner(page)).toHaveCount(0);
});

test("Not now is remembered on this device; Profile can still open it", async ({ page }) => {
  await browserOffersInstall(page);
  await importBackup(page, "demo-strength-ready-user");
  await banner(page).getByTestId("install-banner-open").click({ timeout: 10_000 });
  await sheet(page).getByTestId("install-not-now").click();
  await expect(sheet(page)).toHaveCount(0);
  await expect(banner(page)).toHaveCount(0);
  await expect(page.getByTestId("install-banner-hidden")).toContainText("Profile → Settings");
  expect(await page.evaluate(() => localStorage.getItem("spark-install-card-dismissed"))).toBe("1");
  await page.reload();
  await expect(page.getByTestId("adaptive-coach")).toBeVisible();
  await page.waitForTimeout(1500);
  await expect(banner(page)).toHaveCount(0);

  await page.locator('nav[aria-label="Training app sections"]').getByRole("button", { name: "Profile", exact: true }).click();
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await page.getByTestId("install-spark-setting").click();
  await expect(sheet(page)).toBeVisible();
});

test("hiding the banner with its close button says where to find it", async ({ page }) => {
  await browserOffersInstall(page);
  await importBackup(page, "demo-strength-ready-user");
  await banner(page).getByTestId("install-banner-close").click({ timeout: 10_000 });
  await expect(page.getByTestId("install-banner-hidden")).toHaveText("Hidden. You can add Spark to your Home Screen any time from Profile → Settings.");
  await page.reload();
  await expect(page.getByTestId("adaptive-coach")).toBeVisible();
  await expect(banner(page)).toHaveCount(0);
  await expect(page.getByTestId("install-banner-hidden")).toHaveCount(0);
});

test.describe("running installed", () => {
  test("no sheet and no Profile row in standalone mode", async ({ page }) => {
    await page.addInitScript(() => {
      const original = window.matchMedia.bind(window);
      window.matchMedia = (query: string) => (query.includes("display-mode: standalone") ? { ...original(query), matches: true, media: query, addEventListener() {}, removeEventListener() {} } as MediaQueryList : original(query));
    });
    await browserOffersInstall(page);
    await importBackup(page, "demo-strength-ready-user");
    await page.waitForTimeout(1500);
    await expect(banner(page)).toHaveCount(0);
    await page.locator('nav[aria-label="Training app sections"]').getByRole("button", { name: "Profile", exact: true }).click();
    await page.getByRole("button", { name: "Settings", exact: true }).click();
    await expect(page.getByTestId("install-spark-setting")).toHaveCount(0);
  });
});

// One guide per browser, matching where that browser keeps the option.
const guides: Array<{ name: string; ua: string; context: string; title: string; browser: string; first: RegExp; hint?: string }> = [
  { name: "iPhone Safari", ua: UA.iphoneSafari, context: "iosSafari", title: "Add Spark to your Home Screen", browser: "Safari", first: /Tap Share/, hint: "Share is down here" },
  { name: "iPhone Chrome", ua: UA.iphoneChrome, context: "iosChrome", title: "Add Spark to your Home Screen", browser: "Chrome", first: /Tap Share.*address bar/, hint: "Share is up here" },
  { name: "iPhone Firefox", ua: UA.iphoneFirefox, context: "iosFirefox", title: "Add Spark to your Home Screen", browser: "Firefox", first: /☰ menu/ },
  { name: "Android Chrome without a prompt", ua: UA.androidChrome, context: "androidChrome", title: "Install Spark", browser: "Chrome", first: /⋮ menu/, hint: "The menu is up here" },
  { name: "Samsung Internet", ua: UA.samsung, context: "androidSamsung", title: "Install Spark", browser: "Samsung Internet", first: /☰ menu/ },
  { name: "Edge on a computer", ua: UA.desktopEdge, context: "desktopEdge", title: "Install Spark on this computer", browser: "Edge", first: /App available/ }
];
for (const guide of guides) {
  test.describe(guide.name, () => {
    test.use({ userAgent: guide.ua });
    test(`shows the ${guide.browser} steps`, async ({ page }) => {
      await importBackup(page, "demo-strength-ready-user");
      await banner(page).getByTestId("install-banner-open").click({ timeout: 10_000 });
      await expect(sheet(page)).toHaveAttribute("data-context", guide.context);
      await expect(sheet(page).getByRole("heading", { name: guide.title })).toBeVisible();
      await expect(sheet(page)).toContainText(`In ${guide.browser}`);
      const steps = sheet(page).getByTestId("install-steps").locator("li");
      await expect(steps).toHaveCount(3);
      await expect(steps.nth(0)).toHaveText(guide.first);
      if (guide.hint) await expect(sheet(page)).toContainText(guide.hint);
      // Measured after the slide-up animation settles.
      await expect.poll(async () => {
        const box = await sheet(page).locator(".training-install-sheet__panel").boundingBox();
        return Boolean(box && box.x >= 0 && box.x + box.width <= 390 && box.y + box.height <= 845);
      }).toBe(true);
    });
  });
}

test.describe("an app's built-in browser", () => {
  test.use({ userAgent: UA.instagram });
  test("asks to open Spark in Safari and copies the link", async ({ page, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]).catch(() => undefined);
    await importBackup(page, "demo-strength-ready-user");
    await banner(page).getByTestId("install-banner-open").click({ timeout: 10_000 });
    await expect(sheet(page)).toHaveAttribute("data-context", "inAppBrowser");
    await expect(sheet(page).getByRole("heading", { name: "Open Spark in Safari" })).toBeVisible();
    await sheet(page).getByTestId("install-copy-link").click();
    await expect(sheet(page).getByTestId("install-copy-link")).toHaveText("Link copied");
  });
});

test.describe("Firefox on a computer", () => {
  test.use({ userAgent: UA.desktopFirefox });
  test("can't install, so nothing is shown", async ({ page }) => {
    await importBackup(page, "demo-strength-ready-user");
    await page.waitForTimeout(1500);
    await expect(banner(page)).toHaveCount(0);
  });
});

test("the manifest has an id and screenshots for the richer install dialog", async ({ request }) => {
  const manifest = await (await request.get("/training-manifest.webmanifest")).json();
  expect(manifest.id).toBe("/training");
  expect(manifest.screenshots.filter((shot: { form_factor?: string }) => shot.form_factor === "wide")).toHaveLength(1);
  expect(manifest.screenshots.filter((shot: { form_factor?: string }) => shot.form_factor !== "wide").length).toBeGreaterThanOrEqual(1);
  for (const shot of manifest.screenshots) expect((await request.get(shot.src)).status()).toBe(200);
  // Home screen icons: the orange Ember icon, PNG only (iOS can't use SVG), with a maskable one for Android.
  expect(manifest.icons.every((icon: { type: string }) => icon.type === "image/png")).toBe(true);
  expect(manifest.icons.some((icon: { purpose?: string }) => icon.purpose === "maskable")).toBe(true);
  expect(manifest.icons.filter((icon: { purpose?: string }) => icon.purpose === "any").every((icon: { src: string }) => icon.src.includes("ember"))).toBe(true);
  const html = await (await request.get("/training")).text();
  // No SVG icon links: iOS treats sizes="any" as the largest icon and then can't use it on the home screen.
  expect(html).not.toMatch(/<link[^>]*rel="(?:shortcut )?icon"[^>]*\.svg/);
  const touchIcons = [...html.matchAll(/rel="apple-touch-icon" href="([^"]+)"/g)].map((match) => match[1]);
  expect(touchIcons.length).toBeGreaterThanOrEqual(1);
  for (const href of [...touchIcons, "/apple-touch-icon.png"]) {
    const response = await request.get(href);
    expect(response.status()).toBe(200);
    expect(response.headers()["content-type"]).toContain("image/png");
  }
});

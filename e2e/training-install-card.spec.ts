import { expect, test, type Page } from "@playwright/test";
import { importBackup } from "./helpers/training";

// Install Spark on the home screen (user request 2026-11-19). The browser's install prompt is simulated: Playwright
// can't trigger a real one, and no real AI calls are made (AI routes are stubbed).
const IPHONE_SAFARI = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1";
const IPHONE_CHROME = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0.6778.73 Mobile/15E148 Safari/604.1";
const INSTAGRAM_IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 357.0.0.25.101 (iPhone14,5; iOS 18_1; en_US)";

async function stubAi(page: Page) {
  await page.route(/\/api\/training\/(coach|coach-chat|next-set|library-exercise)(?:\?|$)/, (route) => route.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ ok: false }) }));
}

/** Fires a fake beforeinstallprompt; window.__promptCalls counts prompt() calls. */
async function offerInstall(page: Page, outcome: "accepted" | "dismissed" = "accepted") {
  await page.evaluate((choice) => {
    const event = new Event("beforeinstallprompt", { cancelable: true }) as Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };
    const target = window as unknown as { __promptCalls: number; __defaultPrevented?: boolean };
    target.__promptCalls = 0;
    event.prompt = async () => { target.__promptCalls += 1; };
    event.userChoice = Promise.resolve({ outcome: choice });
    window.dispatchEvent(event);
    target.__defaultPrevented = event.defaultPrevented;
  }, outcome);
}

const card = (page: Page) => page.getByTestId("install-spark-card");

test.beforeEach(async ({ page }) => {
  await stubAi(page);
  await page.setViewportSize({ width: 390, height: 844 });
});

test("Chrome: the card waits for the first workout, then Install Spark opens the browser's install dialog", async ({ page }) => {
  await importBackup(page, "fresh-user");
  await offerInstall(page);
  await expect(page.getByTestId("adaptive-coach")).toBeVisible();
  await expect(card(page)).toHaveCount(0);

  await importBackup(page, "demo-strength-ready-user");
  await expect(card(page)).toHaveCount(0);
  await offerInstall(page);
  expect(await page.evaluate(() => (window as unknown as { __defaultPrevented: boolean }).__defaultPrevented)).toBe(true);
  await expect(card(page)).toHaveAttribute("data-context", "prompt");
  await expect(card(page).getByRole("heading", { name: "Install Spark" })).toBeVisible();
  await card(page).getByTestId("install-spark-button").click();
  await expect.poll(() => page.evaluate(() => (window as unknown as { __promptCalls: number }).__promptCalls)).toBe(1);
  await expect(card(page)).toHaveCount(0);
});

test("the card hides when the app is installed", async ({ page }) => {
  await importBackup(page, "demo-strength-ready-user");
  await offerInstall(page, "dismissed");
  await expect(card(page)).toBeVisible();
  await page.evaluate(() => window.dispatchEvent(new Event("appinstalled")));
  await expect(card(page)).toHaveCount(0);
});

test("dismissed stays dismissed on this device", async ({ page }) => {
  await importBackup(page, "demo-strength-ready-user");
  await offerInstall(page);
  await card(page).getByRole("button", { name: "Dismiss install suggestion" }).click();
  await expect(card(page)).toHaveCount(0);
  expect(await page.evaluate(() => localStorage.getItem("spark-install-card-dismissed"))).toBe("1");
  await page.reload();
  await expect(page.getByTestId("adaptive-coach")).toBeVisible();
  await offerInstall(page);
  await page.waitForTimeout(300);
  await expect(card(page)).toHaveCount(0);
});

test.describe("running installed", () => {
  test("no card in standalone mode, even when the browser offers to install", async ({ page }) => {
    await page.addInitScript(() => {
      const original = window.matchMedia.bind(window);
      window.matchMedia = (query: string) => (query.includes("display-mode: standalone") ? { ...original(query), matches: true, media: query, addEventListener() {}, removeEventListener() {} } as MediaQueryList : original(query));
    });
    await importBackup(page, "demo-strength-ready-user");
    await offerInstall(page);
    await page.waitForTimeout(300);
    await expect(card(page)).toHaveCount(0);
  });
});

test.describe("iPhone Safari", () => {
  test.use({ userAgent: IPHONE_SAFARI });
  test("shows the three-step Add to Home Screen guide", async ({ page }) => {
    await importBackup(page, "demo-strength-ready-user");
    await expect(card(page)).toHaveAttribute("data-context", "iosSafari");
    await expect(card(page).getByRole("heading", { name: "Add Spark to your Home Screen" })).toBeVisible();
    const steps = card(page).getByTestId("install-ios-steps").locator("li");
    await expect(steps).toHaveCount(3);
    await expect(steps.nth(0)).toContainText("Tap Share");
    await expect(steps.nth(1)).toContainText("Add to Home Screen");
    await expect(steps.nth(2)).toContainText("Tap Add");
    await expect(card(page)).toContainText("Share is down here");
    const box = await card(page).boundingBox();
    expect(box && box.x >= 0 && box.x + box.width <= 390).toBe(true);
  });
});

test.describe("iPhone in another browser", () => {
  test.use({ userAgent: IPHONE_CHROME });
  test("asks to open Spark in Safari and copies the link", async ({ page, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]).catch(() => undefined);
    await importBackup(page, "demo-strength-ready-user");
    await expect(card(page)).toHaveAttribute("data-context", "iosOtherBrowser");
    await expect(card(page).getByRole("heading", { name: "Open Spark in Safari" })).toBeVisible();
    await card(page).getByTestId("install-copy-link").click();
    await expect(card(page).getByTestId("install-copy-link")).toHaveText("Link copied");
  });
});

test.describe("an app's built-in browser", () => {
  test.use({ userAgent: INSTAGRAM_IPHONE });
  test("asks to open Spark in Safari", async ({ page }) => {
    await importBackup(page, "demo-strength-ready-user");
    await expect(card(page)).toHaveAttribute("data-context", "inAppBrowser");
    await expect(card(page)).toContainText("built-in browser");
    await expect(card(page).getByTestId("install-copy-link")).toBeVisible();
  });
});

test("the manifest has an id and screenshots for the richer install dialog", async ({ request }) => {
  const manifest = await (await request.get("/training-manifest.webmanifest")).json();
  expect(manifest.id).toBe("/training");
  expect(manifest.screenshots.filter((shot: { form_factor?: string }) => shot.form_factor === "wide")).toHaveLength(1);
  expect(manifest.screenshots.filter((shot: { form_factor?: string }) => shot.form_factor !== "wide").length).toBeGreaterThanOrEqual(1);
  for (const shot of manifest.screenshots) expect((await request.get(shot.src)).status()).toBe(200);
});

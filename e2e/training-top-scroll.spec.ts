import { expect, test, type Page } from "@playwright/test";
import { importBackup } from "./helpers/training";

// Top-of-screen regressions (2026-11-16): the header was squeezed under the iPhone status bar in the standalone
// PWA, and the site-wide "Skip to content" link sat above the document, where iOS rubber-band overscroll shows it.
// Chromium has no safe-area insets, so the iPhone inset (59 px) is emulated through the app's own variable,
// which the header and status strip use in place of env(safe-area-inset-top).

const INSET = 59;

async function stubAi(page: Page) {
  await page.route(/\/api\/training\/(coach|coach-chat|next-set|library-exercise|exercise-preview)(?:\?|$)/, (route) => route.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ ok: false }) }));
}

async function topGeometry(page: Page) {
  return page.evaluate(() => {
    const header = document.querySelector(".training-navigation__top")!.getBoundingClientRect();
    const controls = [...document.querySelectorAll(".training-navigation__top button")].map((button) => button.getBoundingClientRect());
    const strip = parseFloat(getComputedStyle(document.querySelector(".training-app")!, "::before").height) || 0;
    const skip = document.querySelector<HTMLElement>(".skip-link")!;
    const skipRect = skip.getBoundingClientRect();
    return {
      scrollY,
      header: { top: header.top, bottom: header.bottom },
      controlsTop: Math.min(...controls.map((rect) => rect.top)),
      controlsBottom: Math.max(...controls.map((rect) => rect.bottom)),
      strip,
      skipDocTop: skipRect.top + scrollY,
      skipArea: skipRect.width * skipRect.height,
      scrollBehavior: getComputedStyle(document.documentElement).scrollBehavior
    };
  });
}

test("header clears the status-bar inset and the skip link never sits above the page", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await stubAi(page);
  await importBackup(page, "demo-strength-ready-user");
  await expect(page.locator(".training-navigation__top")).toBeVisible();
  // Load lands at the top: no restored or focus-driven scroll that starts below the header.
  await page.reload();
  await expect(page.locator(".training-navigation__top")).toBeVisible();
  await page.waitForTimeout(500);
  expect(await page.evaluate(() => ({ y: scrollY, focus: document.activeElement?.tagName }))).toEqual({ y: 0, focus: "BODY" });

  for (const inset of [0, INSET]) {
    await page.evaluate((value) => document.querySelector<HTMLElement>(".training-app")!.style.setProperty("--training-safe-top", `${value}px`), inset);
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
    const geometry = await topGeometry(page);
    expect(geometry.scrollY).toBe(0);
    expect(geometry.strip).toBe(inset);
    // Every header control sits fully below the status strip and inside the header box.
    expect(geometry.controlsTop).toBeGreaterThanOrEqual(inset);
    expect(geometry.controlsBottom).toBeLessThanOrEqual(geometry.header.bottom);
    expect(geometry.header.bottom - inset).toBeGreaterThanOrEqual(82);
    // Skip link: inside the document, no visible area while unfocused (nothing for overscroll to reveal).
    expect(geometry.skipDocTop).toBeGreaterThanOrEqual(0);
    expect(geometry.skipArea).toBeLessThanOrEqual(1);
    expect(geometry.scrollBehavior).toBe("auto");
  }

  // Keyboard: the first Tab shows the skip link on screen and on top; Enter moves focus into the app.
  // A fresh load starts sequential focus at the document start (as a keyboard user arriving on the page).
  await page.reload();
  await expect(page.locator(".training-navigation__top")).toBeVisible();
  await page.keyboard.press("Tab");
  const skip = page.locator(".skip-link");
  await expect(skip).toBeFocused();
  const shown = await skip.evaluate((element) => { const rect = element.getBoundingClientRect(); const hit = document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2); return { top: rect.top, bottom: rect.bottom, width: rect.width, onTop: hit === element || element.contains(hit) }; });
  expect(shown.top).toBeGreaterThanOrEqual(0);
  expect(shown.bottom).toBeLessThanOrEqual(844);
  expect(shown.width).toBeGreaterThan(100);
  expect(shown.onTop).toBe(true);
  await page.keyboard.press("Enter");
  await expect(page.locator("#main-content")).toBeFocused();
  expect(await page.evaluate(() => scrollY)).toBe(0);
  expect(await skip.evaluate((element) => element.getBoundingClientRect().width * element.getBoundingClientRect().height)).toBeLessThanOrEqual(1);

  // A Today tap from a scrolled workout screen lands at the very top with the header visible.
  await page.getByRole("button", { name: "Workout", exact: true }).click();
  await page.evaluate(() => window.scrollTo(0, 600));
  await page.getByRole("button", { name: "Today", exact: true }).click();
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(0);
  expect((await topGeometry(page)).header.top).toBe(0);
});

test("portfolio pages keep the site-wide skip link and scrolling unchanged", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  const portfolio = await page.evaluate(() => {
    const skip = document.querySelector<HTMLElement>(".skip-link")!;
    const rect = skip.getBoundingClientRect();
    return { training: Boolean(document.querySelector(".training-app")), transform: getComputedStyle(skip).transform, width: rect.width, behavior: getComputedStyle(document.documentElement).scrollBehavior, bodyBg: getComputedStyle(document.body).backgroundColor };
  });
  expect(portfolio.training).toBe(false);
  expect(portfolio.transform).not.toBe("none");
  expect(portfolio.width).toBeGreaterThan(100);
  expect(portfolio.behavior).toBe("smooth");
  expect(portfolio.bodyBg).toBe("rgb(255, 255, 255)");
});

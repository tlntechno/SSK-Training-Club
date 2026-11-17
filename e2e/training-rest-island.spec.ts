import { expect, test, type Locator } from "@playwright/test";
import { acceptWorkoutDraft, importBackup, openSetComposer } from "./helpers/training";

// User design feedback 2026-11-17: the rest timer is a floating glass island at the top, collapsed by default (no
// always-visible Skip), opening into controls, never covering the top menu/back row, hanging under the exercise strip.
const overlaps = async (a: Locator, b: Locator) => {
  const [boxA, boxB] = [await a.boundingBox(), await b.boundingBox()];
  if (!boxA || !boxB) return false;
  return boxA.y < boxB.y + boxB.height && boxB.y < boxA.y + boxA.height && boxA.x < boxB.x + boxB.width && boxB.x < boxA.x + boxA.width;
};

test("rest island: collapsed by default, opens for controls, stays clear of the menu and the exercise strip", async ({ page }, testInfo) => {
  await page.route(/\/api\/training\/(coach|coach-chat|next-set|library-exercise)(?:\?|$)/, (route) => route.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ ok: false }) }));
  await page.setViewportSize({ width: 390, height: 844 });
  await importBackup(page, "demo-strength-ready-user");
  await acceptWorkoutDraft(page);
  const card = page.locator(".training-exercise-card--active");
  await openSetComposer(card, 1);
  await card.getByLabel("Set 1 load in kg", { exact: true }).fill("40");
  await card.getByLabel("Set 1 reps", { exact: true }).fill("6");
  await card.getByRole("button", { name: "Save set 1", exact: true }).click();

  const island = page.getByTestId("sticky-rest-timer");
  await expect(island).toBeVisible();
  await expect(island).toContainText("Bench press set 1");
  await expect(island.getByRole("button", { name: "Skip rest", exact: true })).toHaveCount(0);
  await expect(page.getByTestId("rest-float").getByTestId("sticky-rest-timer")).toHaveCount(0);

  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(300);
  expect(await overlaps(island, page.locator(".training-navigation__top"))).toBe(false);
  expect(await overlaps(island, page.getByTestId("leave-workout"))).toBe(false);

  await page.evaluate(() => window.scrollBy(0, 600));
  await expect(page.locator(".training-flow-timeline.is-stuck")).toBeVisible();
  await page.waitForTimeout(300);
  expect(await overlaps(island, page.locator(".training-flow-timeline"))).toBe(false);
  await page.screenshot({ path: testInfo.outputPath("island-under-strip.png") });

  await island.getByRole("button", { name: /Show rest controls/ }).click();
  await expect(island.getByRole("button", { name: "Skip rest", exact: true })).toBeVisible();
  await expect(island.getByRole("button", { name: "Add 30 sec", exact: true })).toBeVisible();
  await page.waitForTimeout(500);
  await page.screenshot({ path: testInfo.outputPath("island-open.png") });
  await page.keyboard.press("Escape");
  await expect(island.getByRole("button", { name: "Skip rest", exact: true })).toHaveCount(0);

  await island.getByRole("button", { name: /Show rest controls/ }).click();
  await island.getByRole("button", { name: "Skip rest", exact: true }).click();
  await expect(island).toHaveCount(0);
});

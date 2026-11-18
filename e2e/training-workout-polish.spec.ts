import { expect, test } from "@playwright/test";
import { importBackup } from "./helpers/training";

// Design feedback 2026-11-18: close the set editor without saving, per-side movements, drop sets with an opt-out,
// and thumbs ratings for exercises.
test("set editor closes without saving; Pallof press is per side; drop set with skip; thumbs rating", async ({ page }) => {
  await page.route(/\/api\/training\/(coach|coach-chat|next-set|library-exercise|exercise-preview)(?:\?|$)/, (route) => route.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ ok: false }) }));
  await page.setViewportSize({ width: 390, height: 844 });
  await importBackup(page, "demo-strength-ready-user");
  await page.locator('nav[aria-label="Training app sections"]').getByRole("button", { name: "Today", exact: true }).click();

  // Build a quick workout with a Pallof press.
  await page.getByTestId("build-workout").click();
  const builder = page.getByTestId("workout-builder");
  await builder.getByTestId("builder-goal-lift").click();
  await builder.getByTestId("builder-from-scratch").click();
  await builder.getByTestId("builder-search").fill("pallof");
  await builder.getByRole("button", { name: "Add Pallof press" }).click();
  await builder.getByTestId("builder-picker-done").click();
  await builder.getByLabel("Weight in kg for Pallof press").fill("20");
  await builder.getByTestId("builder-start").click();

  const workout = page.getByTestId("workout-screen");
  const start = workout.getByRole("button", { name: /Start workout|Skip warmup/ }).first();
  if (await start.isVisible().catch(() => false)) await start.click();
  const skipWarmup = workout.getByRole("button", { name: "Skip warmup" });
  if (await skipWarmup.isVisible().catch(() => false)) await skipWarmup.click();
  const card = page.locator(".training-exercise-card--active");
  await expect(card).toContainText("Pallof press");
  // Per side: the reps field says so.
  await expect(card.getByLabel("Set 1 reps per side")).toBeVisible();

  // Close without saving: no rest timer, the draft stays as a draft.
  await card.getByLabel("Set 1 reps per side").fill("12");
  await card.getByRole("button", { name: "Close set 1 without saving" }).click();
  await expect(card.locator(".training-set-composer")).toHaveCount(0);
  await expect(page.getByTestId("sticky-rest-timer")).toHaveCount(0);
  await expect(card.getByTestId("compact-set-1")).toContainText("Draft");
  await card.getByRole("button", { name: /Edit set 1/ }).click();
  await expect(card.getByLabel("Set 1 reps per side")).toHaveValue("12");

  // A drop set: the drop sits in the same card at about half the weight, and can be skipped.
  await card.locator(".training-set-options > summary").click();
  await card.getByLabel("Set 1 type").selectOption("dropset");
  const drop = card.getByRole("group", { name: "Set 1 drop" });
  await expect(drop).toBeVisible();
  await expect(drop.getByLabel("Set 1 drop load in kg")).toHaveValue("10");
  await drop.getByRole("button", { name: "Skip the drop" }).click();
  await expect(card.getByRole("group", { name: "Set 1 drop" })).toHaveCount(0);

  // Thumbs: tap to rate, tap again for neutral.
  await card.locator(".training-exercise-help > summary").click();
  const love = card.getByRole("button", { name: "Love", exact: true });
  await love.click();
  await expect(love).toHaveAttribute("aria-pressed", "true");
  await expect(card.locator(".training-thumbs__caption")).toHaveText("Love this!");
  await love.click();
  await expect(love).toHaveAttribute("aria-pressed", "false");
});

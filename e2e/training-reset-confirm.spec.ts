import { expect, test } from "@playwright/test";
import { acceptWorkoutDraft, importBackup, openSetComposer } from "./helpers/training";

// User design feedback 2026-11-17: Reset wipes the workout (logged sets, AI plan, suggestions), so it asks first.
test("workout Reset asks for confirmation; Keep workout changes nothing", async ({ page }, testInfo) => {
  await page.route(/\/api\/training\/(coach|coach-chat|next-set|library-exercise)(?:\?|$)/, (route) => route.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ ok: false }) }));
  await page.setViewportSize({ width: 390, height: 844 });
  await importBackup(page, "demo-strength-ready-user");
  await acceptWorkoutDraft(page);
  const card = page.locator(".training-exercise-card--active");
  await openSetComposer(card, 1);
  await card.getByLabel("Set 1 load in kg", { exact: true }).fill("40");
  await card.getByLabel("Set 1 reps", { exact: true }).fill("6");
  await card.getByRole("button", { name: "Save set 1", exact: true }).click();
  await expect(card.getByTestId("compact-set-1")).toBeVisible();

  await page.locator("header.training-workout-heading > .training-workout-tools > summary").click();
  await page.getByTestId("reset-workout").click();
  const confirm = page.getByTestId("reset-confirm");
  await expect(confirm).toContainText("1 logged set");
  await page.screenshot({ path: testInfo.outputPath("reset-confirm.png") });
  await confirm.getByRole("button", { name: "Keep workout", exact: true }).click();
  await expect(confirm).toHaveCount(0);
  await expect(card.getByTestId("compact-set-1")).toBeVisible();

  await page.getByTestId("reset-workout").click();
  await page.getByTestId("confirm-reset").click();
  await expect(page.getByTestId("compact-set-1")).toHaveCount(0);
});

import { expect, test } from "@playwright/test";
import { acceptWorkoutDraft, importBackup } from "./helpers/training";

// 2026-12-03: focus badges explain themselves (red Max strength, To failure) and target effort is a flame.
test("focus badges explain themselves and effort shows as a flame", async ({ page }, testInfo) => {
  await page.route(/\/api\/training\/(coach|coach-chat|next-set|library-exercise)(?:\?|$)/, (route) => route.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ ok: false }) }));
  await page.setViewportSize({ width: 390, height: 844 });
  await importBackup(page, "demo-strength-ready-user");
  await acceptWorkoutDraft(page);
  const card = page.locator(".training-exercise-card--active");
  const badge = card.getByTestId("focus-badge");
  await expect(badge).toHaveText("Max strength");
  await expect(badge).toHaveAttribute("data-focus-kind", "strength");
  await badge.click();
  await expect(card.getByTestId("focus-explainer")).toContainText("close to your limit");
  const flame = card.getByTestId("effort-flame");
  await expect(flame).toContainText(/Effort \d+(\.5)?\/10/);
  await flame.click();
  await expect(card.getByTestId("effort-explainer")).toContainText("out of 10");
  await page.screenshot({ path: testInfo.outputPath("focus-badges.png") });
});

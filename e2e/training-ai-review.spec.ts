import { expect, test } from "@playwright/test";
import { importBackup, mockAiCoachSuccess } from "./helpers/training";

// User design feedback 2026-11-17: after the AI builds a plan, the full-screen view shows "Done", then a review with
// the plan, "Start this workout" and "Not happy?" (Adjust plan / Pick a prebuilt / Regenerate).
test("AI review: done, plan rows, start, and Not happy? options", async ({ page }, testInfo) => {
  await page.route(/\/api\/training\/(coach-chat|next-set|library-exercise)(?:\?|$)/, (route) => route.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ ok: false }) }));
  await mockAiCoachSuccess(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await importBackup(page, "demo-strength-ready-user");

  await page.getByTestId("generate-ai-plan").click();
  const preparation = page.locator("dialog.training-ai-preparation[open]");
  await expect(preparation).toHaveAttribute("data-phase", /done|review/, { timeout: 10_000 });
  const review = page.getByTestId("ai-review");
  await expect(review).toBeVisible({ timeout: 10_000 });
  await expect(preparation).toContainText("AI Upper Strength");
  await expect(review.locator(".training-plan-row")).toHaveCount(4);
  await expect(review).toContainText("left in the tank");
  await expect(review).toContainText("Not happy?");
  await page.screenshot({ path: testInfo.outputPath("ai-review.png") });

  // "Not happy?" is folded until the plan is read to the end (or tapped).
  const toggle = review.getByRole("button", { name: "Not happy?" });
  await page.locator("dialog.training-ai-preparation").evaluate((dialog) => dialog.scrollTo({ top: dialog.scrollHeight }));
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  // Pick a prebuilt: back to the page on the prebuilt card.
  await review.getByTestId("ai-review-prebuilt").click();
  await expect(preparation).toHaveCount(0);
  await expect(page.getByRole("tab", { name: "Prebuilt workout", exact: true })).toHaveAttribute("aria-selected", "true");

  // Regenerate from the page, then start straight from the review.
  await page.getByTestId("generate-ai-plan").click();
  await expect(page.getByTestId("ai-review")).toBeVisible({ timeout: 10_000 });
  await page.getByTestId("ai-review-start").click();
  await expect(page.getByTestId("workout-screen")).toBeVisible();
  await expect(page.locator(".training-workout-heading")).toContainText("AI Upper Strength");
});

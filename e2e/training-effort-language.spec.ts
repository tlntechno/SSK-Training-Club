import { expect, test } from "@playwright/test";
import { acceptWorkoutDraft, importBackup, openDetails, openSetComposer } from "./helpers/training";

// User design feedback 2026-11-17: plain effort wording by default; "Rating only" removes reps left from the set log
// and lets the after-set rating supply it.
test("effort wording setting: plain by default, rating-only hides reps left and the rating fills it", async ({ page }, testInfo) => {
  await page.route(/\/api\/training\/(coach|coach-chat|next-set|library-exercise)(?:\?|$)/, (route) => route.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ ok: false }) }));
  await page.setViewportSize({ width: 390, height: 844 });
  await importBackup(page, "demo-strength-ready-user");
  await acceptWorkoutDraft(page);
  const card = page.locator(".training-exercise-card--active");
  await expect(card).toContainText("left in the tank");
  await expect(card).not.toContainText("RIR");
  await openSetComposer(card, 1);
  await expect(card.locator(".training-set-field--rir small")).toHaveText("In the tank");

  await page.getByTestId("leave-workout").click();
  await page.locator('nav[aria-label="Training app sections"]').getByRole("button", { name: "Profile", exact: true }).click();
  await page.getByRole("tab", { name: "Training", exact: true }).or(page.getByRole("button", { name: "Training", exact: true })).first().click();
  const setting = page.getByTestId("effort-language-setting");
  await openDetails(page.locator("details", { has: setting }).first());
  await setting.getByRole("button", { name: "Rating only", exact: true }).click();
  await expect(setting.getByRole("button", { name: "Rating only", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(setting.getByRole("button", { name: "Plain", exact: true })).toHaveAttribute("aria-pressed", "false");
  await page.screenshot({ path: testInfo.outputPath("effort-setting.png") });

  await page.locator('nav[aria-label="Training app sections"]').getByRole("button", { name: "Workout", exact: true }).click();
  await expect(card.locator(".training-set-field--rir")).toHaveCount(0);
  await card.getByLabel("Set 1 load in kg", { exact: true }).fill("40");
  await card.getByLabel("Set 1 reps", { exact: true }).fill("6");
  await card.getByRole("button", { name: "Save set 1", exact: true }).click();
  await expect(card.getByTestId("compact-set-1")).not.toContainText("tank");
  await page.getByTestId("after-set-feedback").getByRole("button", { name: /difficulty 1: Breezy/ }).click();
  const target = await page.evaluate(() => {
    const draft = JSON.parse(localStorage.getItem("ssk-training-active-workout") ?? "{}");
    const entry = draft.exercises.find((item: { sets: { completedAt?: string }[] }) => item.sets.some((set) => set.completedAt));
    return { rir: entry.sets.find((set: { completedAt?: string }) => set.completedAt).rir, targetRir: entry.targetRir ?? 2 };
  });
  expect(target.rir).toBe(target.targetRir + 2);
});

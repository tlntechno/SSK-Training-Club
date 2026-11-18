import { expect, test } from "@playwright/test";
import { acceptWorkoutDraft, closeAiReview, finishWorkout, importBackup, leaveWorkoutIfActive, mockAiCoachSuccess } from "./helpers/training";

test.beforeEach(async ({ page }) => {
  await page.route(/\/api\/training\/(coach|coach-chat|next-set|library-exercise)(?:\?|$)/, (route) => route.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ ok: false }) }));
});

test("active set has a clear save, feedback follows saving, and completion stays visible", async ({ page }, info) => {
  await page.setViewportSize({ width: info.project.name === "mobile-chrome" ? 390 : 1280, height: 844 });
  await importBackup(page, "demo-strength-ready-user");
  await acceptWorkoutDraft(page);
  const card = page.locator(".training-exercise-card--active");
  await expect(card.getByRole("heading")).toBeFocused();
  await expect(card.locator(".training-set-feedback")).toHaveCount(0);
  const save = card.getByRole("button", { name: "Save set 1", exact: true });
  await expect(save).toBeInViewport({ ratio: 1 });
  const nav = page.getByRole("navigation", { name: "Training app sections" });
  const saveBox = await save.boundingBox();
  // Workout focus mode: no tab bar to cover Save; the header's "Today" backs out.
  await expect(nav.locator(".training-navigation__main")).toBeHidden();
  expect(saveBox!.y + saveBox!.height).toBeLessThanOrEqual(page.viewportSize()!.height);
  await page.screenshot({ path: info.outputPath("active-set.png") });
  await page.getByTestId("leave-workout").click();
  await page.getByTestId("start-workout-journey").click();
  await expect(card.getByRole("heading")).toBeFocused();
  await expect(save).toBeInViewport({ ratio: 1 });
  if (info.project.name === "mobile-chrome") {
    for (const width of [320, 375]) {
      await page.setViewportSize({ width, height: 844 });
      await save.scrollIntoViewIfNeeded();
      expect(await save.evaluate((element) => { const box = element.getBoundingClientRect(); return element.contains(document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2)); })).toBe(true);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
      await page.screenshot({ path: info.outputPath(`active-set-${width}.png`) });
    }
    await page.setViewportSize({ width: 390, height: 844 });
  }
  await card.getByLabel("Set 1 load in kg", { exact: true }).fill("40");
  await card.getByLabel("Set 1 reps", { exact: true }).fill("6");
  await save.click();
  // The compact rating lives in the floating rest panel (user UX 2026-11-16).
  await expect(page.getByTestId("rest-float").getByTestId("after-set-feedback")).toBeVisible();
  await page.getByTestId("rest-float").getByTestId("after-set-feedback").getByRole("button", { name: /difficulty 3:/ }).click();
  await expect(card.getByTestId("compact-set-1")).toContainText("3/5");
  expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
  await finishWorkout(page);
  const receipt = page.getByTestId("workout-completion-receipt");
  await expect(receipt).toContainText("Workout and post-session check saved");
  await expect(receipt).toBeInViewport({ ratio: 1 });
  await expect(receipt).toBeFocused();
  // It sits under "1 session done today", brought into view after finishing.
  await expect(page.getByTestId("completed-today")).toContainText("Workout and post-session check saved");
  await info.attach("completion-transition.json", { contentType: "application/json", body: JSON.stringify(await receipt.evaluate((element) => {
    const rect = element.getBoundingClientRect();
    return { scrollY, top: rect.top, bottom: rect.bottom, focused: document.activeElement === element };
  })) });
  const celebration = page.getByRole("button", { name: "Dismiss celebration" });
  if (await celebration.isVisible()) await celebration.click();
  await page.screenshot({ path: info.outputPath("completed-immediately.png"), animations: "disabled" });
  // A later ordinary Today interaction must not replay the completion scroll.
  await page.evaluate(() => window.scrollTo({ top: 400, behavior: "instant" }));
  const scrolled = await page.evaluate(() => window.scrollY);
  expect(scrolled).toBeGreaterThan(0);
  await page.getByTestId("start-workout-journey").click();
  await page.getByRole("button", { name: "Close check-in", exact: true }).click();
  expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
  await expect(receipt).not.toBeFocused();
  await info.attach("ordinary-today-scroll.json", { contentType: "application/json", body: JSON.stringify({ before: scrolled, after: await page.evaluate(() => window.scrollY) }) });
  await page.reload();
  await expect(receipt).toBeInViewport();
  await expect(page.getByTestId("start-workout-journey")).toHaveText("Plan another session");
  await page.screenshot({ path: info.outputPath("completed-today.png") });
});

test("library selection matches search and muscle levels are explicit and cancellable", async ({ page }, info) => {
  await importBackup(page, "fresh-user");
  await page.getByTestId("start-workout-journey").click();
  await page.getByRole("tab", { name: "Sore areas", exact: true }).click();
  // Tap to mark (starts as Sore), pick a level, tap again to clear.
  const chip = page.locator(".training-sore-chip", { hasText: /^Chest$/ });
  const level = page.getByRole("radiogroup", { name: "Chest soreness", exact: true });
  await chip.click();
  await expect(level.getByRole("radio", { name: "Sore", exact: true })).toHaveAttribute("aria-checked", "true");
  for (const name of ["Mild", "Very sore", "Pain"]) {
    await level.getByRole("radio", { name, exact: true }).click();
    await expect(level.getByRole("radio", { name, exact: true })).toHaveAttribute("aria-checked", "true");
  }
  await page.screenshot({ path: info.outputPath("explicit-muscle-pain.png") });
  await chip.click();
  await expect(level).toHaveCount(0);
  await chip.click();
  await level.getByRole("radio", { name: "Pain", exact: true }).click();
  await page.keyboard.press("Escape");
  await page.getByTestId("start-workout-journey").click();
  await page.getByRole("tab", { name: "Sore areas", exact: true }).click();
  await expect(chip).toHaveAttribute("aria-pressed", "false");
  await chip.click();
  await level.getByRole("radio", { name: "Pain", exact: true }).click();
  await page.getByTestId("save-readiness").click();
  await page.getByTestId("edit-check-in").click();
  await page.getByRole("tab", { name: "Sore areas", exact: true }).click();
  await expect(level.getByRole("radio", { name: "Pain", exact: true })).toHaveAttribute("aria-checked", "true");
  await page.keyboard.press("Escape");
  const celebration = page.getByRole("button", { name: "Dismiss celebration" });
  if (await celebration.isVisible()) await celebration.click();
  await leaveWorkoutIfActive(page);
  await page.getByRole("navigation", { name: "Training app sections" }).getByRole("button", { name: "Library", exact: true }).click();
  for (const width of info.project.name === "mobile-chrome" ? [320, 375, 390] : [1280]) {
    await page.setViewportSize({ width, height: 844 });
    await page.getByLabel("Search exercise library").fill("lat pulldown");
    await expect(page.locator(".training-library-detail")).toHaveCount(0);
    await page.locator(".training-library-list").getByRole("button", { name: /Lat pulldown/i }).first().click();
    await expect(page.locator(".training-library-detail > summary")).toBeFocused();
    await expect(page.locator(".training-library-detail")).toContainText(/Lat pulldown/i);
    await page.screenshot({ path: info.outputPath(`library-${width}.png`), animations: "disabled" });
    await page.getByLabel("Search exercise library").fill("no-such-exercise-xyz");
    await expect(page.locator(".training-library-detail")).toHaveCount(0);
    await expect(page.getByText("No exercises match that search.")).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
  }
});

test("AI review offers choice above details and exercise picker scrolls with filters", async ({ page }, info) => {
  await page.setViewportSize({ width: info.project.name === "mobile-chrome" ? 390 : 1280, height: 844 });
  await mockAiCoachSuccess(page);
  await importBackup(page, "demo-strength-ready-user");
  await page.getByTestId("generate-ai-plan").click();
  await expect(page.locator(".training-workout-choice--ai h3")).toHaveText("AI Upper Strength");
  await closeAiReview(page);
  const choose = page.getByTestId("choose-workout");
  await expect(choose).toBeInViewport({ ratio: 1 });
  await expect(page.locator(".training-workout-choice--ai .training-workout-choice__visual")).toHaveCount(0);
  await expect(page.locator(".training-workout-choice--ai .training-session-preview")).toContainText("left in the tank"); // plain effort wording (default) applies to plan previews too
  await expect(page.locator(".training-workout-choice--ai .training-session-preview")).toContainText("s rest");
  await page.screenshot({ path: info.outputPath("ai-review.png"), animations: "disabled" });
  await acceptWorkoutDraft(page);
  const tools = page.locator(".training-workout-heading > .training-workout-tools");
  await tools.locator("summary").first().click();
  await tools.getByTestId("add-exercise").click();
  const picker = page.getByTestId("exercise-picker-modal");
  await picker.getByTestId("exercise-picker-tab-all").click();
  const list = picker.locator(".training-picker-list");
  expect(await list.evaluate((element) => element.scrollHeight > element.clientHeight)).toBe(true);
  await list.evaluate((element) => { element.scrollTop = element.scrollHeight; });
  expect(await list.evaluate((element) => element.scrollTop)).toBeGreaterThan(0);
  await picker.getByLabel("Picker category").selectOption("mobility");
  await expect(list).toContainText("Ankle rocks");
  await expect(list).not.toContainText("Back squat");
  await picker.getByLabel("Picker equipment").selectOption("bodyweight");
  await page.screenshot({ path: info.outputPath("picker-filtered.png") });
  await picker.getByRole("button", { name: "Close", exact: true }).click();
});

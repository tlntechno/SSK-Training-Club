import { expect, test, type Page } from "@playwright/test";
import { acceptWorkoutDraft, importBackup, openSetComposer } from "./helpers/training";

// User design feedback 2026-11-17: the next-step dock floats with the timer/rating; the rating disappears once the
// suggestion is applied or a set is added; Add set with a rated last set asks for a suggestion that fills that set.

async function stubNextSet(page: Page) {
  const calls: number[] = [];
  await page.route("**/api/training/next-set", async (route) => {
    const body = route.request().postDataJSON() as { request: { deterministic: Record<string, unknown> } };
    calls.push(Date.now());
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true, configured: true, response: { ...body.request.deterministic, source: "ai" } }) });
  });
  return calls;
}

const activeSets = (page: Page) => page.evaluate(() => {
  const draft = JSON.parse(localStorage.getItem("ssk-training-active-workout") ?? "{}");
  const flow = JSON.parse(localStorage.getItem("ssk-training-workout-flow") ?? "{}");
  const entry = draft.exercises.find((item: { id: string }) => item.id === flow.activeEntryId);
  return (entry?.sets ?? []) as { id: string; completedAt?: string; weightKg?: number; suggestedWeightKg?: number }[];
});

test("dock floats with the rest pane; Apply fills the opened set and Add set asks for a suggestion", async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.route(/\/api\/training\/(coach|coach-chat|library-exercise)(?:\?|$)/, (route) => route.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ ok: false }) }));
  const calls = await stubNextSet(page);
  await importBackup(page, "demo-strength-ready-user");
  await acceptWorkoutDraft(page);
  const card = page.locator(".training-exercise-card--active");
  const float = page.getByTestId("rest-float");
  const rating = page.getByTestId("after-set-feedback");
  const panel = page.locator(".training-next-set-panel");

  const saveSet = async (n: number) => {
    await openSetComposer(card, n);
    await card.getByLabel(`Set ${n} load in kg`, { exact: true }).fill("40");
    await card.getByLabel(`Set ${n} reps`, { exact: true }).fill("6");
    await card.getByLabel(`Set ${n} reps in reserve`).fill("4");
    await card.getByRole("button", { name: `Save set ${n}`, exact: true }).click();
  };

  await saveSet(1);
  await expect(float.getByTestId("workout-dock")).toBeVisible();
  await expect(float.getByRole("button", { name: "Set 2", exact: true })).toBeVisible();
  await expect(card.getByTestId("workout-dock")).toHaveCount(0);
  await page.screenshot({ path: testInfo.outputPath("float-dock.png") });
  // Workout clock: running time, time left and estimated finish; save state stays visible.
  await expect(page.getByTestId("workout-clock")).toContainText(/\d+:\d{2}/);
  await expect(page.getByTestId("workout-clock")).toContainText(/min left · done ≈/);
  await expect(page.locator(".training-save-indicator")).toContainText("Saved");
  await page.evaluate(() => window.scrollBy(0, 600));
  await expect(page.locator(".training-flow-timeline.is-stuck")).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath("stuck-strip.png") });
  await page.evaluate(() => window.scrollTo(0, 0));

  // A tapped rating waits 5 s with a progress bar; Undo cancels it and returns to the choices.
  await expect(rating).toContainText("we aimed for"); // the aimed rating is marked (2026-12-03)
  await rating.getByRole("button", { name: /difficulty 1: Breezy/ }).click();
  const sending = rating.getByTestId("rating-sending");
  await expect(sending).toContainText("Sending your rating to the coach");
  await page.screenshot({ path: testInfo.outputPath("rating-sending.png") });
  await sending.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(sending).toHaveCount(0);
  await expect(rating.getByRole("button", { name: /difficulty 1:/ })).toHaveAttribute("aria-pressed", "false");
  await page.waitForTimeout(5600);
  expect(calls).toHaveLength(0);

  // Easy rating -> suggestion after the countdown; tapping Set 2 keeps it, Apply fills Set 2 (no extra set).
  await rating.getByRole("button", { name: /difficulty 1:/ }).click();
  await page.waitForTimeout(3000);
  expect(calls).toHaveLength(0);
  await expect(panel).toBeVisible();
  await float.getByRole("button", { name: "Set 2", exact: true }).click();
  await expect(rating).toHaveCount(0);
  await expect(panel).toBeVisible();
  const before = (await activeSets(page)).length;
  await panel.getByRole("button", { name: "Apply", exact: true }).click();
  const after = await activeSets(page);
  expect(after).toHaveLength(before);
  expect(after.at(-1)!.completedAt).toBeUndefined();
  // The readiness/RIR load ceiling decides how far the jump can go; the suggestion is written into Set 2.
  expect(typeof after.at(-1)!.suggestedWeightKg).toBe("number");
  await expect(rating).toHaveCount(0);

  // Finish the planned sets; Add set keeps the rating of the last set, and rating it then asks for a suggestion.
  await card.getByRole("button", { name: "Save set 2", exact: true }).click();
  await saveSet(3);
  const callsBeforeAdd = calls.length;
  await page.locator('[data-testid^="add-extra-set-"]').first().click();
  await expect(rating).toBeVisible();
  await rating.getByRole("button", { name: /difficulty 3: Just right/ }).click();
  await expect.poll(() => calls.length).toBe(callsBeforeAdd + 1);
  await expect(panel).toBeVisible();
  const extraBefore = (await activeSets(page)).length;
  await panel.getByRole("button", { name: "Apply", exact: true }).click();
  expect((await activeSets(page)).length).toBe(extraBefore);

  await page.locator("header.training-workout-heading > .training-workout-tools > summary").click();
  await page.locator("header.training-workout-heading").screenshot({ path: testInfo.outputPath("tools.png") });
});

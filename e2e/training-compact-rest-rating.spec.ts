import { expect, test, type Page } from "@playwright/test";
import { acceptWorkoutDraft, importBackup, openSetComposer, skipActiveRest } from "./helpers/training";

// Save shows no next-set suggestion; a rating (after 1200 ms) or an explicit "Skip rating" asks once, and the
// suggestion replaces the rating in the compact floating panel with the rest timer, bound to that saved set; "Skip rest" never skips the rating. The AI route is fulfilled locally (no provider).

async function stubNextSet(page: Page) {
  const calls: { ratings: (number | null)[] }[] = [];
  await page.route("**/api/training/next-set", async (route) => {
    const body = route.request().postDataJSON() as { request: { currentSets: { feedback?: { difficulty?: number } }[]; deterministic: Record<string, unknown> } };
    calls.push({ ratings: body.request.currentSets.map((set) => set.feedback?.difficulty ?? null) });
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true, configured: true, response: { ...body.request.deterministic, source: "ai" } }) });
  });
  return calls;
}

const savedSetIds = (page: Page) => page.evaluate(() => {
  const draft = JSON.parse(localStorage.getItem("ssk-training-active-workout") ?? "{}");
  const flow = JSON.parse(localStorage.getItem("ssk-training-workout-flow") ?? "{}");
  const entry = draft.exercises.find((item: { id: string }) => item.id === flow.activeEntryId);
  return (entry?.sets ?? []).filter((set: { completedAt?: string }) => set.completedAt).map((set: { id: string }) => set.id) as string[];
});

test("Save shows no suggestion; rating or Skip rating asks once and shows it in the float for that set", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const calls = await stubNextSet(page);
  await importBackup(page, "demo-strength-ready-user");
  await acceptWorkoutDraft(page);
  const card = page.locator(".training-exercise-card--active");
  const panel = page.locator(".training-next-set-panel");
  const float = page.getByTestId("rest-float");
  const rating = page.getByTestId("after-set-feedback");

  await openSetComposer(card, 1);
  await card.getByLabel("Set 1 load in kg", { exact: true }).fill("40");
  await card.getByLabel("Set 1 reps", { exact: true }).fill("6");
  await card.getByRole("button", { name: "Save set 1", exact: true }).click();
  const [set1] = await savedSetIds(page);

  // Save: no suggestion (not even the local one), no provider call; timer + rating share one compact panel.
  await page.waitForTimeout(1600);
  await expect(panel).toHaveCount(0);
  expect(calls).toHaveLength(0);
  // The rest timer floats at the top as its own island; the bottom pane holds the rating.
  await expect(page.getByTestId("sticky-rest-timer")).toBeVisible();
  await expect(rating).toHaveAttribute("data-set-id", set1);
  // Timer + rating + the next-step dock (which rides in the float since 2026-11-17), with the airier glass spacing.
  expect((await float.boundingBox())!.height).toBeLessThanOrEqual(300);

  // Rating: nothing during the debounce, then exactly one request with that rating.
  await rating.getByRole("button", { name: /difficulty 3:/ }).click();
  await page.waitForTimeout(600);
  expect(calls).toHaveLength(0);
  await expect.poll(() => calls.length).toBe(1);
  expect(calls[0].ratings.at(-1)).toBe(3);
  await expect(panel).toHaveAttribute("data-set-id", set1);
  // In the floating panel with the timer, in place of the rating, with Apply visible.
  await expect(float.locator(".training-next-set-panel")).toHaveCount(1);
  await expect(rating).toHaveCount(0);
  await expect(panel.getByRole("button", { name: "Apply", exact: true })).toBeVisible();

  // Next set: Save clears the old suggestion and shows none; Skip rest keeps the rating; Skip rating asks once.
  await openSetComposer(card, 2);
  await card.getByLabel("Set 2 load in kg", { exact: true }).fill("40");
  await card.getByLabel("Set 2 reps", { exact: true }).fill("6");
  await card.getByRole("button", { name: "Save set 2", exact: true }).click();
  const set2 = (await savedSetIds(page)).at(-1)!;
  await expect(panel).toHaveCount(0);
  await skipActiveRest(page);
  await expect(page.getByTestId("sticky-rest-timer")).toHaveCount(0);
  await expect(rating).toHaveAttribute("data-set-id", set2);
  await page.waitForTimeout(1600);
  expect(calls).toHaveLength(1);
  await rating.getByRole("button", { name: /^Skip rating/ }).click();
  await expect.poll(() => calls.length).toBe(2);
  expect(calls[1].ratings.at(-1)).toBeNull();
  await expect(panel).toHaveAttribute("data-set-id", set2);
  await expect(rating).toHaveCount(0);
  await page.waitForTimeout(1600);
  expect(calls).toHaveLength(2);
});

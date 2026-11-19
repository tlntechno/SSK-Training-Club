import { expect, test, type Page } from "@playwright/test";
import { importBackup, logExerciseSet, openDetails, readTrainingFixture } from "./helpers/training";

// Design feedback 2026-11-19: the starting point test explained first and split by time, warm-up sets only when asked
// for, a full rest before test sets, the warm-up guide fitting the screen, rating a new exercise, finishing a workout
// early, and a clear sauna/cold log. No real AI calls: AI routes are stubbed.
async function stubAi(page: Page) {
  await page.route(/\/api\/training\/(coach|coach-chat|next-set|library-exercise)(?:\?|$)/, (route) => route.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ ok: false }) }));
}

async function setUpNewUser(page: Page) {
  const backup = await readTrainingFixture("fresh-user");
  backup.profile = { ...(backup.profile as Record<string, unknown>), heightCm: 198, weightKg: 112, trainingLocation: "fullGym", setupCompletedAt: new Date().toISOString() };
  await importBackup(page, backup);
}

async function openMore(page: Page) {
  const tools = page.locator("details.training-workout-tools").filter({ has: page.locator("> summary", { hasText: "More" }) }).filter({ visible: true }).first();
  if (!(await tools.evaluate((element) => (element as HTMLDetailsElement).open))) await tools.locator("> summary").click();
  return tools;
}

test.beforeEach(async ({ page }) => {
  await stubAi(page);
  await page.setViewportSize({ width: 390, height: 844 });
});

test("the starting point test: explained first, split by time, real test sets, and rating a new exercise", async ({ page }) => {
  await setUpNewUser(page);
  await page.getByTestId("coach-learning").getByTestId("start-assessment").click();

  const dialog = page.getByTestId("assessment-dialog");
  await expect(dialog.getByRole("heading", { name: "How the starting point test works" })).toBeVisible();
  await expect(dialog).toContainText("Tap Warmup for one or two lighter sets");
  await expect(dialog).toContainText("Rest 2-3 minutes before each test set");
  await dialog.getByRole("radio", { name: /^30/ }).click();
  await expect(dialog.getByTestId("assessment-today").locator("li")).toHaveCount(3);
  await expect(dialog.getByTestId("assessment-later")).toContainText("Next time");
  await dialog.getByTestId("assessment-start").click();
  await expect(dialog).toBeHidden();

  // A partial test with three lifts; strength rest, not 60 seconds.
  await expect(page.locator(".training-app")).toContainText("Starting point test (part)");
  await page.getByRole("button", { name: "Start workout" }).click();

  // The warm-up guide fits the screen (long "Next: ..." labels wrap).
  const guide = page.locator("section.training-warmup-guide");
  await expect(guide).toBeVisible();
  expect(await guide.evaluate((element) => element.scrollWidth <= element.clientWidth + 1)).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
  await guide.getByRole("button", { name: /Skip warmup/ }).click();

  const legPress = page.getByTestId("exercise-card-leg-press");
  await expect(legPress).toBeVisible();
  await expect(legPress.locator(".training-exercise-card__top")).not.toContainText("rest 60 sec");
  await expect(legPress.locator(".training-exercise-card__top")).toContainText("1 set ·");
  // A first-timer gets an estimated starting weight, clearly labelled as one.
  await expect(legPress.locator(".training-exercise-recommendation")).toContainText(/~\d+ kg/);
  await expect(legPress.getByTestId("load-estimate-note")).toHaveText("This is an estimate. Feel it out carefully and adjust if it's too light or too heavy.");

  // Set 1 is a working set unless the user taps Warmup; after a working set the next set is never a warm-up.
  // Rest alerts are off for a new user: no alert calls go to the server, and the timer's bell turns them on.
  const restAlertCalls: string[] = [];
  page.on("request", (request) => { if (request.url().includes("/api/training/rest-alert") && request.method() === "POST") restAlertCalls.push(request.postData() ?? ""); });
  await logExerciseSet(page, "Leg press", { weightKg: 100, reps: 8, rir: 2 });
  const island = page.getByTestId("sticky-rest-timer");
  if (await island.isVisible().catch(() => false)) {
    await island.locator(".training-rest-island__head").click();
    await expect(island.getByTestId("rest-alert-bell")).toHaveAttribute("aria-pressed", "false");
    await expect(island.getByTestId("rest-alert-bell")).toHaveAccessibleName("Turn rest alerts on");
    await island.getByRole("button", { name: "Skip rest" }).click();
  }
  expect(restAlertCalls).toEqual([]);
  await expect(legPress.getByTestId("compact-set-1")).not.toContainText("Warmup");
  // The test has one test set; an extra set the user adds is a working set too, not a warm-up.
  await page.getByTestId("add-extra-set-leg-press").click();
  await expect(legPress.locator(".training-set-composer__header").first()).toContainText("Working");
  await expect(legPress.locator(".training-set-composer__header").first()).not.toContainText("Warmup");
  await openDetails(legPress.locator(".training-set-options").last());
  await legPress.getByRole("button", { name: "Delete set 2" }).click();

  // Moving on from an exercise never logged before asks how it felt, once.
  await page.getByTestId("next-exercise-prompt").click();
  const rating = page.getByTestId("exercise-first-rating");
  await expect(rating.getByRole("heading", { name: "How did you like Leg press?" })).toBeVisible();
  await rating.getByRole("button", { name: /I like it/ }).click();
  await expect(rating).toBeHidden();
  await expect(page.getByTestId("exercise-card-romanian-deadlift")).toBeVisible();
  const stored = await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => { const request = indexedDB.open("ssk-training-companion"); request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error); });
    const profiles = await new Promise<Array<{ exercisePreferences?: Record<string, string> }>>((resolve) => { const request = db.transaction("profile").objectStore("profile").getAll(); request.onsuccess = () => resolve(request.result); });
    db.close();
    return profiles[0]?.exercisePreferences?.["leg-press"];
  });
  expect(stored).toBe("like");

  // Finish early: logged sets are saved, the rest is left out.
  const more = await openMore(page);
  await more.getByTestId("finish-early-start").click();
  await expect(more.getByTestId("finish-early")).toContainText("Your 1 logged set is saved");
  await more.getByTestId("finish-early-confirm").click();
  await expect(page.locator(".training-post-session")).toBeVisible();
  const choice = page.getByRole("radiogroup", { name: "Sauna or cold after this?" });
  await expect(choice.getByRole("radio", { name: "No" })).toHaveAttribute("aria-checked", "true");
  await choice.getByRole("radio", { name: "Yes, planned" }).click();
  await expect(choice.getByRole("radio", { name: "Yes, planned" })).toHaveAttribute("aria-checked", "true");
});

test("ending a workout with nothing logged goes back to Today without saving", async ({ page }) => {
  await setUpNewUser(page);
  await page.locator('nav[aria-label="Training app sections"]').getByRole("button", { name: "Workout", exact: true }).click();
  await page.getByRole("button", { name: "Start workout" }).click();
  await page.locator("section.training-warmup-guide").getByRole("button", { name: /Skip warmup/ }).click();
  const more = await openMore(page);
  await more.getByTestId("finish-early-start").click();
  await expect(more.getByTestId("finish-early")).toContainText("Nothing is logged yet");
  await more.getByTestId("finish-early-confirm").click();
  await expect(page.getByTestId("adaptive-coach")).toBeVisible();
  await expect(page.getByTestId("completed-today")).toHaveCount(0);
});

test("sauna and cold: pick what you did and for how long", async ({ page }) => {
  await setUpNewUser(page);
  const quickLog = page.locator(".training-quick-log");
  await quickLog.locator("> summary").click();
  const form = quickLog.getByTestId("sauna-cold-form");
  await form.getByRole("radio", { name: "20 min" }).click();
  await form.getByRole("switch", { name: /Cold shower or plunge/ }).click();
  await form.getByRole("radio", { name: "1 min" }).click();
  await expect(form.getByRole("button", { name: "Log 20 min sauna + 1 min cold" })).toBeVisible();
  await form.getByRole("switch", { name: /Sauna/ }).click();
  await expect(form.getByRole("button", { name: "Log 1 min cold" })).toBeVisible();
  await form.getByRole("switch", { name: /Sauna/ }).click();
  await form.getByRole("button", { name: "Log 20 min sauna + 1 min cold" }).click();
  await expect(page.getByTestId("completed-today")).toContainText(/Sauna and cold/);
});

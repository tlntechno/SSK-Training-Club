import { expect, test, type Page } from "@playwright/test";
import { importBackup, logExerciseSet, openDetails, readTrainingFixture, readAiFixture, openReadiness, acceptWorkoutDraft, openExercise } from "./helpers/training";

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

/** After a reload the app may already be on the Workout tab (the tab bar hides during a workout). */
async function openWorkoutTabIfShown(page: Page) {
  await expect(page.getByTestId("stale-workout").or(page.getByTestId("adaptive-coach")).or(page.getByTestId("workout-screen")).first()).toBeVisible();
  const tab = page.locator('nav[aria-label="Training app sections"]').getByRole("button", { name: "Workout", exact: true });
  if (await tab.isVisible().catch(() => false)) await tab.click();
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
  await expect(legPress.getByTestId("load-estimate-note")).toHaveText("This is an estimate. Feel it out carefully with a warm-up set and adjust if it's too light or too heavy.");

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
  await page.getByTestId("workout-picker").getByTestId("picker-start-recommended").click();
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

// Pontus 2026-11-19: the Workout tab with nothing in progress lets you choose, instead of opening a draft nobody picked.
test("the Workout tab with nothing in progress shows the workout picker", async ({ page }) => {
  await setUpNewUser(page);
  const nav = page.locator('nav[aria-label="Training app sections"]');
  await nav.getByRole("button", { name: "Workout", exact: true }).click();
  const picker = page.getByTestId("workout-picker");
  await expect(picker.getByRole("heading", { name: "What are we doing today?" })).toBeVisible();
  await expect(picker.getByTestId("picker-plan-with-coach")).toContainText("Check in and get a plan");
  await expect(picker.getByTestId("picker-build")).toBeVisible();
  await expect(page.getByTestId("workout-screen")).toHaveCount(0);

  // "Check in and get a plan" opens the check-in on Today.
  await picker.getByTestId("picker-plan-with-coach").click();
  await expect(page.getByTestId("adaptive-coach")).toBeVisible();
  await expect(page.locator(".training-checkin-dialog, [data-testid='workout-check-in']").first()).toBeVisible();
  await page.keyboard.press("Escape");

  // A picked workout opens straight away and stays picked when you come back to the tab.
  await nav.getByRole("button", { name: "Workout", exact: true }).click();
  await picker.getByTestId("picker-start-recommended").click();
  await expect(page.getByTestId("workout-screen")).toBeVisible();
  await nav.getByRole("button", { name: "Today", exact: true }).click();
  await nav.getByRole("button", { name: "Workout", exact: true }).click();
  await expect(page.getByTestId("workout-screen")).toBeVisible();
  await expect(picker).toHaveCount(0);
});

test("a workout left open for hours asks to start fresh, keep going, or save what was logged", async ({ page }) => {
  await setUpNewUser(page);
  await page.locator('nav[aria-label="Training app sections"]').getByRole("button", { name: "Workout", exact: true }).click();
  await page.getByTestId("picker-start-recommended").click();
  await page.getByRole("button", { name: "Start workout" }).click();
  await page.locator("section.training-warmup-guide").getByRole("button", { name: /Skip warmup/ }).click();
  const firstCard = page.locator(".training-exercise-card").first();
  await expect(firstCard).toBeVisible();

  // Pretend the workout was started five hours ago and nothing happened since.
  await page.evaluate(() => {
    const old = new Date(Date.now() - 5 * 3600000).toISOString();
    const flow = JSON.parse(localStorage.getItem("ssk-training-workout-flow") ?? "{}");
    localStorage.setItem("ssk-training-workout-flow", JSON.stringify({ ...flow, startedAt: old, lastUpdatedAt: old }));
  });
  await page.reload();
  await openWorkoutTabIfShown(page);
  const stale = page.getByTestId("stale-workout");
  await expect(stale.getByRole("heading", { name: "You still have a workout open" })).toBeVisible();
  await expect(stale).toContainText("with nothing logged");
  await expect(stale.getByTestId("stale-save-logged")).toHaveCount(0);

  await stale.getByTestId("stale-keep-going").click();
  await expect(page.getByTestId("workout-screen")).toBeVisible();

  await page.reload();
  await openWorkoutTabIfShown(page);
  await page.getByTestId("stale-start-fresh").click();
  await expect(page.getByTestId("workout-picker")).toBeVisible();
});

// Gym feedback 2026-11-20: a rated warm-up closed nothing, so the rating box covered Save set for the whole rest.
test("rating a warm-up set closes the rating box", async ({ page }) => {
  await setUpNewUser(page);
  await page.getByTestId("coach-learning").getByTestId("start-assessment").click();
  const dialog = page.getByTestId("assessment-dialog");
  await dialog.getByRole("radio", { name: /^30/ }).click();
  await dialog.getByTestId("assessment-start").click();
  await page.getByRole("button", { name: "Start workout" }).click();
  await page.locator("section.training-warmup-guide").getByRole("button", { name: /Skip warmup/ }).click();
  await logExerciseSet(page, "Leg press", { weightKg: 50, reps: 10, type: "warmup" });
  const rating = page.getByTestId("after-set-feedback");
  await expect(rating).toBeVisible();
  await rating.getByRole("button", { name: /difficulty 1:/ }).click();
  await expect(rating).toBeHidden();
});

// Gym feedback 2026-11-20: clearing the minutes and typing 45 showed "045".
test("the check-in's minutes field takes a fresh number without a leading zero", async ({ page }) => {
  await setUpNewUser(page);
  await page.getByTestId("start-workout-journey").click();
  const checkIn = page.locator(".training-checkin-dialog");
  await checkIn.getByRole("button", { name: /Continue/ }).click();
  const minutes = checkIn.getByLabel("Preferred workout duration in minutes");
  await minutes.fill("");
  await minutes.pressSequentially("45");
  await expect(minutes).toHaveValue("45");
});

// 2026-11-20: the AI can be slow, so the check-in lets you pick a fast plan or the best one.
test("the check-in offers a fast or a best-quality AI plan and uses the matching model", async ({ page }) => {
  const modes: string[] = [];
  const response = await readAiFixture("ai-success-response");
  await page.unroute(/\/api\/training\/(coach|coach-chat|next-set|library-exercise)(?:\?|$)/);
  await page.route("**/api/training/coach", async (route) => {
    modes.push((route.request().postDataJSON() as { mode: string }).mode);
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(response) });
  });
  const backup = await readTrainingFixture("demo-strength-ready-user");
  backup.coachProviderConfig = { ...(backup.coachProviderConfig as Record<string, unknown>), mode: "aiAssistSol", enabled: true, dailyRequestLimit: 10, timeoutMs: 120_000 };
  await importBackup(page, backup);

  const generate = async (speed: "fast" | "quality") => {
    await openReadiness(page);
    const checkIn = page.locator(".training-checkin-dialog");
    await checkIn.getByRole("button", { name: /^Continue/ }).click();
    const choice = checkIn.getByTestId("ai-speed");
    await expect(choice).toContainText("GPT-6.1 Sol · can take a minute or two");
    await choice.getByTestId(`ai-speed-${speed}`).click();
    await expect(choice.getByTestId(`ai-speed-${speed}`)).toHaveAttribute("aria-checked", "true");
    await checkIn.getByRole("button", { name: /^Continue/ }).click();
    await checkIn.getByRole("button", { name: /Generate my workout/ }).click();
    await expect.poll(() => modes.length).toBeGreaterThan(speed === "fast" ? 0 : 1);
  };
  await generate("fast");
  expect(modes[0]).toBe("aiAssistCheap");
  await page.getByTestId("ai-review-close").click().catch(() => undefined);
  await generate("quality");
  expect(modes[1]).toBe("aiAssistSol");
});

// 2026-11-20: people who have trained for a long time can skip the starting point test; they hear what it costs first.
test("the starting point test can be skipped, after saying it takes longer", async ({ page }) => {
  await setUpNewUser(page);
  const card = page.getByTestId("coach-learning");
  await expect(card).toContainText("Coach is learning you");
  await card.getByTestId("skip-assessment").click();
  const confirm = card.getByTestId("skip-assessment-confirm");
  await expect(confirm).toContainText("It takes longer");
  await expect(confirm).toContainText(/about \d+ workouts instead of \d+/);
  await confirm.getByTestId("skip-assessment-yes").click();
  await expect(card).toContainText("Coach is learning from your training");
  await expect(card.getByTestId("start-assessment")).toContainText("Want the coach to learn faster? Do the starting point test");
  await expect(card).not.toContainText("Starting point test0%");
});

// 2026-11-24: grips that change the lift can be switched, and each keeps its own load history.
// 2026-11-25: the grip is a quiet chip that opens a sheet; bench's stored "Standard" reads as Mid grip.
test("an exercise with grips shows them, switches grip, and logs sets with the grip", async ({ page }) => {
  await importBackup(page, "demo-strength-ready-user");
  await acceptWorkoutDraft(page);
  const card = await openExercise(page, "Bench press");
  const chip = card.getByTestId("grip-chip");
  await expect(chip).toHaveText(/Mid grip/);
  await expect(page.getByTestId("grip-sheet")).not.toBeVisible();
  await chip.click();
  const sheet = page.getByTestId("grip-sheet");
  await expect(sheet.getByTestId("grip-coach-pick")).toContainText("Coach's pick: Mid grip");
  await expect(sheet.getByTestId("grip-category")).toHaveCount(0);
  const width = sheet.getByRole("radiogroup", { name: "Width for Bench press" });
  await expect(width.getByRole("radio", { name: /Mid/ })).toBeChecked();
  await width.getByRole("radio", { name: /Close/ }).click();
  await expect(width.getByRole("radio", { name: /Close/ })).toBeChecked();
  await expect(sheet.getByTestId("grip-coach-pick")).toContainText("Coach picked Mid grip");
  await sheet.getByTestId("grip-done").click();
  await expect(chip).toHaveText(/Close grip/);
  await logExerciseSet(page, "Bench press", { weightKg: 60, reps: 8, rir: 2 });
  await chip.click();
  await page.getByTestId("grip-sheet").getByRole("radiogroup", { name: "Width for Bench press" }).getByRole("radio", { name: /Wide/ }).click();
  await page.getByTestId("grip-done").click();
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem("ssk-training-active-workout") ?? "{}"));
  const bench = stored.exercises.find((entry: { exerciseId: string }) => entry.exerciseId === "bench-press");
  expect(bench.grip).toBe("none/wide/overhand");
  const sets = bench.sets as { completedAt?: string; grip?: string }[];
  expect(sets.find((set) => set.completedAt)!.grip, "A finished set keeps the grip it was done with").toBe("none/close/overhand");
  expect(sets.filter((set) => !set.completedAt).every((set) => set.grip === "none/wide/overhand")).toBe(true);
});


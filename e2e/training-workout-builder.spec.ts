import { expect, test, type Page } from "@playwright/test";
import { importBackup } from "./helpers/training";

// User request 2026-11-17: build your own workout (sets & reps or AMRAP), with a kettlebell focus. The 20-min
// beginner kettlebell AMRAP is the first built-in template.
const noAi = (page: Page) => page.route(/\/api\/training\/(coach|coach-chat|next-set|library-exercise)(?:\?|$)/, (route) => route.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ ok: false }) }));
const storedWorkouts = (page: Page) => page.evaluate(async () => {
  const request = indexedDB.open("ssk-training-companion");
  const db: IDBDatabase = await new Promise((resolve, reject) => { request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error); });
  const store = db.transaction("workouts", "readonly").objectStore("workouts");
  const rows: unknown[] = await new Promise((resolve, reject) => { const all = store.getAll(); all.onsuccess = () => resolve(all.result); all.onerror = () => reject(all.error); });
  db.close();
  return rows as { title?: string; completed: boolean; builtBy?: string; format?: { kind: string; result?: { rounds: number; extraReps: number; difficulty?: number } }; exercises: { exerciseId: string; sets: { reps: number; weightKg?: number }[] }[] }[];
});

test.beforeEach(async ({ page }) => {
  await noAi(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await importBackup(page, "demo-strength-ready-user");
  await page.locator('nav[aria-label="Training app sections"]').getByRole("button", { name: "Today", exact: true }).click();
});

test("kettlebell AMRAP: template, Done through the circuit, pause, finish, save with the result", async ({ page }) => {
  await page.getByTestId("build-workout").click();
  const builder = page.getByTestId("workout-builder");
  // Guided start: what are you up for, then a starting point.
  await builder.getByTestId("builder-goal-amrap").click();
  await builder.getByTestId("builder-template-kb-amrap-20-beginner").click();
  await expect(builder.locator(".training-builder-row")).toHaveCount(7);
  await expect(builder).toContainText("Beginner bell: 8–12 kg");
  await expect(builder.getByTestId("builder-start")).toHaveText(/Start 20-min AMRAP/);
  await builder.getByTestId("builder-start").click();

  const screen = page.getByTestId("amrap-screen");
  await expect(screen).toHaveAttribute("data-state", "ready");
  await expect(screen.locator(".training-amrap__circuit li")).toHaveCount(7);
  await expect(screen).toContainText("5/side");
  await page.getByTestId("amrap-start").click();
  await expect(screen).toHaveAttribute("data-state", "running", { timeout: 6000 });
  await expect(page.locator(".training-navigation__main")).toBeHidden();

  for (let station = 0; station < 9; station += 1) await page.getByTestId("amrap-done").click();
  await expect(page.getByTestId("amrap-round")).toHaveText("Round 2");
  await expect(screen.locator(".training-amrap__now")).toContainText("Kettlebell crush press");
  await page.getByTestId("amrap-undo").click();
  await expect(screen.locator(".training-amrap__now")).toContainText("Kettlebell clean");
  await page.getByTestId("amrap-done").click();

  await page.getByTestId("amrap-pause").click();
  await expect(screen).toHaveAttribute("data-state", "paused");
  await expect(page.getByTestId("amrap-done")).toBeDisabled();
  await page.getByTestId("amrap-pause").click();
  await expect(screen).toHaveAttribute("data-state", "running");

  // The clock survives a reload.
  await page.reload();
  await expect(page.getByTestId("amrap-round")).toHaveText("Round 2");
  await expect(page.getByTestId("amrap-screen").locator(".training-amrap__now")).toContainText("Kettlebell crush press");

  await page.getByTestId("amrap-finish-early").click();
  const finish = page.getByTestId("amrap-finish");
  await expect(finish).toBeVisible();
  await expect(page.getByTestId("amrap-rounds")).toHaveText("1");
  await expect(finish.getByLabel("Extra reps in the last round")).toHaveValue("20");
  await finish.getByRole("button", { name: "More full rounds" }).click();
  await finish.getByRole("button", { name: /Tough/ }).click();
  await page.getByTestId("amrap-save").click();

  await expect(page.getByTestId("workout-completion-receipt")).toContainText("2 rounds + 20 reps in 20 min");
  const saved = (await storedWorkouts(page)).find((workout) => workout.format?.kind === "amrap");
  expect(saved?.completed).toBe(true);
  expect(saved?.builtBy).toBe("user");
  expect(saved?.format?.result).toMatchObject({ rounds: 2, extraReps: 20, difficulty: 4 });
  expect(saved?.exercises.map((entry) => entry.sets.length)).toEqual([3, 3, 2, 2, 2, 2, 2]);
  expect(saved?.exercises[0].sets.every((set) => set.reps === 10 && set.weightKg === 20)).toBe(true);
});

test("sets & reps: search, adjust, start in the guided workout, and save for later", async ({ page }) => {
  await page.getByTestId("build-workout").click();
  const builder = page.getByTestId("workout-builder");
  await builder.getByTestId("builder-goal-lift").click();
  await expect(builder.getByTestId("builder-template-lift-upper-push-pull")).toBeVisible();
  await builder.getByTestId("builder-from-scratch").click();
  await builder.getByTestId("builder-search").fill("crush");
  await builder.getByRole("button", { name: "Add Kettlebell crush press" }).click();
  await builder.getByTestId("builder-search").fill("bent-over");
  await builder.getByRole("button", { name: "Add Kettlebell bent-over row" }).click();
  await builder.getByRole("button", { name: /^Done/ }).click();
  const row = builder.getByTestId("builder-row-kettlebell-bent-over-row");
  await row.getByRole("button", { name: "More sets for Kettlebell bent-over row" }).click();
  await row.getByRole("button", { name: "24", exact: true }).click();
  await builder.getByLabel("Workout name").fill("Bell pull & push");
  await builder.getByTestId("builder-save").click();
  await expect(builder).toContainText('Saved "Bell pull & push" for later.');
  await builder.getByTestId("builder-start").click();

  const workout = page.getByTestId("workout-screen");
  await expect(workout).toBeVisible();
  const briefing = page.getByTestId("session-briefing");
  await expect(briefing.getByRole("heading", { name: "Bell pull & push" })).toBeVisible();
  await expect(briefing.locator(".training-briefing__plan")).toContainText("Kettlebell bent-over row");

  // Saved workouts come back as templates in the builder.
  await page.locator('nav[aria-label="Training app sections"]').getByRole("button", { name: "Today", exact: true }).click();
  await page.getByTestId("build-workout").click();
  await expect(page.getByTestId("workout-builder").getByRole("button", { name: /^Bell pull & push/ })).toBeVisible();
  // ...and on Today, by the plan.
});

// 2026-11-24: you pick the exercises, the coach sets sets, reps, weight and rest — per exercise or all at once.
test("coach toggles: the master switch hands every exercise to the coach, one can be taken back", async ({ page }) => {
  await page.getByTestId("build-workout").click();
  const builder = page.getByTestId("workout-builder");
  await builder.getByTestId("builder-goal-lift").click();
  await builder.getByTestId("builder-template-lift-upper-push-pull").click();
  const master = builder.getByTestId("builder-coach-all").getByRole("switch");
  await expect(master).not.toBeChecked();
  await master.check();
  const bench = builder.getByTestId("builder-row-bench-press");
  await expect(bench).toContainText("Sets, reps, weight and rest are set when you start.");
  await expect(bench.getByRole("button", { name: "More sets for Bench press" })).toHaveCount(0);
  const rows = builder.locator(".training-builder-row");
  const firstOther = rows.nth(1);
  const otherId = (await firstOther.getAttribute("data-testid"))!.replace("builder-row-", "");
  await builder.getByTestId(`builder-coach-${otherId}`).getByRole("switch").uncheck();
  await expect(master).not.toBeChecked();
  await expect(firstOther).not.toContainText("Sets, reps, weight and rest are set when you start.");
  await builder.getByTestId("builder-start").click();

  await expect(page.getByTestId("workout-screen")).toBeVisible();
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem("ssk-training-active-workout") ?? "{}"));
  const entries = stored.exercises as { exerciseId: string; whyIncluded?: string; plannedSets: number; recommendedWeightKg?: number }[];
  const benchEntry = entries.find((entry) => entry.exerciseId === "bench-press")!;
  expect(benchEntry.whyIncluded).toContain("the coach set sets, reps, weight and rest");
  expect(benchEntry.plannedSets).toBeGreaterThan(0);
  expect(benchEntry.recommendedWeightKg ?? 0).toBeGreaterThan(0);
  expect(entries.find((entry) => entry.exerciseId === otherId)!.whyIncluded ?? "").not.toContain("the coach set");
});

// 2026-11-25: one cable row; the coach picks the grip, a quiet chip opens a sheet with the approved artwork. Swapping
// the attachment keeps width + hands (and the load); a new width or hands is its own progress.
test("grip sheet: attachment pictures, width and hands, attachment swap keeps the load", async ({ page }) => {
  const artRequests: string[] = [];
  page.on("request", (request) => { if (/\/grips\/|_next\/image/.test(request.url())) artRequests.push(new URL(request.url()).pathname); });
  await page.getByTestId("build-workout").click();
  const builder = page.getByTestId("workout-builder");
  await builder.getByTestId("builder-goal-lift").click();
  await builder.getByTestId("builder-from-scratch").click();
  await builder.getByTestId("builder-search").fill("cable row");
  await builder.getByRole("button", { name: "Add Cable row", exact: true }).click();
  await builder.getByRole("button", { name: /^Done/ }).click();
  await builder.getByTestId("builder-start").click();
  await page.getByTestId("workout-screen").getByRole("button", { name: "Start workout" }).click();
  await page.getByRole("button", { name: "I'm done with warmup" }).click();
  const card = page.locator(".training-exercise-card--active");
  const stored = () => page.evaluate(() => JSON.parse(localStorage.getItem("ssk-training-active-workout") ?? "{}").exercises[0] as { grip?: string; recommendedWeightKg?: number; weightReason?: string });

  const chip = card.getByTestId("grip-chip");
  await expect(chip).toHaveText(/V-handle/);
  await chip.click();
  const sheet = page.getByTestId("grip-sheet");
  const attachment = sheet.getByRole("radiogroup", { name: "Attachment for Cable row" });
  await expect(attachment.getByRole("radio")).toHaveCount(4);
  await expect(attachment.getByRole("radio", { name: /V-handle/ })).toBeChecked();
  await expect(sheet.getByTestId("grip-width"), "A V-handle has one width").toHaveCount(0);
  const images = attachment.locator("img");
  await expect(images).toHaveCount(4);
  for (const image of await images.all()) {
    await expect(image).toHaveAttribute("src", /^\/training\/grips\/approved-20261125\/(v-handle|mag|bar|angled-bar)@2x\.webp$/);
    await expect(image).toHaveAttribute("alt", "");
    await expect.poll(() => image.evaluate((element) => (element as HTMLImageElement).naturalWidth), "The 2× file loads (160 px wide)").toBe(160);
    const box = (await image.boundingBox())!;
    expect([Math.round(box.width), Math.round(box.height)]).toEqual([80, 64]);
  }

  await attachment.getByRole("radio", { name: /^Bar/ }).click();
  await expect.poll(async () => (await stored()).grip).toBe("bar/close/overhand");
  const width = sheet.getByRole("radiogroup", { name: "Width for Cable row" });
  const hands = sheet.getByRole("radiogroup", { name: "Hands for Cable row" });
  await hands.getByRole("radio", { name: /Underhand/ }).click();
  await expect.poll(async () => (await stored()).grip).toBe("bar/close/underhand");
  await expect(width.getByRole("radio"), "Underhand keeps its widths").toHaveCount(3);

  await attachment.getByRole("radio", { name: /MAG/ }).click();
  await width.getByRole("radio", { name: /Wide/ }).click();
  await expect.poll(async () => (await stored()).grip).toBe("mag/wide/neutral");
  // MAG taken: a wide angled bar is the same width + hands, so the load carries over.
  await attachment.getByRole("radio", { name: /Angled bar/ }).click();
  await expect.poll(async () => (await stored()).grip).toBe("angled-bar/wide/neutral");
  await expect.poll(async () => (await stored()).weightReason).toBe("Same width and hands: the load carries over.");
  await expect(sheet.getByTestId("grip-coach-pick")).toContainText("Coach picked V-handle");
  await sheet.getByTestId("grip-reset").click();
  await expect.poll(async () => (await stored()).grip).toBe("Neutral");

  // Keyboard: arrows move between attachments.
  await attachment.getByRole("radio", { name: /V-handle/ }).focus();
  await page.keyboard.press("ArrowRight");
  await expect(attachment.getByRole("radio", { name: /MAG/ })).toBeChecked();
  await sheet.getByTestId("grip-done").click();
  await expect(sheet).not.toBeVisible();
  await expect(chip).toHaveText(/MAG/);

  expect(artRequests.every((path) => path.startsWith("/training/grips/approved-20261125/")), "Artwork is served as the prepared files, not re-encoded").toBe(true);
});

// 2026-11-25: rear delt fly is one exercise (dumbbells, cable or machine); dumbbells log per hand and the next-set
// suggestion reads per hand too ("5 kg/hand (10 kg total) x 12").
test("per-hand exercise: the next-set suggestion is given per hand", async ({ page }) => {
  await page.getByTestId("build-workout").click();
  const builder = page.getByTestId("workout-builder");
  await builder.getByTestId("builder-goal-lift").click();
  await builder.getByTestId("builder-from-scratch").click();
  await builder.getByTestId("builder-search").fill("rear delt");
  await builder.getByRole("button", { name: "Add Rear delt fly", exact: true }).click();
  await builder.getByRole("button", { name: /^Done/ }).click();
  await builder.getByTestId("builder-start").click();
  await page.getByTestId("workout-screen").getByRole("button", { name: "Start workout" }).click();
  await page.getByRole("button", { name: "I'm done with warmup" }).click();
  const card = page.locator(".training-exercise-card--active");
  await expect(card.getByTestId("grip-chip")).toHaveText(/Dumbbells/);
  await card.getByRole("button", { name: /Per hand/ }).first().click().catch(() => undefined);
  const load = card.getByLabel(/Set 1 (load|weight).*(kg|hand)/i).first();
  await load.fill("5");
  await card.getByLabel("Set 1 reps", { exact: true }).fill("12");
  await card.getByLabel("Set 1 reps in reserve").fill("2");
  await card.getByRole("button", { name: "Save set 1", exact: true }).click();
  await page.getByTestId("after-set-feedback").getByRole("button", { name: /difficulty 3:/ }).click();
  const suggestion = page.locator(".training-float-suggestion");
  await expect(suggestion).toBeVisible({ timeout: 10_000 });
  await expect(suggestion.locator(".training-float-suggestion__row strong")).toContainText("kg/hand");
});

// 2026-12-02: a workout started right after another one asks whether it is part 2 of that session; part 2 skips the
// warmup and keeps today as one session.
test("starting right after an AMRAP offers part 2 of the same session", async ({ page }) => {
  await page.getByTestId("build-workout").click();
  let builder = page.getByTestId("workout-builder");
  await builder.getByTestId("builder-goal-amrap").click();
  await builder.getByTestId("builder-template-kb-upper-complex").click();
  await builder.getByTestId("builder-start").click();
  await page.getByTestId("amrap-start").click();
  await expect(page.getByTestId("amrap-screen")).toHaveAttribute("data-state", "running", { timeout: 6000 });
  for (let station = 0; station < 5; station += 1) await page.getByTestId("amrap-done").click();
  await page.getByTestId("amrap-finish-early").click();
  await page.getByTestId("amrap-finish").getByRole("button", { name: /Tough/ }).click();
  await page.getByTestId("amrap-save").click();
  await expect(page.getByTestId("workout-completion-receipt")).toBeVisible();

  await page.locator('nav[aria-label="Training app sections"]').getByRole("button", { name: "Today", exact: true }).click();
  await page.getByTestId("build-workout").click();
  builder = page.getByTestId("workout-builder");
  await builder.getByTestId("builder-goal-lift").click();
  await builder.getByTestId("builder-from-scratch").click();
  await builder.getByTestId("builder-search").fill("bench");
  await builder.getByRole("button", { name: "Add Bench press", exact: true }).click();
  await builder.getByRole("button", { name: /^Done/ }).click();
  await builder.getByTestId("builder-start").click();

  const ask = page.getByTestId("continue-session");
  await expect(ask).toContainText("Add this to Upper-body kettlebell complex?");
  await ask.getByTestId("continue-session-add").click();
  await expect(page.getByTestId("workout-screen")).toBeVisible();
  await page.getByTestId("workout-screen").getByRole("button", { name: "Start workout" }).click();
  await expect(page.getByTestId("guided-warmup"), "Already warm: no warmup for part 2").toHaveCount(0);
  await expect(page.locator(".training-exercise-card--active")).toBeVisible();
  const draft = await page.evaluate(() => JSON.parse(localStorage.getItem("ssk-training-active-workout") ?? "{}"));
  expect(draft.title).toBe("Upper-body kettlebell complex · part 2");
  const amrap = (await storedWorkouts(page)).find((workout) => workout.format?.kind === "amrap") as { id?: string } | undefined;
  expect(draft.continuesWorkoutId).toBe(amrap?.id);
});

// 2026-12-02: a finished round is a clear break with a suggested rest; the big button skips it. How-to previews stay one
// tap away with the clock on screen, and "I've done these before" quiets them.
test("AMRAP: round done, suggested rest, skip with the big button, and how-to previews", async ({ page }) => {
  await page.clock.install();
  await page.getByTestId("build-workout").click();
  const builder = page.getByTestId("workout-builder");
  await builder.getByTestId("builder-goal-amrap").click();
  await builder.getByTestId("builder-template-kb-upper-complex").click();
  await builder.getByTestId("builder-start").click();

  const screen = page.getByTestId("amrap-screen");
  await expect(page.getByTestId("amrap-new-moves")).toBeVisible();
  await screen.getByRole("button", { name: "Show how to do Kettlebell halo" }).click();
  await expect(screen.locator(".training-amrap__circuit .training-preview-panel, .training-amrap__circuit .training-amrap__preview").first()).toBeVisible();
  await page.getByTestId("amrap-known").click();
  await expect(page.getByTestId("amrap-new-moves")).toHaveCount(0);

  await page.getByTestId("amrap-start").click();
  await page.clock.fastForward(4000);
  await expect(screen).toHaveAttribute("data-state", "running");
  // How to, mid-workout, with the clock still showing.
  await screen.locator(".training-amrap__now").getByRole("button", { name: /how to do/ }).click();
  await expect(page.getByTestId("amrap-preview")).toBeVisible();
  await expect(page.getByTestId("amrap-clock")).toBeVisible();

  for (let station = 0; station < 5; station += 1) {
    await page.clock.fastForward(20000);
    await page.getByTestId("amrap-done").click();
  }
  const rest = page.getByTestId("amrap-rest");
  await expect(rest).toBeVisible();
  await expect(rest).toContainText(/Round 1 done in 1:4\d/);
  await expect(page.getByTestId("amrap-round")).toHaveText("Round 1 done");
  await expect(page.getByTestId("amrap-rest-left")).toHaveText(/0:[12]\d/);
  await expect(page.getByTestId("amrap-done")).toContainText("Skip rest · round 2");
  await page.getByTestId("amrap-done").click();
  await expect(page.getByTestId("amrap-rest")).toHaveCount(0);
  await expect(page.getByTestId("amrap-round")).toHaveText("Round 2");
  await expect(screen.locator(".training-amrap__now")).toContainText("Now · 1 of 5");
});

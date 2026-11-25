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

// 2026-11-25: the approved equipment artwork, with width and hands as separate choices over the stored grips.
test("grip picker: equipment pictures, separate width and hands, stored grips unchanged", async ({ page }) => {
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
  const equipment = card.getByRole("radiogroup", { name: "Equipment for Cable row" });
  const grip = async () => page.evaluate(() => JSON.parse(localStorage.getItem("ssk-training-active-workout") ?? "{}").exercises[0].grip as string | undefined);

  await expect(equipment.getByRole("radio")).toHaveCount(4);
  await expect(equipment.getByRole("radio", { name: "Neutral" })).toBeChecked();
  await expect(card.getByTestId("grip-width")).toHaveCount(0);
  const images = equipment.locator("img");
  await expect(images).toHaveCount(3);
  for (const image of await images.all()) {
    await expect(image).toHaveAttribute("src", /^\/training\/grips\/approved-20261125\/(v-handle|bar|mag)@2x\.webp$/);
    await expect(image).toHaveAttribute("alt", "");
    await expect.poll(() => image.evaluate((element) => (element as HTMLImageElement).naturalWidth), "The 2× file loads (160 px wide)").toBe(160);
    const box = (await image.boundingBox())!;
    expect([Math.round(box.width), Math.round(box.height)]).toEqual([80, 64]);
  }

  await equipment.getByRole("radio", { name: "Bar", exact: true }).click();
  await expect.poll(grip).toBe("Wide overhand");
  const width = card.getByRole("radiogroup", { name: "Width for Cable row" });
  const hands = card.getByRole("radiogroup", { name: "Hands for Cable row" });
  await expect(width.getByRole("radio", { name: "Wide" })).toBeChecked();
  await expect(hands.getByRole("radio", { name: "Overhand" })).toBeChecked();
  await hands.getByRole("radio", { name: "Underhand" }).click();
  await expect.poll(grip).toBe("Underhand");
  await expect(card.getByTestId("grip-width"), "Underhand carries no width, so none is offered or assumed").toHaveCount(0);

  await equipment.getByRole("radio", { name: "MAG" }).click();
  await expect(card.getByTestId("grip-hand")).toHaveCount(0);
  await width.getByRole("radio", { name: "Mid" }).click();
  await expect.poll(grip, "MAG mid is the stored grip from before the picker").toBe("Angled mid");

  // Keyboard: arrows move between equipment in the group.
  await equipment.getByRole("radio", { name: "MAG" }).focus();
  await page.keyboard.press("ArrowLeft");
  await expect(equipment.getByRole("radio", { name: "Bar", exact: true })).toBeChecked();

  expect(artRequests.every((path) => path.startsWith("/training/grips/approved-20261125/")), "Artwork is served as the prepared files, not re-encoded").toBe(true);
  expect(new Set(artRequests).size).toBe(artRequests.length);
});

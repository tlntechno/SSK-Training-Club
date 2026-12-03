import { expect, test } from "@playwright/test";
import { acceptWorkoutDraft, importBackup, openDetails, openReadiness, openSetComposer, openTodayPlan, readTrainingFixture, skipActiveRest } from "./helpers/training";

// 2026-12-03: the check-in's last step asks what the user feels like doing; several cards at once, details on tap.
test.beforeEach(async ({ page }) => {
  await page.route(/\/api\/training\/(coach|coach-chat|next-set|library-exercise)(?:\?|$)/, (route) => route.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ ok: false }) }));
});

test("session cards: let coach decide by default, pick lift and AMRAP together, details expand", async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await importBackup(page, "demo-strength-ready-user");
  await openReadiness(page);
  await page.getByRole("tab", { name: "Today's session", exact: true }).click();
  const picker = page.getByTestId("session-type-picker");
  await expect(page.getByRole("heading", { name: "What do you feel like doing?" })).toBeVisible();
  await expect(picker.getByTestId("session-pick-coach")).toHaveAttribute("aria-pressed", "true");

  // Tapping a card picks it and opens its details; a second card joins it.
  await picker.getByTestId("session-open-lift").click();
  await expect(picker.getByTestId("session-pick-lift")).toHaveAttribute("aria-pressed", "true");
  await expect(picker.getByTestId("session-pick-coach")).toHaveAttribute("aria-pressed", "false");
  await picker.getByRole("radiogroup", { name: "Body part" }).getByRole("radio", { name: "Upper" }).click();
  await expect(picker.getByTestId("session-card-lift")).toContainText("Upper strength");
  await picker.getByTestId("session-open-amrap").click();
  await expect(picker.getByTestId("session-pick-amrap")).toHaveAttribute("aria-pressed", "true");
  await expect(picker.getByTestId("session-pick-lift")).toHaveAttribute("aria-pressed", "true");
  await expect(picker.getByRole("radiogroup", { name: "Minutes" })).toBeVisible();
  await picker.getByRole("radiogroup", { name: "Minutes" }).getByRole("radio", { name: "10 min" }).click();
  await page.screenshot({ path: testInfo.outputPath("session-cards.png") });

  // The check circle drops a card without opening anything; "Let coach decide" clears the picks.
  await picker.getByTestId("session-pick-amrap").click();
  await expect(picker.getByTestId("session-pick-amrap")).toHaveAttribute("aria-pressed", "false");
  await picker.getByTestId("session-pick-coach").click();
  await expect(picker.getByTestId("session-pick-lift")).toHaveAttribute("aria-pressed", "false");
  await expect(picker.getByTestId("session-pick-coach")).toHaveAttribute("aria-pressed", "true");

  // The choice is saved on the check-in.
  await picker.getByTestId("session-pick-cardio").click();
  await page.getByTestId("save-readiness").click();
  const saved = await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => { const request = indexedDB.open("ssk-training-companion"); request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error); });
    const rows = await new Promise<Array<{ date: string; sessionKinds?: string[] }>>((resolve) => { const request = db.transaction("readiness").objectStore("readiness").getAll(); request.onsuccess = () => resolve(request.result); });
    db.close();
    return rows.sort((a, b) => b.date.localeCompare(a.date))[0];
  });
  expect(saved.sessionKinds).toEqual(["cardio"]);
});

test("lift + AMRAP: the plan shows the finisher, and finishing the lifts starts last time's AMRAP as part 2", async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const backup = await readTrainingFixture("demo-strength-ready-user") as unknown as { workouts: unknown[] };
  const date = new Date(Date.now() - 6 * 86_400_000).toISOString();
  const stations = ["kettlebell-pullover-triceps-extension", "kettlebell-curl-press-out", "kettlebell-crush-curl-to-press", "kettlebell-upright-row", "kettlebell-halo"];
  backup.workouts = [{
    id: "amrap-last", date, completedAt: date, completed: true, title: "Upper-body kettlebell complex", sessionType: "full body", blockId: "strength",
    format: { kind: "amrap", durationMin: 15, result: { rounds: 6, extraReps: 0, difficulty: 2 } },
    exercises: stations.map((exerciseId, index) => ({ id: `amrap-e${index}`, exerciseId, plannedSets: 1, targetRepRange: [6, 6], recommendedWeightKg: 12, sets: [{ id: `amrap-s${index}`, type: "working", reps: 36, weightKg: 12, completedAt: date }] }))
  }, ...backup.workouts];
  await importBackup(page, backup as never);

  await openReadiness(page);
  await page.getByRole("tab", { name: "Today's session", exact: true }).click();
  const picker = page.getByTestId("session-type-picker");
  await picker.getByTestId("session-open-lift").click();
  await picker.getByRole("radiogroup", { name: "Body part" }).getByRole("radio", { name: "Lower" }).click();
  await picker.getByTestId("session-open-amrap").click();
  await expect(picker.getByTestId("session-card-amrap")).toContainText("Last time: Upper-body kettlebell complex · 15 min · 6 rounds, rated Comfy");
  await page.getByRole("button", { name: /Generate my workout/ }).click();

  // AI is unavailable in tests, so the coach's own plan is shown: lifts, then the AMRAP.
  await openTodayPlan(page);
  const finisher = page.getByTestId("finisher-preview").first();
  await expect(finisher).toContainText("Then · Upper-body kettlebell complex · 15 min");
  await expect(finisher).toContainText("16 kg");
  await expect(finisher).toContainText("16 kg instead of 12 kg");
  await page.screenshot({ path: testInfo.outputPath("plan-with-finisher.png"), fullPage: true });

  await acceptWorkoutDraft(page);
  const card = page.locator(".training-exercise-card--active");
  await openSetComposer(card, 1);
  await card.getByLabel("Set 1 reps", { exact: true }).fill("5");
  await card.getByRole("button", { name: "Save set 1", exact: true }).click();
  await skipActiveRest(page);
  const finishLifts = page.getByRole("button", { name: "Finish lifts · AMRAP next" });
  const finishSession = page.getByRole("button", { name: "Finish session" });
  for (let step = 0; step < 20 && !(await finishLifts.isVisible().catch(() => false)) && !(await finishSession.isVisible().catch(() => false)); step += 1) {
    await skipActiveRest(page);
    const next = page.getByTestId("next-exercise-prompt");
    if (await next.isVisible().catch(() => false)) { await next.click(); continue; }
    const tools = page.locator(".training-exercise-card").first().locator(".training-workout-tools");
    await openDetails(tools);
    await tools.getByRole("button", { name: /^(Skip|Finish) exercise$/ }).click();
  }
  if (await finishLifts.isVisible().catch(() => false)) await finishLifts.click();
  await finishSession.click();

  const amrap = page.getByTestId("amrap-screen");
  await expect(amrap).toBeVisible();
  await expect(amrap.locator(".training-amrap__circuit li")).toHaveCount(stations.length);
  await expect(amrap.locator(".training-amrap__circuit")).toContainText("16 kg");
  await expect(amrap.getByTestId("amrap-why")).toContainText("16 kg instead of 12 kg");
  await expect(amrap.getByTestId("amrap-discard")).toHaveText(/Skip the AMRAP finisher/);
  await page.screenshot({ path: testInfo.outputPath("amrap-part-2.png") });
  const part2 = await page.evaluate(() => JSON.parse(localStorage.getItem("ssk-training-active-workout") ?? "null"));
  expect(part2?.continuesWorkoutId, "The AMRAP is part 2 of the lifting session").toBeTruthy();
});

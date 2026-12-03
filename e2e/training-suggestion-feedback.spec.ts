import { expect, test } from "@playwright/test";
import { acceptWorkoutDraft, importBackup, openSetComposer, readTrainingFixture } from "./helpers/training";

// Phone feedback 2026-11-17: decimals with a comma, an easy high-reserve set moves up, and suggestions can be skipped
// and rated (thumbs up/down, then too light/too heavy), which calibrates later suggestions (stored on the set, synced).
test("comma decimals, easy sets progress, Skip and thumbs feedback on suggestions", async ({ page }) => {
  await page.route(/\/api\/training\/(coach|coach-chat|next-set|library-exercise)(?:\?|$)/, (route) => route.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ ok: false }) }));
  await page.setViewportSize({ width: 390, height: 844 });
  await importBackup(page, "demo-strength-ready-user");
  await acceptWorkoutDraft(page);
  const card = page.locator(".training-exercise-card--active");
  await openSetComposer(card, 1);
  await card.getByLabel("Set 1 load in kg", { exact: true }).fill("37,5");
  await card.getByLabel("Set 1 reps", { exact: true }).fill("6");
  await card.getByLabel("Set 1 reps in reserve").fill("5");
  await card.getByRole("button", { name: "Save set 1", exact: true }).click();
  await expect(card.getByTestId("compact-set-1")).toContainText("37.5 kg");
  // Plain wording hides RPE: it follows reps left so the two never contradict.
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("ssk-training-active-workout") ?? "{}").exercises.flatMap((entry: { sets: { completedAt?: string; rir?: number; rpe?: number }[] }) => entry.sets).find((set: { completedAt?: string }) => set.completedAt));
  expect(saved.rpe).toBe(10 - saved.rir);

  await page.getByTestId("after-set-feedback").getByRole("button", { name: /difficulty 1:/ }).click();
  const suggestion = page.locator(".training-float-suggestion");
  await expect(suggestion).toBeVisible({ timeout: 10_000 });
  const weight = Number((await suggestion.locator(".training-float-suggestion__row strong").innerText()).match(/([\d.]+) kg/)?.[1]);
  expect(weight).toBeGreaterThan(37.5);

  await page.getByTestId("next-set-skip").click();
  await expect(suggestion).toHaveCount(0);
  const survey = page.getByTestId("suggestion-survey");
  // Skipping means the suggestion missed, so the coach asks straight away what was off.
  await expect(survey).toContainText("What was off?");
  // The question gets its own full row above the answers, never one word per line (2026-11-25).
  const question = (await survey.locator(":scope > span").boundingBox())!;
  const panel = (await survey.boundingBox())!;
  expect(question.width, "The question uses the full width").toBeGreaterThan(panel.width * 0.6);
  for (const button of await survey.locator(":scope > div > button").all()) expect((await button.boundingBox())!.height, "Answers stay on one line").toBeLessThanOrEqual(48);
  await survey.getByRole("button", { name: "Too light", exact: true }).click();
  await expect(survey).toContainText("Thanks");
  // The vote is stored on the rated set (synced with the workout), where the coach's learning reads it.
  const vote = await page.evaluate(() => JSON.parse(localStorage.getItem("ssk-training-active-workout") ?? "{}").exercises.flatMap((entry: { sets: { suggestionVote?: unknown }[] }) => entry.sets).find((set: { suggestionVote?: unknown }) => set.suggestionVote)?.suggestionVote);
  expect(vote).toMatchObject({ action: "skipped", verdict: "tooLight", source: "thumbs" });
  await expect(survey).toHaveCount(0, { timeout: 4000 });
});

// 2026-12-03: votes that used to stay on one device move onto the set they were about, so they sync.
test("device-only suggestion votes move onto their sets and the device copy is cleared", async ({ page }) => {
  await page.route(/\/api\/training\/(coach|coach-chat|next-set|library-exercise)(?:\?|$)/, (route) => route.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ ok: false }) }));
  // Sets logged in the app carry completedAt; give the fixture's last workout some.
  const backup = await readTrainingFixture("demo-strength-ready-user") as { workouts: Array<{ completed?: boolean; date: string; exercises: Array<{ sets: Array<{ completedAt?: string }> }> }> };
  const last = backup.workouts.find((workout) => workout.completed) ?? backup.workouts[0];
  for (const entry of last.exercises) for (const set of entry.sets) set.completedAt = last.date;
  await importBackup(page, backup as never);
  const readSets = () => page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => { const request = indexedDB.open("ssk-training-companion"); request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error); });
    const workouts = await new Promise<Array<{ exercises: Array<{ exerciseId: string; sets: Array<{ id: string; completedAt?: string; type: string; suggestionVote?: { verdict: string } }> }> }>>((resolve) => { const request = db.transaction("workouts").objectStore("workouts").getAll(); request.onsuccess = () => resolve(request.result); });
    db.close();
    return workouts.flatMap((workout) => workout.exercises.flatMap((entry) => entry.sets.filter((set) => set.completedAt && set.type !== "warmup").map((set) => ({ exerciseId: entry.exerciseId, ...set }))));
  });
  const target = (await readSets()).sort((a, b) => (b.completedAt ?? "").localeCompare(a.completedAt ?? ""))[0];
  expect(target).toBeTruthy();
  const at = new Date(Date.parse(target.completedAt!) + 60_000).toISOString();
  await page.evaluate(({ exerciseId, at }) => localStorage.setItem("ssk-training-suggestion-feedback", JSON.stringify([{ at, exerciseId, action: "applied", verdict: "tooLight", source: "thumbs" }])), { exerciseId: target.exerciseId, at });
  await page.reload();
  await expect.poll(async () => (await readSets()).find((set) => set.id === target.id)?.suggestionVote?.verdict).toBe("tooLight");
  await expect.poll(() => page.evaluate(() => localStorage.getItem("ssk-training-suggestion-feedback"))).toBeNull();
});

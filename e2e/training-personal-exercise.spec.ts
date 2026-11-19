import { readFile } from "node:fs/promises";
import { expect, test, type Page, type Locator } from "@playwright/test";
import { acceptWorkoutDraft, importBackup, leaveWorkoutIfActive, openProfileDataTools, readTrainingFixture, openSyncPanel } from "./helpers/training";

async function setup(page: Page) {
  await page.route(/\/api\/training\/(coach|coach-chat|next-set|library-exercise|exercise-preview)(?:\?|$)/, (route) => route.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ ok: false }) }));
  await importBackup(page, "demo-strength-ready-user");
  await acceptWorkoutDraft(page);
  await page.evaluate(() => {
    const draft = JSON.parse(localStorage.getItem("ssk-training-active-workout")!);
    const base = draft.exercises[0];
    draft.exercises = [
      { ...base, id: "personal-cable", exerciseId: "cable-lateral-raise", plannedSets: 3, targetRepRange: [10, 15], recommendedWeightKg: 7.5, supersetGroupId: undefined, sets: [{ id: "cable-set-1", type: "working", reps: 12, weightKg: 7.5, rir: 2, pain: false }] },
      { ...base, id: "personal-bench", exerciseId: "bench-press", plannedSets: 2, supersetGroupId: undefined, sets: [{ id: "bench-set-1", type: "working", reps: 6, weightKg: 40, rir: 2, pain: false }] }
    ];
    localStorage.setItem("ssk-training-active-workout", JSON.stringify(draft));
    localStorage.setItem("ssk-training-workout-flow", JSON.stringify({ workoutSessionId: draft.id, phase: "exercise", activeEntryId: "personal-cable", expandedSetId: "cable-set-1" }));
  });
  await page.reload();
  await expect(page.getByTestId("exercise-card-cable-lateral-raise")).toBeVisible();
}

async function stored(page: Page, store: string) {
  return page.evaluate(async (name) => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => { const request = indexedDB.open("ssk-training-companion"); request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error); });
    try { return await new Promise<Record<string, unknown>[]>((resolve, reject) => { const request = db.transaction(name).objectStore(name).getAll(); request.onsuccess = () => resolve(name === "personalExerciseDefinitions" ? request.result.filter((row: { id: string }) => row.id !== "__personal_exercise_sync__") : request.result); request.onerror = () => reject(request.error); }); }
    finally { db.close(); }
  }, store);
}

const activeDraft = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem("ssk-training-active-workout")!));

async function exposed(page: Page, selector: string) {
  return page.locator(selector).evaluate((element) => { const box = element.getBoundingClientRect(); return element.contains(document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2)); });
}

async function textContrast(element: Locator, background?: Locator) {
  const foreground = await element.evaluate((node) => getComputedStyle(node).color);
  // The surface as drawn: translucent backgrounds are blended over their ancestors (a 5% white tint on a dark card is
  // still dark, not white).
  const surface = await (background ?? element).evaluate((node) => {
    const layers: number[][] = [];
    for (let current: Element | null = node; current; current = current.parentElement) {
      const parts = getComputedStyle(current).backgroundColor.match(/[\d.]+/g)?.map(Number) ?? [0, 0, 0, 0];
      const alpha = parts.length > 3 ? parts[3] : 1;
      if (alpha > 0) layers.push([parts[0], parts[1], parts[2], alpha]);
      if (alpha >= 1) break;
    }
    let color = [255, 255, 255];
    for (const [r, g, b, alpha] of layers.reverse()) color = [r * alpha + color[0] * (1 - alpha), g * alpha + color[1] * (1 - alpha), b * alpha + color[2] * (1 - alpha)];
    return `rgb(${color.join(", ")})`;
  });
  const luminance = (color: string) => color.match(/[\d.]+/g)!.slice(0, 3).map(Number).map((channel) => channel / 255).map((channel) => channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4).reduce((total, channel, index) => total + channel * [0.2126, 0.7152, 0.0722][index], 0);
  const a = luminance(foreground); const b = luminance(surface);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

test("saved feedback stays collapsed; lower panel keeps the saved set through navigation, skip, minimize, reload and deletion", async ({ page }, info) => {
  await page.setViewportSize({ width: info.project.name === "mobile-chrome" ? 320 : 1280, height: 844 });
  await setup(page);
  await page.getByRole("button", { name: "Save set 1", exact: true }).click();
  const panel = page.getByTestId("after-set-feedback");
  await expect(panel).toHaveAttribute("data-set-id", "cable-set-1");
  // Saved-set feedback is edited inside the set (Edit), never under the compact saved row (user UX 2026-11-16).
  const inline = page.locator(".training-saved-set-feedback");
  await expect(inline).toHaveCount(0);
  await expect(page.getByTestId("compact-set-1").locator(".training-set-feedback__rating")).toHaveCount(0);
  await panel.getByRole("button", { name: /difficulty 4:/ }).click();
  await expect(page.getByTestId("compact-set-1")).toContainText("4/5 Tough");
  const selectedRating = panel.getByRole("button", { name: /difficulty 4:/ });
  expect(await textContrast(selectedRating.locator("small"), selectedRating)).toBeGreaterThanOrEqual(4.5);
  expect(await textContrast(selectedRating.locator("strong"), selectedRating)).toBeGreaterThanOrEqual(4.5);
  await page.screenshot({ path: `artifacts/training-ux-20261109/after-set-${info.project.name}.png` });
  // The rating lives in the compact rest float (user UX 2026-11-16); there is no collapsible summary any more.
  await expect(page.getByTestId("rest-float").getByTestId("after-set-feedback")).toBeVisible();
  await page.getByTestId("sticky-rest-timer").getByRole("button", { name: "Show rest controls" }).click();
  await page.getByTestId("sticky-rest-timer").getByRole("button", { name: "Pause", exact: true }).click();
  await page.getByTestId("sticky-rest-timer").getByRole("button", { name: "Resume", exact: true }).click();
  await page.getByTestId("sticky-rest-timer").getByRole("button", { name: "Skip rest", exact: true }).click();
  // Skip rest never skips feedback. The rating already asked (1200 ms debounce); the local fallback suggestion
  // replaces the rating in the float and stays bound to the rated set.
  const suggestion = page.getByTestId("rest-float").locator(".training-next-set-panel");
  await expect(suggestion).toHaveAttribute("data-set-id", "cable-set-1");
  await expect(panel).toHaveCount(0);
  // R4 (user requirement 2026-11-16): the lower panel belongs to the exercise on screen. On Bench press the cable
  // set's feedback is not shown; back on Cable lateral raise it is, still bound to the same saved set.
  await page.locator(".training-flow-timeline").getByRole("button", { name: /Bench press/ }).click();
  await expect(page.getByTestId("exercise-card-bench-press")).toBeVisible();
  await expect(panel).toHaveCount(0);
  await expect(suggestion).toHaveCount(0);
  await page.locator(".training-flow-timeline").getByRole("button", { name: /Cable lateral raise/ }).click();
  await expect(suggestion).toHaveAttribute("data-set-id", "cable-set-1");
  expect((await activeDraft(page)).exercises[0].sets[0].feedback.difficulty).toBe(4);
  expect((await activeDraft(page)).exercises[1].sets[0].feedback).toBeUndefined();
  await page.locator(".training-flow-timeline").getByRole("button", { name: /Bench press/ }).click();
  // Bench set 1 is an unsaved draft: switching back reopens it (user design feedback 2026-11-17).
  const save = page.getByRole("button", { name: "Save set 1", exact: true });
  await save.scrollIntoViewIfNeeded();
  expect(await exposed(page, '[aria-label="Save set 1"]')).toBe(true);
  await save.click();
  await expect(panel).toHaveAttribute("data-set-id", "bench-set-1");
  await panel.getByRole("button", { name: /difficulty 3:/ }).click();
  await page.reload();
  await expect(panel).toHaveAttribute("data-set-id", "bench-set-1");
  await expect(panel.getByRole("button", { name: /difficulty 3:/ })).toHaveAttribute("aria-pressed", "true");
  await page.locator(".training-flow-timeline").getByRole("button", { name: /Cable lateral raise/ }).click();
  await expect(inline).toHaveCount(0);
  await page.getByRole("button", { name: "Edit set 1 for Cable lateral raise", exact: true }).click();
  await page.locator(".training-saved-set-feedback > summary").click();
  await expect(panel).toHaveCount(0);
  const editor = page.locator(".training-saved-set-feedback");
  await editor.getByRole("button", { name: /difficulty 5:/ }).click();
  await editor.locator(".training-set-feedback__details > summary").click();
  await editor.getByRole("button", { name: /rep quality: Grindy/ }).click();
  await editor.getByLabel(/preferred focus/).selectOption("recovery");
  await page.reload();
  // The set stays open in its editor across reload, so the persisted rating is checked there (and in storage).
  expect((await activeDraft(page)).exercises[0].sets[0].feedback).toMatchObject({ difficulty: 5, repQuality: "grindy", preferredFocus: "recovery" });
  await expect(page.locator(".training-saved-set-feedback .training-set-feedback__rating")).not.toBeVisible();
  await page.locator(".training-saved-set-feedback > summary").click();
  await expect(editor.getByRole("button", { name: /difficulty 5:/ })).toHaveAttribute("aria-pressed", "true");
  await editor.getByRole("button", { name: /clear feedback/ }).click();
  expect((await activeDraft(page)).exercises[0].sets[0].feedback).toBeUndefined();
  await editor.locator(":scope > summary").click();
  // The set is still open in its editor (opened with Edit above and kept across reload), so Set options is reachable directly.
  await expect(page.getByRole("button", { name: "Save set 1", exact: true })).toBeVisible();
  await page.locator(".training-set-options > summary").click();
  const deletedId = (await activeDraft(page)).exercises[0].sets[0].id;
  await page.getByRole("button", { name: "Delete set 1", exact: true }).click();
  // The saved set is gone and nothing logged remains. R3 then prepares an empty, unsaved Set 1 draft for the
  // exercise on screen (no completedAt), which must not be mistaken for the deleted set.
  await expect.poll(async () => (await activeDraft(page)).exercises[0].sets.some((set: { id: string }) => set.id === deletedId)).toBe(false);
  const remaining = (await activeDraft(page)).exercises[0].sets as { id: string; completedAt?: string; feedback?: unknown }[];
  expect(remaining.filter((set) => set.completedAt)).toHaveLength(0);
  expect(remaining.every((set) => set.feedback === undefined)).toBe(true);
  expect(remaining.length).toBeLessThanOrEqual(1);
  expect((await activeDraft(page)).exercises[1].sets[0].feedback.difficulty).toBe(3);
  await info.attach("set-targets.json", { body: JSON.stringify(await activeDraft(page)), contentType: "application/json" });
});

test("Options sits below all title badges; personal definition saves, cancels, restores and round-trips in backups", async ({ page }, info) => {
  await setup(page);
  const card = page.getByTestId("exercise-card-cable-lateral-raise");
  const options = card.locator(".training-exercise-help > summary");
  for (const width of info.project.name === "mobile-chrome" ? [320, 390] : [1280]) {
    await page.setViewportSize({ width, height: 844 });
    for (const colorScheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme });
      const bounds = await options.boundingBox();
      const badges = await card.locator(".training-focus-row").boundingBox();
      expect(bounds!.y).toBeGreaterThanOrEqual(badges!.y + badges!.height);
      expect(bounds!.height).toBeGreaterThanOrEqual(44);
      expect(await textContrast(options.locator("span"), options)).toBeGreaterThanOrEqual(4.5);
      await options.focus(); await page.keyboard.press("Enter");
      await expect(card.locator(".training-exercise-help")).toHaveJSProperty("open", true);
      await expect(card.getByRole("button", { name: "Edit exercise", exact: true })).toBeVisible();
      await page.keyboard.press("Enter");
      await expect(card.locator(".training-exercise-help")).toHaveJSProperty("open", false);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
      await page.screenshot({ path: `artifacts/training-ux-20261109/options-${info.project.name}-${width}-${colorScheme}.png` });
    }
  }
  const history = await stored(page, "workouts");
  const profile = await stored(page, "profile");
  const draftBefore = await activeDraft(page);
  await options.click();
  await card.getByRole("button", { name: "Edit exercise", exact: true }).click();
  await card.getByRole("textbox", { name: "Exercise name", exact: true }).fill("Cancelled rename");
  await card.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(card.getByRole("heading", { level: 3 })).toHaveText("Cable lateral raise");
  await card.getByRole("button", { name: "Edit exercise", exact: true }).click();
  const name = "Single-arm cable lateral raise with a long personal exercise name";
  await card.getByRole("textbox", { name: "Exercise name", exact: true }).fill(name);
  await card.getByRole("textbox", { name: "Technique cues · one per line", exact: true }).fill("One arm at a time\nKeep the movement controlled");
  await card.getByRole("textbox", { name: "How I log this exercise", exact: true }).fill("12 reps per arm; kg are the cable stack shown, not doubled.");
  await card.getByRole("button", { name: "Save exercise", exact: true }).click();
  await expect(card.getByRole("heading", { level: 3 })).toHaveText(name);
  await expect(card.locator(".training-personal-logging")).toContainText("12 reps per arm");
  expect(await stored(page, "workouts")).toEqual(history);
  expect(await stored(page, "profile")).toEqual(profile);
  expect((await activeDraft(page)).exercises).toEqual(draftBefore.exercises);
  await page.reload();
  await expect(card.getByRole("heading", { level: 3 })).toHaveText(name);
  await options.click();
  await expect(card.locator(".training-personal-instructions")).toContainText("One arm at a time");
  await page.setViewportSize({ width: 320, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
  await page.screenshot({ path: `artifacts/training-ux-20261109/personal-${info.project.name}-320.png`, fullPage: true });
  await card.getByRole("button", { name: "Edit exercise", exact: true }).click();
  page.once("dialog", (dialog) => dialog.accept());
  await card.getByRole("button", { name: "Restore default", exact: true }).click();
  await expect(card.getByRole("heading", { level: 3 })).toHaveText("Cable lateral raise");
  expect(await stored(page, "personalExerciseDefinitions")).toEqual([]);
  expect(await stored(page, "workouts")).toEqual(history);
  await card.getByRole("button", { name: "Edit exercise", exact: true }).click();
  await card.getByRole("textbox", { name: "Exercise name", exact: true }).fill(name);
  await card.getByRole("button", { name: "Save exercise", exact: true }).click();
  await leaveWorkoutIfActive(page);
  await page.getByRole("navigation", { name: "Training app sections" }).getByRole("button", { name: "Profile", exact: true }).click();
  await openProfileDataTools(page);
  const downloaded = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export JSON", exact: true }).click();
  const download = await downloaded;
  const file = await download.path();
  expect(file).toBeTruthy();
  const backup = JSON.parse(await readFile(file!, "utf8"));
  expect(backup.personalExerciseDefinitions[0].name).toBe(name);
  const invalid = { ...backup, personalExerciseDefinitions: [{ ...backup.personalExerciseDefinitions[0], riskLevel: "low" }] };
  await page.locator('input[type="file"]').setInputFiles({ name: "invalid-personal.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(invalid)) });
  await expect(page.getByText(/Personal exercise definitions are invalid/)).toBeVisible();
  expect((await stored(page, "personalExerciseDefinitions"))[0].name).toBe(name);
  expect(await stored(page, "workouts")).toEqual(history);
  const legacy = { ...backup }; delete legacy.personalExerciseDefinitions;
  await page.locator('input[type="file"]').setInputFiles({ name: "legacy.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(legacy)) });
  await expect.poll(() => stored(page, "personalExerciseDefinitions")).toEqual([]);
  await page.locator('input[type="file"]').setInputFiles(file!);
  await expect.poll(async () => (await stored(page, "personalExerciseDefinitions"))[0]?.name).toBe(name);
  let posted: Record<string, unknown> | undefined;
  let remote: Record<string, unknown> | null = null;
  await page.route("**/api/training/auth/status", (route) => route.fulfill({ json: { configured: true, authenticated: true } }));
  await page.route("**/api/training/sync", async (route) => {
    if (route.request().method() === "POST") {
      posted = route.request().postDataJSON().backup;
      remote = { updatedAt: new Date().toISOString(), backup: { ...posted, personalExerciseDefinitionsRevision: "synthetic-revision" } };
    }
    await route.fulfill({ json: { ok: true, record: remote } });
  });
  await page.evaluate(() => localStorage.removeItem("ssk-training-offline-mode"));
  await page.reload();
  await expect.poll(() => posted).toBeTruthy();
  expect((posted!.personalExerciseDefinitions as { name: string }[])[0].name).toBe(name);
  remote = { updatedAt: new Date().toISOString(), backup: { ...posted, personalExerciseDefinitionsRevision: "other-device-revision", personalExerciseDefinitions: [{ ...backup.personalExerciseDefinitions[0], name: "Exercise name from my other device" }] } };
  await leaveWorkoutIfActive(page);
  await page.getByRole("navigation", { name: "Training app sections" }).getByRole("button", { name: "Profile", exact: true }).click();
  await openSyncPanel(page);
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Use server copy", exact: true }).click();
  await expect(page.locator(".training-sync-panel")).toContainText("Server history restored.");
  await expect.poll(async () => (await stored(page, "personalExerciseDefinitions"))[0]?.name).toBe("Exercise name from my other device");
  // Import intentionally clears the active draft, so inspect the persisted definition directly.
  expect((await stored(page, "personalExerciseDefinitions"))[0].id).toBe("cable-lateral-raise");
  await openProfileDataTools(page);
  await page.getByTestId("delete-training-data-phrase").fill("DELETE");
  await page.getByTestId("delete-training-data").click();
  await expect(page).toHaveURL(/fresh=/);
  await expect(page.getByTestId("adaptive-coach")).toBeVisible();
  expect(await stored(page, "personalExerciseDefinitions")).toEqual([]);
  expect(await stored(page, "workouts")).toEqual([]);
});


test("upgrades a version 4 database while preserving historical workouts", async ({ page }) => {
  const backup = await readTrainingFixture("demo-strength-ready-user");
  await page.goto("/");
  await page.evaluate(async (data) => {
    localStorage.setItem("ssk-training-offline-mode", "true");
    const names = ["profile", "workouts", "cardio", "recovery", "metrics", "readiness", "coachNotes", "coachProvider", "customExercises", "gamification"];
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open("ssk-training-companion", 4);
      request.onupgradeneeded = () => { for (const name of names) request.result.createObjectStore(name, { keyPath: "id" }); };
      request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error);
    });
    const transaction = db.transaction(names, "readwrite");
    transaction.objectStore("profile").put(data.profile);
    for (const row of data.workouts as Record<string, unknown>[]) transaction.objectStore("workouts").put(row);
    await new Promise<void>((resolve, reject) => { transaction.oncomplete = () => resolve(); transaction.onabort = () => reject(transaction.error); });
    db.close();
  }, backup);
  await page.goto("/training");
  await expect(page.getByTestId("adaptive-coach")).toBeVisible();
  expect(await stored(page, "workouts")).toEqual((backup.workouts as { id: string }[]).toSorted((a, b) => a.id.localeCompare(b.id)));
  expect(await stored(page, "personalExerciseDefinitions")).toEqual([]);
  const version = await page.evaluate(async () => { const request = indexedDB.open("ssk-training-companion"); return await new Promise<number>((resolve) => { request.onsuccess = () => { const db = request.result; resolve(db.version); db.close(); }; }); });
  expect(version).toBe(5);
});

test("multiple More feedback disclosures and rapid set transitions never duplicate or retarget the lower editor", async ({ page }) => {
  await page.clock.install();
  await setup(page);
  await page.getByRole("button", { name: "Save set 1", exact: true }).click();
  await page.getByRole("button", { name: "Set 2", exact: true }).click();
  await page.getByRole("button", { name: "Save set 2", exact: true }).click();
  const target = (await activeDraft(page)).exercises[0].sets[1].id;
  const panel = page.getByTestId("after-set-feedback");
  await expect(panel).toHaveAttribute("data-set-id", target);
  await page.clock.fastForward(300_000);
  await expect(page.getByTestId("sticky-rest-timer")).toHaveCount(0);
  await expect(panel).toHaveAttribute("data-set-id", target);
  // Saved-set feedback now lives inside the open set editor (Edit), one set at a time (user UX 2026-11-16).
  const disclosure = page.locator(".training-saved-set-feedback");
  await expect(disclosure).toHaveCount(0);
  await page.getByTestId("compact-set-1").getByRole("button", { name: /Edit/ }).click();
  await expect(disclosure).toHaveCount(1);
  await disclosure.locator(":scope > summary").click();
  await expect(panel).toHaveCount(0);
  // Switching the editor to set 2 unmounts set 1's open disclosure; the lower panel must not stay hidden or retarget.
  await page.getByTestId("compact-set-2").getByRole("button", { name: /Edit/ }).click();
  await expect(disclosure).toHaveCount(1);
  await expect(panel).toHaveAttribute("data-set-id", target);
  await disclosure.locator(":scope > summary").click();
  await expect(panel).toHaveCount(0);
  await disclosure.locator(":scope > summary").click();
  await expect(panel).toHaveAttribute("data-set-id", target);
  await page.getByRole("button", { name: "Save set 2", exact: true }).scrollIntoViewIfNeeded();
  await page.locator(".training-flow-timeline").getByRole("button", { name: /Bench press/ }).click();
  await page.locator(".training-flow-timeline").getByRole("button", { name: /Cable lateral raise/ }).click();
  await expect(panel).toHaveAttribute("data-set-id", target);
  await panel.getByRole("button", { name: /difficulty 1:/ }).click();
  const draft = await activeDraft(page);
  expect(draft.exercises[0].sets[1].feedback.difficulty).toBe(1);
  expect(draft.exercises[0].sets[0].feedback).toBeUndefined();
  await page.getByTestId("compact-set-2").getByRole("button", { name: /Edit/ }).click();
  await page.locator(".training-set-options > summary").click();
  await page.getByRole("button", { name: "Delete set 2", exact: true }).click();
  await expect(panel).toHaveCount(0);
});

import { expect, test } from "@playwright/test";
import {
  acceptWorkoutDraft,
  clearTrainingData,
  completeReadinessCheckIn,
  expectMuscleHeatmapRegion,
  finishWorkout,
  generateWorkoutDraft,
  importBackup,
  loadDemoData,
  logCardio,
  logExerciseSet,
  logSaunaCold,
  mockAiCoachFailure,
  mockAiCoachSuccess,
  openDashboardSignals,
  openDetails,
  openExercise,
  openPlanDetails,
  openReadiness,
  openTodayPlan,
  closeAiReview,
  openProfileDataTools,
  openSetComposer,
  prebuiltWorkoutPreview,
  readAiFixture,
  readTrainingFixture,
  leaveWorkoutIfActive,
  skipActiveRest,
  openSyncPanel
} from "./helpers/training";

async function gotoTab(page: import("@playwright/test").Page, name: string) {
  await leaveWorkoutIfActive(page);
  await bottomNav(page, name).click();
}

function bottomNav(page: import("@playwright/test").Page, name: string) {
  return page.locator('nav[aria-label="Training app sections"]').getByRole("button", { name: name === "Dashboard" ? "Today" : name, exact: true });
}

async function storedProfileName(page: import("@playwright/test").Page) {
  return page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const open = indexedDB.open("ssk-training-companion");
      open.onsuccess = () => resolve(open.result);
      open.onerror = () => reject(open.error);
    });
    try {
      return await new Promise<string>((resolve, reject) => {
        const request = db.transaction("profile").objectStore("profile").get("local-user");
        request.onsuccess = () => resolve(request.result?.name);
        request.onerror = () => reject(request.error);
      });
    } finally { db.close(); }
  });
}

test.describe("Adaptive AI Training Coach", () => {
  test.beforeEach(async ({ page }) => {
    // Specific test mocks are registered later and take precedence. No paid AI can escape the suite.
    await page.route(/\/api\/training\/(coach|coach-chat|next-set|library-exercise)(?:\?|$)/, (route) => route.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ ok: false, configured: false, message: "AI unavailable in this isolated test." }) }));
  });
  test("Start workout leads through check-in to an explicitly chosen AI session", async ({ page }, testInfo) => {
    await mockAiCoachSuccess(page);
    await importBackup(page, "demo-strength-ready-user");
    await gotoTab(page, "Dashboard");
    const start = page.getByTestId("start-workout-journey");
    await expect(start).toHaveText("Start workout");
    await expect(page.getByTestId("generate-ai-plan")).toHaveCount(0);
    await expect(page.locator(".training-navigation__main button")).toHaveCount(4);
    expect(await start.evaluate((element) => getComputedStyle(element).borderWidth)).toBe("0px");
    await page.screenshot({ path: testInfo.outputPath("redesign-today.png") });
    await start.click();
    await expect(page.getByRole("dialog", { name: "How are you feeling?" })).toBeVisible();
    await page.getByRole("button", { name: "Close check-in", exact: true }).click();
    await expect(start).toBeFocused();
    await start.click();
    await page.screenshot({ path: testInfo.outputPath("redesign-checkin.png") });
    await page.getByRole("button", { name: "Continue", exact: true }).click();
    await page.getByLabel("Preferred workout duration in minutes").fill("45");
    await page.getByLabel("Optional check-in note").fill("A calm session today.");
    await page.getByRole("button", { name: "Continue", exact: true }).click();
    await expect(page.getByRole("dialog", { name: "Anything feeling sore?" })).toBeVisible();
    const request = page.waitForRequest("**/api/training/coach");
    await page.getByRole("button", { name: "Generate my workout", exact: true }).click();
    const payload = (await request).postDataJSON();
    expect(payload.request.readiness.timeAvailableMin).toBe(45);
    expect(payload.request.readiness.note).toBe("A calm session today.");
    await expect(page.locator(".training-workout-choice--ai h3")).toHaveText("AI Upper Strength");
    await expect(page.getByTestId("workout-screen")).toHaveCount(0);
    await expect(page.getByTestId("edit-check-in")).toContainText("45 min");
    await page.screenshot({ path: testInfo.outputPath("redesign-ai-plan.png"), fullPage: true });
    await acceptWorkoutDraft(page);
    await expect(page.locator(".training-exercise-card").first()).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBeTruthy();
    await page.screenshot({ path: testInfo.outputPath("redesign-workout.png"), fullPage: true });
  });
  test("readiness becomes stale across midnight without a reload", async ({ page }) => {
    await importBackup(page, "fresh-user");
    const midnight = await page.evaluate(() => { const date = new Date(); date.setHours(23, 59, 40, 0); return date.getTime(); });
    await page.clock.install({ time: midnight });
    await page.reload();
    await completeReadinessCheckIn(page, { sleep: 4, soreness: 1, focus: 4, stress: 2, pain: false });
    await expect(page.locator(".training-recommendation-panel")).toHaveAttribute("data-plan-state", "ready");
    await page.clock.fastForward(40000);
    await expect(page.locator(".training-recommendation-panel")).toHaveAttribute("data-plan-state", "waiting");
    await expect(page.getByTestId("generate-ai-plan")).toHaveCount(0);
  });
  test("AI stays the first action when setup is needed", async ({ page }) => {
    await importBackup(page, "fresh-user");
    await completeReadinessCheckIn(page, { sleep: 5, soreness: 1, focus: 5, stress: 1, pain: false, time: 45 });
    await expect(page.locator('.training-workout-choice[data-choice-id="ai"]')).toBeVisible();
    await page.getByRole("button", { name: "Set up AI coach", exact: true }).click();
    await expect(page.getByTestId("ai-turn-on")).toBeVisible();
  });

  test("a scheduled cardio fallback contains cardio, not a mislabeled strength session", async ({ page }) => {
    await importBackup(page, "demo-strength-cut-user");
    const card = page.locator('.training-workout-choice[data-choice-id="prebuilt"]');
    await expect(card).toContainText(/Cardio/);
    await expect(card).not.toContainText(/deadlift|Bench press|Back squat/);
    await acceptWorkoutDraft(page);
    await expect(page.locator(".training-cardio-log-row")).toBeVisible();
    await expect(page.getByLabel("Cardio log 1 minutes")).toBeVisible();
    await expect(page.getByLabel("Set 1 load in kg")).toHaveCount(0);
  });

  test("AI adapts remaining work without changing saved sets", async ({ page }) => {
    await importBackup(page, "demo-strength-ready-user");
    await acceptWorkoutDraft(page);
    await logExerciseSet(page, "Bench press", { weightKg: 80, reps: 6, rir: 3 });
    const original = await page.evaluate(() => JSON.parse(localStorage.getItem("ssk-training-active-workout") ?? "{}"));
    const saved = original.exercises.flatMap((entry: { sets: { completedAt?: string }[] }) => entry.sets).find((set: { completedAt?: string }) => set.completedAt);
    const fixture = await readAiFixture("ai-success-response");
    const fixtureResponse = (fixture as { response: { workoutDraft: Record<string, unknown> } }).response;
    await page.route("**/api/training/coach", (route) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ...fixture, response: { ...fixtureResponse, workoutDraft: { ...fixtureResponse.workoutDraft, title: "A calmer finish", sessionType: "recovery", exercises: [{ id: "gentle-ai", exerciseId: "ankle-rocks", plannedSets: 1, targetRepRange: [5, 8], sets: [], intensityZone: "recovery", trainingFocus: "recovery", targetRir: 4, targetRpe: 5 }] } } }) }));
    await openDetails(page.locator("header.training-workout-heading > .training-workout-tools"));
    await page.getByTestId("workout-ai-check").click();
    await page.getByRole("button", { name: "Apply AI edits", exact: true }).click();
    await expect(page.locator(".training-workout-heading")).toContainText("A calmer finish");
    const after = await page.evaluate(() => JSON.parse(localStorage.getItem("ssk-training-active-workout") ?? "{}"));
    expect(after.id).toBe(original.id);
    expect(after.exercises.some((entry: { sets: unknown[] }) => entry.sets.some((set) => JSON.stringify(set) === JSON.stringify(saved)))).toBeTruthy();
    expect(after.exercises.some((entry: { exerciseId: string }) => entry.exerciseId === "ankle-rocks")).toBeTruthy();
  });

  test("invalid imports keep existing history and show a useful error", async ({ page }) => {
    await importBackup(page, "demo-strength-ready-user");
    const before = await page.evaluate(async () => {
      const db = await new Promise<IDBDatabase>((resolve) => { const request = indexedDB.open("ssk-training-companion"); request.onsuccess = () => resolve(request.result); });
      const rows = await new Promise<number>((resolve) => { const request = db.transaction("workouts").objectStore("workouts").count(); request.onsuccess = () => resolve(request.result); }); db.close(); return rows;
    });
    await gotoTab(page, "Profile");
    await openProfileDataTools(page);
    await page.locator('input[type="file"]').setInputFiles({ name: "broken-backup.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify({ version: 3, profile: {}, workouts: null })) });
    await expect(page.getByText(/not a valid training backup/).first()).toBeVisible();
    await gotoTab(page, "Progress");
    await expect(page.getByText(`${before} workouts logged`, { exact: false })).toBeVisible();
  });

  test("a failed backup write rolls back every store", async ({ page }) => {
    await importBackup(page, "demo-strength-ready-user");
    const replacement = await readTrainingFixture("demo-strength-ready-user");
    (replacement.profile as { name: string }).name = "Must never be saved";
    replacement.workouts = [];
    await page.evaluate(() => {
      const put = IDBObjectStore.prototype.put;
      IDBObjectStore.prototype.put = function (this: IDBObjectStore, value: unknown, key?: IDBValidKey) {
        if (this.name === "metrics") { IDBObjectStore.prototype.put = put; throw new DOMException("Simulated storage failure", "DataCloneError"); }
        return key === undefined ? put.call(this, value) : put.call(this, value, key);
      };
    });
    await gotoTab(page, "Profile");
    await openProfileDataTools(page);
    await page.locator('input[type="file"]').setInputFiles({ name: "valid-backup.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(replacement)) });
    await expect(page.getByText(/Backup import failed/)).toBeVisible();
    await page.reload();
    await gotoTab(page, "Progress");
    await expect(page.getByText("2 workouts logged", { exact: false })).toBeVisible();
    await gotoTab(page, "Profile");
    await page.locator(".training-profile-steps").getByRole("button", { name: "Body", exact: true }).click();
    expect(await storedProfileName(page)).toBe("E2E Strength Cut");
  });

  test("different local and server histories are merged, and nothing is dropped", async ({ page }) => {
    // 2026-11-20: a workout logged on the phone never reached the computer because differing copies stopped sync.
    await importBackup(page, "demo-strength-ready-user");
    const local = await readTrainingFixture("demo-strength-ready-user");
    const remote = await readTrainingFixture("demo-strength-cut-user");
    const remoteWorkouts = (remote.workouts as Array<{ id: string }>).map((workout) => ({ ...workout, id: `server-${workout.id}` }));
    remote.workouts = remoteWorkouts;
    const pushes: Array<{ merge?: boolean }> = [];
    await page.route("**/api/training/auth/status", (route) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ configured: true, authenticated: true }) }));
    await page.route("**/api/training/sync", (route) => {
      if (route.request().method() === "POST") pushes.push(route.request().postDataJSON());
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true, record: { updatedAt: new Date().toISOString(), backup: remote } }) });
    });
    await page.evaluate(() => localStorage.removeItem("ssk-training-offline-mode"));
    await page.reload();
    await expect.poll(() => pushes.length).toBeGreaterThan(0);
    expect(pushes.every((push) => push.merge === true)).toBe(true);
    await expect(page.locator(".training-status")).toHaveCount(0);
    const total = (local.workouts as unknown[]).filter((workout) => (workout as { completed?: boolean }).completed).length + remoteWorkouts.filter((workout) => (workout as { completed?: boolean }).completed).length;
    await gotoTab(page, "Progress");
    await expect(page.getByText(`${total} workouts logged`, { exact: false })).toBeVisible();
    await gotoTab(page, "Profile");
    await openSyncPanel(page);
    await expect(page.locator(".training-sync-panel")).toContainText("merged");
  });

  test("next-set replies cannot outlive edited sets and timeouts leave a usable fallback", async ({ page }) => {
    const pending: import("@playwright/test").Route[] = [];
    await page.route("**/api/training/next-set", (route) => { pending.push(route); });
    await importBackup(page, "demo-strength-ready-user");
    await acceptWorkoutDraft(page);
    await page.clock.install();
    const card = await openExercise(page, "Bench press");
    await logExerciseSet(page, "Bench press", { weightKg: 80, reps: 6, rir: 3 });
    // Save alone never asks; an explicit Skip rating does (user UX 2026-11-16).
    expect(pending).toHaveLength(0);
    await page.getByTestId("rest-float").getByRole("button", { name: /Skip rating/ }).click();
    await expect.poll(() => pending.length).toBe(1);
    await card.getByTestId("compact-set-1").getByRole("button", { name: /Edit/ }).click();
    await card.getByLabel("Set 1 load in kg", { exact: true }).fill("70");
    const request = pending[0].request().postDataJSON().request;
    await pending[0].fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true, configured: true, response: { ...request.deterministic, reason: "Obsolete response", source: "ai" } }) }).catch(() => undefined);
    await expect(page.locator(".training-next-set-panel")).toHaveCount(0);
    await expect(page.getByTestId("workout-screen")).not.toContainText("Obsolete response");
    await card.getByRole("button", { name: "Save set 1", exact: true }).click();
    await page.getByTestId("rest-float").getByRole("button", { name: /difficulty 3:/ }).click();
    await page.clock.fastForward(1300);
    await expect.poll(() => pending.length).toBe(2);
    await page.clock.fastForward(25000);
    const suggestion = page.getByTestId("rest-float").locator(".training-next-set-panel");
    await expect(suggestion).toHaveAttribute("data-source", "rules");
    await expect(suggestion).not.toContainText("Checking...");
    await expect(suggestion.getByRole("button", { name: "Apply", exact: true })).toBeVisible();
  });

  test("all main views remain clean, accessible and within the viewport", async ({ page }, testInfo) => {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await importBackup(page, "demo-strength-ready-user");
    await page.emulateMedia({ reducedMotion: "reduce" });
    for (const name of ["Dashboard", "Workout", "Library", "Heatmap", "Progress", "Profile"]) {
      await bottomNav(page, name).click();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBeTruthy();
      await expect(page.locator(".training-screen")).not.toContainText(/Rules suggestion|rules suggestion|Adaptive Coach/);
      await page.screenshot({ path: testInfo.outputPath(`audit-${name.toLowerCase()}.png`), fullPage: true });
    }
    expect(errors).toEqual([]);
  });
  test("dark AI cards and exercise preferences persist with library guidance", async ({ page }, testInfo) => {
    await importBackup(page, "demo-strength-ready-user");
    await completeReadinessCheckIn(page, { sleep: 5, soreness: 1, focus: 5, stress: 1, pain: false, time: 60 });
    const ai = page.locator('.training-workout-choice[data-choice-id="ai"]');
    // Glass theme: in-page cards are flat; the AI card is a dark surface with a slight ember (warm) tint.
    const background = await ai.evaluate((element) => getComputedStyle(element).backgroundColor);
    const [red, green, blue] = (background.match(/\d+/g) ?? []).map(Number);
    expect(Math.max(red, green, blue), `AI card stays dark (${background})`).toBeLessThan(48);
    expect(red, `AI card is warm-tinted (${background})`).toBeGreaterThan(blue);
    const celebration = page.getByRole("button", { name: "Dismiss celebration" });
    if (await celebration.isVisible()) await celebration.click();
    await ai.screenshot({ path: testInfo.outputPath("dark-ai-card.png") });
    await gotoTab(page, "Library");
    await page.locator(".training-library-filter-disclosure > summary").click();
    await page.getByLabel("Filter exercise category").selectOption("mobility");
    await expect(page.locator(".training-library-list")).toContainText("Ankle rocks");
    await expect(page.locator(".training-library-list")).not.toContainText("Mobility - unspecified");
    await page.locator(".training-library-list").getByRole("button", { name: /Ankle rocks/ }).click();
    const detail = page.locator(".training-library-detail");
    await expect(detail.getByRole("heading", { name: "How to do it" })).toBeVisible();
    await expect(detail).toContainText("front knee over the toes");
    await detail.getByRole("button", { name: "Love", exact: true }).click();
    await expect(detail.getByRole("button", { name: "Love", exact: true })).toHaveAttribute("aria-pressed", "true");
    await page.reload();
    await gotoTab(page, "Library");
    await page.getByLabel("Search exercise library").fill("Ankle rocks");
    await page.locator(".training-library-list").getByRole("button", { name: /Ankle rocks/ }).click();
    await expect(page.locator(".training-library-detail").getByRole("button", { name: "Love", exact: true })).toHaveAttribute("aria-pressed", "true");
    await gotoTab(page, "Profile");
    // Variety is set in the training setup wizard (step 8 of 9).
    const openVarietyStep = async () => {
      await page.locator(".training-profile-steps").getByRole("button", { name: "Training", exact: true }).click();
      await page.getByTestId("open-setup-wizard").click();
      const wizard = page.getByTestId("setup-wizard");
      // One-choice steps have no Next: tapping the already chosen card keeps it and moves on.
      for (let step = 0; step < 10 && (await wizard.getAttribute("data-step")) !== "variety"; step += 1) {
        const next = wizard.getByTestId("setup-next");
        if (await next.isVisible().catch(() => false)) await next.click();
        else await wizard.locator('[role="radio"][aria-checked="true"]').first().click();
        await page.waitForTimeout(400);
      }
      await expect(wizard).toHaveAttribute("data-step", "variety");
      return wizard;
    };
    let wizard = await openVarietyStep();
    await expect(wizard.getByRole("radio", { name: /A mix/ })).toHaveAttribute("aria-checked", "true");
    await wizard.getByRole("radio", { name: /Surprise me/ }).click();
    await expect(wizard).toHaveAttribute("data-step", "review");
    await wizard.getByTestId("setup-save").click();
    await page.reload();
    await gotoTab(page, "Profile");
    wizard = await openVarietyStep();
    await expect(wizard.getByRole("radio", { name: /Surprise me/ })).toHaveAttribute("aria-checked", "true");
  });

  test("workout rowing retains meters and watts without inventing minutes", async ({ page }, testInfo) => {
    await importBackup(page, "demo-strength-ready-user");
    await page.evaluate(() => {
      localStorage.setItem("ssk-training-active-workout", JSON.stringify({ id: "row-test", date: new Date().toISOString(), title: "Row and reset", blockId: "cutRecomp", sessionType: "cardio", completed: false, exercises: [{ id: "row-entry", exerciseId: "rowing", plannedSets: 1, targetRepRange: [10, 15], targetRpe: 4, cardioTarget: { distanceMeters: 2000, watts: 130, intensity: "easy" }, sets: [] }] }));
      localStorage.setItem("ssk-training-active-tab", "workout");
    });
    await page.reload();
    await expect(page.locator(".training-workout-heading")).toContainText("Row and reset");
    await page.getByRole("button", { name: "Start workout", exact: true }).click();
    await page.getByRole("button", { name: "I'm done with warmup" }).click();
    const card = page.getByTestId("exercise-card-rowing");
    await expect(card).toContainText("2000 m");
    await expect(card.getByLabel("Cardio log 1 minutes")).toHaveValue("");
    await card.getByLabel("Cardio log 1 distance in meters").fill("2100");
    await card.getByLabel("Cardio log 1 watts").fill("140");
    await card.locator(".training-cardio-log-row").screenshot({ path: testInfo.outputPath("rowing-workout.png") });
    await card.getByRole("button", { name: "Save cardio log 1" }).click();
    await expect(card.getByTestId("compact-set-1")).toContainText("2100 m");
    await expect(card.getByTestId("compact-set-1")).toContainText("140 W");
    await expect(card.getByTestId("compact-set-1")).not.toContainText("min");
    await openDetails(page.locator("header.training-workout-heading > .training-workout-tools"));
    await openDetails(page.locator(".training-workout-cardio"));
    await page.getByLabel("Workout cardio type").selectOption("skiErg");
    await page.getByLabel("Workout cardio distance in meters").fill("1000");
    await page.getByLabel("Workout cardio watts").fill("100");
    await page.locator(".training-workout-cardio").getByRole("button", { name: "Log cardio", exact: true }).click();
    await expect(page.locator(".training-workout-heading")).toContainText("Row and reset");
    await gotoTab(page, "Progress");
    await page.getByRole("button", { name: "History", exact: true }).click();
    await page.getByRole("button", { name: "Cardio", exact: true }).click();
    await expect(page.getByLabel("Cardio history")).toContainText("SkiErg");
    await expect(page.getByLabel("Cardio history")).toContainText("100 W");
  });

  test("dev simulator can move the training date and slot", async ({ page }) => {
    await clearTrainingData(page);

    const simulated = new Date();
    simulated.setDate(simulated.getDate() + 3);
    simulated.setHours(18, 30, 0, 0);
    const localValue = new Date(simulated.getTime() - simulated.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);

    await expect(page.getByTestId("dev-training-time")).toBeVisible();
    await openDetails(page.getByTestId("dev-training-time"));
    await page.getByLabel("Simulated training date and time").fill(localValue);
    await expect(page.getByTestId("dev-training-time")).toContainText("Custom plan time");

    await completeReadinessCheckIn(page, { sleep: 4, soreness: 2, focus: 4, stress: 2, pain: false, time: 45 });

    await expect(page.getByTestId("edit-check-in")).toContainText("evening");
    await expect(page.getByTestId("edit-check-in")).toContainText("45 min");
  });

  test("fresh user starts clean and can create a local profile", async ({ page }) => {
    await clearTrainingData(page);

    await openDashboardSignals(page);
    await expect(page.getByTestId("progress-week")).toContainText("0/");
    await expect(page.getByTestId("progress-strength")).toContainText("Log a few sessions with a main lift");
    await expect(page.getByText("No sets logged yet")).toHaveCount(0);

    await gotoTab(page, "Profile");
    await expect(page.getByRole("button", { name: "Body", exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "Training", exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "Settings", exact: true })).toBeVisible();
    await expect(page.locator("details.training-profile-basics")).toHaveCount(0);
    await page.getByLabel("Name optional").fill("E2E Fresh User");
    await page.getByLabel("Height").fill("198");
    await page.getByLabel("Body weight").fill("112");
    await page.getByRole("button", { name: "Save profile" }).click();

    await expect(page.getByLabel("Name optional")).toHaveValue("E2E Fresh User");
  });

  test("one switch turns the AI coach on, and the chosen model (Sol) is kept", async ({ page }, testInfo) => {
    let requestedMode: string | undefined;
    const completed = await readAiFixture("ai-success-response");
    await page.route("**/api/training/coach", async (route) => {
      requestedMode = (route.request().postDataJSON() as { mode: string }).mode;
      await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(completed) });
    });
    await importBackup(page, "demo-strength-ready-user");
    await gotoTab(page, "Profile");
    await page.getByRole("button", { name: "Settings", exact: true }).click();
    await openDetails(page.locator(".training-provider-panel"));
    // One switch turns the AI coach on; picking a model saves right away. Costs live in the admin console.
    const turnOn = page.getByTestId("ai-turn-on");
    if (await turnOn.isVisible().catch(() => false)) await turnOn.click();
    const model = page.getByRole("radiogroup", { name: "AI model" });
    await expect(model.getByRole("radio")).toHaveText([/GPT-6 Luna/, /GPT-6\.1 Sol/, /GPT-6 Astra/]);
    await model.getByRole("radio", { name: /GPT-6\.1 Sol/ }).click();
    await expect(model.getByRole("radio", { name: /GPT-6\.1 Sol/ })).toHaveAttribute("aria-checked", "true");
    await expect(page.getByTestId("ai-cost-estimates")).toHaveCount(0);
    await page.getByTestId("ai-coach-hero").screenshot({ path: testInfo.outputPath("ai-coach-settings.png") });
    await page.reload();
    await gotoTab(page, "Profile");
    await page.getByRole("button", { name: "Settings", exact: true }).click();
    await openDetails(page.locator(".training-provider-panel"));
    await expect(page.getByRole("radiogroup", { name: "AI model" }).getByRole("radio", { name: /GPT-6\.1 Sol/ })).toHaveAttribute("aria-checked", "true");
    await gotoTab(page, "Dashboard");
    await openTodayPlan(page);
    await page.getByTestId("generate-ai-plan").click();
    await expect(page.getByRole("tab", { name: "AI workout", exact: true })).toBeVisible();
    expect(requestedMode).toBe("aiAssistSol");
  });

  test("Momentum habits award once, celebrate, persist, and open the reward vault", async ({ page }) => {
    await clearTrainingData(page);
    await page.emulateMedia({ reducedMotion: "reduce" });
    const momentum = page.locator(".momentum-today");
    await expect(momentum).toBeVisible();
    // Habits and rewards are opt-in (user decision 2026-11-19): a fresh start has none until they are picked.
    await expect(momentum.locator(".momentum-habits button")).toHaveCount(0);
    await expect(momentum).toContainText("Want daily habits too? Pick them in Momentum.");
    await gotoTab(page, "Progress");
    await page.getByRole("button", { name: "Rewards", exact: true }).click();
    const picker = page.getByTestId("momentum-habit-picker");
    for (const box of await picker.getByRole("checkbox").all()) await expect(box).not.toBeChecked();
    await picker.getByRole("checkbox", { name: /No candy/ }).check();
    await picker.getByRole("checkbox", { name: /No porn/ }).check();
    await page.getByRole("button", { name: /Gaming night, guilt-free/ }).click();
    await gotoTab(page, "Today");
    await momentum.getByRole("button", { name: /No candy/ }).click();
    await expect(page.locator(".momentum-celebration")).toContainText("+10 points");
    await expect(page.locator(".momentum-celebration")).toHaveCSS("animation-name", "none");
    await expect(page.locator(".momentum-burst")).toHaveCSS("display", "none");
    await page.locator(".momentum-celebration").click();
    await momentum.getByRole("button", { name: /No porn/ }).click();
    await expect(momentum).toContainText("25 points");
    await page.locator(".momentum-celebration").click();

    await page.reload();
    await expect(page.locator(".momentum-today")).toContainText("25 points");
    await gotoTab(page, "Progress");
    await page.getByRole("button", { name: "Rewards", exact: true }).click();
    await expect(page.getByTestId("momentum-rewards")).toContainText("Reward vault");
    await expect(page.getByTestId("momentum-rewards")).toContainText("Gaming night, guilt-free");
  });

  test("Momentum reward redemption spends points without lowering lifetime XP", async ({ page }) => {
    const backup = await readTrainingFixture("fresh-user");
    const now = new Date().toISOString();
    backup.gamification = {
      id: "gamification",
      activatedAt: now,
      quests: [],
      completions: [
        { id: "reward-seed-1", questId: "seed", localDate: now.slice(0, 10), completedAt: now, pointsAwarded: 80 },
        { id: "reward-seed-2", questId: "seed", localDate: now.slice(0, 10), completedAt: now, pointsAwarded: 80 }
      ],
      rewards: [],
      redemptions: [],
      preferences: { celebrationSound: false }
    };
    await importBackup(page, backup);
    await gotoTab(page, "Progress");
    await page.getByRole("button", { name: "Rewards", exact: true }).click();
    const rewards = page.getByTestId("momentum-rewards");
    await expect(rewards).toContainText("160 XP · 160 spendable points");
    await expect(rewards).toContainText("No rewards yet.");
    await rewards.getByRole("button", { name: /Gaming night, guilt-free · 150 pts/ }).click();
    page.once("dialog", (dialog) => dialog.accept());
    await rewards.getByRole("button", { name: "150 pts" }).click();
    await expect(page.locator(".momentum-celebration")).toContainText("Gaming night, guilt-free");
    await expect(rewards).toContainText("160 XP · 10 spendable points");
  });

  test("library includes the added cable and core favorites", async ({ page }) => {
    await clearTrainingData(page);
    await gotoTab(page, "Library");
    const search = page.getByPlaceholder("Search exercise, muscle, equipment");
    const libraryList = page.locator(".training-library-list");

    await search.fill("cable fly");
    await expect(libraryList.getByRole("button", { name: /Standing cable fly/ })).toBeVisible();
    await expect(libraryList.getByRole("button", { name: /High-to-low cable fly/ })).toBeVisible();
    await expect(libraryList.getByRole("button", { name: /Low-to-high cable fly/ })).toBeVisible();

    await search.fill("pulldown");
    await expect(libraryList.getByRole("button", { name: /Straight-arm pulldown/ })).toBeVisible();

    await search.fill("crunch");
    await expect(libraryList.getByRole("button", { name: /Ab crunch machine/ })).toBeVisible();
    await expect(libraryList.getByRole("button", { name: /Exercise ball crunch/ })).toBeVisible();

    await search.fill("russian");
    await expect(libraryList.getByRole("button", { name: /Russian dip/ })).toBeVisible();

    await search.fill("mountain");
    await expect(libraryList.getByRole("button", { name: /Mountain climber/ })).toBeVisible();

    await search.fill("spiderman");
    await expect(libraryList.getByRole("button", { name: /Spiderman crawl/ })).toBeVisible();

    await search.fill("foam roller");
    await expect(libraryList.getByRole("button", { name: /Forearm plank foam-roller step-over/ })).toBeVisible();

    await search.fill("scissor");
    await expect(libraryList.getByRole("button", { name: /Forearm plank scissor kicks/ })).toBeVisible();
  });

  test("explicit demo load populates history and survives reload", async ({ page }) => {
    await loadDemoData(page);

    await expect(page.getByText(/workouts? logged/)).toBeVisible();

    await page.reload();
    await gotoTab(page, "Dashboard");
    await openTodayPlan(page);
    await expect(page.getByTestId("adaptive-coach")).toBeVisible();
    await openDashboardSignals(page);
    await expect(page.getByText(/workouts? logged/)).toBeVisible();
  });

  test("readiness check-in changes recommendation and pain backs off", async ({ page }) => {
    await importBackup(page, "demo-strength-ready-user");

    await completeReadinessCheckIn(page, { sleep: 5, soreness: 1, focus: 5, stress: 1, pain: false });
    await expect(page.getByText("Ready to train")).toBeVisible();
    await expect(page.getByTestId("adaptive-option-planned")).toBeVisible();

    await completeReadinessCheckIn(page, { sleep: 2, soreness: 5, focus: 2, stress: 5, pain: true, note: "Knee pain today." });
    await expect(page.getByTestId("adaptive-option-recovery")).toBeVisible();
    await openPlanDetails(page);
    await expect(page.getByText(/Pain was flagged/i).first()).toBeVisible();
  });

  test("localized shoulder pain routes to a safer non-pressing plan", async ({ page }) => {
    await importBackup(page, "demo-strength-ready-user");

    await completeReadinessCheckIn(page, {
      sleep: 5,
      soreness: 1,
      focus: 5,
      stress: 1,
      pain: false,
      painAreas: ["Rotator cuff / scapula"],
      note: "Right shoulder feels pinchy."
    });

    // 2026-12-03: a pain area routes around the area (safety) without downgrading the rest; the coach offers a heads-up.
    await expect(page.getByTestId("coach-heads-up")).toBeVisible();
    await openPlanDetails(page);
    const preview = prebuiltWorkoutPreview(page);
    await expect(preview).toBeVisible();
    await expect(preview).not.toContainText(/Bench press|Incline dumbbell press|Overhead press|Lateral raise|Rear delt fly/);
    // Warnings sit in plain sight under the plan, not inside the details.
    await expect(page.locator(".training-plan-warnings")).toContainText(/Local pain: avoid shoulder pressing/i);
  });

  test("return-ramp fixture shows re-entry copy and avoids heavy lower anchors", async ({ page }) => {
    await importBackup(page, "return-ramp-user");

    // 2026-12-03: time away is a friendly heads-up; the re-entry dose applies once the user takes it easier.
    await expect(page.getByTestId("coach-heads-up")).toContainText(/No shade|while/i);
    await page.getByTestId("heads-up-easier").click();
    await expect(page.getByTestId("coach-heads-up")).toHaveAttribute("data-answer", "easier");
    await expect(page.locator(".training-plan-context")).toContainText(/re-entry 11 days/i);
    await openPlanDetails(page);
    const preview = prebuiltWorkoutPreview(page);
    await expect(preview).toBeVisible();
    await expect(preview).not.toContainText(/Conventional deadlift|Romanian deadlift|Hack squat|Leg press|Split squat/);
    await acceptWorkoutDraft(page);
    await expect(page.getByTestId("workout-screen")).toContainText("Re-entry rule: cap load");
  });

  test("falling performance fixture caps the recommendation instead of chasing a PR", async ({ page }) => {
    await importBackup(page, "falling-performance-user");

    // 2026-12-03: dipping lifts are a heads-up; going lighter on them is the user's call.
    await expect(page.getByTestId("coach-heads-up")).toBeVisible();
    await page.getByTestId("heads-up-easier").click();
    await expect(page.getByTestId("coach-heads-up")).toHaveAttribute("data-answer", "easier");
    await openPlanDetails(page);
    await expect(page.getByText(/lifts that dipped/i).first()).toBeVisible();
    await openPlanDetails(page);
    await acceptWorkoutDraft(page);
    // Today's plan is cardio, so the dipped bench press doesn't change the session: it is not downgraded.
    await expect(page.getByTestId("workout-screen")).toContainText("Do planned");
  });

  test("hard cardio cap keeps intervals out of today's recommendation", async ({ page }) => {
    await importBackup(page, "cardio-hard-cap-user");

    await expect(page.locator(".training-plan-context")).toContainText("hard cardio covered");
    await openPlanDetails(page);
    await expect(page.getByText(/hard cardio is already (covered|logged)/i).first()).toBeVisible();
    await openPlanDetails(page);
    const preview = prebuiltWorkoutPreview(page);
    await expect(preview).toBeVisible();
    await expect(preview).not.toContainText(/Run intervals|Tempo run|Crosstrainer intervals/);
  });

  test("progress history keeps separate check-ins and completed workouts", async ({ page }) => {
    await importBackup(page, "demo-strength-ready-user");

    await completeReadinessCheckIn(page, { sleep: 5, soreness: 1, focus: 5, stress: 1, pain: false, note: "Morning check before work." });
    await completeReadinessCheckIn(page, { sleep: 3, soreness: 4, focus: 2, stress: 4, pain: false, note: "Afternoon check after work." });

    await gotoTab(page, "Progress");
    await page.getByRole("button", { name: "History", exact: true }).click();
    await page.getByRole("button", { name: "Check-ins" }).click();
    await expect(page.getByRole("heading", { name: /saved check-ins/i })).toContainText("3 saved check-ins");
    const checkInRows = page.locator(".training-history-item");
    await expect(checkInRows.first()).toContainText(/check-in/);
    for (const row of await checkInRows.all()) {
      await openDetails(row);
    }
    await expect(page.getByText("Morning check before work.")).toBeVisible();
    await expect(page.getByText("Afternoon check after work.")).toBeVisible();

    await page.getByRole("button", { name: "Workouts" }).click();
    await expect(page.getByRole("heading", { name: /completed workouts/i })).toContainText("2 completed workouts");
    await expect(page.getByText(/logged sets/).first()).toBeVisible();
    await expect(page.getByText(/Bench press/).first()).toBeVisible();
    const firstWorkout = page.locator(".training-history-item").first();
    await openDetails(firstWorkout);
    await firstWorkout.locator(".training-history-details summary").click();
    await expect(page.locator(".training-history-exercise").first()).toBeVisible();
    await expect(page.locator(".training-history-set-row").first()).toBeVisible();
  });

  test("50-minute plan trims first and uses at most one compatible superset", async ({ page }) => {
    const nextSetPayloads: Record<string, unknown>[] = [];
    await page.route("**/api/training/next-set", async (route) => {
      const payload = route.request().postDataJSON() as Record<string, unknown>;
      nextSetPayloads.push(payload);
      const request = payload.request as { deterministic?: Record<string, unknown> };
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ ok: true, configured: true, response: { ...request.deterministic, source: "rules" } })
      });
    });

    await importBackup(page, "demo-strength-ready-user");
    await completeReadinessCheckIn(page, { sleep: 5, soreness: 1, focus: 5, stress: 1, pain: false, time: 50 });

    const recommendation = page.locator(".training-recommendation-main");
    await expect(recommendation).toContainText("50 min");
    await openPlanDetails(page);
    await expect(prebuiltWorkoutPreview(page)).toBeVisible();

    await acceptWorkoutDraft(page);
    const estimatedMinutes = Number((await page.locator(".training-workout-heading").innerText()).match(/estimated (\d+) min/i)?.[1]);
    expect(estimatedMinutes).toBeGreaterThanOrEqual(40);
    expect(estimatedMinutes).toBeLessThanOrEqual(60);
    await expect(page.locator(".training-workout-heading")).not.toContainText(/preferred/i);
    await expect(page.locator(".training-workout-heading")).toContainText(/estimated \d+ min/i);
    await expect(page.locator(".training-focus-row").first()).toBeVisible();
    const supersetTimelineItem = page.locator(".training-flow-timeline").getByRole("button", { name: /Superset/i });
    expect(await supersetTimelineItem.count()).toBeLessThanOrEqual(1);
    if (await supersetTimelineItem.count()) {
      await expect(supersetTimelineItem).toContainText("+");
      await expect(supersetTimelineItem).not.toContainText("Conventional deadlift");
      await supersetTimelineItem.click();
      await expect(page.getByTestId("superset-group")).toContainText("Exercise: superset");
      await page.getByTestId("superset-group").getByRole("button", { name: "Split exercises" }).click();
      await expect(page.getByTestId("superset-group")).toHaveCount(0);
    }

    const firstCard = page.locator(".training-exercise-card").first();
    await openSetComposer(firstCard, 1);
    const loadInput = firstCard.getByLabel("Set 1 load in kg");
    await loadInput.fill("80");
    await loadInput.click();
    const selection = await loadInput.evaluate((element) => {
      const input = element as HTMLInputElement;
      return { start: input.selectionStart, end: input.selectionEnd, length: input.value.length };
    });
    expect(selection).toEqual({ start: 0, end: selection.length, length: selection.length });

    await firstCard.getByLabel("Set 1 reps", { exact: true }).fill("6");
    await firstCard.getByLabel("Set 1 reps in reserve").fill("2");
    await firstCard.getByRole("button", { name: "Save set 1" }).click();
    if (await page.getByTestId("superset-group").count()) {
      await expect(firstCard.locator(".training-next-set-panel")).toHaveCount(0);
      await expect(firstCard.getByRole("button", { name: "Start next" })).toBeVisible();
      expect(nextSetPayloads).toHaveLength(0);
    }
    await expect(firstCard.locator(".training-compact-set-row")).toHaveCount(1);
    await expect(firstCard.getByRole("button", { name: "+ set" })).toHaveCount(0);
  });

  test("90-minute preference stays intact and keeps straight sets", async ({ page }) => {
    await importBackup(page, "demo-strength-ready-user");
    await completeReadinessCheckIn(page, { sleep: 5, soreness: 1, focus: 5, stress: 1, pain: false, time: 90 });

    const recommendation = page.locator(".training-recommendation-main");
    await expect(page.getByTestId("edit-check-in")).toContainText("90 min");
    await expect(recommendation.locator('.training-workout-choice[data-source="rules"]').first()).toContainText(/\d+ min/);
    await acceptWorkoutDraft(page);
    await expect(page.locator(".training-workout-heading")).not.toContainText(/preferred/i);
    await expect(page.locator(".training-workout-heading")).toContainText(/estimated \d+ min/i);
    await expect(page.locator(".training-flow-timeline").getByRole("button", { name: /Superset/i })).toHaveCount(0);
  });

  test("final planned set does not request or show a next-set suggestion", async ({ page }) => {
    const nextSetPayloads: Record<string, unknown>[] = [];
    await page.route("**/api/training/next-set", async (route) => {
      const payload = route.request().postDataJSON() as Record<string, unknown>;
      nextSetPayloads.push(payload);
      const request = payload.request as { deterministic?: Record<string, unknown> };
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ ok: true, configured: true, response: { ...request.deterministic, source: "rules" } })
      });
    });

    await importBackup(page, "demo-strength-ready-user");
    await completeReadinessCheckIn(page, { sleep: 5, soreness: 1, focus: 5, stress: 1, pain: false, time: 65 });
    await acceptWorkoutDraft(page);

    const firstCard = page.locator(".training-exercise-card").first();
    await expect(firstCard).toBeVisible();
    const plannedSetsText = await firstCard.locator(".training-exercise-card__top p").first().innerText();
    const plannedSets = Number(plannedSetsText.match(/(\d+) sets/)?.[1] ?? "3");

    for (let setNumber = 1; setNumber <= plannedSets; setNumber += 1) {
      await openSetComposer(firstCard, setNumber);
      await firstCard.getByLabel(`Set ${setNumber} load in kg`).fill("80");
      await firstCard.getByLabel(`Set ${setNumber} reps`, { exact: true }).fill("6");
      await firstCard.getByLabel(`Set ${setNumber} reps in reserve`).fill("2");
      await firstCard.getByRole("button", { name: `Save set ${setNumber}` }).click();
    }

    await expect(firstCard.locator(".training-next-set-panel")).toHaveCount(0);
    await expect(firstCard.getByRole("button", { name: "Suggest next set" })).toHaveCount(0);
    // Save alone never asks (only a rating or Skip rating does), and rating the final set asks nothing either.
    await page.getByTestId("rest-float").getByRole("button", { name: /difficulty 3:/ }).click();
    await page.waitForTimeout(1600);
    expect(nextSetPayloads).toHaveLength(0);
    await expect(page.getByTestId("next-exercise-prompt")).toHaveCount(1);
    await expect(page.getByTestId("workout-dock")).toHaveCount(1);
    // The next action rides in the floating pane under the rest timer (user design feedback 2026-11-17).
    await expect(page.getByTestId("rest-float").getByTestId("next-exercise-prompt")).toBeVisible();
    const actionBox = await page.getByTestId("next-exercise-prompt").boundingBox();
    const timerBox = await page.getByTestId("sticky-rest-timer").boundingBox();
    expect(actionBox?.y ?? 0).toBeGreaterThan(timerBox?.y ?? 0);
    await page.getByTestId("next-exercise-prompt").click();
    // A first-time exercise asks how it felt before moving on (user request 2026-11-19).
    const firstRating = page.getByTestId("exercise-first-rating");
    if (await firstRating.isVisible({ timeout: 1500 }).catch(() => false)) await firstRating.getByRole("button", { name: "Skip" }).click();
    await expect(page.getByTestId("sticky-rest-timer")).toBeVisible();
    await skipActiveRest(page);
    await expect(firstCard.getByRole("button", { name: "Continue" })).toHaveCount(0);
  });

  test("draft acceptance supports fast gym logging, rest timer, substitutions, and heatmap updates", async ({ page }) => {
    await importBackup(page, "demo-strength-ready-user");

    await generateWorkoutDraft(page);
    await acceptWorkoutDraft(page);

    const firstCard = page.locator(".training-exercise-card").first();
    await expect(firstCard).toBeVisible();
    const firstExerciseName = (await firstCard.locator("h3").innerText()).trim();
    const firstExerciseId = await firstCard.getAttribute("data-exercise-id");
    expect(firstExerciseId).toBeTruthy();

    await logExerciseSet(page, firstExerciseName, { weightKg: 80, reps: 6, rir: 2 });
    await openDetails(firstCard.locator(".training-workout-tools"));
    await firstCard.getByRole("button", { name: "Duplicate last" }).click();
    await expect(firstCard.locator(".training-compact-set-row")).toHaveCount(1);
    await expect(firstCard.locator(".training-set-row")).toHaveCount(1);
    await firstCard.getByRole("button", { name: "Save set 2" }).click();

    await expect(page.getByTestId("sticky-rest-timer")).toContainText(`${firstExerciseName} set 2`);
    await skipActiveRest(page);

    await firstCard.locator(".training-exercise-help > summary").click();
    await firstCard.getByTestId(`machine-taken-${firstExerciseId}`).click();
    const picker = page.getByTestId("exercise-picker-modal");
    await expect(picker).toBeVisible();
    await expect(firstCard.getByTestId(`substitution-panel-${firstExerciseId}`)).toHaveCount(0);
    const firstSubstitution = picker.locator("button.training-picker-option:not(:disabled)").first();
    const substitutionName = (await firstSubstitution.locator("strong").innerText()).trim();
    await firstSubstitution.click();
    await expect(picker).toHaveCount(0);

    const substitutedCard = page.locator(".training-exercise-card").filter({ hasText: substitutionName });
    await expect(substitutedCard).toBeVisible();
    await expect(substitutedCard.locator(".training-compact-set-row")).toHaveCount(0);
    await expect(substitutedCard.locator(".training-set-row")).toHaveCount(1);
    const preserved = await page.evaluate(() => JSON.parse(localStorage.getItem("ssk-training-active-workout") ?? "{}").exercises);
    expect(preserved.find((entry: { exerciseId: string }) => entry.exerciseId === firstExerciseId).sets.filter((set: { completedAt?: string }) => set.completedAt)).toHaveLength(2);

    await finishWorkout(page);
    await gotoTab(page, "Dashboard");
    await openTodayPlan(page);
    await openDashboardSignals(page);
    await expect(page.getByText(/workouts? logged/)).toBeVisible();
  });

  test("user can complete the full adaptive training loop and keep the state after reload", async ({ page }) => {
    await test.step("start fresh", async () => {
      await clearTrainingData(page);
      await openDashboardSignals(page);
      await expect(page.getByText("0 workouts logged")).toBeVisible();
    });

    await test.step("import demo profile", async () => {
      await gotoTab(page, "Profile");
      page.once("dialog", (dialog) => dialog.accept());
      await openProfileDataTools(page);
      await page.getByTestId("load-demo-data").click();
      await openDashboardSignals(page);
      await expect(page.getByText("2 workouts logged")).toBeVisible();
    });

    await test.step("complete readiness check-in and see recommendation", async () => {
      await gotoTab(page, "Dashboard");
    await openTodayPlan(page);
      // Max intent: a strength session even when today's plan says cardio (the user decides, 2026-12-03).
      await completeReadinessCheckIn(page, { sleep: 5, soreness: 1, focus: 5, stress: 1, pain: false, note: "Good sleep, ready to push.", intent: 5 });
      await expect(page.getByText("Ready to train")).toBeVisible();
      await expect(page.locator('.training-workout-choice[data-choice-id="ai"]')).toBeVisible();
      await openPlanDetails(page);
      await expect(page.getByTestId("choose-workout")).toBeVisible();
    });

    let initialDraftText = "";
    await test.step("choose an alternate strength workout", async () => {
      await generateWorkoutDraft(page);
      await page.getByRole("tab", { name: "Prebuilt workout", exact: true }).click();
      const sessionPreview = page.locator('.training-workout-choice[data-source="rules"] .training-session-preview').first();
      await expect(sessionPreview).toBeVisible();
      expect(await sessionPreview.locator("span").count()).toBeGreaterThanOrEqual(3);
      await expect(sessionPreview).toContainText("Kneeling high-pulley row");
      initialDraftText = await sessionPreview.innerText();
    });

    let swappedExerciseName = "";
    await test.step("accept draft, log sets, rest, and swap a taken station", async () => {
      await acceptWorkoutDraft(page);

      const rowCard = await openExercise(page, "Kneeling high-pulley row");
      await logExerciseSet(page, "Kneeling high-pulley row", { weightKg: 60, reps: 12, rir: 2 });
      await logExerciseSet(page, "Kneeling high-pulley row", { weightKg: 60, reps: 12, rir: 2 });
      await skipActiveRest(page);
      await expect(rowCard.locator(".training-compact-set-row")).toHaveCount(2);

      await skipActiveRest(page);

      await rowCard.locator(".training-exercise-help > summary").click();
      await rowCard.getByTestId("machine-taken-kneeling-high-pulley-row").click();
      const picker = page.getByTestId("exercise-picker-modal");
      await expect(picker).toBeVisible();
      const firstSubstitution = picker.locator("button.training-picker-option:not(:disabled)").first();
      swappedExerciseName = (await firstSubstitution.locator("strong").innerText()).trim();
      await firstSubstitution.click();
      await expect(picker).toHaveCount(0);

      const swappedCard = page.locator(".training-exercise-card").filter({ has: page.getByRole("heading", { name: swappedExerciseName }) });
      await expect(swappedCard).toBeVisible();
      await expect(swappedCard.locator(".training-compact-set-row")).toHaveCount(0);
      const actualWork = await page.evaluate(() => JSON.parse(localStorage.getItem("ssk-training-active-workout") ?? "{}"));
      expect(actualWork.exercises.find((entry: { exerciseId: string }) => entry.exerciseId === "kneeling-high-pulley-row").sets).toHaveLength(2);
    });

    await test.step("finish workout and see heatmap plus next recommendation update", async () => {
      await finishWorkout(page);
      await gotoTab(page, "Dashboard");
    await openTodayPlan(page);
      await openDashboardSignals(page);
      await expect(page.getByText("3 workouts logged")).toBeVisible();

      await gotoTab(page, "Dashboard");
    await openTodayPlan(page);
      await openPlanDetails(page);
      const nextDraftText = await prebuiltWorkoutPreview(page).innerText();
      expect(nextDraftText).not.toBe(initialDraftText);

      await gotoTab(page, "Heatmap");
      await expectMuscleHeatmapRegion(page, "lats", "productive");
    });

    await test.step("reload and verify persisted state", async () => {
      await page.reload();
      await expect(bottomNav(page, "Heatmap")).toHaveAttribute("aria-current", "page");
      await expectMuscleHeatmapRegion(page, "lats", "productive");
      await gotoTab(page, "Dashboard");
    await openTodayPlan(page);
      await expect(page.getByTestId("adaptive-coach")).toBeVisible();
      await openDashboardSignals(page);
      await expect(page.getByText("3 workouts logged")).toBeVisible();
      await gotoTab(page, "Heatmap");
      await expectMuscleHeatmapRegion(page, "lats", "productive");
    });
  });

  test("dashboard prioritizes today's recommendation and avoids internal debug copy", async ({ page }) => {
    await importBackup(page, "demo-strength-ready-user");

    const recommendation = page.locator(".training-recommendation-panel");
    await expect(recommendation).toBeVisible();
    await expect(recommendation.locator(".training-workout-choice").first()).toHaveAttribute("data-choice-id", "ai");
    await expect(recommendation.getByTestId("choose-workout")).toBeVisible();
    await openDashboardSignals(page);
    const coverage = page.locator(".training-coverage-panels");
    await expect(coverage).toContainText(/\/6|\/8/);
    await expect(page.locator("body")).not.toContainText(/V3|rules suggestion|deterministic|debug/i);
    await expect(page.getByTestId("cycle-fit")).toContainText("Current cycle");
    await expect(page.getByTestId("cycle-fit")).toContainText(/Strength|Work Capacity|Explosive|Deload|Hypertrophy/);
    await expect(page.getByTestId("cycle-status")).toContainText(/\d+\/\d+/);
    await expect(page.getByTestId("cycle-status").locator(".training-cycle-milestones article")).toHaveCount(3);
    await expect(page.getByTestId("cycle-status")).toHaveJSProperty("tagName", "SECTION");
    await expect(page.getByTestId("progress-week")).toHaveJSProperty("tagName", "SECTION");
    await expect(page.getByTestId("progress-strength")).toHaveJSProperty("tagName", "SECTION");
    await expect(page.locator(".training-progress-insights")).toHaveJSProperty("tagName", "SECTION");
    await expect(page.getByTestId("progress-week")).toContainText("Sauna");
    await expect(page.getByTestId("progress-week")).toContainText("Cold");
    await expect(page.getByTestId("progress-week")).not.toContainText("Hydrate");
    await expect(page.locator('summary[aria-label="How cycle dates are calculated"]')).toBeVisible();
    await gotoTab(page, "Dashboard");
    await openTodayPlan(page);
    await openPlanDetails(page);
    const more = page.locator(".training-inner-disclosure").filter({ hasText: "Why this plan" });
    await expect(more).toContainText("Why");
    await expect(more).not.toContainText("Up next");
    await expect(more).not.toContainText(/Sauna:|Cold:|Hydrate/);
    const otherStarts = more.locator(".training-plan-sidebar__body .training-start-options");
    await expect(otherStarts).toBeVisible();
    await openDetails(otherStarts);
    expect(await otherStarts.locator(".training-plan-option").count()).toBeGreaterThan(0);
    await expect(otherStarts).not.toContainText("Other options");
    await expect(page.locator(".training-block-picker")).toHaveCount(0);
    await expect(page.locator(".training-workflow-strip")).toHaveCount(0);
    await expect(page.locator(".training-disclosure-panel").filter({ hasText: "Week and cycle" })).toHaveCount(0);
    await expect(page.locator(".training-disclosure-panel").filter({ hasText: "Coach details" })).toHaveCount(0);
    await expect(page.locator("body")).not.toContainText("Offline local data ready.");
  });

  test("no check-in can explicitly use neutral readiness", async ({ page }) => {
    await clearTrainingData(page);

    await expect(page.getByTestId("start-workout-journey")).toHaveText("Start workout");
    await expect(page.getByTestId("generate-ai-plan")).toHaveCount(0);
    await expect(page.getByTestId("choose-workout")).toHaveCount(0);
    await openReadiness(page);
    await expect(page.getByTestId("save-readiness")).toBeVisible();
    await page.getByTestId("save-readiness").click();
    await expect(page.getByTestId("edit-check-in")).toContainText("60 min");
    await expect(page.locator(".training-checkin-dialog")).toHaveCount(0);
    await expect(page.getByTestId("choose-workout")).toBeVisible();
  });

  test("workout flow has guided warmup, labelled set fields, compact rows, and previews", async ({ page }) => {
    await importBackup(page, "demo-strength-ready-user");
    await acceptWorkoutDraft(page);

    const card = page.locator(".training-exercise-card").first();
    await expect(card).toBeVisible();
    const exerciseId = await card.getAttribute("data-exercise-id");
    expect(exerciseId).toBeTruthy();
    const previewImages = [
      "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 320 240'%3E%3Crect width='320' height='240' fill='%230b1d22'/%3E%3Ctext x='24' y='128' fill='%2377d7ff' font-size='28'%3Epreview 1%3C/text%3E%3C/svg%3E",
      "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 320 240'%3E%3Crect width='320' height='240' fill='%23152614'/%3E%3Ctext x='24' y='128' fill='%2331f58a' font-size='28'%3Epreview 2%3C/text%3E%3C/svg%3E"
    ];

    await page.route("**/api/training/exercise-preview?**", async (route) => {
      const requestUrl = new URL(route.request().url());
      const requestedExerciseId = requestUrl.searchParams.get("exerciseId") ?? "unknown";
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          ok: true,
          preview: {
            exerciseId: requestedExerciseId,
            source: "freeExerciseDb",
            title: "Matched exercise",
            imageUrl: previewImages[0],
            imageUrls: previewImages,
            instructions: ["Use the matched Free Exercise DB setup.", "Cycle the image for the next position."],
            attribution: "Free Exercise DB public-domain exercise data",
            externalUrl: "https://yuhonas.github.io/free-exercise-db/",
            externalLabel: "Open Free Exercise DB"
          }
        })
      });
    });

    const workoutMore = card.locator(".training-flow-actions > .training-workout-tools");
    await expect(workoutMore).toBeVisible();
    await expect(workoutMore).toHaveJSProperty("open", false);
    await openDetails(workoutMore);
    const coachDetails = workoutMore.locator(".training-exercise-guidance");
    await expect(coachDetails).toHaveJSProperty("open", false);
    await openDetails(coachDetails);
    await expect(coachDetails).toContainText(/Why included|Coverage gap|Protected|Anchor/);
    await card.locator(".training-exercise-help > summary").click();
    await card.getByTestId(`preview-${exerciseId}`).click();
    await expect(card.getByTestId(`exercise-preview-${exerciseId}`)).toBeVisible();
    await expect(card.getByText("No video available")).toHaveCount(0);
    const previewPanel = card.getByTestId(`exercise-preview-${exerciseId}`);
    const previewImageButton = previewPanel.locator(".training-preview-image-button");
    await expect(previewImageButton).toContainText("1/2");
    const previewImage = previewImageButton.locator("img");
    await expect(previewImage).toHaveAttribute("src", previewImages[0]);
    await previewImageButton.click();
    await expect(previewImageButton).toContainText("2/2");
    await expect(previewImage).toHaveAttribute("src", previewImages[1]);
    await expect(previewPanel.getByRole("link", { name: "Open Free Exercise DB" })).toHaveAttribute("href", "https://yuhonas.github.io/free-exercise-db/");
    await expect(card.getByTestId(`preview-${exerciseId}`)).toContainText("Hide preview");
    await card.getByTestId(`preview-${exerciseId}`).click();
    await expect(card.getByTestId(`exercise-preview-${exerciseId}`)).toBeHidden();
    await expect(card.getByTestId(`preview-${exerciseId}`)).toContainText("Preview");
    await openSetComposer(card, 1);
    const firstRow = card.locator(".training-set-row").first();
    await expect(firstRow.locator(".training-set-number small")).toHaveText("Set");
    await expect(firstRow.locator(".training-set-field--load small")).toHaveText("Total load · kg");
    await expect(firstRow.locator(".training-set-field--reps small")).toHaveText("Reps");
    await expect(firstRow.locator(".training-set-field--rir small")).toHaveText("In the tank");
    const effortHelp = firstRow.locator('summary[aria-label="What the effort target means"]');
    await expect(effortHelp).toBeVisible();
    await effortHelp.click();
    await expect(firstRow.getByText(/how many more clean reps you could have done/i)).toBeVisible();
    await openDetails(firstRow.locator(".training-set-options"));
    await expect(firstRow.locator(".training-set-field--type small")).toHaveText("Type");
    await expect(firstRow.getByText("No pain")).toBeVisible();
    await expect(card.getByLabel("Set 1 type")).toHaveValue("working");
    await expect(card.getByLabel("Set 1 load in kg")).toBeVisible();
    await expect(card.getByLabel("Set 1 reps", { exact: true })).toBeVisible();
    await expect(card.getByLabel("Set 1 reps in reserve")).toBeVisible();
    await expect(card.getByLabel("Set 1 pain flag")).toBeVisible();
    await firstRow.getByRole("button", { name: "Delete set" }).click();
    await expect(card.locator(".training-set-row")).toHaveCount(0);
    await openSetComposer(card, 1);
    await card.getByRole("button", { name: "Save set 1" }).click();
    await expect(card.getByTestId("compact-set-1")).toBeVisible();
    await expect(card.locator(".training-progression")).toHaveCount(0);

    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1);
    expect(overflow).toBe(false);
  });

  test("mobile workout timeline sticks and guarded swipes move between exercises", async ({ page }) => {
    test.skip((page.viewportSize()?.width ?? 1000) > 700, "Mobile interaction only");
    await importBackup(page, "demo-strength-ready-user");
    await acceptWorkoutDraft(page);

    const tools = page.locator(".training-workout-heading .training-workout-tools");
    const cardBox = await page.getByTestId("workout-screen").boundingBox();
    const toolsBox = await tools.boundingBox();
    expect((toolsBox?.width ?? 0) / (cardBox?.width ?? 1)).toBeGreaterThan(0.9);
    await expect(page.locator(".training-workout-heading .training-label")).toHaveText("Today's workout");
    await expect(page.locator(".training-workout-heading h2")).not.toHaveText(/Today's workout/i);

    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight / 2));
    await expect(page.locator(".training-flow-timeline")).toHaveClass(/is-stuck/);

    const activeBefore = await page.locator(".training-flow-timeline button.is-active").getAttribute("data-flow-unit-id");
    await page.evaluate(() => {
      const button = document.querySelector<HTMLElement>(".training-exercise-card button");
      if (!button) return;
      const touch = (x: number) => new Touch({ identifier: 1, target: button, clientX: x, clientY: 300 });
      button.dispatchEvent(new TouchEvent("touchstart", { bubbles: true, touches: [touch(300)], changedTouches: [touch(300)] }));
      button.dispatchEvent(new TouchEvent("touchend", { bubbles: true, touches: [], changedTouches: [touch(80)] }));
    });
    await expect(page.locator(`.training-flow-timeline button[data-flow-unit-id="${activeBefore}"]`)).toHaveClass(/is-active/);

    const activeCard = page.locator(".training-exercise-card--active");
    await openDetails(activeCard.locator(".training-set-options"));
    await activeCard.getByRole("button", { name: "Delete set" }).click();
    await expect(activeCard.locator(".training-set-composer")).toHaveCount(0);

    await page.evaluate(() => {
      const surface = document.querySelector<HTMLElement>(".training-flow-main");
      if (!surface) return;
      const touch = (x: number) => new Touch({ identifier: 2, target: surface, clientX: x, clientY: 300 });
      surface.dispatchEvent(new TouchEvent("touchstart", { bubbles: true, touches: [touch(300)], changedTouches: [touch(300)] }));
      surface.dispatchEvent(new TouchEvent("touchend", { bubbles: true, touches: [], changedTouches: [touch(80)] }));
    });
    await expect(page.locator(".training-flow-timeline button.is-active")).not.toHaveAttribute("data-flow-unit-id", activeBefore ?? "");
  });

  test("active workout, logged set, and rest timer survive reload", async ({ page }) => {
    await importBackup(page, "demo-strength-ready-user");
    await acceptWorkoutDraft(page);

    const firstCard = page.locator(".training-exercise-card").first();
    await expect(firstCard).toBeVisible();
    const exerciseName = (await firstCard.locator("h3").innerText()).trim();
    await openSetComposer(firstCard, 1);
    await firstCard.getByLabel("Set 1 load in kg").fill("80");
    await firstCard.getByLabel("Set 1 reps", { exact: true }).fill("6");
    await firstCard.getByLabel("Set 1 reps in reserve").fill("2");
    await firstCard.getByRole("button", { name: "Save set 1" }).click();
    await expect(page.getByTestId("sticky-rest-timer")).toContainText(`${exerciseName} set 1`);

    await page.reload();
    await expect(page.getByTestId("workout-screen")).toBeVisible();
    const restoredCard = page.locator(".training-exercise-card").filter({ has: page.getByRole("heading", { name: exerciseName }) });
    await expect(restoredCard.locator(".training-compact-set-row")).toHaveCount(1);
    await expect(page.getByTestId("sticky-rest-timer")).toContainText(`${exerciseName} set 1`);
  });

  test("assisted pull-up logging remembers assist mode and keeps the composer compact", async ({ page }) => {
    await page.route("**/api/training/next-set", async (route) => {
      const payload = route.request().postDataJSON() as { request?: { deterministic?: Record<string, unknown> } };
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ ok: true, configured: true, response: { ...payload.request?.deterministic, source: "rules" } })
      });
    });
    await importBackup(page, await readTrainingFixture("demo-strength-ready-user"));

    const now = new Date().toISOString();
    const activeWorkout = {
      id: "assisted-pull-up-workout",
      date: now,
      sessionType: "upper strength",
      blockId: "cutRecomp",
      completed: false,
      durationMin: 25,
      estimatedDurationMin: 25,
      timeBudgetMin: 30,
      sessionSlot: "evening",
      sessionIntent: "strength",
      exercises: [{
        id: "assisted-pull-up-entry",
        exerciseId: "pull-up",
        plannedSets: 3,
        targetRepRange: [5, 8],
        recommendedAssistanceKg: 35,
        targetRir: 2,
        targetRpe: 8,
        trainingFocus: "strength",
        restReason: "Strength pull: enough rest to keep the reps clean.",
        sets: []
      }]
    };
    await page.evaluate(({ workout, startedAt }) => {
      localStorage.setItem("ssk-training-active-workout", JSON.stringify(workout));
      localStorage.setItem("ssk-training-active-tab", "workout");
      localStorage.setItem("ssk-training-workout-flow", JSON.stringify({
        workoutSessionId: workout.id,
        phase: "exercise",
        activeEntryId: "assisted-pull-up-entry",
        expandedSetId: null,
        warmupDone: true,
        startedAt
      }));
    }, { workout: activeWorkout, startedAt: now });
    await page.reload();

    const card = page.getByTestId("exercise-card-pull-up");
    await expect(card).toBeVisible();
    await openSetComposer(card, 1);
    const composer = card.locator(".training-set-composer");
    await expect(composer.locator(".training-set-composer__inputs input")).toHaveCount(3);
    await composer.getByRole("button", { name: "Assist", exact: true }).click();
    await composer.getByLabel("Set 1 assistance in kg").fill("35");
    await composer.getByLabel("Set 1 reps", { exact: true }).fill("8");
    await composer.getByLabel("Set 1 reps in reserve").fill("3");
    await composer.getByRole("button", { name: "Save set 1" }).click();
    await expect(card.getByTestId("compact-set-1")).toContainText("35 kg assist");

    await page.reload();
    await skipActiveRest(page);
    const restoredCard = page.getByTestId("exercise-card-pull-up");
    await openSetComposer(restoredCard, 2);
    await expect(restoredCard.getByRole("button", { name: "Assist", exact: true })).toHaveAttribute("aria-pressed", "true");
    await expect(restoredCard.getByLabel("Set 2 assistance in kg")).toHaveValue("35");
  });

  test("second same-day session adapts after the morning workout", async ({ page }) => {
    await importBackup(page, "demo-strength-ready-user");
    await completeReadinessCheckIn(page, { sleep: 5, soreness: 1, focus: 5, stress: 1, pain: false });
    await acceptWorkoutDraft(page);

    const firstCard = page.locator(".training-exercise-card").first();
    await expect(firstCard).toBeVisible();
    await openSetComposer(firstCard, 1);
    await firstCard.getByLabel("Set 1 load in kg").fill("80");
    await firstCard.getByLabel("Set 1 reps", { exact: true }).fill("6");
    await firstCard.getByLabel("Set 1 reps in reserve").fill("2");
    await firstCard.getByRole("button", { name: "Save set 1" }).click();
    await finishWorkout(page);

    await gotoTab(page, "Dashboard");
    await openTodayPlan(page);
    await expect(page.locator(".training-recommendation-main")).toContainText("Low-interference strength");
    await openPlanDetails(page);
    await openDetails(page.locator(".training-start-options"));
    await page.getByRole("tab", { name: "Prebuilt workout", exact: true }).click();
    // 2026-12-03: a second session is the planned one by default (other muscles first); the lighter ones stay on offer.
    await expect(page.locator('.training-workout-choice[data-source="rules"]').first().getByRole("heading")).toHaveText(/Do planned|Strength session/i);
    await expect(page.getByRole("button", { name: /Conditioning \/ carry finisher/i })).toBeVisible();
    await expect(page.getByTestId("completed-today")).toContainText("session done today");
    await expect(page.getByText("session done today", { exact: false })).toHaveCount(1);
  });

  test("rest timer is contextual and can be skipped without losing set data", async ({ page }) => {
    const restAlertRequests: Record<string, unknown>[] = [];
    await page.route("**/api/training/rest-alert", async (route) => {
      if (route.request().method() === "GET") {
        await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true, supported: false, publicKey: "" }) });
        return;
      }
      const payload = route.request().postDataJSON() as Record<string, unknown>;
      restAlertRequests.push(payload);
      await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true, queued: payload.action === "schedule" }) });
    });
    await importBackup(page, "demo-strength-ready-user");
    await page.evaluate(() => {
      const voiceLines: string[] = [];
      class MockNotification {
        static permission = "default";
        static requestPermission = async () => {
          MockNotification.permission = "granted";
          return "granted";
        };
      }
      class MockUtterance {
        text: string;
        volume = 1;
        rate = 1;
        pitch = 1;
        constructor(text: string) {
          this.text = text;
        }
      }
      Object.defineProperty(window, "Notification", { value: MockNotification, configurable: true });
      Object.defineProperty(window, "SpeechSynthesisUtterance", { value: MockUtterance, configurable: true });
      Object.defineProperty(window, "speechSynthesis", {
        value: { cancel: () => undefined, resume: () => undefined, speak: (utterance: MockUtterance) => voiceLines.push(utterance.text) },
        configurable: true
      });
      Object.defineProperty(window, "__restVoiceLines", { value: voiceLines, configurable: true });
    });
    await gotoTab(page, "Profile");
    await page.getByRole("button", { name: "Settings", exact: true }).click();
    const deviceSettings = page.locator("details").filter({ hasText: "Alerts and screen" });
    await openDetails(deviceSettings);
    await deviceSettings.getByLabel("Rest alerts").check();
    await expect(deviceSettings.getByLabel("Keep screen awake")).toBeChecked();
    await expect(deviceSettings.getByLabel("Lock workout to portrait")).toBeChecked();
    await deviceSettings.getByLabel("Alert volume").fill("65");
    await deviceSettings.getByRole("button", { name: "Tones", exact: true }).click();
    await expect(deviceSettings.getByRole("button", { name: "Tones", exact: true })).toHaveAttribute("aria-pressed", "true");
    await deviceSettings.getByRole("button", { name: "Test alerts" }).click();
    await expect(deviceSettings).toContainText(/testing tones|audio|notifications/i);
    await expect.poll(() => page.evaluate(() => (window as typeof window & { __restVoiceLines?: string[] }).__restVoiceLines ?? [])).toHaveLength(0);
    await deviceSettings.getByRole("button", { name: "Voice", exact: true }).click();
    await expect(deviceSettings.getByRole("button", { name: "Voice", exact: true })).toHaveAttribute("aria-pressed", "true");
    await deviceSettings.getByRole("button", { name: "Test alerts" }).click();
    await expect.poll(() => page.evaluate(() => (window as typeof window & { __restVoiceLines?: string[] }).__restVoiceLines ?? [])).toContain("10 seconds remaining");
    await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem("ssk-training-device-preferences") ?? "{}") as { restAlertStyle?: string })).toMatchObject({ restAlertStyle: "voice" });
    await gotoTab(page, "Dashboard");
    await openTodayPlan(page);
    await completeReadinessCheckIn(page, { sleep: 5, soreness: 1, focus: 5, stress: 1, pain: false });
    await acceptWorkoutDraft(page);

    const benchCard = await openExercise(page, "Bench press");
    await logExerciseSet(page, "Bench press", { weightKg: 100, reps: 6, rir: 2 });
    const restTimer = page.getByTestId("sticky-rest-timer");
    await expect(restTimer).toContainText("Bench press set 1");
    await restTimer.getByRole("button", { name: "Show rest controls" }).click();
    await expect(restTimer).toContainText(/Heavy strength set|longer rest|force output/i);
    await expect(restTimer).toContainText(/Voice|Pings|Rest alerts|countdown|locked-screen/i);
    await expect(page.getByTestId("sticky-rest-timer")).toContainText("Bench press set 1");

    await expect.poll(() => restAlertRequests.filter((request) => request.action === "schedule").length).toBe(1);
    await restTimer.getByRole("button", { name: "Pause" }).click();
    await restTimer.getByRole("button", { name: "Resume" }).click();
    await expect.poll(() => restAlertRequests.filter((request) => request.action === "schedule").length).toBe(2);
    await restTimer.getByRole("button", { name: "Add 30 sec" }).click();
    await expect.poll(() => restAlertRequests.filter((request) => request.action === "schedule").length).toBe(3);
    const schedules = restAlertRequests.filter((request) => request.action === "schedule");
    expect(new Set(schedules.map((request) => request.id)).size).toBe(3);
    expect(new Set(schedules.map((request) => request.timerKey)).size).toBe(1);
    expect(Date.parse(String(schedules[2].dueAt))).toBeGreaterThan(Date.parse(String(schedules[1].dueAt)));

    await expect(page.getByTestId("sticky-rest-timer")).toBeVisible();
    await skipActiveRest(page);
    await expect(page.getByTestId("sticky-rest-timer")).toHaveCount(0);
    await expect(benchCard.locator(".training-compact-set-row")).toHaveCount(1);
  });

  test("workout timing matches actual rest and shortens only the non-competing transition", async ({ page }, testInfo) => {
    await page.route("**/api/training/next-set", async (route) => {
      const request = (route.request().postDataJSON() as { request: { deterministic: Record<string, unknown> } }).request;
      await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true, configured: false, response: { ...request.deterministic, source: "rules" } }) });
    });
    await importBackup(page, "demo-strength-ready-user");
    await page.evaluate(() => localStorage.setItem("ssk-training-active-workout", JSON.stringify({
      id: "timing-check", date: new Date().toISOString(), title: "Timing check", blockId: "cutRecomp", sessionType: "full body", completed: false, durationMin: 999, estimatedDurationMin: 999,
      exercises: [
        { id: "timing-bench", exerciseId: "bench-press", plannedSets: 2, targetRepRange: [6, 6], targetRir: 3, targetRpe: 7, trainingFocus: "strength", restSeconds: 180, sets: [] },
        { id: "timing-legs", exerciseId: "leg-extension", plannedSets: 1, targetRepRange: [10, 10], targetRir: 3, targetRpe: 7, trainingFocus: "hypertrophy", restSeconds: 90, sets: [] }
      ]
    })));
    await page.evaluate(() => localStorage.setItem("spark-chosen-workout", "timing-check"));
    await page.reload();
    await gotoTab(page, "Workout");
    // Before the start the briefing shows the plan (the header and Tools appear once the workout starts).
    const briefing = page.getByTestId("session-briefing");
    await expect(briefing).toContainText("2 exercises");
    await expect(briefing).not.toContainText("999");
    await page.getByRole("button", { name: "Start workout", exact: true }).click();
    await expect(page.locator(".training-workout-heading")).toContainText(/2 exercises.*estimated \d+ min/);
    await expect(page.locator(".training-workout-heading")).not.toContainText("999");
    await openDetails(page.locator("header.training-workout-heading > .training-workout-tools"));
    await expect(page.getByRole("definition")).toHaveCount(4);
    await expect(page.getByLabel("Planned time breakdown")).toContainText("Changeovers");
    await page.screenshot({ path: testInfo.outputPath("workout-time-breakdown.png") });
    await page.getByRole("button", { name: "I'm done with warmup" }).click();
    await logExerciseSet(page, "Bench press", { weightKg: 60, reps: 6, rir: 3 });
    const timerDuration = () => page.evaluate(() => JSON.parse(localStorage.getItem("ssk-training-active-rest-timer") ?? "null")?.durationSec as number | undefined);
    await expect.poll(timerDuration).toBe(180);
    await logExerciseSet(page, "Bench press", { weightKg: 60, reps: 6, rir: 3 });
    await expect.poll(timerDuration).toBeLessThanOrEqual(75);
    await expect.poll(timerDuration).toBeGreaterThanOrEqual(45);
    const timer = page.getByTestId("sticky-rest-timer");
    await timer.getByRole("button", { name: "Show rest controls" }).click();
    await expect(timer).toContainText("Non-competing muscles next");
    await skipActiveRest(page);
    await page.locator(".training-flow-timeline").getByRole("button", { name: /Leg extension/ }).click();
    const legCard = page.getByTestId("exercise-card-leg-extension");
    await openSetComposer(legCard, 1);
    await legCard.getByLabel("Set 1 reps", { exact: true }).fill("10");
    await legCard.getByRole("button", { name: "Save set 1", exact: true }).click();
    await expect(page.getByTestId("sticky-rest-timer")).toHaveCount(0);
    await expect.poll(timerDuration).toBeUndefined();
  });

  test("machine taken button is clear and substitution keeps logged sets", async ({ page }) => {
    await importBackup(page, "demo-strength-ready-user");
    await acceptWorkoutDraft(page);

    const card = await openExercise(page, "Bench press");
    await logExerciseSet(page, "Bench press", { weightKg: 100, reps: 6, rir: 2 });
    await card.locator(".training-exercise-help > summary").click();
    await expect(card.getByTestId("machine-taken-bench-press")).toBeVisible();
    await card.getByTestId("machine-taken-bench-press").click();
    const picker = page.getByTestId("exercise-picker-modal");
    await expect(picker).toBeVisible();
    await expect(picker.getByTestId("exercise-picker-tab-similar")).toHaveAttribute("aria-selected", "true");
    const firstSubstitution = picker.locator("button.training-picker-option:not(:disabled)").first();
    const substitutionName = (await firstSubstitution.locator("strong").innerText()).trim();
    await firstSubstitution.click();
    await expect(picker).toHaveCount(0);
    const swappedCard = page.locator(".training-exercise-card").filter({ has: page.getByRole("heading", { name: substitutionName }) });
    await expect(swappedCard.locator(".training-compact-set-row")).toHaveCount(0);
    const swapState = await page.evaluate(() => JSON.parse(localStorage.getItem("ssk-training-active-workout") ?? "{}"));
    const originalBench = swapState.exercises.find((entry: { exerciseId: string }) => entry.exerciseId === "bench-press");
    expect(originalBench.sets[0].weightKg).toBe(100);
    expect(originalBench.sets[0].completedAt).toBeTruthy();

    await openDetails(page.locator(".training-workout-heading .training-workout-tools"));
    await page.getByTestId("add-exercise").click();
    const addPicker = page.getByTestId("exercise-picker-modal");
    await expect(addPicker).toBeVisible();
    await addPicker.getByTestId("exercise-picker-tab-all").click();
    await addPicker.getByLabel("Search exercises").fill("farmer");
    await addPicker.getByTestId("exercise-picker-option-farmer-s-walk").click();
    await expect(addPicker).toHaveCount(0);
    await expect(page.locator(".training-flow-timeline").getByRole("button", { name: /Farmer's walk/i })).toBeVisible();
  });

  test("dropset caution appears for heavy and non-dropset exercises", async ({ page }) => {
    await importBackup(page, "demo-strength-ready-user");
    await acceptWorkoutDraft(page);

    const heavyCard = page.locator(".training-exercise-card").first();
    await expect(heavyCard).toBeVisible();
    await openSetComposer(heavyCard, 1);
    await openDetails(heavyCard.locator(".training-set-options"));
    await heavyCard.getByLabel("Set 1 type").selectOption("dropset");
    await heavyCard.getByLabel("Set 1 reps", { exact: true }).fill("5");
    await heavyCard.getByLabel("Set 1 reps in reserve").fill("2");
    await expect(heavyCard.locator(".training-set-warning")).toBeVisible();

    const facePullButton = page.locator(".training-flow-timeline").getByRole("button", { name: /Face pull/i });
    if (await facePullButton.count()) {
      await logExerciseSet(page, "Face pull", { weightKg: 25, reps: 18, rir: 2, type: "dropset" });
      const accessoryCard = page.getByTestId("exercise-card-face-pull");
      await expect(accessoryCard.getByTestId("compact-set-1")).toContainText("25 kg x 18");
      await expect(accessoryCard.locator(".training-set-warning")).toBeVisible();
    }
  });

  test("cardio, sauna/cold, and heatmap guidance persist without filling heatmap from recovery logs", async ({ page }) => {
    await importBackup(page, "fresh-user");

    await logCardio(page, { minutes: 25, intensity: "easy" });
    await logSaunaCold(page);
    await expect(page.getByText("Hydrate after sauna")).toHaveCount(0);

    await gotoTab(page, "Heatmap");
    await expectMuscleHeatmapRegion(page, "chest", "undertrained");

    await gotoTab(page, "Dashboard");
    await openTodayPlan(page);
    const todayLog = page.getByTestId("completed-today");
    await expect(todayLog).toBeVisible();
    await expect(todayLog).toContainText("Crosstrainer");
    await expect(todayLog).toContainText("recovery");
  });

  test("quick log supports rowing, stair climber, and SkiErg with human labels", async ({ page }) => {
    await importBackup(page, "fresh-user");
    await expect(page.getByTestId("completed-today")).toHaveCount(0);

    const quickLog = page.locator(".training-quick-log");
    await openDetails(quickLog);
    const cardio = quickLog.locator("article").first();
    await cardio.getByLabel("Cardio type").selectOption("rowing");
    await expect(cardio.getByLabel("Rowing distance in meters")).toBeVisible();
    await cardio.getByLabel("Rowing distance in meters").fill("2000");
    await cardio.getByRole("button", { name: "Log cardio" }).click();
    for (const type of ["stairClimber", "skiErg"]) {
      await cardio.getByLabel("Cardio type").selectOption(type);
      if (type === "skiErg") await cardio.getByLabel("SkiErg distance in meters").fill("1000");
      else await cardio.getByLabel("Cardio minutes").fill("15");
      await cardio.getByRole("button", { name: "Log cardio" }).click();
    }

    const todayLog = page.getByTestId("completed-today");
    await expect(todayLog).toContainText("Rowing");
    await expect(todayLog).toContainText("2000 m");
    await expect(todayLog).toContainText("Stair climber");
    await expect(todayLog).toContainText("SkiErg");
  });

  test("guided cardio logs effort instead of strength set fields", async ({ page }) => {
    await importBackup(page, "fresh-user");
    await completeReadinessCheckIn(page, { sleep: 5, soreness: 1, focus: 5, stress: 1, pain: true, time: 30 });
    await acceptWorkoutDraft(page);

    const cardioCard = await openExercise(page, "Crosstrainer easy");
    await expect(cardioCard).toContainText("cardio log");
    await expect(cardioCard).toContainText("Log one cardio effort when finished");
    await expect(cardioCard.getByRole("button", { name: "Duplicate last" })).toHaveCount(0);
    await expect(cardioCard.getByRole("button", { name: "Rest last" })).toHaveCount(0);
    await expect(cardioCard.getByRole("button", { name: "Suggest next set" })).toHaveCount(0);

    await expect(cardioCard.getByLabel("Cardio log 1 minutes")).toBeVisible();
    await cardioCard.locator(".training-cardio-details > summary").click();
    await expect(cardioCard.getByLabel("Cardio log 1 effort")).toHaveAttribute("type", "range");
    await expect(cardioCard.getByLabel("Set 1 load in kg")).toHaveCount(0);
    await cardioCard.getByLabel("Cardio log 1 minutes").fill("28");
    await cardioCard.getByLabel("Cardio log 1 watts").fill("180");
    await cardioCard.getByLabel("Cardio log 1 calories").fill("260");
    await cardioCard.getByRole("button", { name: "Save cardio log 1" }).click();
    await expect(cardioCard.getByTestId("compact-set-1")).toContainText("28 min");
    await expect(cardioCard.getByTestId("compact-set-1")).toContainText("180 W");
    await expect(cardioCard.getByTestId("compact-set-1")).toContainText("260 kcal");
  });

  test("fatigue-heavy lower fixture protects overworked muscles", async ({ page }) => {
    await importBackup(page, "fatigue-heavy-lower-user");

    await openDashboardSignals(page);
    await expect(page.getByText("Resting today")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Go easy here" })).toBeVisible();
    await gotoTab(page, "Heatmap");
    const selector = page.locator(".training-heatmap__control-disclosure");
    await expect(selector).toBeVisible();
    await expect(selector).toHaveJSProperty("open", false);
    await expect(page.locator(".training-heatmap-hard-sets")).toBeVisible();
    await openDetails(selector);
    await page.getByTestId("heatmap-region-quads").click();
    await expect(page.getByTestId("heatmap-region-quads")).toHaveAttribute("data-status", /highFatigue|overdoing/);
    await expect(page.locator(".training-heatmap__readout")).toContainText("Quads");
  });

  test("AI success changes the review draft and AI failure uses fallback copy", async ({ page }) => {
    await mockAiCoachSuccess(page);
    await importBackup(page, "demo-strength-ready-user");

    const generateButton = page.getByTestId("generate-ai-plan");
    const startButton = page.getByTestId("choose-workout");
    await expect(generateButton).toBeVisible();
    await expect(startButton).toBeVisible();
    const generateBox = await generateButton.boundingBox();
    const startBox = await startButton.boundingBox();
    expect(generateBox?.y ?? 0).toBeLessThan(startBox?.y ?? 0);

    await openPlanDetails(page);
    await generateButton.click();
    // A ready plan opens the full-screen review; close it to read the plan card and the details.
    await expect(page.getByTestId("ai-review")).toBeVisible({ timeout: 10_000 });
    await expect(page.locator("dialog.training-ai-preparation[open]")).toContainText("AI Upper Strength");
    await closeAiReview(page);
    await expect(page.getByText(/AI plan · high confidence/)).toBeVisible();
    await expect(page.locator(".training-workout-choice--ai").getByRole("heading", { name: "AI Upper Strength" })).toBeVisible();
    await expect(page.locator(".training-recommendation-main")).toContainText("Use a tighter upper-strength draft");
    await expect(page.getByText(/Incline dumbbell press/).first()).toBeVisible();
    await page.getByTestId("choose-workout").click();
    await expect(page.getByTestId("workout-screen")).toBeVisible();
    await expect(page.getByTestId("session-briefing").getByRole("heading", { name: "AI Upper Strength" })).toBeVisible();
    await expect(page.locator(".training-workout-heading")).toContainText("upper strength");
    await expect(page.getByTestId("session-briefing").locator(".training-briefing__plan")).toContainText(/Incline dumbbell press/i);

    await page.unroute("**/api/training/coach");
    await mockAiCoachFailure(page);
    await page.reload();
    await gotoTab(page, "Dashboard");
    await openTodayPlan(page);
    await expect(page.getByTestId("adaptive-coach")).toBeVisible();
    await openPlanDetails(page);
    await page.getByTestId("generate-ai-plan").click();
    await expect(page.getByTestId("adaptive-coach").getByText(/E2E forced AI failure.*prebuilt plan stayed active/i).first()).toBeVisible();
    await expect(page.getByTestId("choose-workout")).toBeVisible();
  });

  test("AI studio shows preparation, supports workout browsing, and honors reduced motion", async ({ page }, testInfo) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    const completed = await readAiFixture("ai-success-response");
    let finishGeneration: (() => void) | undefined;
    const generationGate = new Promise<void>((resolve) => { finishGeneration = resolve; });
    await page.route("**/api/training/coach", async (route) => {
      await generationGate;
      await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(completed) });
    });
    await importBackup(page, "demo-strength-ready-user");
    const placeholder = page.locator('.training-workout-choice[data-placeholder="true"]');
    await expect(placeholder).toBeVisible();
    await expect(placeholder).toContainText("Use AI to plan your workout");
    await expect(page.getByRole("tab", { name: "AI workout", exact: true })).toHaveAttribute("aria-selected", "true");
    await expect.poll(() => placeholder.locator("img").evaluate((image: HTMLImageElement) => image.complete && image.naturalWidth > 0)).toBe(true);
    await placeholder.screenshot({ path: testInfo.outputPath("ai-placeholder-card.png") });
    await page.getByRole("tab", { name: "AI workout", exact: true }).focus();
    await page.keyboard.press("ArrowRight");
    await expect(page.getByRole("tab", { name: "Prebuilt workout", exact: true })).toHaveAttribute("aria-selected", "true");
    await page.keyboard.press("Home");
    await expect(page.getByRole("tab", { name: "AI workout", exact: true })).toHaveAttribute("aria-selected", "true");
    await page.getByRole("button", { name: "Next workout", exact: true }).click();
    await expect(page.getByRole("tab", { name: "Prebuilt workout", exact: true })).toHaveAttribute("aria-selected", "true");
    await page.getByRole("tab", { name: "AI workout", exact: true }).click();
    await page.getByTestId("generate-ai-plan").click();
    const preparation = page.getByRole("dialog", { name: "Building your AI workout" });
    await expect(preparation).toBeVisible();
    await expect(preparation).toContainText("Building around you.");
    await expect(preparation.locator(".training-ai-preparation__mark")).toHaveCSS("animation-name", "none");
    await page.screenshot({ path: testInfo.outputPath("ai-preparation.png") });
    finishGeneration?.();
    // Reduced motion: a brief "done", then the full-screen review; closing it shows the page.
    await expect(page.getByTestId("ai-review")).toBeVisible({ timeout: 10_000 });
    await closeAiReview(page);
    await expect(preparation).toBeHidden();
    const aiTab = page.getByRole("tab", { name: "AI workout", exact: true });
    await expect(aiTab).toHaveAttribute("aria-selected", "true");
    await expect(page.locator(".training-workout-choice--ai")).toHaveCSS("animation-name", "none");
    await page.locator(".training-workout-choice--ai").scrollIntoViewIfNeeded();
    await page.screenshot({ path: testInfo.outputPath("ai-workout-card.png") });
    await page.getByRole("button", { name: "Next workout", exact: true }).click();
    await expect(page.getByRole("tab", { name: "Prebuilt workout", exact: true })).toHaveAttribute("aria-selected", "true");
    await aiTab.click();
    await expect(aiTab).toHaveAttribute("aria-selected", "true");
    await page.getByTestId("choose-workout").click();
    await expect(page.getByTestId("workout-screen")).toBeVisible();
    await expect(page.locator(".training-workout-heading")).toContainText("AI Upper Strength");
  });

  test("set feedback stays compact, reaches the next-set coach, and survives reload", async ({ page }, testInfo) => {
    let captured: Record<string, unknown> | undefined;
    await page.route("**/api/training/next-set", async (route) => {
      const body = route.request().postDataJSON() as Record<string, unknown>;
      captured = body.request as Record<string, unknown>;
      await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true, configured: true, response: { ...(captured.deterministic as Record<string, unknown>), source: "ai" } }) });
    });
    await importBackup(page, "demo-strength-ready-user");
    await acceptWorkoutDraft(page);
    const card = page.locator(".training-exercise-card--active");
    await openSetComposer(card, 1);
    const feedback = page.getByTestId("rest-float").getByTestId("after-set-feedback");
    await expect(feedback).toHaveCount(0);
    await card.getByLabel("Set 1 load in kg", { exact: true }).fill("40");
    await card.getByLabel("Set 1 reps", { exact: true }).fill("6");
    await card.getByRole("button", { name: "Save set 1", exact: true }).click();
    // The compact rating sits in the rest float; Save itself asks for nothing (user UX 2026-11-16).
    await expect(feedback.getByRole("button", { pressed: true })).toHaveCount(0);
    await feedback.getByRole("button", { name: /difficulty 5: Brutal/ }).click();
    await page.screenshot({ path: testInfo.outputPath("set-feedback.png") });
    await expect.poll(() => (captured?.currentSets as Array<{ feedback?: unknown }> | undefined)?.[0]?.feedback).toEqual({ difficulty: 5 });
    const sets = captured?.currentSets as Array<Record<string, unknown>>;
    expect(sets[0].feedback).toEqual({ difficulty: 5 });
    const deterministic = captured?.deterministic as Record<string, unknown>;
    expect(deterministic.recommendedWeightKg).toBeLessThanOrEqual(40);
    // 2026-12-03: Brutal on a max-strength set with every rep made is on target: hold the load, keep the reserve.
    expect(deterministic.targetRir).toBeGreaterThanOrEqual(1);
    const suggestion = page.getByTestId("rest-float").locator(".training-next-set-panel");
    await expect(suggestion).toHaveAttribute("data-source", "ai");
    await expect(feedback).toHaveCount(0);
    await expect(suggestion.getByRole("button", { name: "Apply", exact: true })).toBeEnabled();
    await suggestion.getByRole("button", { name: "Apply", exact: true }).click();
    await expect(card.getByLabel("Set 2 load in kg", { exact: true })).toBeVisible();
    const active = await page.evaluate(() => JSON.parse(localStorage.getItem("ssk-training-active-workout") ?? "{}"));
    expect(active.exercises.flatMap((entry: { sets: { completedAt?: string }[] }) => entry.sets).filter((set: { completedAt?: string }) => set.completedAt)).toHaveLength(1);
    await page.reload();
    await expect(card.getByTestId("compact-set-1")).toContainText("5/5 Brutal");
    await card.getByTestId("compact-set-1").getByRole("button", { name: /Edit/ }).click();
    await card.locator(".training-saved-set-feedback > summary").click();
    await expect(card.locator(".training-saved-set-feedback").getByRole("button", { name: /difficulty 5: Brutal/ })).toHaveAttribute("aria-pressed", "true");
  });

  test("sickness check-in persists and reaches AI with calm non-cardio fallback", async ({ page }) => {
    let payload: Record<string, unknown> | undefined;
    await page.route("**/api/training/coach", async (route) => {
      payload = route.request().postDataJSON() as Record<string, unknown>;
      await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true, configured: true, response: { source: "rules", fallback: true, message: "AI unavailable; using the prebuilt plan." } }) });
    });
    await importBackup(page, "demo-strength-ready-user");
    await completeReadinessCheckIn(page, { illness: 4 });
    await expect(page.getByTestId("edit-check-in")).toContainText("Recovering from illness");
    await page.getByTestId("generate-ai-plan").click();
    await expect(page.locator(".training-studio-notice")).toHaveText("AI unavailable; using the prebuilt plan.");
    const request = payload?.request as Record<string, unknown>;
    expect((request.readiness as Record<string, unknown>).illnessLevel).toBe(4);
    const draft = request.deterministicDraft as Record<string, unknown>;
    expect(draft.sessionType).toBe("recovery");
    await page.reload();
    await openTodayPlan(page);
    await expect(page.getByTestId("edit-check-in")).toContainText("Recovering from illness");
    await expect(page.locator('.training-workout-choice[data-source="rules"]').first()).toContainText("recovery");
  });

  test("changing illness before choosing invalidates an older AI strength draft", async ({ page }) => {
    await mockAiCoachSuccess(page);
    await importBackup(page, "demo-strength-ready-user");
    await page.getByTestId("generate-ai-plan").click();
    await expect(page.getByRole("tab", { name: "AI workout", exact: true })).toBeVisible();
    await closeAiReview(page);
    await openReadiness(page);
    await page.getByRole("tab", { name: "Body signals", exact: true }).click();
    const illness = page.getByTestId("readiness-illness");
    await illness.focus();
    await page.keyboard.press("Home");
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("ArrowRight");
    await page.getByTestId("save-readiness").click();
    await expect(page.getByTestId("workout-screen")).toHaveCount(0);
    await expect(page.locator('.training-workout-choice[data-placeholder="true"]')).toContainText("Use AI to plan your workout");
    await page.getByRole("tab", { name: "Prebuilt workout", exact: true }).click();
    await expect(page.locator('.training-workout-choice[data-source="rules"]').first()).toContainText("Rest today");
  });

  test("Terra background plan reports progress, polls, and validates before ready", async ({ page }) => {
    const completed = await readAiFixture("ai-success-response");
    let polls = 0;
    await page.route("**/api/training/coach", async (route) => {
      const payload = route.request().postDataJSON() as { jobId?: string };
      if (!payload.jobId) {
        await route.fulfill({ status: 202, contentType: "application/json", body: JSON.stringify({ ok: true, configured: true, job: { id: "resp-terra-e2e", status: "queued" } }) });
        return;
      }
      polls += 1;
      expect(route.request().headers()["x-training-ai-poll"]).toBe("1");
      await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(completed) });
    });

    await importBackup(page, "demo-strength-ready-user");
    await openPlanDetails(page);
    await page.getByTestId("generate-ai-plan").click();
    await expect(page.locator(".training-ai-progress").first()).toContainText("Queued");
    await expect(page.getByTestId("ai-review")).toBeVisible({ timeout: 10_000 });
    expect(polls).toBe(1);
  });

  test("rejected AI draft can still be selected with a manual override", async ({ page }) => {
    const response = await readAiFixture("ai-success-response");
    const rejectedResponse = JSON.parse(JSON.stringify(response)) as Record<string, unknown>;
    const body = rejectedResponse.response as Record<string, unknown>;
    body.requiresUserOverride = true;
    body.rejectedDraftIssue = "excessive_low_day_volume";
    body.message = "AI suggested too much work for a low day, so the prebuilt plan stayed active. You can still choose this AI draft manually if you want to accept that tradeoff.";
    body.warnings = [body.message];

    await page.route("**/api/training/coach", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(rejectedResponse)
      });
    });

    await importBackup(page, "demo-strength-ready-user");
    await openPlanDetails(page);
    await page.getByTestId("generate-ai-plan").click();
    await expect(page.getByText("AI draft rejected · manual override")).toBeVisible();
    await expect(page.getByText("Rejected AI draft preview")).toBeVisible();
    await expect(page.getByRole("button", { name: "Use AI plan anyway" })).toBeVisible();
    await openDetails(page.locator(".training-start-options"));
    await expect(page.getByRole("button", { name: "Use prebuilt plan" })).toBeVisible();

    await page.getByRole("button", { name: "Use AI plan anyway" }).click();
    await expect(page.getByTestId("workout-screen")).toBeVisible();
    await expect(page.getByTestId("session-briefing").locator(".training-briefing__plan")).toContainText(/Incline dumbbell press/i);
  });

  test("safety-blocked AI drafts stay visible without allowing them to start", async ({ page }, testInfo) => {
    const response = await readAiFixture("ai-success-response");
    const body = response.response as Record<string, unknown>;
    body.previewOnly = true;
    body.requiresUserOverride = false;
    body.rejectedDraftIssue = "unsafe_entry_progression";
    body.message = "The load exceeds today's safe limit. This draft is shown for review, but cannot be started.";
    const requests: Array<Record<string, unknown>> = [];
    await page.route("**/api/training/coach", async (route) => {
      requests.push((route.request().postDataJSON() as { request: Record<string, unknown> }).request);
      await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(response) });
    });
    await importBackup(page, "demo-strength-ready-user");
    await page.getByTestId("generate-ai-plan").click();
    const card = page.locator(".training-workout-choice--ai");
    await expect(card).toContainText("AI Upper Strength");
    await expect(card).toContainText("cannot be started");
    await expect(page.getByTestId("choose-workout")).toBeDisabled();
    await expect(page.getByRole("button", { name: "Use AI plan anyway", exact: true })).toHaveCount(0);
    await card.screenshot({ path: testInfo.outputPath("ai-review-only-card.png") });
    delete body.workoutDraft;
    body.rejectedWorkoutPreview = { title: "AI proposal needs revision", sessionType: "full body", exercises: [{ name: "Unknown movement (not in library)", prescription: "2 x 8-12" }] };
    body.rejectedDraftIssue = "unknown_exercise_id";
    await page.getByTestId("generate-ai-plan").click();
    await expect(card).toContainText("AI proposal needs revision");
    await expect(card).toContainText("Unknown movement (not in library)");
    expect(requests[1]?.userRequest).toContain("unsafe_entry_progression");
    await expect(page.getByTestId("choose-workout")).toBeDisabled();
    await page.getByRole("button", { name: "Next workout", exact: true }).click();
    await expect(page.getByTestId("choose-workout")).toBeEnabled();
    await page.getByTestId("choose-workout").click();
    await expect(page.getByTestId("workout-screen")).toBeVisible();
    await expect(page.locator(".training-workout-heading")).not.toContainText("AI Upper Strength");
  });

  test("AI context contract sends compact personal coach payload", async ({ page }) => {
    const response = await readAiFixture("ai-success-response");
    let payload: Record<string, unknown> | undefined;
    await page.route("**/api/training/coach", async (route) => {
      payload = route.request().postDataJSON() as Record<string, unknown>;
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(response)
      });
    });

    await importBackup(page, "demo-strength-ready-user");
    await openPlanDetails(page);
    await page.getByTestId("generate-ai-plan").click();
    await expect(page.getByText(/AI plan · high confidence/)).toBeVisible();
    expect(payload).toBeTruthy();
    expect(payload?.timeoutMs).toBe(20000);
    const request = payload?.request as Record<string, unknown>;
    expect(request.staticUserContext).toBeTruthy();
    expect(request.currentCycle).toBeTruthy();
    expect(request.todayState).toBeTruthy();
    expect(request.recentSummary).toBeTruthy();
    const recentSummary = request.recentSummary as Record<string, unknown>;
    expect(recentSummary.trainingContext).toBeTruthy();
    const trainingContext = recentSummary.trainingContext as Record<string, unknown>;
    expect(trainingContext.cardio).toBeTruthy();
    expect(trainingContext.returnRamp).toBeTruthy();
    expect(trainingContext.pain).toBeTruthy();
    expect(request.localDecision).toBeTruthy();
    expect(request.deterministicDraft).toBeTruthy();
    expect(Array.isArray(request.availableExerciseCatalog)).toBeTruthy();
    expect((request.availableExerciseCatalog as unknown[]).length).toBeGreaterThan(10);
    expect(request.userRequest).toBeTruthy();
    expect(JSON.stringify(payload)).not.toContain("OPENAI_API_KEY");
    expect(((request.recentWorkouts as unknown[]) ?? []).length).toBeLessThanOrEqual(14);
  });

  test("coach chat answers live questions without saving sets", async ({ page }) => {
    const payloads: Record<string, unknown>[] = [];
    await page.route("**/api/training/coach-chat", async (route) => {
      const payload = route.request().postDataJSON() as Record<string, unknown>;
      payloads.push(payload);
      const question = String((payload.request as { question?: string } | undefined)?.question ?? "").toLowerCase();
      const response = question.includes("elbow")
        ? {
            whatToDoNow: "Keep **elbows slightly in front** of the bar, wrists stacked, then press up and back to finish over mid-foot.",
            why: ["That keeps the **shoulder position** stronger without turning the rep into a backbend."],
            howHard: "Use a crisp technical load and stop with **1-3 reps in reserve**.",
            whatToAvoid: ["Sharp shoulder pain", "Hard low-back lean"],
            howToLog: "Log load, reps, RIR, and add a **technique note** if elbow position felt off.",
            cautions: ["Pain changes the plan."],
            followUpQuestion: null,
            shouldApplyAutomatically: false,
            source: "ai"
          }
        : {
            whatToDoNow: "Finish the **planned work**, but skip bonus sets today unless the next set feels clearly easy.",
            why: ["Tired days should bias toward clean work and recovery instead of proving extra volume."],
            howHard: "RPE 6-7, about **3 reps in reserve**.",
            whatToAvoid: ["Failure reps", "Adding hard sets because 2 sounds low"],
            howToLog: "Save the planned sets honestly with RIR and add a note if you stopped early.",
            cautions: ["Stop if form changes."],
            followUpQuestion: null,
            shouldApplyAutomatically: false,
            source: "ai"
          };

      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ ok: true, configured: true, response })
      });
    });

    await importBackup(page, "demo-strength-ready-user");
    const dashboardChat = page.getByTestId("coach-chat-panel").first();
    await expect(dashboardChat).toBeVisible();
    await openDetails(dashboardChat);
    await dashboardChat.getByLabel("Ask coach chat").fill("I don't feel that 2 sets are enough, but I'm tired. Should I keep going?");
    await dashboardChat.getByTestId("coach-chat-submit").click();
    await expect(dashboardChat).toContainText("Finish the planned work");
    await expect(dashboardChat).toContainText("RPE 6-7");
    await expect(dashboardChat).not.toContainText("**");

    expect(payloads).toHaveLength(1);
    const dashboardPayload = payloads[0];
    expect(JSON.stringify(dashboardPayload)).not.toContain("OPENAI_API_KEY");
    expect((dashboardPayload.request as { question?: string }).question).toContain("2 sets");
    expect(((dashboardPayload.request as { context?: { recentWorkouts?: unknown[] } }).context?.recentWorkouts ?? []).length).toBeLessThanOrEqual(14);

    await acceptWorkoutDraft(page);
    // In a workout the coach chat sits under Tools in the header.
    await openDetails(page.locator("header.training-workout-heading > .training-workout-tools"));
    const workoutChat = page.getByTestId("workout-screen").getByTestId("coach-chat-panel");
    await expect(workoutChat).toBeVisible();
    await expect(page.locator(".training-set-row")).toHaveCount(1);
    await expect(page.locator(".training-compact-set-row")).toHaveCount(0);

    await openDetails(workoutChat);
    await workoutChat.getByLabel("Ask coach chat").fill("How should my elbows be when I do my overhead presses?");
    await workoutChat.getByTestId("coach-chat-submit").click();
    await expect(workoutChat).toContainText("elbows slightly in front");
    await expect(workoutChat.getByText("shouldApplyAutomatically")).toHaveCount(0);
    await expect(workoutChat).not.toContainText("**");
    await expect(page.locator(".training-set-row")).toHaveCount(1);
    await expect(page.locator(".training-compact-set-row")).toHaveCount(0);

    expect(payloads).toHaveLength(2);
    const workoutPayload = payloads[1].request as { activeWorkout?: unknown; activeExerciseId?: string };
    expect(workoutPayload.activeWorkout).toBeTruthy();
    expect(workoutPayload.activeExerciseId).toBeTruthy();
  });

  test("library AI drafts and saves a custom exercise only after approval", async ({ page }) => {
    const payloads: Record<string, unknown>[] = [];
    await page.route("**/api/training/library-exercise", async (route) => {
      const payload = route.request().postDataJSON() as Record<string, unknown>;
      payloads.push(payload);
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          ok: true,
          configured: true,
          response: {
            exercise: {
              id: "custom-low-to-high-single-arm-cable-fly",
              name: "Low-to-high single-arm cable fly",
              category: "horizontal press",
              primaryMuscles: ["chest"],
              secondaryMuscles: ["frontDelts"],
              movementPattern: "horizontalPush",
              equipment: ["cable"],
              difficulty: "medium",
              goals: ["hypertrophy"],
              suitableForDropsets: true,
              suitableForSupersets: true,
              mainLift: false,
              suggestedRepRange: [10, 15],
              suggestedRestSeconds: [60, 90],
              substitutions: ["pec-deck", "bench-press"],
              techniqueCues: ["Keep shoulders down and back.", "Sweep from low cable toward upper chest.", "Stop before shoulder discomfort."],
              warnings: ["Avoid deep painful shoulder stretch."],
              riskLevel: "medium"
            },
            rationale: ["Good controlled chest isolation when pressing volume is already covered."],
            cautions: ["Keep this as moderate accessory work."],
            shouldSaveAutomatically: false,
            source: "ai"
          }
        })
      });
    });

    await importBackup(page, "demo-strength-ready-user");
    await gotoTab(page, "Library");
    await page.getByTestId("library-ai-open").click();
    const panel = page.getByTestId("library-ai-panel");
    await expect(panel).toBeVisible();
    await panel.getByTestId("library-ai-prompt").fill("Add a low-to-high single-arm cable fly for upper chest isolation.");
    await panel.getByTestId("library-ai-generate").click();

    await expect(panel.getByTestId("library-ai-draft")).toContainText("Low-to-high single-arm cable fly");
    await expect(page.locator(".training-library-list").getByText("Low-to-high single-arm cable fly")).toHaveCount(0);
    expect(payloads).toHaveLength(1);
    const request = payloads[0].request as Record<string, unknown>;
    expect((request.prompt as string)).toContain("low-to-high");
    expect(Array.isArray(request.availableExerciseCatalog)).toBeTruthy();
    expect((request.availableExerciseCatalog as unknown[]).length).toBeGreaterThan(10);
    expect(JSON.stringify(payloads[0])).not.toContain("OPENAI_API_KEY");

    await panel.getByTestId("library-ai-save").click();
    // Saving closes the sheet and shows the new exercise in the library.
    await expect(panel).toBeHidden();
    await expect(page.locator(".training-library-list").getByRole("button", { name: /Low-to-high single-arm cable fly/ })).toBeVisible();
    await expect(page.locator(".training-library-detail")).toContainText("Low-to-high single-arm cable fly");

    await page.reload();
    await expect(page.getByTestId("library-ai-open")).toBeVisible();
    await gotoTab(page, "Library");
    await page.locator(".training-search").fill("Low-to-high single-arm cable fly");
    await expect(page.locator(".training-library-list").getByRole("button", { name: /Low-to-high single-arm cable fly/ })).toBeVisible();
  });

  test("server-side AI validation fallback can be displayed without crashing", async ({ page }) => {
    await mockAiCoachSuccess(page, "ai-invalid-response");
    await importBackup(page, "demo-strength-ready-user");

    await openPlanDetails(page);
    await page.getByTestId("generate-ai-plan").click();
    await expect(page.getByTestId("adaptive-coach").getByText("AI unavailable; using the prebuilt plan.").first()).toBeVisible();
    await expect(page.getByTestId("choose-workout")).toBeVisible();
  });
});

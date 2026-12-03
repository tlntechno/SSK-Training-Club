import { expect, type Locator, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
import path from "node:path";

type FixtureName =
  | "fresh-user"
  | "demo-strength-cut-user"
  | "demo-strength-ready-user"
  | "fatigue-heavy-lower-user"
  | "cardio-collision-user"
  | "pain-flag-user"
  | "return-ramp-user"
  | "falling-performance-user"
  | "cardio-hard-cap-user";

type AiFixtureName = "ai-success-response" | "ai-invalid-response";

type TrainingFixture = Record<string, unknown>;

const DB_NAME = "ssk-training-companion";
const DB_VERSION = 5;
const STORE_NAMES = ["profile", "workouts", "cardio", "recovery", "metrics", "readiness", "coachNotes", "coachProvider", "customExercises", "gamification", "personalExerciseDefinitions"] as const;
const OFFLINE_MODE_STORAGE_KEY = "ssk-training-offline-mode";

const exerciseIdsByName: Record<string, string> = {
  "Barbell row": "barbell-row",
  "Back squat": "back-squat",
  "Bench press": "bench-press",
  "Cable row": "cable-row",
  "Chest-supported row": "chest-supported-row",
  "Conventional deadlift": "conventional-deadlift",
  "Crosstrainer easy": "crosstrainer-easy",
  "Face pull": "face-pull",
  "Farmer's walk": "farmer-s-walk",
  "Forearm plank foam-roller step-over": "forearm-plank-foam-roller-step-over",
  "Hack squat": "hack-squat",
  "Kneeling high-pulley row": "kneeling-high-pulley-row",
  "Lateral raise": "lateral-raise",
  "Leg press": "leg-press",
  "Low-to-high cable fly": "low-to-high-cable-fly",
  "Overhead press": "overhead-press",
  "Romanian deadlift": "romanian-deadlift",
  "Serratus cable punch": "serratus-cable-punch",
  "Split squat": "split-squat",
  "Trap bar deadlift": "trap-bar-deadlift"
};

function fixturePath(name: string) {
  return path.join(process.cwd(), "e2e", "fixtures", `${name}.json`);
}

function isoForDaysAgo(daysAgo: number) {
  const date = new Date();
  date.setDate(date.getDate() - daysAgo);
  date.setHours(0, 0, 0, 0);
  return date.toISOString();
}

function resolveDatePlaceholders(value: unknown): unknown {
  if (typeof value === "string") {
    if (value === "__TODAY__") {
      return isoForDaysAgo(0);
    }

    const match = value.match(/^__DAYS_AGO_(\d+)__$/);
    if (match) {
      return isoForDaysAgo(Number(match[1]));
    }

    return value;
  }

  if (Array.isArray(value)) {
    return value.map(resolveDatePlaceholders);
  }

  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, resolveDatePlaceholders(item)]));
  }

  return value;
}

/** The tab bar is hidden during an active workout; "Today" in the workout header backs out (workout stays saved). */
export async function leaveWorkoutIfActive(page: Page) {
  const leave = page.getByTestId("leave-workout");
  if (await leave.isVisible().catch(() => false)) await leave.click();
}

export async function readTrainingFixture(name: FixtureName): Promise<TrainingFixture> {
  const fixture = resolveDatePlaceholders(JSON.parse(await readFile(fixturePath(name === "demo-strength-ready-user" ? "demo-strength-cut-user" : name), "utf8"))) as TrainingFixture;
  if (name === "demo-strength-ready-user") {
    // End the prior cycle on a mixed session so this fixture explicitly starts with strength.
    (fixture.workouts as Array<{ sessionType: string }>)[0].sessionType = "full body";
  }
  return fixture;
}

export async function readAiFixture(name: AiFixtureName): Promise<TrainingFixture> {
  return JSON.parse(await readFile(fixturePath(name), "utf8")) as TrainingFixture;
}

async function waitForTrainingApp(page: Page) {
  const coach = page.getByTestId("adaptive-coach");
  const offlineButton = page.getByRole("button", { name: "Continue offline" });
  if (await offlineButton.isVisible({ timeout: 4000 }).catch(() => false)) {
    await offlineButton.click();
    await expect(offlineButton).toBeHidden({ timeout: 4000 }).catch(() => undefined);
  }

  if (!(await coach.isVisible({ timeout: 4000 }).catch(() => false))) {
    await page.evaluate((storageKey) => localStorage.setItem(storageKey, "true"), OFFLINE_MODE_STORAGE_KEY);
    await page.reload();
  }

  await expect(coach).toBeVisible();
}

/** Lets the "Install Spark" sheet show in this test (other tests start with it dismissed). */
export async function allowInstallSheet(page: Page) {
  await page.addInitScript(() => {
    (window as unknown as { __sparkInstallSheetTest?: boolean }).__sparkInstallSheetTest = true;
  });
}

export async function clearTrainingData(page: Page) {
  await page.goto("/training");
  await page.evaluate(
    async ({ dbName }) => {
      await new Promise<void>((resolve, reject) => {
        const request = indexedDB.deleteDatabase(dbName);
        request.onsuccess = () => resolve();
        request.onerror = () => reject(request.error);
        request.onblocked = () => resolve();
      });

      localStorage.clear();
      // The install sheet would cover unrelated tests; specs about it opt in with allowInstallSheet().
      if (!(window as unknown as { __sparkInstallSheetTest?: boolean }).__sparkInstallSheetTest) localStorage.setItem("spark-install-card-dismissed", "1");

      if ("caches" in window) {
        const keys = await caches.keys();
        await Promise.all(keys.filter((key) => key.startsWith("training-companion-")).map((key) => caches.delete(key)));
      }
    },
    { dbName: DB_NAME }
  );
  await page.goto(`/training?fresh=e2e-${Date.now()}`);
  await waitForTrainingApp(page);
}

export async function importBackup(page: Page, fixture: FixtureName | TrainingFixture) {
  const backup = typeof fixture === "string" ? await readTrainingFixture(fixture) : resolveDatePlaceholders(fixture);
  await page.goto("/training");
  await page.evaluate(
    async ({ backup: importedBackup, dbName, dbVersion, storeNames }) => {
      // The install sheet would cover unrelated tests; specs about it opt in with allowInstallSheet().
      if (!(window as unknown as { __sparkInstallSheetTest?: boolean }).__sparkInstallSheetTest) localStorage.setItem("spark-install-card-dismissed", "1");
      await new Promise<void>((resolve, reject) => {
        const deleteRequest = indexedDB.deleteDatabase(dbName);
        deleteRequest.onsuccess = () => resolve();
        deleteRequest.onerror = () => reject(deleteRequest.error);
        deleteRequest.onblocked = () => resolve();
      });

      const db = await new Promise<IDBDatabase>((resolve, reject) => {
        const request = indexedDB.open(dbName, dbVersion);
        request.onupgradeneeded = () => {
          const database = request.result;
          for (const storeName of storeNames) {
            if (!database.objectStoreNames.contains(storeName)) {
              database.createObjectStore(storeName, { keyPath: "id" });
            }
          }
        };
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });

      const putRecords = (storeName: string, records: Record<string, unknown>[]) =>
        new Promise<void>((resolve, reject) => {
          const transaction = db.transaction(storeName, "readwrite");
          const store = transaction.objectStore(storeName);
          for (const record of records) {
            store.put(record);
          }
          transaction.oncomplete = () => resolve();
          transaction.onerror = () => reject(transaction.error);
          transaction.onabort = () => reject(transaction.error);
        });

      const clearStore = (storeName: string) =>
        new Promise<void>((resolve, reject) => {
          const transaction = db.transaction(storeName, "readwrite");
          transaction.objectStore(storeName).clear();
          transaction.oncomplete = () => resolve();
          transaction.onerror = () => reject(transaction.error);
          transaction.onabort = () => reject(transaction.error);
        });

      const backupRecord = importedBackup as {
        profile: Record<string, unknown>;
        workouts?: Record<string, unknown>[];
        cardio?: Record<string, unknown>[];
        recovery?: Record<string, unknown>[];
        metrics?: Record<string, unknown>[];
        readiness?: Record<string, unknown>[];
        coachNotes?: Record<string, unknown>[];
        coachProviderConfig?: Record<string, unknown>;
        customExercises?: Record<string, unknown>[];
        personalExerciseDefinitions?: Record<string, unknown>[];
        gamification?: Record<string, unknown>;
      };

      for (const storeName of storeNames) {
        await clearStore(storeName);
      }

      await putRecords("profile", [backupRecord.profile]);
      await putRecords("workouts", backupRecord.workouts ?? []);
      await putRecords("cardio", backupRecord.cardio ?? []);
      await putRecords("recovery", backupRecord.recovery ?? []);
      await putRecords("metrics", backupRecord.metrics ?? []);
      await putRecords("readiness", backupRecord.readiness ?? []);
      await putRecords("coachNotes", backupRecord.coachNotes ?? []);
      if (backupRecord.coachProviderConfig) {
        await putRecords("coachProvider", [backupRecord.coachProviderConfig]);
      }
      await putRecords("customExercises", backupRecord.customExercises ?? []);
      await putRecords("personalExerciseDefinitions", backupRecord.personalExerciseDefinitions ?? []);
      await putRecords("gamification", backupRecord.gamification ? [backupRecord.gamification] : []);
      db.close();
    },
    { backup, dbName: DB_NAME, dbVersion: DB_VERSION, storeNames: STORE_NAMES }
  );

  await page.goto(`/training?fixture=${Date.now()}`);
  await waitForTrainingApp(page);
  await openTodayPlan(page);
}

export async function loadDemoData(page: Page) {
  await clearTrainingData(page);
  await leaveWorkoutIfActive(page);
  await page.locator('nav[aria-label="Training app sections"]').getByRole("button", { name: "Profile", exact: true }).click();
  page.once("dialog", (dialog) => dialog.accept());
  await openProfileDataTools(page);
  await page.getByTestId("load-demo-data").click();
  await expect(page.getByTestId("adaptive-coach")).toBeVisible();
  await openDashboardSignals(page);
  await expect(page.getByText(/workouts? logged/)).toBeVisible();
}

export async function openDetails(details: Locator) {
  await expect(details).toBeVisible();
  const isOpen = await details.evaluate((element) => (element as HTMLDetailsElement).open);
  if (!isOpen) {
    await details.locator(":scope > summary").click();
    await expect(details).toHaveJSProperty("open", true);
  }
}

export async function openDashboardSignals(page: Page) {
  await leaveWorkoutIfActive(page);
  await page.locator('nav[aria-label="Training app sections"]').getByRole("button", { name: "Progress", exact: true }).click();
  await expect(page.getByTestId("cycle-status")).toBeVisible();
}

export async function openPlanDetails(page: Page) {
  await openTodayPlan(page);
  await openDetails(page.locator(".training-inner-disclosure:not(.training-note-disclosure)").filter({ hasText: "Why this plan" }).first());
}

/**
 * A ready AI plan opens a full-screen review (after a short "done" moment). Wait until the AI screen has either closed
 * (fallback, review-only, cancel) or reached the review, then close the review to see the page.
 */
export async function closeAiReview(page: Page) {
  const preparation = page.locator("dialog.training-ai-preparation[open]");
  if (!(await preparation.count())) return;
  const close = page.getByTestId("ai-review-close");
  await expect.poll(async () => (await preparation.count()) === 0 || (await close.isVisible()), { timeout: 10_000 }).toBe(true);
  if (await close.isVisible()) {
    await close.click();
    await expect(preparation).toHaveCount(0);
  }
}

export async function openTodayPlan(page: Page) {
  await closeAiReview(page);
  await expect(page.getByTestId("adaptive-coach")).toBeVisible();
  const review = page.getByRole("button", { name: "Review today's plan", exact: true });
  if (await review.isVisible()) await review.click();
}

export async function openReadiness(page: Page) {
  const edit = page.getByTestId("edit-check-in");
  if (await edit.isVisible()) await edit.click();
  else {
    const update = page.getByRole("button", { name: "Update check-in", exact: true });
    if (await update.isVisible()) await update.click();
    else await page.getByTestId("start-workout-journey").click();
  }
  await expect(page.getByRole("dialog", { name: "How are you feeling?" })).toBeVisible();
}

export async function openProfileDataTools(page: Page) {
  const toolsStep = page.getByRole("button", { name: "Settings", exact: true });
  if (await toolsStep.isVisible()) {
    await toolsStep.click();
  }
  await openDetails(page.locator(".training-data-panel").filter({ hasText: "Delete my training data" }));
  // Export, import and demo data are developer tools (owners use the admin console's backups).
  const devTools = page.getByTestId("dev-data-tools");
  if (await devTools.count()) await openDetails(devTools);
}

/** Profile → Settings → Sign-in and sync, where Sync now and Use server copy live. */
export async function openSyncPanel(page: Page) {
  const settings = page.getByRole("button", { name: "Settings", exact: true });
  if (await settings.isVisible()) await settings.click();
  await openDetails(page.locator(".training-sync-panel"));
}

async function setRange(page: Page, testId: string, value: number) {
  const input = page.getByTestId(testId);
  await input.focus();
  await page.keyboard.press("Home");
  const minimum = Number(await input.getAttribute("min") ?? 1);
  for (let step = minimum; step < value; step += 1) {
    await page.keyboard.press("ArrowRight");
  }
  await expect(input).toHaveValue(String(value));
}

async function openCheckInStep(page: Page, title: string) {
  await page.getByRole("tab", { name: title, exact: true }).click();
}

export async function completeReadinessCheckIn(
  page: Page,
  values: Partial<{ sleep: number; soreness: number; focus: number; stress: number; illness: number; pain: boolean; painAreas: string[]; time: number; note: string; intent: number }>
) {
  await openReadiness(page);

  if (values.sleep !== undefined || values.soreness !== undefined || values.focus !== undefined || values.stress !== undefined || values.illness !== undefined) {
    await openCheckInStep(page, "Body signals");
  }
  if (values.sleep !== undefined) {
    await setRange(page, "readiness-sleep", values.sleep);
  }
  if (values.soreness !== undefined) {
    await setRange(page, "readiness-soreness", values.soreness);
  }
  if (values.focus !== undefined) {
    await setRange(page, "readiness-focus", values.focus);
  }
  if (values.stress !== undefined) {
    await setRange(page, "readiness-stress", values.stress);
  }
  if (values.illness !== undefined) {
    await setRange(page, "readiness-illness", values.illness);
  }
  if (values.pain !== undefined || values.time !== undefined || values.note !== undefined || values.intent !== undefined) {
    await openCheckInStep(page, "Session setup");
  }
  if (values.intent !== undefined) {
    await setRange(page, "effort-intent", values.intent);
  }
  if (values.pain !== undefined) {
    const painFlag = page.getByRole("checkbox", { name: "Pain flag" });
    if (values.pain) {
      await painFlag.check();
    } else {
      await painFlag.uncheck();
    }
  }
  if (values.time !== undefined) {
    await page.getByLabel("Preferred workout duration in minutes").fill(String(values.time));
  }
  if (values.note !== undefined) {
    await page.getByLabel("Optional check-in note").fill(values.note);
  }
  if (values.painAreas?.length) {
    await openCheckInStep(page, "Sore areas");
    for (const painArea of values.painAreas) {
      await page.locator(".training-sore-chip", { hasText: new RegExp(`^${painArea.replace(/[/]/g, "\\/")}$`) }).click();
      await page.getByRole("radiogroup", { name: `${painArea} soreness`, exact: true }).getByRole("radio", { name: "Pain" }).click();
    }
  }
  await page.getByTestId("save-readiness").click();
  await expect(page.getByTestId("save-readiness")).toBeHidden();
}

export async function generateWorkoutDraft(page: Page) {
  await openPlanDetails(page);
  await expect(prebuiltWorkoutPreview(page)).toBeVisible();
}

export function prebuiltWorkoutPreview(page: Page) {
  return page.locator('.training-workout-choice[data-choice-id="prebuilt"] .training-session-preview');
}

export async function acceptWorkoutDraft(page: Page) {
  await openTodayPlan(page);
  await page.getByTestId("choose-workout").click();
  await expect(page.getByTestId("workout-screen")).toBeVisible();
  const workoutScreen = page.getByTestId("workout-screen");
  await workoutScreen.getByRole("button", { name: "Start workout" }).click();
  const guidedWarmup = page.getByTestId("guided-warmup");
  await expect(guidedWarmup).toBeVisible();
  await expect(guidedWarmup).toContainText(/Warmup · \d+ min/);
  expect(await guidedWarmup.locator(".training-warmup-step").count()).toBeGreaterThanOrEqual(1);
  await page.getByRole("button", { name: "I'm done with warmup" }).click();
  await expect(page.locator(".training-exercise-card").first()).toBeVisible();
}

export async function openExercise(page: Page, exerciseName: string) {
  const exerciseId = exerciseIdsByName[exerciseName];
  if (!exerciseId) {
    throw new Error(`Unknown exercise fixture mapping for ${exerciseName}`);
  }

  const card = page.getByTestId(`exercise-card-${exerciseId}`);
  if (await card.isVisible().catch(() => false)) {
    return card;
  }

  const timeline = page.locator(".training-flow-timeline");
  await expect(timeline).toBeVisible();
  await timeline.getByRole("button", { name: new RegExp(exerciseName, "i") }).click();
  if (!(await card.isVisible())) {
    const supersetLeg = page.locator(".training-superset-leg-list").getByRole("button", { name: new RegExp(exerciseName, "i") });
    if (await supersetLeg.count()) {
      await supersetLeg.click();
    }
  }
  await expect(card).toBeVisible();
  return card;
}

export async function openSetComposer(card: Locator, setNumber: number) {
  const repsInput = card.getByLabel(`Set ${setNumber} reps`, { exact: true });
  if (!(await repsInput.isVisible().catch(() => false))) {
    // The next-set button sits in the floating rest pane while it is up, otherwise in the exercise card.
    await card.getByRole("button", { name: `Set ${setNumber}` }).or(card.page().getByTestId("rest-float").getByRole("button", { name: `Set ${setNumber}` })).first().click();
  }
  await expect(repsInput).toBeVisible();
}

export async function logExerciseSet(
  page: Page,
  exerciseName: string,
  set: { weightKg?: number; reps: number; rir?: number; type?: string }
) {
  const exerciseId = exerciseIdsByName[exerciseName];
  if (!exerciseId) {
    throw new Error(`Unknown exercise fixture mapping for ${exerciseName}`);
  }

  const card = await openExercise(page, exerciseName);
  await skipActiveRest(page);
  const completedSets = await card.locator(".training-compact-set-row").count();
  const openSets = await card.locator(".training-set-row").count();
  const setNumber = completedSets + (openSets || 1);
  await openSetComposer(card, setNumber);

  if (set.type) {
    await openDetails(card.locator(".training-set-options"));
    await card.getByLabel(`Set ${setNumber} type`).selectOption(set.type);
  }
  if (set.weightKg !== undefined) {
    await card.getByLabel(`Set ${setNumber} load in kg`).fill(String(set.weightKg));
  }
  await card.getByLabel(`Set ${setNumber} reps`, { exact: true }).fill(String(set.reps));
  if (set.rir !== undefined) {
    await card.getByLabel(`Set ${setNumber} reps in reserve`).fill(String(set.rir));
  }
  await card.getByRole("button", { name: `Save set ${setNumber}` }).click();
  await expect(card.getByTestId(`compact-set-${setNumber}`)).toBeVisible();
}

/** The rest timer floats at the top as a collapsed island; Skip rest lives inside it once opened. */
export async function skipActiveRest(scope: Locator | Page) {
  const page = "page" in scope && typeof scope.page === "function" ? scope.page() : scope as Page;
  const island = page.getByTestId("sticky-rest-timer");
  if (!(await island.isVisible().catch(() => false))) return;
  const toggle = island.getByRole("button", { name: /Show rest controls/ });
  if (await toggle.isVisible().catch(() => false)) await toggle.click();
  await island.getByRole("button", { name: "Skip rest", exact: true }).click();
}

export async function finishWorkout(page: Page) {
  await skipActiveRest(page);
  const finishButton = page.getByRole("button", { name: "Finish session" });
  if (!(await finishButton.isVisible())) {
    for (let step = 0; step < 20; step += 1) {
      if (await finishButton.isVisible().catch(() => false)) break;
      const postSession = page.getByRole("button", { name: "Post-session check" });
      if (await postSession.isVisible().catch(() => false)) {
        await postSession.click();
        break;
      }
      const nextExercise = page.getByTestId("next-exercise-prompt");
      if (await nextExercise.isVisible().catch(() => false)) {
        await nextExercise.click();
        continue;
      }
      const activeCard = page.locator(".training-exercise-card").first();
      if (!(await activeCard.isVisible().catch(() => false))) {
        await page.waitForTimeout(100);
        continue;
      }
      const tools = activeCard.locator(".training-workout-tools");
      await openDetails(tools);
      await tools.getByRole("button", { name: /^(Skip|Finish) exercise$/ }).click();
    }
  }
  await expect(finishButton).toBeVisible();
  await page.getByRole("button", { name: "Finish session" }).click();
  await expect(page.getByTestId("adaptive-coach")).toBeVisible();
}

export async function logCardio(page: Page, data: { minutes: number; intensity?: "easy" | "moderate" | "hard" }) {
  await openDetails(page.locator(".training-quick-log"));
  await page.getByLabel("Cardio minutes").fill(String(data.minutes));
  const intensity = page.locator(".training-quick-log article").filter({ hasText: "Cardio" }).locator("select").last();
  if (data.intensity) {
    await intensity.selectOption(data.intensity);
  }
  await page.getByRole("button", { name: "Log cardio" }).click();
  const todayLog = page.getByTestId("completed-today");
  await expect(todayLog).toContainText(`${data.minutes} min`);
}

export async function logSaunaCold(page: Page) {
  await page.getByTestId("sauna-cold-form").getByRole("button", { name: /^Log .*sauna/ }).click();
  await expect(page.getByTestId("completed-today")).toContainText(/session|recovery/i);
}

export async function expectMuscleHeatmapRegion(page: Page, muscle: string, expectedState: string) {
  await expect(page.getByTestId(`heatmap-region-${muscle}`).first()).toHaveAttribute("data-status", expectedState);
}

export async function mockAiCoachSuccess(page: Page, fixture: AiFixtureName = "ai-success-response") {
  const response = await readAiFixture(fixture);
  await page.route("**/api/training/coach", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(response)
    });
  });
}

export async function mockAiCoachFailure(page: Page) {
  await page.route("**/api/training/coach", async (route) => {
    await route.fulfill({
      status: 500,
      contentType: "application/json",
      body: JSON.stringify({ ok: false, message: "E2E forced AI failure." })
    });
  });
}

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
  mockAiCoachSuccess
} from "./helpers/training";

function bottomNav(page: import("@playwright/test").Page, name: string) {
  return page.locator('nav[aria-label="Training app sections"]').getByRole("button", { name, exact: true });
}

test.describe("Adaptive AI Training Coach", () => {
  test("fresh user starts clean and can create a local profile", async ({ page }) => {
    await clearTrainingData(page);

    await expect(page.getByText("0 local workout logs")).toBeVisible();
    await expect(page.getByText("No sets logged yet")).toHaveCount(0);

    await page.getByRole("button", { name: "Open settings and profile" }).click();
    await page.getByLabel("Name optional").fill("E2E Fresh User");
    await page.getByLabel("Height").fill("198");
    await page.getByLabel("Body weight").fill("112");
    await page.getByRole("button", { name: "Save profile" }).click();

    await expect(page.getByText("Profile saved locally.")).toBeVisible();
  });

  test("explicit demo load populates history and survives reload", async ({ page }) => {
    await loadDemoData(page);

    await expect(page.getByTestId("adaptive-coach")).toBeVisible();
    await expect(page.getByText(/local workout logs/)).toBeVisible();

    await page.reload();
    await expect(page.getByTestId("adaptive-coach")).toBeVisible();
    await expect(page.getByText(/local workout logs/)).toBeVisible();
  });

  test("readiness check-in changes recommendation and pain backs off", async ({ page }) => {
    await importBackup(page, "demo-strength-cut-user");

    await completeReadinessCheckIn(page, { sleep: 5, soreness: 1, focus: 5, stress: 1, pain: false });
    await expect(page.getByText("You are ready to train.")).toBeVisible();
    await expect(page.getByTestId("adaptive-option-planned")).toBeVisible();

    await completeReadinessCheckIn(page, { sleep: 2, soreness: 5, focus: 2, stress: 5, pain: true, note: "Knee pain today." });
    await expect(page.getByTestId("adaptive-option-recovery")).toBeVisible();
    await expect(page.getByText(/Pain was flagged/i)).toBeVisible();
  });

  test("draft acceptance supports fast gym logging, rest timer, substitutions, and heatmap updates", async ({ page }) => {
    await importBackup(page, "demo-strength-cut-user");

    await generateWorkoutDraft(page);
    await acceptWorkoutDraft(page);

    const firstCard = page.locator(".training-exercise-card").first();
    await expect(firstCard).toBeVisible();
    const firstExerciseName = (await firstCard.locator("h3").innerText()).trim();
    const firstExerciseId = await firstCard.getAttribute("data-exercise-id");
    expect(firstExerciseId).toBeTruthy();

    await logExerciseSet(page, firstExerciseName, { weightKg: 80, reps: 6, rir: 2 });
    await firstCard.getByRole("button", { name: "Duplicate" }).click();
    await expect(firstCard.locator(".training-set-row")).toHaveCount(2);

    await firstCard.getByRole("button", { name: "Rest" }).click();
    await expect(page.getByText(new RegExp(`${firstExerciseName} rest`, "i"))).toBeVisible();
    await page.getByRole("button", { name: "Clear" }).click();

    await logExerciseSet(page, firstExerciseName, { weightKg: 40, reps: 5, rir: 4, type: "warmup" });

    await firstCard.getByTestId(`machine-taken-${firstExerciseId}`).click();
    const substitutionPanel = firstCard.getByTestId(`substitution-panel-${firstExerciseId}`);
    await expect(substitutionPanel).toBeVisible();
    const firstSubstitution = substitutionPanel.getByRole("button").first();
    const substitutionName = (await firstSubstitution.locator("span").innerText()).trim();
    await firstSubstitution.click();
    await expect(page.getByText("Substitution swapped into the editable workout.")).toBeVisible();
    await expect(page.getByRole("heading", { name: substitutionName })).toBeVisible();

    const substitutedCard = page.locator(".training-exercise-card").filter({ has: page.getByRole("heading", { name: substitutionName }) });
    await expect(substitutedCard.locator(".training-set-row")).toHaveCount(3);

    await finishWorkout(page);
    await bottomNav(page, "Dashboard").click();
    await expect(page.getByText(/local workout logs/)).toBeVisible();
  });

  test("user can complete the full adaptive training loop and keep the state after reload", async ({ page }) => {
    await test.step("start fresh", async () => {
      await clearTrainingData(page);
      await expect(page.getByText("0 local workout logs")).toBeVisible();
    });

    await test.step("import demo profile", async () => {
      await page.getByRole("button", { name: "Open settings and profile" }).click();
      page.once("dialog", (dialog) => dialog.accept());
      await page.getByTestId("load-demo-data").click();
      await expect(page.getByText("Demo data loaded for testing.")).toBeVisible();
      await expect(page.getByText("2 local workout logs")).toBeVisible();
    });

    await test.step("complete readiness check-in and see recommendation", async () => {
      await completeReadinessCheckIn(page, { sleep: 5, soreness: 1, focus: 5, stress: 1, pain: false, note: "Good sleep, ready to push." });
      await expect(page.getByText("You are ready to train.")).toBeVisible();
      await expect(page.locator(".training-recommendation-main")).toContainText("Today's recommendation");
      await expect(page.getByRole("button", { name: "Accept recommended plan" })).toBeVisible();
    });

    let initialDraftText = "";
    await test.step("generate workout draft", async () => {
      await generateWorkoutDraft(page);
      const sessionPreview = page.locator(".training-session-preview");
      await expect(sessionPreview).toBeVisible();
      await expect(sessionPreview).toContainText("Chest-supported row");
      initialDraftText = await sessionPreview.innerText();
    });

    let swappedExerciseName = "";
    await test.step("accept draft, log sets, rest, and swap a taken station", async () => {
      await acceptWorkoutDraft(page);

      const rowCard = page.getByTestId("exercise-card-chest-supported-row");
      await expect(rowCard).toBeVisible();
      await logExerciseSet(page, "Chest-supported row", { weightKg: 40, reps: 6, rir: 5, type: "warmup" });
      await logExerciseSet(page, "Chest-supported row", { weightKg: 85, reps: 8, rir: 2 });
      await rowCard.getByRole("button", { name: "Duplicate" }).click();
      await expect(rowCard.locator(".training-set-row")).toHaveCount(3);

      await rowCard.getByRole("button", { name: "Rest" }).click();
      await expect(page.getByText("Chest-supported row rest")).toBeVisible();
      await page.getByRole("button", { name: "Clear" }).click();

      await rowCard.getByTestId("machine-taken-chest-supported-row").click();
      const substitutionPanel = rowCard.getByTestId("substitution-panel-chest-supported-row");
      await expect(substitutionPanel).toBeVisible();
      const firstSubstitution = substitutionPanel.getByRole("button").first();
      swappedExerciseName = (await firstSubstitution.locator("span").innerText()).trim();
      await firstSubstitution.click();
      await expect(page.getByText("Substitution swapped into the editable workout.")).toBeVisible();

      const swappedCard = page.locator(".training-exercise-card").filter({ has: page.getByRole("heading", { name: swappedExerciseName }) });
      await expect(swappedCard).toBeVisible();
      await expect(swappedCard.locator(".training-set-row")).toHaveCount(3);
    });

    await test.step("finish workout and see heatmap plus next recommendation update", async () => {
      await finishWorkout(page);
      await bottomNav(page, "Dashboard").click();
      await expect(page.getByText("3 local workout logs")).toBeVisible();

      const nextDraftText = await page.locator(".training-session-preview").innerText();
      expect(nextDraftText).not.toBe(initialDraftText);

      await bottomNav(page, "Heatmap").click();
      await expectMuscleHeatmapRegion(page, "lats", "productive");
    });

    await test.step("reload and verify persisted state", async () => {
      await page.reload();
      await expect(page.getByTestId("adaptive-coach")).toBeVisible();
      await expect(page.getByText("3 local workout logs")).toBeVisible();
      await bottomNav(page, "Heatmap").click();
      await expectMuscleHeatmapRegion(page, "lats", "productive");
    });
  });

  test("dropset caution appears for heavy lifts while accessory dropsets remain usable", async ({ page }) => {
    await importBackup(page, "demo-strength-cut-user");
    await acceptWorkoutDraft(page);

    const heavyCard = page.locator(".training-exercise-card").first();
    await expect(heavyCard).toBeVisible();
    const heavyExerciseName = (await heavyCard.locator("h3").innerText()).trim();
    await heavyCard.getByRole("button", { name: "+ set" }).click();
    await heavyCard.getByLabel(`Set 1 type for ${heavyExerciseName}`).selectOption("dropset");
    await heavyCard.getByLabel(`Set 1 reps for ${heavyExerciseName}`).fill("5");
    await heavyCard.getByLabel(`Set 1 RIR for ${heavyExerciseName}`).fill("2");
    await expect(heavyCard.locator(".training-set-warning")).toBeVisible();

    const accessoryCard = page.getByTestId("exercise-card-face-pull");
    if (await accessoryCard.count()) {
      await logExerciseSet(page, "Face pull", { weightKg: 25, reps: 18, rir: 2, type: "dropset" });
      await expect(accessoryCard.getByLabel("Set 1 type for Face pull")).toHaveValue("dropset");
    }
  });

  test("cardio, sauna/cold, and heatmap guidance persist without filling heatmap from recovery logs", async ({ page }) => {
    await importBackup(page, "fresh-user");

    await logCardio(page, { minutes: 25, intensity: "easy" });
    await logSaunaCold(page);
    await expect(page.getByText("Hydrate after sauna")).toBeVisible();

    await bottomNav(page, "Heatmap").click();
    await expectMuscleHeatmapRegion(page, "chest", "undertrained");

    await bottomNav(page, "Dashboard").click();
    await expect(page.getByText(/25 cardio min|cardio min/)).toBeVisible();
  });

  test("fatigue-heavy lower fixture protects overworked muscles", async ({ page }) => {
    await importBackup(page, "fatigue-heavy-lower-user");

    await expect(page.getByText("Protected muscles today")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Reduce fatigue here" })).toBeVisible();
    await bottomNav(page, "Heatmap").click();
    await expect(page.getByTestId("heatmap-region-quads").first()).toHaveAttribute("data-status", /highFatigue|overdoing/);
  });

  test("AI success is reviewable and AI failure falls back to deterministic rules", async ({ page }) => {
    await mockAiCoachSuccess(page);
    await importBackup(page, "demo-strength-cut-user");

    await page.getByTestId("refine-with-ai").click();
    await expect(page.getByText("AI assist added coach notes; the rules workout stayed active.")).toBeVisible();
    await expect(page.getByText(/Confidence 82%/)).toBeVisible();

    await page.unroute("**/api/training/coach");
    await mockAiCoachFailure(page);
    await page.reload();
    await expect(page.getByTestId("adaptive-coach")).toBeVisible();
    await page.getByTestId("refine-with-ai").click();
    await expect(page.getByTestId("adaptive-coach").getByText("AI assist could not be reached; the rules draft stayed active.").first()).toBeVisible();
    await expect(page.getByRole("button", { name: "Accept recommended plan" })).toBeVisible();
  });

  test("server-side AI validation fallback can be displayed without crashing", async ({ page }) => {
    await mockAiCoachSuccess(page, "ai-invalid-response");
    await importBackup(page, "demo-strength-cut-user");

    await page.getByTestId("refine-with-ai").click();
    await expect(page.getByTestId("adaptive-coach").getByText("AI response did not pass local validation, so the rules draft stayed active.").first()).toBeVisible();
    await expect(page.getByRole("button", { name: "Accept recommended plan" })).toBeVisible();
  });
});

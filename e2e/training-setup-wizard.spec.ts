import { expect, test } from "@playwright/test";
import { importBackup } from "./helpers/training";

// User request 2026-11-18: a full-screen training setup wizard with a progress bar, card questions, a review with
// Edit links and a suggested (never forced) block switch with an explanation.
test("setup wizard: answer, edit from the review, switch block and save", async ({ page }) => {
  await page.route(/\/api\/training\/(coach|coach-chat|next-set|library-exercise)(?:\?|$)/, (route) => route.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ ok: false }) }));
  await page.setViewportSize({ width: 390, height: 844 });
  await importBackup(page, "demo-strength-ready-user");
  await page.locator('nav[aria-label="Training app sections"]').getByRole("button", { name: "Profile", exact: true }).click();
  await page.locator(".training-profile-steps").getByRole("button", { name: "Training", exact: true }).click();
  await page.getByTestId("open-setup-wizard").click();

  const wizard = page.getByTestId("setup-wizard");
  const progress = wizard.getByRole("progressbar", { name: "Setup progress" });
  await expect(progress).toHaveAttribute("aria-valuenow", "1");
  // Focus: up to two, the first leads.
  for (const name of [/Lose belly fat/, /Get stronger/, /Build muscle/, /Better fitness/, /Move better/, /Just be consistent/]) {
    const card = wizard.getByRole("button", { name });
    if ((await card.getAttribute("aria-pressed")) === "true") await card.click();
  }
  await expect(wizard.getByTestId("setup-next")).toBeDisabled();
  await wizard.getByRole("button", { name: /Build muscle/ }).click();
  await wizard.getByRole("button", { name: /Get stronger/ }).click();
  await wizard.getByTestId("setup-next").click();

  await wizard.getByRole("radio", { name: /Holding steady/ }).click();
  await expect(wizard).toHaveAttribute("data-step", "schedule");
  await expect(progress).toHaveAttribute("aria-valuenow", "3");
  await wizard.getByRole("radio", { name: "4 days a week" }).click();
  await wizard.getByRole("radio", { name: "45 min" }).click();
  await wizard.getByRole("switch", { name: /Some days I train twice/ }).click();
  await wizard.getByTestId("setup-next").click();
  await wizard.getByRole("radio", { name: /Push \/ pull \/ legs/ }).click();
  await wizard.getByRole("radio", { name: /Kettlebells and bodyweight/ }).click();
  await expect(wizard).toHaveAttribute("data-step", "extras");
  await wizard.getByTestId("setup-next").click();
  await expect(wizard.getByRole("heading", { name: "Any old injuries or aches to go easy on?" })).toBeVisible();
  await expect(wizard.getByTestId("setup-next")).toHaveText(/Nothing to avoid/);
  await wizard.getByRole("button", { name: "Knee", exact: true }).click();
  await wizard.getByTestId("setup-next").click();
  await wizard.getByRole("radio", { name: /Same lifts/ }).click();

  await expect(wizard).toHaveAttribute("data-step", "review");
  await expect(wizard.locator(".training-setup-summary")).toContainText("Build muscle, Get stronger");
  await expect(wizard.locator(".training-setup-summary")).toContainText("4 days a week · 45 min · some doubles");
  // Edit from the review jumps to that step and comes straight back.
  await wizard.getByRole("button", { name: "Edit where" }).click();
  await expect(wizard).toHaveAttribute("data-step", "location");
  await wizard.getByRole("radio", { name: /A full gym/ }).click();
  await expect(wizard).toHaveAttribute("data-step", "review");
  await expect(wizard.locator(".training-setup-summary")).toContainText("A full gym");

  // Muscle leads, so the coach suggests the muscle-building block; keeping the current one is the default.
  await expect(wizard.locator(".training-setup-block")).toContainText("Suggested: switch to Muscle building");
  await expect(wizard.getByRole("radio", { name: /^Keep / })).toHaveAttribute("aria-checked", "true");
  await wizard.getByText("Why train in blocks?").click();
  await expect(wizard.locator(".training-setup-why")).toContainText("Strength work stays in every block");
  await wizard.getByRole("radio", { name: "Switch to Muscle building" }).click();
  await wizard.getByTestId("setup-save").click();

  await expect(wizard).toBeHidden();
  const overview = page.getByTestId("training-setup-overview");
  await expect(overview).toContainText("Build muscle, Get stronger");
  await expect(overview).toContainText("Push / pull / legs");
  await expect(overview).toContainText("Knee");
  const saved = await page.evaluate(async () => {
    const request = indexedDB.open("ssk-training-companion");
    const db: IDBDatabase = await new Promise((resolve, reject) => { request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error); });
    const rows: unknown[] = await new Promise((resolve, reject) => { const all = db.transaction("profile", "readonly").objectStore("profile").getAll(); all.onsuccess = () => resolve(all.result); all.onerror = () => reject(all.error); });
    db.close();
    return rows[0] as Record<string, unknown>;
  });
  expect(saved).toMatchObject({ focusAreas: ["muscle", "stronger"], bodyCompMode: "maintenance", weeklyTrainingAvailability: 4, preferredSessionMin: 45, twoSessionDays: true, preferredTrainingSplit: "push/pull/legs", trainingLocation: "fullGym", limitationAreas: ["knee"], exerciseVarietyPct: 10 });
  expect((saved.requestedBlock as { blockId: string }).blockId).toBe("hypertrophy");
});

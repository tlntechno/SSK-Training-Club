import { expect, test } from "@playwright/test";
import { importBackup, openReadiness } from "./helpers/training";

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

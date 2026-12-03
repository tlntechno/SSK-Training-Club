import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { expect, test, type Browser, type Page } from "@playwright/test";
import { readTrainingFixture } from "./helpers/training";

// The owner's admin console (user request 2026-11-19): only the owner gets in; everyone else gets a 404. Desktop
// first. Accounts are made with the local-dev "New test account" button; no real AI calls.
test.use({ baseURL: (process.env.PLAYWRIGHT_BASE_URL ?? `http://127.0.0.1:${process.env.E2E_PORT ?? 3100}`).replace("127.0.0.1", "localhost") });

async function accessCode() {
  if (process.env.TRAINING_ACCESS_CODE) return process.env.TRAINING_ACCESS_CODE;
  const env = await readFile(join(process.cwd(), ".env.local"), "utf8").catch(() => "");
  return env.match(/^TRAINING_ACCESS_CODE=(.*)$/m)?.[1]?.trim().replace(/^["']|["']$/g, "") ?? "";
}

async function newTestAccount(page: Page) {
  await page.goto("/training");
  await page.getByTestId("sign-in-screen").getByRole("button", { name: "Continue offline" }).click();
  await page.getByTestId("dev-training-time").locator("summary").click();
  await page.getByTestId("dev-new-account").click();
  await page.waitForURL(/fresh=/);
  return (await page.evaluate(async () => (await fetch("/api/training/auth/status")).json())).user as { id: string; email: string };
}

async function ownerPage(browser: Browser, code: string) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  await page.goto("/training/sign-in");
  const status = await page.evaluate(async (value) => (await fetch("/api/training/auth/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code: value }) })).status, code);
  expect(status).toBe(200);
  return { context, page };
}

test("everyone but the owner gets a 404, admins included", async ({ page }) => {
  const anonymous = await page.goto("/training/admin");
  expect(anonymous?.status()).toBe(404);
  expect((await page.request.get("/api/training/admin")).status()).toBe(404);

  await newTestAccount(page);
  expect((await page.goto("/training/admin"))?.status()).toBe(404);
  await expect(page.getByTestId("admin-console")).toHaveCount(0);
  expect((await page.request.get("/api/training/admin")).status()).toBe(404);
  expect((await page.request.post("/api/training/admin", { data: { action: "setTier", userId: "x", tier: "pro" } })).status()).toBe(404);
});

test("the owner sees accounts and usage, and gives an account a plan and a Premium week", async ({ browser }) => {
  test.setTimeout(120_000);
  const code = await accessCode();
  test.skip(!code, "Needs TRAINING_ACCESS_CODE for the owner's session.");
  const userContext = await browser.newContext();
  const user = await userContext.newPage();
  await user.route(/\/api\/training\/(coach|coach-chat|next-set|library-exercise)(?:\?|$)/, (route) => route.fulfill({ status: 503, contentType: "application/json", body: "{}" }));
  const me = await newTestAccount(user);
  await user.evaluate(async () => fetch("/api/training/plan/interest", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ tier: "pro" }) }));

  const { context, page } = await ownerPage(browser, code);
  expect((await page.goto("/training/admin"))?.status()).toBe(200);
  const consolePage = page.getByTestId("admin-console");
  await expect(consolePage.getByRole("heading", { name: "Overview" })).toBeVisible();
  for (const label of ["Accounts", "Active", "Workouts", "AI requests", "AI cost, 30 days", "Plans"]) await expect(consolePage.locator(".admin-kpi").filter({ hasText: label }).first()).toBeVisible();
  await expect(consolePage.getByRole("img", { name: /AI requests by model/ })).toBeVisible();

  // Waitlist shows the request; Accounts opens the account.
  await consolePage.getByRole("navigation", { name: "Console sections" }).getByRole("button", { name: /Waitlist/ }).click();
  const waitRow = consolePage.locator("tr").filter({ hasText: me.email });
  await expect(waitRow).toContainText("Pro");
  await waitRow.getByRole("button", { name: "Open" }).click();
  const panel = page.getByTestId("admin-user-panel");
  await expect(panel).toContainText(me.email);
  await expect(panel).toContainText("Wants pro");

  await panel.getByLabel("Plan", { exact: true }).selectOption("pro");
  await panel.getByLabel("Message to them").fill("Enjoy Pro, and thanks for testing!");
  await panel.getByRole("button", { name: "Save plan" }).click();
  await expect(panel).toContainText("Plan set to Pro.");
  await panel.getByRole("button", { name: "Give a Premium week" }).click();
  await expect(panel).toContainText("Premium week started.");
  await expect(consolePage.getByTestId("admin-user-row").filter({ hasText: me.email })).toContainText("Pro");

  const status = await user.evaluate(async () => (await fetch("/api/training/auth/status")).json());
  expect(status.user.ai).toMatchObject({ baseTier: "pro", limits: { aiAssistQuality: 3 } });
  expect(status.user.ai.rewardUntil).toBeTruthy();

  // The user hears about it once, with the owner's message (2026-11-20).
  await user.reload();
  // This test account never finished setup, so setup opens first; the welcome waits until it is closed.
  await expect(user.getByTestId("onboarding")).toBeVisible({ timeout: 15_000 });
  await user.keyboard.press("Escape");
  const welcome = user.getByTestId("upgrade-welcome");
  await expect(welcome).toContainText("An admin has upgraded your account");
  await expect(welcome).toContainText("You're on Pro.");
  await expect(welcome.getByTestId("upgrade-welcome-message")).toHaveText("Enjoy Pro, and thanks for testing!");
  await welcome.getByTestId("upgrade-welcome-close").click();
  await expect(welcome).toHaveCount(0);
  await user.reload();
  await expect(user.getByTestId("adaptive-coach").or(user.getByTestId("onboarding")).first()).toBeVisible();
  await user.waitForTimeout(1500);
  await expect(user.getByTestId("upgrade-welcome")).toHaveCount(0);

  // An admin still can't open the console.
  await panel.getByRole("button", { name: "Make admin" }).click();
  await expect(panel).toContainText("Now an admin.");
  expect((await user.evaluate(async () => (await fetch("/api/training/auth/status")).json())).user.admin).toBe(true);
  expect((await user.request.get("/api/training/admin")).status()).toBe(404);
  expect((await user.goto("/training/admin"))?.status()).toBe(404);

  // Backups live here now (no JSON import/export in the app): restore an account from a file, then download it.
  const backupBlock = panel.getByTestId("admin-backup");
  await panel.getByTestId("admin-backup-file").setInputFiles({ name: "broken.json", mimeType: "application/json", buffer: Buffer.from("{ not json") });
  await expect(backupBlock).toContainText("That file isn't JSON.");
  const fixture = await readTrainingFixture("demo-strength-ready-user");
  page.once("dialog", (dialog) => dialog.accept());
  await panel.getByTestId("admin-backup-file").setInputFiles({ name: "backup.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(fixture)) });
  await expect(backupBlock).toContainText(`Restored: ${(fixture.workouts as unknown[]).length} workouts.`);
  const download = page.waitForEvent("download");
  await panel.getByTestId("admin-backup-download").click();
  const file = await download;
  expect(file.suggestedFilename()).toMatch(/^spark-backup-\d{4}-\d{2}-\d{2}\.json$/);
  const downloaded = JSON.parse(await readFile((await file.path())!, "utf8"));
  expect(downloaded.workouts).toHaveLength((fixture.workouts as unknown[]).length);
  // Nobody but the owner can read or write backups, admins included.
  expect((await user.request.get(`/api/training/admin/backup?userId=${me.id}`)).status()).toBe(404);
  expect((await user.request.post("/api/training/admin/backup", { data: { userId: me.id, backup: fixture } })).status()).toBe(404);

  // Errors from the app reach the console (2026-11-20): an uncaught error on the user's device shows up here.
  const marker = `E2E crash marker ${Math.random().toString(36).replace(/[^a-z]/g, "").slice(0, 8)}`;
  await user.goto("/training");
  await user.evaluate((text) => { window.setTimeout(() => { throw new Error(text); }, 0); }, marker);
  await expect.poll(async () => (await (await page.request.get("/api/training/admin/errors")).json()).errors.some((item: { message: string }) => item.message === marker), { timeout: 15_000 }).toBe(true);
  await page.reload();
  await consolePage.getByRole("navigation", { name: "Console sections" }).getByRole("button", { name: /Errors/ }).click();
  const errorRow = consolePage.getByTestId("admin-error-row").filter({ hasText: marker });
  await expect(errorRow).toContainText("Crash");
  await expect(errorRow).toContainText(me.email);
  await errorRow.getByRole("button", { name: marker }).click();
  await expect(consolePage.locator(".admin-errors__detail")).toContainText("Error");
  await errorRow.getByRole("button", { name: "Mark resolved" }).click();
  await expect(consolePage.getByTestId("admin-error-row").filter({ hasText: marker })).toHaveCount(0);
  await consolePage.getByRole("radio", { name: "Resolved" }).click();
  await expect(consolePage.getByTestId("admin-error-row").filter({ hasText: marker })).toBeVisible();
  // Only the owner can read the log.
  expect((await user.request.get("/api/training/admin/errors")).status()).toBe(404);
  await consolePage.getByRole("navigation", { name: "Console sections" }).getByRole("button", { name: /Accounts/ }).click();

  // Search and filters.
  await consolePage.getByLabel("Search accounts").fill(me.email);
  await expect(consolePage.getByTestId("admin-user-row")).toHaveCount(1);
  await consolePage.getByRole("button", { name: "Free", exact: true }).click();
  await expect(consolePage.getByTestId("admin-user-row")).toHaveCount(0);

  // AI costs per request and session, per model (moved here from the app's settings).
  await consolePage.getByRole("navigation", { name: "Console sections" }).getByRole("button", { name: /AI usage/ }).click();
  const costs = consolePage.getByTestId("admin-ai-costs");
  await expect(costs).toContainText("GPT-6 Luna");
  await costs.getByRole("radio", { name: "GPT-6.1 Sol" }).click();
  await expect(costs.getByTestId("ai-cost-estimates")).toContainText("GPT-6.1 Sol");

  // System status never shows secret values.
  await consolePage.getByRole("navigation", { name: "Console sections" }).getByRole("button", { name: /System/ }).click();
  await expect(consolePage.locator(".admin-status li")).toHaveCount(6);
  expect(await consolePage.textContent()).not.toContain(code);

  await userContext.close();
  await context.close();
});

test("Settings no longer manages other accounts", async ({ browser }) => {
  const code = await accessCode();
  test.skip(!code, "Needs TRAINING_ACCESS_CODE for the owner's session.");
  const { context, page } = await ownerPage(browser, code);
  await page.route(/\/api\/training\/(coach|coach-chat|next-set|library-exercise)(?:\?|$)/, (route) => route.fulfill({ status: 503, contentType: "application/json", body: "{}" }));
  await page.goto("/training");
  const accountDialog = page.getByTestId("account-switch");
  if (await accountDialog.isVisible().catch(() => false)) await accountDialog.getByRole("button", { name: /It.s mine/ }).click();
  await page.locator('nav[aria-label="Training app sections"]').getByRole("button", { name: "Profile", exact: true }).click();
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  const plan = page.getByTestId("your-plan");
  await expect(plan).toContainText("Admin · full AI access");
  await expect(plan.getByTestId("plan-account")).toHaveCount(0);
  await expect(page.getByRole("link", { name: /admin/i })).toHaveCount(0);
  await context.close();
});

// 2026-11-25: AI quality — how users react to suggestions, by how well the coach knows them. Counts only.
test("AI quality shows reactions by profiling level, and only the owner can read it", async ({ browser, page }) => {
  const code = await accessCode();
  test.skip(!code, "Needs the local access code");
  await newTestAccount(page);
  for (const reaction of ["applied", "applied", "tooLight"]) {
    const status = await page.evaluate(async (value) => (await fetch("/api/training/ai-feedback", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kind: "nextSet", source: "ai", reaction: value, calibrationPercent: 100 }) })).status, reaction);
    expect(status).toBe(200);
  }
  expect(await page.evaluate(async () => (await fetch("/api/training/ai-feedback", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kind: "nextSet", source: "ai", reaction: "<script>" }) })).status)).toBe(400);
  expect((await page.request.get("/api/training/admin/ai-stats")).status(), "Not for other accounts").toBe(404);

  const { context, page: owner } = await ownerPage(browser, code);
  await owner.goto("/training/admin");
  await owner.getByRole("navigation", { name: "Console sections" }).getByRole("button", { name: /AI quality/ }).click();
  const quality = owner.getByTestId("admin-ai-quality");
  await expect(quality).toBeVisible();
  const row = quality.getByTestId("admin-ai-reaction-row").filter({ hasText: "Calibrated (100%)" }).filter({ hasText: "AI" });
  await expect(row.first()).toBeVisible();
  // 2026-12-03: Coach learning sits next to AI quality.
  await owner.getByRole("navigation", { name: "Console sections" }).getByRole("button", { name: /Coach learning/ }).click();
  await expect(owner.getByTestId("admin-coach-learning")).toContainText("Step size");
  await context.close();
});

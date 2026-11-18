import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { importBackup } from "./helpers/training";

// Accounts (user decision 2026-11-18): Auth.js with Google and email sign-in links, open sign-up. Locally (no email
// service) the link is written to .next/spark-dev-sign-in-links.log, so the whole flow runs without an inbox.
const LINKS = join(process.cwd(), ".next", "spark-dev-sign-in-links.log");
// The dev server names itself "localhost" in the links it builds; use the same host so cookies and storage match.
test.use({ baseURL: (process.env.PLAYWRIGHT_BASE_URL ?? `http://127.0.0.1:${process.env.E2E_PORT ?? 3100}`).replace("127.0.0.1", "localhost") });

async function latestLinkFor(email: string) {
  let link: string | undefined;
  await expect.poll(async () => {
    const text = await readFile(LINKS, "utf8").catch(() => "");
    link = text.trim().split("\n").reverse().find((line) => line.includes(` ${email} `))?.split(" ").at(-1);
    return Boolean(link);
  }, { timeout: 10_000 }).toBe(true);
  return link!;
}

async function signInWithEmailLink(page: Page, email: string) {
  const screen = page.getByTestId("sign-in-screen");
  await expect(screen).toBeVisible();
  await screen.getByLabel("Email").fill(email);
  await screen.getByRole("button", { name: "Email me a sign-in link" }).click();
  await expect(screen.getByTestId("sign-in-check-email")).toContainText(email);
  await page.goto(await latestLinkFor(email));
}

test("email link: sign in creates an account, the app opens signed in, and sign-out works", async ({ page }) => {
  const email = `spark-e2e-${Date.now()}-${Math.random().toString(36).slice(2, 7)}@example.com`;
  await page.goto("/training");
  const screen = page.getByTestId("sign-in-screen");
  await expect(screen.getByRole("heading", { name: "Sign in or create an account" })).toBeVisible();
  await expect(screen.getByRole("button", { name: "Continue offline" })).toBeVisible();
  await expect(screen.getByRole("button", { name: "Have an access code?" })).toBeVisible();

  await signInWithEmailLink(page, email);
  await expect(page).toHaveURL(/\/training/);
  const status = await page.evaluate(async () => (await fetch("/api/training/auth/status")).json());
  expect(status).toMatchObject({ authenticated: true, user: { email, owner: false, via: "account" } });
  // A new account starts with its own, empty server copy.
  const sync = await page.evaluate(async () => (await fetch("/api/training/sync")).json());
  expect(sync.ok).toBe(true);

  // AI access: a new account is on the daily trial until the owner approves it, and cannot approve itself.
  const access = await page.evaluate(async () => (await fetch("/api/training/accounts")).json());
  expect(access).toMatchObject({ owner: false, ai: { approved: false, limit: 3, usedToday: 0 } });
  const selfApprove = await page.evaluate(async (userId) => (await fetch("/api/training/accounts", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ userId, approved: true }) })).status, status.user.id);
  expect(selfApprove).toBe(403);
  const accountDialog = page.getByTestId("account-switch");
  if (await accountDialog.isVisible().catch(() => false)) await accountDialog.getByRole("button", { name: /It.s mine/ }).click();
  await page.locator('nav[aria-label="Training app sections"]').getByRole("button", { name: "Profile", exact: true }).click();
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  const aiAccess = page.locator(".training-ai-access");
  await expect(aiAccess).toContainText("3 of 3 AI requests left today");
  await aiAccess.locator("summary").click();
  await expect(aiAccess).toContainText("New accounts get 3 AI requests a day. Once your account is approved you get 20.");

  await page.evaluate(async () => { await fetch("/api/training/auth/logout", { method: "POST" }); });
  const after = await page.evaluate(async () => (await fetch("/api/training/auth/status")).json());
  expect(after.authenticated).toBe(false);
});

test("a used or expired link explains itself on the sign-in page", async ({ page }) => {
  await page.goto("/training/sign-in?error=Verification");
  await expect(page.getByTestId("sign-in-screen")).toContainText("That sign-in link has expired or was already used.");
});

test("another person's training log on the device: the new account chooses before anything syncs", async ({ page }) => {
  await importBackup(page, "demo-strength-ready-user");
  await page.evaluate(() => localStorage.setItem("ssk-training-account", "someone-else"));
  // importBackup chose "Continue offline"; signing in through an emailed link leaves offline mode.
  const email = `spark-e2e-shared-${Date.now()}@example.com`;
  await page.goto("/training/sign-in");
  await signInWithEmailLink(page, email);
  const dialog = page.getByTestId("account-switch");
  await expect(dialog).toBeVisible({ timeout: 10_000 });
  await expect(dialog).toContainText(email);
  await dialog.getByRole("button", { name: /It.s mine/ }).click();
  await expect(dialog).toBeHidden();
  expect(await page.evaluate(() => localStorage.getItem("ssk-training-account"))).not.toBe("someone-else");
});

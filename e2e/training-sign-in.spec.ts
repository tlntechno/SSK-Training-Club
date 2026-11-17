import { expect, test } from "@playwright/test";

// User request 2026-11-17: a proper sign-in screen to prepare for sharing Spark with friends. Today's access-code
// sign-in uses the new design; the accounts version is a preview at /training/sign-in until accounts are wired.
test("access-code sign-in uses the new screen and Continue offline still opens the app", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/training");
  const screen = page.getByTestId("sign-in-screen");
  await expect(screen).toBeVisible();
  await expect(screen).toHaveAttribute("data-variant", "accessCode");
  await expect(screen.getByRole("heading", { name: "Train smart. Feel strong." })).toBeVisible();
  const signIn = screen.getByRole("button", { name: "Sign in" });
  if (await screen.getByLabel("Training access code").isVisible().catch(() => false)) {
    await expect(signIn).toBeDisabled();
    await screen.getByLabel("Training access code").fill("abc");
    await expect(signIn).toBeEnabled();
    await screen.getByRole("button", { name: "Show password" }).click();
    await expect(screen.getByLabel("Training access code")).toHaveAttribute("type", "text");
  }
  await screen.getByRole("button", { name: "Continue offline" }).click();
  await expect(screen).toBeHidden();
});

test("accounts preview: tabs, validation, and a plain 'not connected' message without any network call", async ({ page }) => {
  const authCalls: string[] = [];
  page.on("request", (request) => { if (/\/api\/training\/auth/.test(request.url())) authCalls.push(request.url()); });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/training/sign-in");
  const screen = page.getByTestId("sign-in-screen");
  await expect(screen).toHaveAttribute("data-variant", "accounts");
  await expect(screen).toContainText("Preview · accounts not connected");

  await expect(screen.getByRole("tab", { name: "Sign in" })).toHaveAttribute("aria-selected", "true");
  await screen.getByRole("button", { name: /^Sign in/ }).click();
  await expect(screen.getByRole("alert")).toContainText("Enter your email and a password of at least 8 characters.");
  await screen.getByLabel("Email").fill("friend@example.com");
  await screen.getByLabel("Password", { exact: true }).fill("long-enough");
  await screen.getByRole("button", { name: /^Sign in/ }).click();
  await expect(screen.getByRole("status")).toContainText("Accounts are not connected yet.");

  await screen.getByRole("tab", { name: "Create account" }).click();
  await expect(screen.locator(".training-signin__tabs")).toHaveAttribute("data-mode", "create");
  await expect(screen.getByLabel("Name")).toBeVisible();
  await expect(screen.getByLabel(/Invite code/)).toBeVisible();
  await screen.getByRole("button", { name: "Continue with Google" }).click();
  await expect(screen.getByRole("status")).toContainText("Accounts are not connected yet.");

  // Nothing on the preview talks to the auth API (the app itself checks its session after "Back to Spark").
  expect(authCalls).toEqual([]);
  await screen.getByRole("link", { name: "Back to Spark" }).click();
  await expect(page).toHaveURL(/\/training$/);
});

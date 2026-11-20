import { expect, test, type Browser, type Page } from "@playwright/test";

// Sync between two devices on one account (2026-11-20: a workout logged on the phone never reached the computer).
// Real server, two browser contexts sharing the session cookie; each has its own local database. No AI calls.
test.use({ baseURL: (process.env.PLAYWRIGHT_BASE_URL ?? `http://127.0.0.1:${process.env.E2E_PORT ?? 3100}`).replace("127.0.0.1", "localhost") });

async function stubAi(page: Page) {
  await page.route(/\/api\/training\/(coach|coach-chat|next-set|library-exercise)(?:\?|$)/, (route) => route.fulfill({ status: 503, contentType: "application/json", body: "{}" }));
}

async function skipSetup(page: Page) {
  const setup = page.getByTestId("onboarding");
  await expect(setup).toBeVisible({ timeout: 15_000 });
  await page.keyboard.press("Escape");
  await expect(setup).toBeHidden();
}

async function logSauna(page: Page, minutes: "10 min" | "15 min" | "20 min" | "30 min") {
  const quickLog = page.locator(".training-quick-log");
  if (!(await quickLog.evaluate((element) => (element as HTMLDetailsElement).open))) await quickLog.locator("> summary").click();
  const form = quickLog.getByTestId("sauna-cold-form");
  await form.getByRole("radio", { name: minutes }).click();
  await form.getByRole("button", { name: new RegExp(`^Log ${minutes} sauna`) }).click();
}

const localRecovery = (page: Page) => page.evaluate(async () => {
  const db = await new Promise<IDBDatabase>((resolve, reject) => { const request = indexedDB.open("ssk-training-companion"); request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error); });
  const rows = await new Promise<unknown[]>((resolve) => { const request = db.transaction("recovery").objectStore("recovery").getAll(); request.onsuccess = () => resolve(request.result); });
  db.close();
  return rows.length;
});

const serverRecovery = (page: Page) => page.evaluate(async () => ((await (await fetch("/api/training/sync")).json()).record?.backup?.recovery ?? []).length as number);

/** Coming back to the app (the phone unlocked, the tab focused) pulls what other devices synced. */
const comeBack = (page: Page) => page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));

async function secondDevice(browser: Browser, phone: Page) {
  const cookies = await phone.context().cookies();
  const context = await browser.newContext({ storageState: { cookies, origins: [] } });
  const page = await context.newPage();
  await stubAi(page);
  return page;
}

test("two devices on one account end up with everything, including changes made offline", async ({ page: phone, browser }) => {
  test.setTimeout(120_000);
  await stubAi(phone);
  await phone.goto("/training");
  await phone.getByTestId("sign-in-screen").getByRole("button", { name: "Continue offline" }).click();
  await phone.getByTestId("dev-training-time").locator("summary").click();
  await phone.getByTestId("dev-new-account").click();
  await phone.waitForURL(/fresh=/);
  await skipSetup(phone);

  // The phone logs; the server gets it.
  await logSauna(phone, "20 min");
  await expect.poll(() => serverRecovery(phone), { timeout: 15_000 }).toBe(1);

  // A computer signs in to the same account and pulls it.
  const computer = await secondDevice(browser, phone);
  await computer.goto("/training");
  // It has the account's data already, so setup doesn't open.
  await expect(computer.getByTestId("adaptive-coach")).toBeVisible({ timeout: 15_000 });
  await expect(computer.getByTestId("onboarding")).toHaveCount(0);
  await expect.poll(() => localRecovery(computer), { timeout: 15_000 }).toBe(1);

  // The computer logs; the phone picks it up when it comes back to the app.
  await logSauna(computer, "15 min");
  await expect.poll(() => serverRecovery(computer), { timeout: 15_000 }).toBe(2);
  await comeBack(phone);
  await expect.poll(() => localRecovery(phone), { timeout: 15_000 }).toBe(2);

  // Both log at the same time, one of them offline: once back, nothing is lost on either side.
  await phone.context().setOffline(true);
  await logSauna(phone, "30 min");
  await logSauna(computer, "10 min");
  await expect.poll(() => serverRecovery(computer), { timeout: 15_000 }).toBe(3);
  await phone.context().setOffline(false);
  await comeBack(phone);
  await expect.poll(() => serverRecovery(phone), { timeout: 15_000 }).toBe(4);
  await expect.poll(() => localRecovery(phone), { timeout: 15_000 }).toBe(4);
  await comeBack(computer);
  await expect.poll(() => localRecovery(computer), { timeout: 15_000 }).toBe(4);
  await expect(computer.locator(".training-status")).toHaveCount(0);

  await computer.context().close();
});

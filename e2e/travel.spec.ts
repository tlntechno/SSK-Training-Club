import { expect, test } from "@playwright/test";

test.describe("private travel plan", () => {
  test("is mobile-friendly, accessible and expandable", async ({ page }) => {
    await page.goto("/resa");

    await expect(page.getByRole("heading", { level: 1, name: "Skåne runt" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Skriv ut / spara som PDF" })).toBeVisible();
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex.*nofollow/);

    const days = page.locator("details.travel-day");
    await expect(days).toHaveCount(6);
    await expect(days.nth(0)).toHaveJSProperty("open", true);
    await expect(days.nth(1)).toHaveJSProperty("open", false);

    await days.nth(1).locator("summary").click();
    await expect(days.nth(1)).toHaveJSProperty("open", true);

    const routeLinks = page.locator('.travel-day__meta a[href*="google.com/maps/dir"]');
    await expect(routeLinks).toHaveCount(6);
    await expect(routeLinks.first()).toHaveAttribute("href", /google\.com\/maps\/dir/);

    const hasHorizontalOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1
    );
    expect(hasHorizontalOverflow).toBe(false);
  });

  test("expands every day for print and restores the reader state", async ({ page }) => {
    await page.goto("/resa");
    const days = page.locator("details.travel-day");

    await page.evaluate(() => window.dispatchEvent(new Event("beforeprint")));
    for (let index = 0; index < 6; index += 1) {
      await expect(days.nth(index)).toHaveJSProperty("open", true);
    }

    await page.emulateMedia({ media: "print" });
    await expect(page.locator(".travel-day-nav")).toBeHidden();
    await expect(page.getByRole("button", { name: "Skriv ut / spara som PDF" })).toBeHidden();

    await page.emulateMedia({ media: "screen" });
    await page.evaluate(() => window.dispatchEvent(new Event("afterprint")));
    await expect(days.nth(0)).toHaveJSProperty("open", true);
    await expect(days.nth(1)).toHaveJSProperty("open", false);
  });

  test("stays out of the public sitemap", async ({ request }) => {
    const response = await request.get("/sitemap.xml");
    expect(response.ok()).toBeTruthy();
    expect(await response.text()).not.toContain("/resa");
  });
});

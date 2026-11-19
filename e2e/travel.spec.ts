import { expect, test } from "@playwright/test";

test.describe("private travel plan", () => {
  test("is mobile-friendly, accessible and expandable", async ({ page }) => {
    await page.route("https://api.open-meteo.com/**", async (route) => {
      const requestedDate = new URL(route.request().url()).searchParams.get("start_date") ?? "2026-07-26";
      const index = Number(requestedDate.slice(-2)) - 26;
      await route.fulfill({
        contentType: "application/json",
        body: JSON.stringify({
          daily: {
            time: [requestedDate],
            weather_code: [[1, 2, 61, 3, 0, 80][index]],
            temperature_2m_max: [[22, 23, 20, 21, 24, 19][index]],
            temperature_2m_min: [[13, 14, 12, 13, 15, 12][index]],
            precipitation_probability_max: [[10, 20, 70, 30, 5, 55][index]]
          }
        })
      });
    });
    await page.goto("/resa");

    await expect(page.getByRole("heading", { level: 1, name: "Skåne runt" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Fritiden Hotell & Kongress", exact: true })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Home Hotel Grand, Helsingborg", exact: true })).toBeVisible();
    await expect(page.getByText(/exakt 11 000 kr/)).toBeVisible();
    await expect(page.getByText("Bokad", { exact: true })).toHaveCount(2);
    await expect(page.getByRole("button", { name: "Skriv ut / spara som PDF" })).toBeVisible();
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex.*nofollow/);
    const weatherBadges = page.locator(".travel-day__weather");
    await expect(weatherBadges).toHaveCount(6);
    await expect(page.getByTestId("weather-2026-07-26")).toContainText("22°");
    await expect(page.getByTestId("weather-2026-07-27")).toContainText("Simrishamn");
    await expect(page.getByTestId("weather-2026-07-28")).toContainText("70%");

    const days = page.locator("details.travel-day");
    await expect(days).toHaveCount(6);
    await expect(days.nth(0)).toHaveJSProperty("open", true);
    await expect(days.nth(1)).toHaveJSProperty("open", false);

    await days.nth(1).locator("summary").click();
    await expect(days.nth(1)).toHaveJSProperty("open", true);

    const routeLinks = page.locator('.travel-day__meta a[href*="google.com/maps/dir"]');
    await expect(routeLinks).toHaveCount(6);
    await expect(routeLinks.first()).toHaveAttribute("href", /google\.com\/maps\/dir/);

    await expect(page.getByRole("link", { name: /Elite Hotel Mollberg/ })).toHaveAttribute("href", /elite\.se/);
    await expect(page.getByRole("link", { name: /Radisson Blu Metropol/ })).toHaveAttribute("href", /radissonhotels\.com/);
    await expect(page.getByText("Brösarps backar")).toHaveCount(0);
    await expect(page.getByText("First Camp Sibbarp")).toHaveCount(0);

    const hasHorizontalOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1
    );
    expect(hasHorizontalOverflow).toBe(false);
  });

  test("expands every day for print and restores the reader state", async ({ page }) => {
    await page.goto("/resa");
    const days = page.locator("details.travel-day");

    // Under a busy test run the page may not be hydrated yet, so the print listener isn't attached: send it again.
    await expect(async () => {
      await page.evaluate(() => window.dispatchEvent(new Event("beforeprint")));
      for (let index = 0; index < 6; index += 1) expect(await days.nth(index).evaluate((element) => (element as HTMLDetailsElement).open)).toBe(true);
    }).toPass({ timeout: 10_000 });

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

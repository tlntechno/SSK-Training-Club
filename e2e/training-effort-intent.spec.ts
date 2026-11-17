import { expect, test } from "@playwright/test";
import { closeAiReview, importBackup, mockAiCoachSuccess, openReadiness, readAiFixture } from "./helpers/training";

test.beforeEach(async ({ page }) => {
  await page.route(/\/api\/training\/(coach|coach-chat|next-set|library-exercise)(?:\?|$)/, (route) => route.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ ok: false }) }));
});

test("check-in intensity slider and Adjust plan send the user's intent to the AI coach", async ({ page }, testInfo) => {
  await mockAiCoachSuccess(page);
  await importBackup(page, "demo-strength-ready-user");

  await openReadiness(page);
  await page.getByRole("tab", { name: "Session setup", exact: true }).click();
  const slider = page.getByTestId("effort-intent");
  await expect(slider).toHaveValue("3");
  await expect(page.locator(".training-effort-intent__caption")).toHaveText("“Coach's call”");
  await slider.focus();
  await page.keyboard.press("End");
  await expect(slider).toHaveValue("5");
  await expect(page.locator(".training-effort-intent")).toContainText("Heavy");
  await expect(page.locator(".training-effort-intent__caption")).toHaveText("“Bring the heavy iron”");
  await page.screenshot({ path: testInfo.outputPath("checkin-effort-intent.png") });
  await page.getByTestId("save-readiness").click();
  await expect(page.getByTestId("edit-check-in")).toContainText("heavy intensity");

  const requests: { request: { readiness: { effortIntent?: number }; userRequest?: string } }[] = [];
  const response = await readAiFixture("ai-success-response");
  await page.route("**/api/training/coach", async (route) => {
    requests.push(route.request().postDataJSON());
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(response) });
  });
  await page.getByTestId("generate-ai-plan").click();
  await closeAiReview(page);
  await expect(page.getByTestId("adjust-ai-plan")).toBeVisible();
  expect(requests.at(-1)?.request.readiness.effortIntent).toBe(5);
  expect(requests.at(-1)?.request.userRequest).toContain("heavy strength session");

  const meta = page.locator("#workout-choice-ai .training-workout-choice__meta");
  expect(await meta.evaluate((element) => getComputedStyle(element).marginBottom)).toBe("18px");
  await page.getByTestId("adjust-ai-plan").scrollIntoViewIfNeeded();
  await page.screenshot({ path: testInfo.outputPath("ai-plan-tools.png") });

  await page.getByTestId("adjust-ai-plan").click();
  const sheet = page.getByTestId("adjust-plan-sheet");
  await expect(sheet).toBeVisible();
  await expect(sheet.getByTestId("effort-intent")).toHaveValue("5");
  await sheet.getByTestId("effort-intent").focus();
  await page.keyboard.press("Home");
  await page.keyboard.press("ArrowRight");
  await expect(sheet.locator(".training-effort-intent")).toContainText("Light");
  await sheet.getByRole("button", { name: "More upper body", exact: true }).click();
  await sheet.getByTestId("adjust-plan-instructions").fill("More upper body. No running today.");
  await page.screenshot({ path: testInfo.outputPath("adjust-plan-sheet.png") });
  await sheet.getByTestId("adjust-plan-submit").click();
  await expect(sheet).toHaveCount(0);
  await expect.poll(() => requests.length).toBe(2);
  expect(requests[1].request.readiness.effortIntent).toBe(2);
  expect(requests[1].request.userRequest).toContain("No running today.");
  await expect(page.getByTestId("edit-check-in")).toContainText("light intensity");
});

import { expect, test } from "@playwright/test";
import { importBackup } from "./helpers/training";

test("check-in actions never cover illness or focused fields in a short viewport", async ({ page }, testInfo) => {
  await page.route(/\/api\/training\/(coach|coach-chat|next-set|library-exercise)(?:\?|$)/, (route) => route.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ ok: false }) }));
  const mobile = testInfo.project.name === "mobile-chrome";
  const width = mobile ? 390 : 1280;
  await page.setViewportSize({ width, height: mobile ? 844 : 900 });
  await importBackup(page, "fresh-user");
  await page.getByTestId("start-workout-journey").click();
  const footer = page.locator(".training-checkin-dock");
  const illness = page.locator(".training-illness-slider");
  await page.locator(".training-checkin-dock").waitFor();
  // The actions float over the dialog: at the end of each step there is room to scroll everything above them.
  const scrollToEnd = () => page.locator("dialog.training-checkin-dialog").evaluate((dialog) => dialog.scrollTo({ top: dialog.scrollHeight }));
  const assertUncovered = async (field: import("@playwright/test").Locator) => {
    const box = await field.boundingBox();
    const footerBox = await footer.boundingBox();
    expect(box).not.toBeNull();
    expect(footerBox).not.toBeNull();
    // Fractional device-pixel rounding can leave less than one CSS pixel at the edge.
    expect(box!.y).toBeGreaterThanOrEqual(-1);
    expect(box!.y + box!.height).toBeLessThanOrEqual(page.viewportSize()!.height + 1);
    expect(box!.y + box!.height).toBeLessThanOrEqual(footerBox!.y);
  };
  await scrollToEnd();
  await assertUncovered(illness);
  const range = page.getByTestId("readiness-illness");
  expect(await range.evaluate((element) => {
    const box = element.getBoundingClientRect();
    return document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2) === element;
  })).toBe(true);
  await range.focus();
  await page.keyboard.press("End");
  await expect(range).toHaveValue("4");
  await scrollToEnd();
  await assertUncovered(illness);
  await page.screenshot({ path: testInfo.outputPath("illness-uncovered.png") });
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  // Viewport reduction approximates available keyboard space, not a real iOS keyboard.
  await page.setViewportSize({ width, height: 480 });
  const note = page.getByLabel("Optional check-in note");
  await note.fill("A little tired today.");
  await scrollToEnd();
  await expect(note).toBeFocused();
  await assertUncovered(note);
  await page.screenshot({ path: testInfo.outputPath("focused-note-short-viewport.png") });
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "Anything feeling sore?" })).toBeVisible();
});

test("Today resumes the same warmup before any sets have been saved", async ({ page }) => {
  await page.route(/\/api\/training\/(coach|coach-chat|next-set|library-exercise)(?:\?|$)/, (route) => route.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ ok: false }) }));
  await importBackup(page, "demo-strength-ready-user");
  await page.getByTestId("choose-workout").click();
  await page.getByTestId("workout-screen").getByRole("button", { name: "Start workout", exact: true }).click();
  await expect(page.getByTestId("guided-warmup")).toBeVisible();
  const flowBefore = await page.evaluate(() => JSON.parse(localStorage.getItem("ssk-training-workout-flow") ?? "null"));
  // The tab bar is hidden in a workout; the header's "Today" backs out and keeps the workout.
  await expect(page.locator(".training-navigation__main")).toBeHidden();
  await page.getByTestId("leave-workout").click();
  await expect(page.getByTestId("start-workout-journey")).toHaveText("Continue workout");
  await page.reload();
  await page.getByTestId("start-workout-journey").click();
  await expect(page.getByTestId("guided-warmup")).toBeVisible();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("ssk-training-workout-flow") ?? "null"))).toEqual(flowBefore);
});

test("invalid session time never traps check-in navigation or saves hidden invalid input", async ({ page }, testInfo) => {
  let aiRequests = 0;
  await page.route(/\/api\/training\/(coach|coach-chat|next-set|library-exercise)(?:\?|$)/, (route) => {
    aiRequests += 1;
    return route.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ ok: false, message: "Isolated acceptance test" }) });
  });
  await importBackup(page, "fresh-user");
  await page.getByTestId("start-workout-journey").click();
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  const duration = page.getByLabel("Preferred workout duration in minutes");
  await duration.fill("0");
  await page.getByRole("button", { name: "Previous check-in step", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "How are you feeling?" })).toBeVisible();
  await page.getByTestId("save-readiness").click();
  await expect(page.getByRole("dialog", { name: "Make it fit your day." })).toBeVisible();
  await expect(duration).toBeFocused();
  expect(await duration.evaluate((input) => (input as HTMLInputElement).validity.valid)).toBe(false);
  await expect(page.getByTestId("edit-check-in")).toHaveCount(0);
  await duration.fill("45");
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await page.getByTestId("save-readiness").click();
  await expect(page.getByTestId("edit-check-in")).toContainText("45 min");
  expect(aiRequests).toBe(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: testInfo.outputPath("resume-plan.png"), fullPage: true });
});

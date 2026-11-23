import { expect, test, type Page } from "@playwright/test";
import { leaveWorkoutIfActive } from "./helpers/training";

// First-login setup, starting point test, "coach is learning you" and plans (user request 2026-11-19). Uses the
// local-dev "New test account" button, so it runs without an inbox. No real AI calls: AI routes are stubbed.
test.use({ baseURL: (process.env.PLAYWRIGHT_BASE_URL ?? `http://127.0.0.1:${process.env.E2E_PORT ?? 3100}`).replace("127.0.0.1", "localhost") });

async function stubAi(page: Page) {
  await page.route(/\/api\/training\/(coach|coach-chat|next-set|library-exercise)(?:\?|$)/, (route) => route.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ ok: false }) }));
}

async function newTestAccount(page: Page) {
  await page.goto("/training");
  await page.getByTestId("sign-in-screen").getByRole("button", { name: "Continue offline" }).click();
  await page.getByTestId("dev-training-time").locator("summary").click();
  await page.getByTestId("dev-new-account").click();
  await page.waitForURL(/fresh=/);
}

test("a new account: setup, opt-in habits, starting point test, coach learning card and plan interest", async ({ page }) => {
  const consoleErrors: string[] = [];
  page.on("console", (message) => { if (message.type() === "error") consoleErrors.push(message.text()); });
  page.on("pageerror", (error) => consoleErrors.push(error.message));
  await stubAi(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await newTestAccount(page);

  const status = await page.evaluate(async () => (await fetch("/api/training/auth/status")).json());
  expect(status).toMatchObject({ authenticated: true, user: { via: "account", owner: false, admin: false, ai: { tier: "free", limit: 3 } } });
  expect(status.user.email).toMatch(/^dev-\d+@spark\.local$/);

  const flow = page.getByTestId("onboarding");
  await expect(flow).toBeVisible({ timeout: 15_000 });
  await expect(flow).toHaveAttribute("data-step", "basics");
  await expect(flow.getByTestId("setup-next")).toBeDisabled();
  await flow.getByLabel("Height (cm)").fill("198");
  await flow.getByLabel("Weight (kg)").fill("112");
  await flow.getByRole("radio", { name: "25-34" }).click();
  await flow.getByRole("radio", { name: /Some experience/ }).click();
  await flow.getByTestId("setup-next").click();

  // How to use Spark: guided (with the starting point test) or mostly logging your own sets.
  await expect(flow).toHaveAttribute("data-step", "style");
  await expect(flow).toContainText("Mostly log my own sets");
  // One-choice steps have no Next button (a tap moves on), so a habitual Next tap can't skip a step.
  await expect(flow.getByTestId("setup-next")).toHaveCount(0);
  await flow.getByRole("radio", { name: /Guide me/ }).click();
  await expect(flow).toHaveAttribute("data-step", "focus");
  const stronger = flow.getByRole("button", { name: /Get stronger/ });
  if ((await stronger.getAttribute("aria-pressed")) !== "true") await stronger.click();
  await flow.getByTestId("setup-next").click();
  await flow.getByRole("radio", { name: /Losing slowly/ }).click();
  await expect(flow).toHaveAttribute("data-step", "schedule");
  await flow.getByTestId("setup-next").click();
  await flow.getByRole("radio", { name: /Let the coach decide/ }).click();
  await expect(flow).toHaveAttribute("data-step", "location");
  await flow.getByRole("radio", { name: /A full gym/ }).click();
  await expect(flow).toHaveAttribute("data-step", "extras");
  await flow.getByTestId("setup-next").click();
  await flow.getByTestId("setup-next").click();
  await flow.getByRole("radio", { name: /A mix/ }).click();

  // Momentum: training quests are on; no habit or reward is picked for you.
  await expect(flow).toHaveAttribute("data-step", "momentum");
  const habits = flow.getByTestId("momentum-habit-picker").or(flow.locator(".momentum-habit-list"));
  await expect(habits.getByRole("checkbox")).toHaveCount(7);
  for (const box of await habits.getByRole("checkbox").all()) await expect(box).not.toBeChecked();
  await expect(flow.getByText("No porn")).toBeVisible();
  await habits.getByRole("checkbox", { name: /8,000 steps/ }).check();
  await flow.getByTestId("setup-next").click();

  await expect(flow).toHaveAttribute("data-step", "review");
  await expect(flow.locator(".training-setup-summary")).toContainText("198 cm · 112 kg");
  await expect(flow.locator(".training-setup-summary")).toContainText("1 habits");
  await flow.getByTestId("setup-next").click();

  await expect(flow).toHaveAttribute("data-step", "assessment");
  // How the test works comes first, with a choice of time; what doesn't fit continues next time.
  await expect(flow.getByRole("heading", { name: "How the starting point test works" })).toBeVisible();
  await expect(flow.getByTestId("assessment-intro")).toContainText("Tap Warmup for one or two lighter sets");
  await flow.getByRole("radio", { name: /^90/ }).click();
  await expect(flow.getByTestId("assessment-today").locator("li")).toHaveCount(9);
  await flow.getByRole("radio", { name: /^45/ }).click();
  await expect(flow.getByTestId("assessment-later")).toBeVisible();
  await flow.getByRole("radio", { name: /^90/ }).click();
  await expect(flow).toContainText("a week of Premium coach");
  await flow.getByTestId("onboarding-start-test").click();
  // Last step on browsers that can install Spark: how to put it on the home screen.
  await expect(flow.getByTestId("onboarding-install")).toBeVisible();
  await expect(flow.getByTestId("onboarding-install")).toContainText(/Install Spark/);
  await flow.getByTestId("onboarding-install-continue").click();
  await expect(flow).toBeHidden();

  // The test runs in the normal guided workout, with its instructions visible once started.
  await expect(page.locator(".training-app")).toContainText("One test set per lift, so the coach learns your starting point.");
  await page.getByRole("button", { name: "Start workout" }).click();
  await page.locator(".training-flow-timeline").getByRole("button", { name: /Leg press/ }).click();
  await expect(page.getByTestId("exercise-card-leg-press")).toBeVisible();
  await expect(page.getByTestId("assessment-note")).toContainText("How hard:");
  await expect(page.getByTestId("assessment-note")).toContainText("Log:");
  await expect(page.locator(".training-app")).toContainText("Starting point test");

  // Today: the learning card shows progress, workouts left and the reward.
  await leaveWorkoutIfActive(page);
  await page.locator('nav[aria-label="Training app sections"]').getByRole("button", { name: "Today", exact: true }).click();
  const learning = page.getByTestId("coach-learning");
  await expect(learning).toContainText("4% · About 3 workouts left");
  await expect(learning).toContainText("Do the starting point test next time you train.");
  await expect(learning).toContainText("+150 Momentum points and 7 days of Premium coach");
  await expect(learning.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "4");
  // Only the habit picked in setup shows on Today.
  await expect(page.locator(".momentum-habits button")).toHaveCount(1);
  await expect(page.locator(".momentum-habits")).toContainText("8,000 steps");
  // Tapping a habit on Today ticks it off, and a second tap undoes it.
  const steps = page.locator(".momentum-habits button").first();
  await steps.click();
  await expect(steps).toHaveAttribute("aria-pressed", "true");
  await steps.click();
  await expect(steps).toHaveAttribute("aria-pressed", "false");

  // Saved to the account: setup done, profile filled in, and nothing that wasn't chosen.
  const sync = await page.evaluate(async () => (await fetch("/api/training/sync")).json());
  await expect.poll(async () => (await page.evaluate(async () => (await fetch("/api/training/sync")).json())).record?.backup?.profile?.setupCompletedAt ?? null, { timeout: 15_000 }).not.toBeNull();
  expect(sync.ok).toBe(true);

  // Your plan: Free, with Premium and Pro as "coming soon" interest.
  await page.locator('nav[aria-label="Training app sections"]').getByRole("button", { name: "Profile", exact: true }).click();
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  const plan = page.getByTestId("your-plan");
  await expect(plan).toContainText("Free · 3 of 3 AI requests left today");
  await plan.locator("> summary").click();
  await expect(plan).toContainText("Nothing you need to train is locked.");
  await plan.getByTestId("plan-more").locator("> summary").click();
  await expect(plan.getByTestId("plan-more")).toContainText("You don't need to upgrade");
  await expect(plan.getByTestId("plan-comparison")).toContainText("59 kr / month · coming soon");
  await plan.getByRole("button", { name: "Upgrade to Premium" }).click();
  await plan.getByRole("button", { name: "I'm interested" }).click();
  await expect(plan).toContainText("Thanks! You'll hear when Premium is ready.");
  const after = await page.evaluate(async () => (await fetch("/api/training/auth/status")).json());
  expect(after.user.interest).toMatchObject({ tier: "premium" });
  // The model list only offers what the plan includes.
  await page.locator(".training-provider-panel > summary").click();
  await page.getByTestId("ai-turn-on").click();
  await expect(page.getByRole("radiogroup", { name: "AI model" }).getByRole("radio")).toHaveText([/GPT-6 Luna/]);
  await expect(page.getByTestId("ai-turn-off")).toBeVisible();
  // Stubbed AI routes answer 503 on purpose; anything else in the console is a bug.
  expect(consoleErrors.filter((text) => !/503|Failed to load resource/.test(text))).toEqual([]);
});

test.describe("iPhone Safari setup", () => {
  test.use({ userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1" });
  test("the last setup step shows how to add Spark to the Home Screen", async ({ page }) => {
    await stubAi(page);
    await page.setViewportSize({ width: 390, height: 844 });
    await newTestAccount(page);
    const flow = page.getByTestId("onboarding");
    await expect(flow).toBeVisible({ timeout: 15_000 });
    await flow.getByLabel("Height (cm)").fill("198");
    await flow.getByLabel("Weight (kg)").fill("112");
    // Through the remaining questions with their defaults.
    for (let index = 0; index < 16 && (await flow.getAttribute("data-step")) !== "assessment"; index += 1) {
      // A new account picks its own focus (nothing is pre-checked).
      if ((await flow.getAttribute("data-step")) === "focus" && (await flow.getByRole("button", { name: /Get stronger/ }).getAttribute("aria-pressed")) !== "true") await flow.getByRole("button", { name: /Get stronger/ }).click();
      const next = flow.getByTestId("setup-next");
      if (await next.isVisible()) await next.click();
      else await flow.getByRole("radio").first().click();
      await page.waitForTimeout(400);
    }
    await expect(flow).toHaveAttribute("data-step", "assessment");
    await flow.getByTestId("onboarding-test-later").click();
    const install = flow.getByTestId("onboarding-install");
    await expect(install).toBeVisible();
    await expect(install.getByTestId("install-steps").locator("li")).toHaveCount(3);
    await expect(install.getByTestId("install-steps")).toHaveAttribute("data-browser", "Safari");
    await expect(install.getByRole("button", { name: "Dismiss install suggestion" })).toHaveCount(0);
    await flow.getByTestId("onboarding-install-continue").click();
    await expect(flow).toBeHidden();
  });
});

test("mostly logging your own sets: no starting point test, and the coach says it learns from your training", async ({ page }) => {
  await stubAi(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await newTestAccount(page);
  const flow = page.getByTestId("onboarding");
  await expect(flow).toBeVisible({ timeout: 15_000 });
  await flow.getByLabel("Height (cm)").fill("198");
  await flow.getByLabel("Weight (kg)").fill("112");
  await flow.getByTestId("setup-next").click();
  await flow.getByRole("radio", { name: /Mostly log my own sets/ }).click();
  await expect(flow).toHaveAttribute("data-step", "focus");
  for (let index = 0; index < 16 && (await flow.getAttribute("data-step")) !== "review"; index += 1) {
    if ((await flow.getAttribute("data-step")) === "focus" && (await flow.getByRole("button", { name: /Get stronger/ }).getAttribute("aria-pressed")) !== "true") await flow.getByRole("button", { name: /Get stronger/ }).click();
    const next = flow.getByTestId("setup-next");
    if (await next.isVisible()) await next.click();
    else await flow.getByRole("radio").first().click();
    await page.waitForTimeout(400);
  }
  await expect(flow).toHaveAttribute("data-step", "review");
  await expect(flow.locator(".training-setup-summary")).toContainText("Mostly log my own sets");
  await flow.getByTestId("setup-next").click();
  const install = flow.getByTestId("onboarding-install");
  if (await install.isVisible({ timeout: 1500 }).catch(() => false)) await flow.getByTestId("onboarding-install-continue").click();
  await expect(flow).toBeHidden();
  const learning = page.getByTestId("coach-learning");
  await expect(learning).toContainText("Coach is learning from your training");
  await expect(learning).toContainText("Train as usual and log weight, reps and reps left");
  await expect(learning.getByTestId("start-assessment")).toHaveText("Want the coach to learn faster? Do the starting point test");
  await learning.locator("summary").click();
  await expect(learning).not.toContainText("Starting point test");
});

test("setup survives a reload: answers and the current step come back", async ({ page }) => {
  await stubAi(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await newTestAccount(page);
  const flow = page.getByTestId("onboarding");
  await expect(flow).toBeVisible({ timeout: 15_000 });
  await flow.getByLabel("Height (cm)").fill("191");
  await flow.getByLabel("Weight (kg)").fill("95");
  await flow.getByTestId("setup-next").click();
  await flow.getByRole("radio", { name: /Guide me/ }).click();
  await expect(flow).toHaveAttribute("data-step", "focus");
  await page.reload();
  await expect(flow).toBeVisible({ timeout: 15_000 });
  await expect(flow).toHaveAttribute("data-step", "focus");
  await flow.getByRole("button", { name: "Previous question" }).click();
  await flow.getByRole("button", { name: "Previous question" }).click();
  await expect(flow.getByLabel("Height (cm)")).toHaveValue("191");
  await expect(flow.getByLabel("Weight (kg)")).toHaveValue("95");
});


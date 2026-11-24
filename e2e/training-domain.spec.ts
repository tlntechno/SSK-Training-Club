import { expect, test } from "@playwright/test";

// Spark on its own domain (2026-11-23): the same site serves sparkfitness.app (the app at its root) and
// pontusthelin.com (unchanged until SPARK_MOVE_TO_NEW_DOMAIN is turned on). Requests carry the Host header.
const as = (host: string) => ({ headers: { host }, maxRedirects: 0 });

test("sparkfitness.app serves the app at its root and short paths", async ({ request }) => {
  const home = await request.get("/", as("sparkfitness.app"));
  expect(home.status()).toBe(200);
  expect(await home.text()).toContain("<title>Spark</title>");

  for (const [long, short] of [["/training", "/"], ["/training/admin", "/admin"], ["/training/sign-in", "/sign-in"]]) {
    const moved = await request.get(long, as("sparkfitness.app"));
    expect(moved.status(), long).toBe(307);
    expect(new URL(moved.headers().location, "http://x").pathname, long).toBe(short);
  }
  expect((await request.get("/sign-in", as("sparkfitness.app"))).status()).toBe(200);

  // The page links the root-scoped manifest there (Netlify serves static files before rewrites).
  expect(await home.text()).toContain("/spark-manifest.webmanifest");
  // The home-screen app starts at "/" there.
  const manifest = await (await request.get("/training-manifest.webmanifest", as("sparkfitness.app"))).json();
  expect(manifest).toMatchObject({ start_url: "/", scope: "/" });
  // Assets and the API keep their paths.
  expect((await request.get("/training/icon.svg", as("sparkfitness.app"))).status()).toBe(200);
  expect((await request.get("/api/training/auth/status", as("sparkfitness.app"))).status()).toBe(200);

  // The portfolio and SSK stay on pontusthelin.com; www goes to the bare domain.
  expect((await request.get("/ssk", as("sparkfitness.app"))).headers().location).toBe("https://pontusthelin.com/ssk");
  expect((await request.get("/", as("www.sparkfitness.app"))).headers().location).toMatch(/^https:\/\/sparkfitness\.app\/?$/);
});

test("pontusthelin.com keeps its portfolio and, until the switch, its /training app", async ({ request }) => {
  const home = await request.get("/", as("pontusthelin.com"));
  expect(home.status()).toBe(200);
  expect(await home.text()).not.toContain("<title>Spark</title>");
  const manifest = await (await request.get("/training-manifest.webmanifest", as("pontusthelin.com"))).json();
  expect(manifest).toMatchObject({ start_url: "/training", scope: "/training" });
  const app = await request.get("/training", as("pontusthelin.com"));
  expect(app.status()).toBe(200);
  expect(await app.text()).toContain("/training-manifest.webmanifest");
});

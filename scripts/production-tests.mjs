import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { createHmac } from "node:crypto";
import vm from "node:vm";
import ts from "typescript";

const require = createRequire(import.meta.url);
const authModule = { exports: {} };
process.env.TRAINING_AUTH_SECRET = "isolated-test-secret-not-a-production-key";
process.env.TRAINING_ACCESS_CODE = "isolated-test-code";
const authCode = ts.transpileModule(readFileSync("src/features/training/serverAuth.ts", "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
vm.runInNewContext(authCode, { require, module: authModule, exports: authModule.exports, process, Buffer, Date });
const auth = authModule.exports;
const request = (value) => ({ cookies: { get: () => ({ value }) } });
assert.equal(auth.isTrainingSessionValid(request(auth.createTrainingSessionCookie())), true);
assert.equal(auth.isTrainingSessionValid(request(`${auth.createTrainingSessionCookie()}.extra`)), false);
assert.equal(auth.isTrainingSessionValid(request("invalid")), false);
for (const timestamp of [Date.now() + 86400000, Date.now() - 31 * 86400000]) {
  const payload = `${timestamp}.test-nonce`;
  const signature = createHmac("sha256", process.env.TRAINING_AUTH_SECRET).update(payload).digest("base64url");
  assert.equal(auth.isTrainingSessionValid(request(`${payload}.${signature}`)), false, "Future and expired sessions are rejected even with a valid signature");
}
assert.equal(auth.verifyTrainingAccessCode("wrong"), false);
assert.equal(auth.verifyTrainingAccessCode("isolated-test-code"), true);

const listeners = {};
const warmed = [];
const deleted = [];
const cache = {
  addAll: async (urls) => warmed.push(...urls),
  match: async () => new Response('<script src="/_next/static/chunks/training.js"></script><link href="/_next/static/css/training.css">'),
  put: async () => undefined
};
const caches = { open: async () => cache, keys: async () => ["unrelated-user-cache", "training-companion-v2", "training-companion-v3", "training-companion-v4", "training-companion-v5", "training-companion-v6"], delete: async (key) => deleted.push(key) };
vm.runInNewContext(readFileSync("public/training-sw.js", "utf8"), {
  self: { location: { hostname: "coach.example", origin: "https://coach.example" }, registration: { scope: "https://coach.example/training" }, addEventListener: (type, handler) => { listeners[type] = handler; }, skipWaiting: async () => {}, clients: { claim: async () => {} } },
  caches, URL, Response, fetch: async () => new Response("asset")
});
let pending;
listeners.install({ waitUntil: (promise) => { pending = promise; } });
await pending;
assert.ok(warmed.includes("/_next/static/chunks/training.js"), "The offline app caches executable chunks, not just its HTML");
assert.ok(warmed.includes("/_next/static/css/training.css"));
assert.ok(warmed.includes("/brand/spark/spark-logo-chalk.svg"), "The brand is available on a first offline launch");
for (const name of ["bar", "angled-bar", "mag", "v-handle", "rope", "single-handle"]) {
  const src = `/training/grips/approved-20261125/${name}@2x.webp`;
  assert.ok(warmed.includes(src), "Grip artwork is available offline");
  assert.ok(readFileSync(`public${src}`).subarray(8, 12).toString() === "WEBP", "Grip artwork resolves to a real WebP file");
}
for (const { src } of JSON.parse(readFileSync("public/training-manifest.webmanifest", "utf8")).icons) {
  assert.ok(warmed.includes(src), "Install icons are available offline");
  assert.ok(readFileSync(`public${src}`).length > 0, "Install icons resolve to real assets");
}
listeners.activate({ waitUntil: (promise) => { pending = promise; } });
await pending;
assert.deepEqual(deleted, ["training-companion-v2", "training-companion-v3", "training-companion-v4", "training-companion-v5", "training-companion-v6"], "Worker upgrades preserve the current cache and unrelated origin caches");
let response;
listeners.fetch({ request: { method: "GET", url: "https://coach.example/_next/static/chunks/training.js" }, respondWith: (promise) => { response = promise; } });
assert.ok(await response, "Cached immutable assets have an offline fetch path");
response = undefined;
listeners.fetch({ request: { method: "GET", mode: "navigate", url: "https://coach.example/training/reset" }, respondWith: (promise) => { response = promise; } });
assert.equal(response, undefined, "Reset pages must never replace the offline app shell");
// On sparkfitness.app the app lives at "/" (2026-11-23): the same worker, registered there, keeps "/" as the shell.
{
  const rootListeners = {};
  const rootWarmed = [];
  const rootCache = { ...cache, addAll: async (urls) => rootWarmed.push(...urls) };
  vm.runInNewContext(readFileSync("public/training-sw.js", "utf8"), {
    self: { location: { hostname: "sparkfitness.app", origin: "https://sparkfitness.app" }, registration: { scope: "https://sparkfitness.app/" }, addEventListener: (type, handler) => { rootListeners[type] = handler; }, skipWaiting: async () => {}, clients: { claim: async () => {} } },
    caches: { ...caches, open: async () => rootCache, match: async () => new Response("cached shell") }, URL, Response, fetch: async () => new Response("shell")
  });
  let rootPending;
  rootListeners.install({ waitUntil: (promise) => { rootPending = promise; } });
  await rootPending;
  assert.ok(rootWarmed.includes("/"), "At the root of its own domain the app shell is /");
  assert.ok(!rootWarmed.includes("/training"), "and not /training");
  let rootResponse;
  rootListeners.fetch({ request: { method: "GET", mode: "navigate", url: "https://sparkfitness.app/" }, respondWith: (promise) => { rootResponse = promise; }, waitUntil: () => undefined });
  assert.ok(await rootResponse, "Opening sparkfitness.app offline gets the app shell");
  rootResponse = undefined;
  rootListeners.fetch({ request: { method: "GET", mode: "navigate", url: "https://sparkfitness.app/reset" }, respondWith: (promise) => { rootResponse = promise; }, waitUntil: () => undefined });
  assert.equal(rootResponse, undefined, "The reset page there never becomes the shell either");
  const manifest = JSON.parse(readFileSync("public/spark-manifest.webmanifest", "utf8"));
  assert.equal(manifest.start_url, "/"); assert.equal(manifest.scope, "/");
}
console.log("Production boundary tests passed: session integrity and offline cache lifecycle.");

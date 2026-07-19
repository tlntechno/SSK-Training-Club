#!/usr/bin/env node

import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";

const rootDir = fileURLToPath(new URL("..", import.meta.url));
const host = "127.0.0.1";
const nextBin = join(rootDir, "node_modules", ".bin", process.platform === "win32" ? "next.cmd" : "next");
const reusableBaseUrl = process.env.SMOKE_BASE_URL || "http://localhost:3000";

const pageChecks = [
  { path: "/", includes: "Sharp websites and tools for teams that need things to work.", excludes: "href=\"/resa\"" },
  { path: "/", includes: "Open portfolio menu" },
  { path: "/", includes: "Find fit" },
  { path: "/", includes: "Skills" },
  { path: "/", includes: "This is how your website, tool or flow could look." },
  { path: "/", includes: "Lead path ready" },
  { path: "/", includes: "This is how your idea could take shape." },
  { path: "/", includes: "Selected build" },
  { path: "/", includes: "From messy to useful, with the gaps made visible." },
  { path: "/", includes: "Ask for this audit" },
  { path: "/", includes: "Choose the collaboration shape." },
  { path: "/", includes: "Fast launch" },
  { path: "/", includes: "What the first useful week can look like." },
  { path: "/", includes: "Start this sprint" },
  { path: "/", includes: "Check whether the idea is ready to build." },
  { path: "/", includes: "Quick readiness check" },
  { path: "/", includes: "The polish is backed by practical delivery checks." },
  { path: "/", includes: "76 page checks" },
  { path: "/", includes: "/brand/pontus-thelin-mark.svg" },
  { path: "/", includes: "Pontus Thelin | Websites, tools and automation" },
  { path: "/", includes: "https://pontusthelin.se/opengraph-image" },
  { path: "/", includes: "\"@type\":\"ProfessionalService\"" },
  { path: "/", includes: "\"@type\":\"OfferCatalog\"" },
  { path: "/", includes: "Skip to content" },
  { path: "/", includes: "id=\"main-content\"" },
  { path: "/", includes: "The handover should make the next change easier." },
  { path: "/", includes: "Estimate the right first scope." },
  { path: "/", includes: "Useful answers before a sales call." },
  { path: "/", includes: "Shape the first message." },
  { path: "/", includes: "Brief preview" },
  { path: "/", includes: "What Pontus will ask next" },
  { path: "/", includes: "Technical range" },
  { path: "/", includes: "Risk to remove" },
  { path: "/", includes: "id=\"launch-proof\"" },
  { path: "/", includes: "Launch proof board" },
  { path: "/work", includes: "Project proof for websites, tools, widgets and automation." },
  { path: "/work", includes: "summary_large_image" },
  { path: "/work", includes: "https://pontusthelin.se/work" },
  { path: "/work", includes: "https://pontusthelin.se/work/opengraph-image" },
  { path: "/work", includes: "\"@type\":\"CollectionPage\"" },
  { path: "/work", includes: "\"@type\":\"ItemList\"" },
  { path: "/work", includes: "Project lens" },
  { path: "/work", includes: "id=\"work-filter-automation\"" },
  { path: "/work", includes: "id=\"work-gallery-results\"" },
  { path: "/work?filter=automation", includes: "Flow concepts that connect systems and remove manual handoffs." },
  { path: "/work?filter=automation", includes: "Enterprise Automation Concepts" },
  { path: "/work/ssk-training-club", includes: "A live example of how a local business website can feel premium" },
  { path: "/work/ssk-training-club", includes: "Could this be your version?" },
  { path: "/work/ssk-training-club", includes: "Translate the proof into a useful first move." },
  { path: "/work/ssk-training-club", includes: "Different proof for the next kind of client problem." },
  { path: "/work/mendix-time-picker", includes: "A reusable widget pattern for turning a small UX gap" },
  { path: "/work/mendix-time-picker", includes: "mendix-time-picker-preview.png" },
  { path: "/work/factory-layout-react-leaflet", includes: "An interactive map surface for making complex floor plans" },
  { path: "/work/factory-layout-react-leaflet", includes: "factory-layout-preview.png" },
  { path: "/work/ai-response-evaluation", includes: "A practical evaluation flow for comparing AI responses" },
  { path: "/work/ai-response-evaluation", includes: "ai-evaluation-preview.png" },
  { path: "/work/slot-machine-experiment", includes: "A browser game prototype used to explore state" },
  { path: "/work/slot-machine-experiment", includes: "slot-machine-preview.png" },
  { path: "/work/enterprise-automation-concepts", includes: "A set of automation patterns for connecting forms" },
  { path: "/work/enterprise-automation-concepts", includes: "automation-flow-preview.png" },
  { path: "/work/enterprise-automation-concepts", includes: "An operations layer that removes manual handoffs" },
  { path: "/work/enterprise-automation-concepts", includes: "https://pontusthelin.se/work/enterprise-automation-concepts" },
  {
    path: "/work/enterprise-automation-concepts",
    includes: "https://pontusthelin.se/work/enterprise-automation-concepts/opengraph-image"
  },
  { path: "/work/enterprise-automation-concepts", includes: "\"@type\":\"BreadcrumbList\"" },
  { path: "/missing-portfolio-route", status: 404, includes: "This route is not part of the build." },
  { path: "/missing-portfolio-route", status: 404, includes: "Route recovery" },
  { path: "/work/not-a-case-study", status: 404, includes: "Open work archive" },
  { path: "/robots.txt", includes: "Sitemap: https://pontusthelin.se/sitemap.xml" },
  { path: "/sitemap.xml", includes: "https://pontusthelin.se/work/enterprise-automation-concepts", excludes: "/resa" },
  { path: "/ssk", includes: "Training Club", excludes: "href=\"/resa\"" },
  { path: "/ssk/om-oss", includes: "Training Club" },
  { path: "/ssk/traningspass", includes: "Training Club" },
  { path: "/ssk/pt", includes: "Training Club" },
  { path: "/ssk/bli-medlem", includes: "Training Club" },
  { path: "/ssk/oppettider", includes: "Training Club" },
  { path: "/ssk/kontakt", includes: "Training Club" },
  { path: "/training", includes: "Training Companion" },
  { path: "/training", includes: "Adaptive Coach" },
  { path: "/training/reset", includes: "Resetting Training Companion data and cache" },
  { path: "/resa", includes: "Skåne runt" },
  { path: "/resa", includes: "26–31 juli 2026" },
  { path: "/resa", includes: "Väderprognos · Open-Meteo" },
  { path: "/resa", includes: "Ystad" },
  { path: "/resa", includes: "Simrishamn" },
  { path: "/resa", includes: "Helsingborg" },
  { path: "/resa", includes: "Fritiden Hotell &amp; Kongress" },
  { path: "/resa", includes: "Home Hotel Grand, Helsingborg" },
  { path: "/resa", includes: "Bokad" },
  { path: "/resa", includes: "11 000 kr" },
  { path: "/resa", includes: "15 000 kr" },
  { path: "/resa", includes: "Skriv ut / spara som PDF" },
  { path: "/resa", includes: "noindex, nofollow" },
  { path: "/resa", includes: "Ystad, Greveholm och Helsingborg", excludes: "Hotel Svea" },
  { path: "/resa", includes: "Fria Bad, kompisar och första barrundan", excludes: "First Camp Sibbarp" },
  { path: "/resa", includes: "Strandhäng och huvudkvällen", excludes: "AromaSpa" },
  { path: "/resa", includes: "Hjularöd – verklighetens Greveholm", excludes: "Brösarps backar" },
  { path: "/resa", includes: "Kompisarnas eget rum", excludes: "Stenshuvud" },
  { path: "/resa", includes: "Elite Hotel Mollberg", excludes: "Skanör" },
  { path: "/resa", includes: "Radisson Blu Metropol", excludes: "Malmö Saluhall" }
];

const redirectChecks = [
  { from: "/projects", to: "/work" },
  { from: "/hem", to: "/ssk" },
  { from: "/om-oss", to: "/ssk/om-oss" },
  { from: "/traningspass", to: "/ssk/traningspass" },
  { from: "/pt", to: "/ssk/pt" },
  { from: "/bli-medlem", to: "/ssk/bli-medlem" },
  { from: "/oppettider", to: "/ssk/oppettider" },
  { from: "/kontakt", to: "/ssk/kontakt" }
];

const sourceChecks = [
  { path: "src/app/error.tsx", includes: "Runtime recovery" },
  { path: "src/app/error.tsx", includes: "Retry this view" },
  { path: "src/app/api/training/coach/route.ts", includes: "OPENAI_API_KEY" },
  { path: "src/app/api/training/coach/route.ts", includes: "store: false" },
  { path: "src/app/api/training/coach/route.ts", includes: "json_schema" }
];

let serverOutput = "";
let nextServer;
let baseUrl = await getReusableServer(reusableBaseUrl);

try {
  if (!baseUrl) {
    const port = Number(process.env.SMOKE_PORT) || (await findOpenPort());
    baseUrl = `http://${host}:${port}`;
    nextServer = startServer(port);
    await waitForServer();
  } else {
    console.log(`Reusing local server at ${baseUrl}.`);
  }

  await verifyPages();
  await verifyRedirects();
  await verifySourceFiles();
  console.log(
    `Smoke routes passed: ${pageChecks.length} pages, ${sourceChecks.length} source checks and ${redirectChecks.length} redirects.`
  );
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  if (serverOutput.trim()) {
    console.error("\nLast Next.js output:");
    console.error(serverOutput.slice(-4000));
  }
  process.exitCode = 1;
} finally {
  await stopServer();
}

async function verifyPages() {
  for (const check of pageChecks) {
    const response = await fetchWithTimeout(`${baseUrl}${check.path}`);
    const expectedStatus = check.status ?? 200;
    if (response.status !== expectedStatus) {
      throw new Error(`Expected ${check.path} to return ${expectedStatus}, got ${response.status}.`);
    }

    const body = await response.text();
    if (!body.includes(check.includes)) {
      throw new Error(`Expected ${check.path} to include "${check.includes}".`);
    }

    if (check.excludes && body.includes(check.excludes)) {
      throw new Error(`Expected ${check.path} not to include "${check.excludes}".`);
    }
  }
}

async function verifyRedirects() {
  const redirectStatuses = new Set([301, 302, 307, 308]);

  for (const check of redirectChecks) {
    const response = await fetchWithTimeout(`${baseUrl}${check.from}`, { redirect: "manual" });
    if (!redirectStatuses.has(response.status)) {
      throw new Error(`Expected ${check.from} to redirect, got ${response.status}.`);
    }

    const location = response.headers.get("location");
    const redirectedPath = location ? new URL(location, baseUrl).pathname : "";
    if (redirectedPath !== check.to) {
      throw new Error(`Expected ${check.from} to redirect to ${check.to}, got ${redirectedPath || "no location"}.`);
    }
  }
}

async function verifySourceFiles() {
  for (const check of sourceChecks) {
    const body = await readFile(join(rootDir, check.path), "utf8");
    if (!body.includes(check.includes)) {
      throw new Error(`Expected ${check.path} to include "${check.includes}".`);
    }
  }
}

async function waitForServer() {
  for (let attempt = 0; attempt < 80; attempt += 1) {
    if (nextServer?.exitCode !== null) {
      throw new Error(`Next.js dev server exited early with code ${nextServer.exitCode}.`);
    }

    try {
      const response = await fetchWithTimeout(`${baseUrl}/`, {}, 1200);
      if (response.ok) {
        await response.arrayBuffer();
        return;
      }
    } catch {
      // Server is still compiling or not listening yet.
    }

    await delay(250);
  }

  throw new Error(`Timed out waiting for Next.js at ${baseUrl}.`);
}

async function fetchWithTimeout(url, options = {}, timeoutMs = 5000) {
  const controller = new AbortController();
  const timeout = globalThis.setTimeout(() => controller.abort(), timeoutMs);

  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    globalThis.clearTimeout(timeout);
  }
}

async function stopServer() {
  if (!nextServer) {
    return;
  }

  if (nextServer.exitCode !== null || nextServer.signalCode !== null) {
    return;
  }

  nextServer.kill("SIGTERM");
  await Promise.race([
    new Promise((resolve) => nextServer.once("exit", resolve)),
    delay(3000).then(() => nextServer.kill("SIGKILL"))
  ]);
}

async function getReusableServer(url) {
  try {
    const response = await fetchWithTimeout(url, {}, 900);
    if (!response.ok) {
      return undefined;
    }

    const body = await response.text();
    return body.includes(pageChecks[0].includes) ? url.replace(/\/$/, "") : undefined;
  } catch {
    return undefined;
  }
}

function startServer(port) {
  const server = spawn(nextBin, ["dev", "--hostname", host, "--port", String(port)], {
    cwd: rootDir,
    env: {
      ...process.env,
      NEXT_TELEMETRY_DISABLED: "1"
    },
    stdio: ["ignore", "pipe", "pipe"]
  });

  server.stdout.on("data", collectServerOutput);
  server.stderr.on("data", collectServerOutput);

  return server;
}

async function findOpenPort() {
  return await new Promise((resolve, reject) => {
    const probe = createServer();
    probe.once("error", reject);
    probe.listen(0, host, () => {
      const address = probe.address();
      probe.close(() => {
        if (address && typeof address === "object") {
          resolve(address.port);
          return;
        }

        reject(new Error("Could not allocate a smoke-test port."));
      });
    });
  });
}

function collectServerOutput(chunk) {
  serverOutput += chunk.toString();
  if (serverOutput.length > 12000) {
    serverOutput = serverOutput.slice(-8000);
  }
}

const CACHE_NAME = "training-companion-v7";
const CACHE_PREFIX = "training-companion-";
// Where the app lives: "/training" on pontusthelin.com, "/" on sparkfitness.app (2026-11-23). Taken from the scope
// the worker was registered with, so one worker file serves both.
const APP_PATH = new URL(self.registration.scope).pathname.replace(/\/$/, "") || "/";
const inApp = (pathname) => APP_PATH === "/" || pathname === APP_PATH || pathname.startsWith(`${APP_PATH}/`);
const CORE_ASSETS = [
  APP_PATH, "/training-manifest.webmanifest", "/training/icon.svg",
  "/brand/spark/spark-logo-chalk.svg", "/brand/spark/spark-favicon.svg",
  "/brand/spark/spark-favicon-32.png", "/brand/spark/spark-favicon-48.png",
  "/brand/spark/spark-app-icon-ember.svg", "/brand/spark/spark-touch-icon-180.png",
  "/brand/spark/spark-app-icon-ember-192.png", "/brand/spark/spark-app-icon-ember-512.png",
  "/brand/spark/spark-app-icon-ember-1024.png", "/brand/spark/spark-maskable-512.png",
  // Approved grip equipment artwork (2026-11-25), so the grip picker works offline in the gym.
  ...["bar", "angled-bar", "mag", "v-handle", "rope", "single-handle"].map((name) => `/training/grips/approved-20261125/${name}@2x.webp`)
];
const CORE_ASSET_SET = new Set(CORE_ASSETS);
const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "::1"]);
const IS_LOCAL_DEV = LOCAL_HOSTS.has(self.location.hostname);
self.addEventListener("push", (event) => {
  const payload = event.data?.json?.() ?? {};
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clients) => {
      if (clients.some((client) => client.visibilityState === "visible" && client.focused)) {
        return undefined;
      }
      return self.registration.showNotification(payload.title || "Rest complete", {
        body: payload.body || "Start the next set when ready.",
        tag: payload.tag || "training-rest",
        renotify: true,
        silent: false,
        icon: "/brand/spark/spark-app-icon-ember-192.png",
        badge: "/brand/spark/spark-favicon-48.png",
        data: { url: APP_PATH }
      });
    })
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clients) => {
      const existing = clients.find((client) => inApp(new URL(client.url).pathname));
      return existing ? existing.focus() : self.clients.openWindow(APP_PATH);
    })
  );
});

if (IS_LOCAL_DEV) {
  self.addEventListener("install", (event) => {
    event.waitUntil(self.skipWaiting());
  });

  self.addEventListener("activate", (event) => {
    event.waitUntil(
      caches
        .keys()
        .then((keys) => Promise.all(keys.filter((key) => key.startsWith(CACHE_PREFIX)).map((key) => caches.delete(key))))
        .then(() => self.registration.unregister())
        .then(() => self.clients.matchAll({ includeUncontrolled: true, type: "window" }))
        .then((clients) =>
          Promise.all(
            clients.map((client) => {
              const clientUrl = new URL(client.url);
              return clientUrl.origin === self.location.origin && inApp(clientUrl.pathname) ? client.navigate(client.url) : undefined;
            })
          )
        )
    );
  });
} else {
  self.addEventListener("install", (event) => {
    event.waitUntil(
      caches.open(CACHE_NAME).then(async (cache) => {
        await cache.addAll(CORE_ASSETS);
        const shell = await cache.match(APP_PATH);
        const html = await shell.text();
        const assets = [...new Set([...html.matchAll(/["'](\/_next\/static\/[^"']+)["']/g)].map((match) => match[1]))];
        await cache.addAll(assets);
      }).then(() => self.skipWaiting())
    );
  });

  self.addEventListener("activate", (event) => {
    event.waitUntil(
      caches
        .keys()
        .then((keys) => Promise.all(keys.filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME).map((key) => caches.delete(key))))
        .then(() => self.clients.claim())
    );
  });

  self.addEventListener("fetch", (event) => {
    if (event.request.method !== "GET") {
      return;
    }

    const requestUrl = new URL(event.request.url);
    if (requestUrl.origin !== self.location.origin) {
      return;
    }

    if (requestUrl.pathname.startsWith("/_next/")) {
      if (requestUrl.pathname.startsWith("/_next/static/")) {
        event.respondWith(caches.open(CACHE_NAME).then(async (cache) => {
          const cached = await cache.match(event.request);
          if (cached) return cached;
          const response = await fetch(event.request);
          if (response.ok) await cache.put(event.request, response.clone());
          return response;
        }));
      }
      return;
    }

    if (event.request.mode === "navigate" && [APP_PATH, `${APP_PATH}/`.replace("//", "/")].includes(requestUrl.pathname)) {
      event.respondWith(
        fetch(event.request)
          .then((response) => {
            const copy = response.clone();
            if (response.ok) event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.put(APP_PATH, copy)));
            return response;
          })
          .catch(() => caches.match(APP_PATH))
      );
      return;
    }

    if (CORE_ASSET_SET.has(requestUrl.pathname)) {
      event.respondWith(
        caches.match(event.request).then((cached) => {
          if (cached) {
            return cached;
          }

          return fetch(event.request).then((response) => {
            const copy = response.clone();
            if (response.ok) event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy)));
            return response;
          });
        })
      );
    }
  });
}

const CACHE_NAME = "training-companion-v2";
const CACHE_PREFIX = "training-companion-";
const CORE_ASSETS = ["/training", "/training-manifest.webmanifest", "/training/icon.svg"];
const CORE_ASSET_SET = new Set(CORE_ASSETS);
const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "::1"]);
const IS_LOCAL_DEV = LOCAL_HOSTS.has(self.location.hostname);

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
              return clientUrl.origin === self.location.origin && clientUrl.pathname.startsWith("/training") ? client.navigate(client.url) : undefined;
            })
          )
        )
    );
  });
} else {
  self.addEventListener("install", (event) => {
    event.waitUntil(
      caches.open(CACHE_NAME).then((cache) => cache.addAll(CORE_ASSETS)).then(() => self.skipWaiting())
    );
  });

  self.addEventListener("activate", (event) => {
    event.waitUntil(
      caches
        .keys()
        .then((keys) => Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))))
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
      return;
    }

    if (event.request.mode === "navigate" && requestUrl.pathname.startsWith("/training")) {
      event.respondWith(
        fetch(event.request)
          .then((response) => {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put("/training", copy));
            return response;
          })
          .catch(() => caches.match("/training"))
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
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
            return response;
          });
        })
      );
    }
  });
}

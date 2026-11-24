"use client";

import { useEffect } from "react";
import { listenForInstallPrompt } from "@/features/training/installPrompt";

const TRAINING_CACHE_PREFIX = "training-companion-";
const TRAINING_WORKER_PATH = "/training-sw.js";

function isTrainingWorker(registration: ServiceWorkerRegistration) {
  return [registration.active, registration.installing, registration.waiting].some((worker) => worker?.scriptURL.endsWith(TRAINING_WORKER_PATH));
}

function clearTrainingCaches() {
  if (!("caches" in window)) {
    return;
  }

  caches.keys().then((keys) => {
    for (const key of keys) {
      if (key.startsWith(TRAINING_CACHE_PREFIX)) {
        caches.delete(key);
      }
    }
  });
}

export function TrainingPwaRegistrar() {
  // The install prompt can fire right after load; keep it for the install card (see installPrompt.ts).
  useEffect(() => listenForInstallPrompt(), []);

  useEffect(() => {
    if (!("serviceWorker" in navigator)) {
      return;
    }

    if (process.env.NODE_ENV !== "production") {
      navigator.serviceWorker.getRegistrations().then((registrations) => {
        for (const registration of registrations) {
          if (isTrainingWorker(registration)) {
            registration.unregister();
          }
        }
      });

      clearTrainingCaches();
      return;
    }

    // The app lives at /training on pontusthelin.com and at / on sparkfitness.app (2026-11-23); the worker's scope
    // follows. An old root-scoped worker on pontusthelin.com is still cleaned up.
    const appScope = window.location.pathname.startsWith("/training") ? "/training" : "/";
    navigator.serviceWorker
      .getRegistrations()
      .then((registrations) =>
        Promise.all(
          registrations.map((registration) => {
            const scopePath = new URL(registration.scope).pathname;
            return isTrainingWorker(registration) && appScope === "/training" && scopePath === "/" ? registration.unregister() : Promise.resolve(false);
          })
        )
      )
      .finally(() => {
        navigator.serviceWorker.register(TRAINING_WORKER_PATH, { scope: appScope }).catch(() => {
          // PWA registration should never block the training UI.
        });
      });
  }, []);

  return null;
}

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

    navigator.serviceWorker
      .getRegistrations()
      .then((registrations) =>
        Promise.all(
          registrations.map((registration) => {
            const scopePath = new URL(registration.scope).pathname;
            return isTrainingWorker(registration) && scopePath === "/" ? registration.unregister() : Promise.resolve(false);
          })
        )
      )
      .finally(() => {
        navigator.serviceWorker.register(TRAINING_WORKER_PATH, { scope: "/training" }).catch(() => {
          // PWA registration should never block the training UI.
        });
      });
  }, []);

  return null;
}

import Script from "next/script";

const resetScript = `
(async () => {
  const status = document.getElementById("training-reset-status");
  const setStatus = (message) => {
    if (status) {
      status.textContent = message;
    }
  };
  const deleteTrainingDb = () =>
    new Promise((resolve, reject) => {
      if (!("indexedDB" in window)) {
        resolve();
        return;
      }

      const request = indexedDB.deleteDatabase("ssk-training-companion");
      const timeout = window.setTimeout(() => reject(new Error("IndexedDB delete timed out.")), 2500);

      request.onsuccess = () => {
        window.clearTimeout(timeout);
        resolve();
      };
      request.onerror = () => {
        window.clearTimeout(timeout);
        reject(request.error);
      };
      request.onblocked = () => {
        window.clearTimeout(timeout);
        reject(new Error("IndexedDB delete is blocked by another tab."));
      };
    });

  try {
    localStorage.removeItem("ssk-training-active-workout");
    localStorage.removeItem("ssk-training-active-tab");
    sessionStorage.removeItem("ssk-training-active-rest-timer");

    setStatus("Clearing local training database...");
    await deleteTrainingDb();

    setStatus("Clearing local PWA worker...");
    if ("serviceWorker" in navigator) {
      const registrations = await navigator.serviceWorker.getRegistrations();
      await Promise.all(
        registrations.map((registration) => {
          const scopePath = new URL(registration.scope).pathname;
          const workerUrls = [registration.active, registration.installing, registration.waiting]
            .filter(Boolean)
            .map((worker) => worker.scriptURL);
          const isTrainingWorker = workerUrls.some((url) => url.endsWith("/training-sw.js"));
          return isTrainingWorker || scopePath === "/" || scopePath.startsWith("/training") ? registration.unregister() : false;
        })
      );
    }

    setStatus("Clearing training caches...");
    if ("caches" in window) {
      const keys = await caches.keys();
      await Promise.all(keys.filter((key) => key.startsWith("training-companion-")).map((key) => caches.delete(key)));
    }

    setStatus("Training data reset. Opening Training Companion...");
  } catch {
    setStatus("Reset attempted. Opening Training Companion...");
  }

  window.setTimeout(() => {
    window.location.replace("/training?fresh=" + Date.now());
  }, 500);
})();
`;

export default function TrainingResetPage() {
  return (
    <main id="main-content" className="training-app training-app--loading">
      <div className="training-loading">
        <h1>Training Companion</h1>
        <p id="training-reset-status">Resetting Training Companion data and cache...</p>
      </div>
      <Script id="training-reset-script" strategy="afterInteractive" dangerouslySetInnerHTML={{ __html: resetScript }} />
    </main>
  );
}

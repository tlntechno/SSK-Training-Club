const resetScript = `
(async () => {
  const status = document.getElementById("training-reset-status");
  const setStatus = (message) => {
    if (status) {
      status.textContent = message;
    }
  };

  try {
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

    setStatus("Cache reset. Opening Training Companion...");
  } catch {
    setStatus("Cache reset attempted. Opening Training Companion...");
  }

  window.setTimeout(() => {
    window.location.replace("/training?cache-reset=" + Date.now());
  }, 500);
})();
`;

export default function TrainingResetPage() {
  return (
    <main id="main-content" className="training-app training-app--loading">
      <div className="training-loading">
        <h1>Training Companion</h1>
        <p id="training-reset-status">Resetting Training Companion cache...</p>
      </div>
      <script dangerouslySetInnerHTML={{ __html: resetScript }} />
    </main>
  );
}

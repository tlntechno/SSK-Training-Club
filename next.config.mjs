/**
 * Spark on its own domain (2026-11-23): sparkfitness.app serves the training app at its root; the same site keeps
 * serving pontusthelin.com. On sparkfitness.app, "/" shows the app (rewritten to /training) and old /training links
 * move to the short paths. pontusthelin.com/training moves to sparkfitness.app only when SPARK_MOVE_TO_NEW_DOMAIN is
 * "true" in Netlify, so the switch happens once the new domain is live.
 */
const SPARK_HOST = { type: "host", value: "sparkfitness\\.app" };
const SPARK_WWW = { type: "host", value: "www\\.sparkfitness\\.app" };
const OLD_HOST = { type: "host", value: "(?:www\\.)?pontusthelin\\.com" };
const SPARK_PAGES = [["/", "/training"], ["/admin", "/training/admin"], ["/sign-in", "/training/sign-in"], ["/reset", "/training/reset"]];
const moveOldLinks = process.env.SPARK_MOVE_TO_NEW_DOMAIN === "true";

/** @type {import('next').NextConfig} */
const nextConfig = {
  // Which deploy an error report came from (Netlify sets COMMIT_REF at build time).
  env: { NEXT_PUBLIC_APP_VERSION: (process.env.COMMIT_REF ?? "dev").slice(0, 7) },
  images: {
    formats: ["image/avif", "image/webp"]
  },
  // The install manifest needs its own media type; Netlify otherwise serves .webmanifest as octet-stream.
  async headers() {
    return [
      { source: "/training-manifest.webmanifest", headers: [{ key: "Content-Type", value: "application/manifest+json; charset=utf-8" }] },
      { source: "/spark-manifest.webmanifest", headers: [{ key: "Content-Type", value: "application/manifest+json; charset=utf-8" }] }
    ];
  },
  async rewrites() {
    return {
      // Before pages: "/" on sparkfitness.app is the app, not the portfolio home page.
      beforeFiles: [
        ...SPARK_PAGES.map(([source, destination]) => ({ source, destination, has: [SPARK_HOST] })),
        // The home-screen app starts at "/" there, so it gets a manifest with that start and scope.
        { source: "/training-manifest.webmanifest", destination: "/spark-manifest.webmanifest", has: [SPARK_HOST] }
      ]
    };
  },
  async redirects() {
    return [
      { source: "/:path*", has: [SPARK_WWW], destination: "https://sparkfitness.app/:path*", permanent: true },
      // Short paths on sparkfitness.app; assets under /training (icons) stay where they are.
      ...SPARK_PAGES.filter(([short]) => short !== "/").map(([short, long]) => ({ source: long, destination: short, has: [SPARK_HOST], permanent: false })),
      { source: "/training", destination: "/", has: [SPARK_HOST], permanent: false },
      // The portfolio and the SSK site stay on pontusthelin.com.
      ...["/ssk/:path*", "/work/:path*", "/resa/:path*"].map((source) => ({ source, destination: `https://pontusthelin.com${source}`, has: [SPARK_HOST], permanent: false })),
      ...(moveOldLinks ? SPARK_PAGES.map(([short, long]) => ({ source: long, destination: `https://sparkfitness.app${short}`, has: [OLD_HOST], permanent: false })) : []),
      { source: "/hem", destination: "/ssk", permanent: true },
      { source: "/start", destination: "/ssk", permanent: true },
      { source: "/projects", destination: "/work", permanent: true },
      { source: "/nyheter", destination: "/ssk#instagram", permanent: true },
      { source: "/om-oss", destination: "/ssk/om-oss", permanent: true },
      { source: "/pt", destination: "/ssk/pt", permanent: true },
      { source: "/pt-personlig-traning", destination: "/ssk/pt", permanent: true },
      { source: "/medarbetare", destination: "/ssk/pt", permanent: true },
      { source: "/bli-medlem", destination: "/ssk/bli-medlem", permanent: true },
      { source: "/oppettider", destination: "/ssk/oppettider", permanent: true },
      { source: "/kontakt", destination: "/ssk/kontakt", permanent: true },
      { source: "/bildgalleri", destination: "/ssk#instagram", permanent: true },
      { source: "/film", destination: "/ssk/traningspass", permanent: true },
      { source: "/traningspass/:path*", destination: "/ssk/traningspass", permanent: true },
      { source: "/kom-i-gang-lordag-14-1", destination: "/ssk/bli-medlem", permanent: true },
      { source: "/bankpressteknik-med-peter-konradsson", destination: "/ssk/pt", permanent: true },
      { source: "/sjalvforsvarskurs-med-tom-rehn", destination: "/ssk/traningspass", permanent: true },
      { source: "/just-nu-klippkort-for-dina-friskvardspengar", destination: "/ssk/bli-medlem", permanent: true }
    ];
  }
};

export default nextConfig;

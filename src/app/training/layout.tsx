import type { Metadata, Viewport } from "next";

/** This request's own origin (test, deploy permalinks and production each get theirs). */
async function requestOrigin() {
  const { headers } = await import("next/headers");
  const list = await headers();
  const host = list.get("x-forwarded-host") ?? list.get("host");
  if (!host) return "";
  const proto = list.get("x-forwarded-proto")?.split(",")[0]?.trim() || (/^(localhost|127\.0\.0\.1)(:|$)/.test(host) ? "http" : "https");
  return `${proto}://${host}`;
}

export async function generateMetadata(): Promise<Metadata> {
  // iOS adds the letter tile instead of the icon when apple-touch-icon is a relative path (seen on iOS 26 even though
  // the share sheet shows the icon), so every icon link is a full URL on this request's own origin.
  const origin = await requestOrigin();
  const url = (path: string) => `${origin}${path}`;
  return {
    title: { absolute: "Spark" },
    description: "Local-first Adaptive Coach for strength, cardio, recovery and habit tracking.",
    // On sparkfitness.app the home-screen app starts at "/" (2026-11-24): its own manifest. Netlify serves static
    // files before Next's rewrites, so the page has to link the right file itself.
    manifest: url(/^https?:\/\/(www\.)?sparkfitness\.app$/.test(origin) ? "/spark-manifest.webmanifest" : "/training-manifest.webmanifest"),
    appleWebApp: {
      capable: true,
      title: "Spark",
      statusBarStyle: "black-translucent"
    },
    icons: {
      // PNG only: an SVG with sizes="any" counts as the largest icon but can't be used on the home screen.
      icon: [
        { url: url("/brand/spark/spark-app-icon-ember-512.png?v=5"), type: "image/png", sizes: "512x512" },
        { url: url("/brand/spark/spark-app-icon-ember-192.png?v=5"), type: "image/png", sizes: "192x192" },
        { url: url("/brand/spark/spark-favicon-48.png"), type: "image/png", sizes: "48x48" },
        { url: url("/brand/spark/spark-favicon-32.png"), type: "image/png", sizes: "32x32" }
      ],
      shortcut: url("/brand/spark/spark-favicon-32.png"),
      // Opaque PNGs in Apple's sizes, with a version so a phone that cached an older icon fetches it again.
      apple: [
        { url: url("/brand/spark/spark-touch-icon-180.png?v=5"), type: "image/png", sizes: "180x180" },
        { url: url("/brand/spark/spark-touch-icon-167.png?v=5"), type: "image/png", sizes: "167x167" },
        { url: url("/brand/spark/spark-touch-icon-152.png?v=5"), type: "image/png", sizes: "152x152" }
      ]
    }
  };
}

export const viewport: Viewport = {
  themeColor: "#110f0d",
  colorScheme: "dark",
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: "cover"
};

export default function TrainingLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return children;
}

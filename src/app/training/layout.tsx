import type { Metadata, Viewport } from "next";

export const metadata: Metadata = {
  title: { absolute: "Spark" },
  description: "Local-first Adaptive Coach for strength, cardio, recovery and habit tracking.",
  manifest: "/training-manifest.webmanifest",
  appleWebApp: {
    capable: true,
    title: "Spark",
    statusBarStyle: "black-translucent"
  },
  icons: {
    // PNG only. iOS picks the largest icon a page declares for the home screen; an SVG with sizes="any" counts as the
    // largest but can't be used there, so iOS fell back to a letter tile. The big PNGs make the Ember icon win.
    icon: [
      { url: "/brand/spark/spark-app-icon-ember-512.png?v=4", type: "image/png", sizes: "512x512" },
      { url: "/brand/spark/spark-app-icon-ember-192.png?v=4", type: "image/png", sizes: "192x192" },
      { url: "/brand/spark/spark-favicon-48.png", type: "image/png", sizes: "48x48" },
      { url: "/brand/spark/spark-favicon-32.png", type: "image/png", sizes: "32x32" }
    ],
    shortcut: "/brand/spark/spark-favicon-32.png",
    // Opaque PNGs in Apple's sizes, with a version in the URL so a phone that cached an older icon fetches it again.
    // /apple-touch-icon.png is the root fallback.
    apple: [
      { url: "/brand/spark/spark-touch-icon-180.png?v=4", type: "image/png", sizes: "180x180" },
      { url: "/brand/spark/spark-touch-icon-167.png?v=4", type: "image/png", sizes: "167x167" },
      { url: "/brand/spark/spark-touch-icon-152.png?v=4", type: "image/png", sizes: "152x152" }
    ]
  }
};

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

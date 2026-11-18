import type { Metadata, Viewport } from "next";

export const metadata: Metadata = {
  title: "Spark",
  description: "Local-first Adaptive Coach for strength, cardio, recovery and habit tracking.",
  manifest: "/training-manifest.webmanifest",
  appleWebApp: {
    capable: true,
    title: "Spark",
    statusBarStyle: "black-translucent"
  },
  icons: {
    icon: [{ url: "/training/icon.svg", type: "image/svg+xml" }],
    apple: [{ url: "/training/icon.svg", type: "image/svg+xml" }]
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

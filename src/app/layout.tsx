import type { Metadata } from "next";
import { portfolioBaseUrl } from "@/content/urls";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(portfolioBaseUrl),
  title: {
    default: "Pontus Thelin | Websites, tools and automation",
    template: "%s | Pontus Thelin"
  },
  description:
    "Sharp websites, internal tools, Mendix solutions, integrations and automation flows built by Pontus Thelin.",
  alternates: {
    canonical: "/"
  },
  icons: {
    icon: [{ url: "/brand/pontus-thelin-mark.svg", type: "image/svg+xml" }],
    shortcut: "/brand/pontus-thelin-mark.svg",
    apple: "/brand/pontus-thelin-mark.svg"
  },
  openGraph: {
    title: "Pontus Thelin",
    description:
      "Client-first digital products, polished websites, internal tools and automation by Pontus Thelin.",
    url: "/",
    siteName: "Pontus Thelin",
    type: "website",
    locale: "en_US",
    images: [
      {
        url: "/opengraph-image",
        alt: "Pontus Thelin portfolio preview"
      }
    ]
  },
  twitter: {
    card: "summary_large_image",
    title: "Pontus Thelin | Websites, tools and automation",
    description:
      "Sharp websites, internal tools, Mendix solutions, integrations and automation flows built by Pontus Thelin.",
    images: ["/opengraph-image"]
  }
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" data-scroll-mode="none" data-scroll-behavior="smooth" suppressHydrationWarning>
      <body>
        <a className="skip-link" href="#main-content">
          Skip to content
        </a>
        {children}
      </body>
    </html>
  );
}

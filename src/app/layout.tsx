import type { Metadata } from "next";
import "./globals.css";
import { Footer } from "@/components/Footer";
import { Header } from "@/components/Header";

export const metadata: Metadata = {
  metadataBase: new URL("https://ssktrainingclub.se"),
  title: {
    default: "Södertälje SK Training Club",
    template: "%s | Södertälje SK Training Club"
  },
  description:
    "Premiumgym i Scaniarinken med Craft-kläder, handduk, gratis parkering, PT, träningspass, dusch och bastu.",
  openGraph: {
    title: "Södertälje SK Training Club",
    description:
      "Premiumgym i Scaniarinken med personlig service, inkluderade förmåner och hållbar träning.",
    type: "website",
    locale: "sv_SE",
    images: ["/images/ssk-original-hero.jpg"]
  }
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="sv">
      <body>
        <Header />
        <main>{children}</main>
        <Footer />
      </body>
    </html>
  );
}

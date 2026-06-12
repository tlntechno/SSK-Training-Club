import type { Metadata } from "next";
import { Footer } from "@/components/Footer";
import { Header } from "@/components/Header";

export const metadata: Metadata = {
  metadataBase: new URL("https://ssktrainingclub.se"),
  title: {
    absolute: "Södertälje SK Training Club",
    default: "Södertälje SK Training Club",
    template: "%s | Södertälje SK Training Club"
  },
  description:
    "Premiumgym i Scaniarinken med Craft-kläder, handduk, gratis parkering, PT, träningspass, dusch och bastu.",
  icons: {
    icon: [{ url: "/brand/ssk-training-club-logo.svg", type: "image/svg+xml" }],
    shortcut: "/brand/ssk-training-club-logo.svg",
    apple: "/brand/ssk-training-club-logo.svg"
  },
  openGraph: {
    title: "Södertälje SK Training Club",
    description:
      "Premiumgym i Scaniarinken med personlig service, inkluderade förmåner och hållbar träning.",
    type: "website",
    locale: "sv_SE",
    images: ["/images/ssk-original-hero.jpg"]
  }
};

export default function SskLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <>
      <Header />
      <main id="main-content" tabIndex={-1}>
        {children}
      </main>
      <Footer />
    </>
  );
}

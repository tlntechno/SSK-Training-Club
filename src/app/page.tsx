import type { Metadata } from "next";
import { ProjectsLanding } from "@/components/landing/ProjectsLanding";
import { portfolioBaseUrl } from "@/content/urls";

export const metadata: Metadata = {
  title: { absolute: "Pontus Thelin · Projects" },
  description: "Projects by Pontus Thelin: the Södertälje SK Training Club website and Spark, an AI training coach.",
  alternates: { canonical: "/" }
};

const structuredData = {
  "@context": "https://schema.org",
  "@type": "ItemList",
  name: "Projects by Pontus Thelin",
  itemListElement: [
    { "@type": "ListItem", position: 1, name: "Södertälje SK Training Club", url: `${portfolioBaseUrl}/ssk` },
    { "@type": "ListItem", position: 2, name: "Spark", url: `${portfolioBaseUrl}/training` }
  ]
};

export default function Home() {
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }} />
      <ProjectsLanding />
    </>
  );
}

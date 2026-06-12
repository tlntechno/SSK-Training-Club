import type { Metadata } from "next";
import { PortfolioWorkPage } from "@/components/portfolio/PortfolioHome";
import { PortfolioWorkStructuredData } from "@/components/portfolio/PortfolioStructuredData";
import { portfolioWorkFilters, type PortfolioWorkFilter } from "@/content/portfolio";

const workDescription =
  "Selected websites, tools, Mendix widgets, automation concepts and experiments by Pontus Thelin.";

export const metadata: Metadata = {
  title: "Work",
  description: workDescription,
  alternates: {
    canonical: "/work"
  },
  openGraph: {
    title: "Work | Pontus Thelin",
    description: workDescription,
    url: "/work",
    siteName: "Pontus Thelin",
    type: "website",
    images: [
      {
        url: "/work/opengraph-image",
        alt: "Pontus Thelin selected work preview"
      }
    ]
  },
  twitter: {
    card: "summary_large_image",
    title: "Work | Pontus Thelin",
    description: workDescription,
    images: ["/work/opengraph-image"]
  }
};

type WorkPageProps = {
  searchParams?: Promise<{
    filter?: string | string[];
  }>;
};

function normalizeWorkFilter(value: string | string[] | undefined): PortfolioWorkFilter["id"] {
  const candidate = Array.isArray(value) ? value[0] : value;

  if (portfolioWorkFilters.some((filter) => filter.id === candidate)) {
    return candidate as PortfolioWorkFilter["id"];
  }

  return "all";
}

export default async function WorkPage({ searchParams }: WorkPageProps) {
  const params = await searchParams;
  return (
    <>
      <PortfolioWorkStructuredData />
      <PortfolioWorkPage initialFilter={normalizeWorkFilter(params?.filter)} />
    </>
  );
}

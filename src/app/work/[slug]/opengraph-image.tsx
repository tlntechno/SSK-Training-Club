import { createPortfolioOgImage, portfolioOgContentType, portfolioOgSize } from "@/lib/portfolio-og";
import { getPortfolioCaseStudy, portfolioCaseStudies } from "@/content/portfolio";

export const alt = "Pontus Thelin case study preview";
export const size = portfolioOgSize;
export const contentType = portfolioOgContentType;

type CaseStudyImageProps = {
  params: Promise<{
    slug: string;
  }>;
};

export function generateStaticParams() {
  return portfolioCaseStudies.map((caseStudy) => ({
    slug: caseStudy.slug
  }));
}

export default async function Image({ params }: CaseStudyImageProps) {
  const { slug } = await params;
  const caseStudy = getPortfolioCaseStudy(slug);

  if (!caseStudy) {
    return createPortfolioOgImage({
      eyebrow: "Case study",
      title: "A useful digital product built with care.",
      description: "Websites, tools, widgets and automation by Pontus Thelin.",
      tags: ["Portfolio", "Proof", "PT Studio"]
    });
  }

  return createPortfolioOgImage({
    eyebrow: caseStudy.client,
    title: caseStudy.title,
    description: caseStudy.snapshotTitle,
    tags: [caseStudy.year, ...caseStudy.tags]
  });
}

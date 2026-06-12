import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PortfolioCaseStudyPage } from "@/components/portfolio/PortfolioHome";
import { PortfolioCaseStudyStructuredData } from "@/components/portfolio/PortfolioStructuredData";
import { getPortfolioCaseStudy, portfolioCaseStudies } from "@/content/portfolio";

function buildCaseStudyDescription(caseStudy: NonNullable<ReturnType<typeof getPortfolioCaseStudy>>) {
  return `${caseStudy.subtitle} ${caseStudy.snapshotTitle}`;
}

type CaseStudyPageProps = {
  params: Promise<{
    slug: string;
  }>;
};

export function generateStaticParams() {
  return portfolioCaseStudies.map((caseStudy) => ({
    slug: caseStudy.slug
  }));
}

export async function generateMetadata({ params }: CaseStudyPageProps): Promise<Metadata> {
  const { slug } = await params;
  const caseStudy = getPortfolioCaseStudy(slug);

  if (!caseStudy) {
    return {
      title: "Case study",
      robots: {
        index: false,
        follow: false
      }
    };
  }

  const description = buildCaseStudyDescription(caseStudy);
  const canonicalPath = `/work/${caseStudy.slug}`;
  const previewImage = `${canonicalPath}/opengraph-image`;

  const metadata: Metadata = {
    title: caseStudy.title,
    description,
    alternates: {
      canonical: canonicalPath
    },
    keywords: [caseStudy.client, caseStudy.year, ...caseStudy.tags],
    openGraph: {
      title: `${caseStudy.title} | Pontus Thelin`,
      description,
      url: canonicalPath,
      siteName: "Pontus Thelin",
      type: "article",
      tags: caseStudy.tags,
      images: [
        {
          url: previewImage,
          alt: `${caseStudy.title} preview`
        }
      ]
    },
    twitter: {
      card: "summary_large_image",
      title: `${caseStudy.title} | Pontus Thelin`,
      description,
      images: [previewImage]
    }
  };

  return metadata;
}

export default async function CaseStudyPage({ params }: CaseStudyPageProps) {
  const { slug } = await params;
  const caseStudy = getPortfolioCaseStudy(slug);

  if (!caseStudy) {
    notFound();
  }

  return (
    <>
      <PortfolioCaseStudyStructuredData caseStudy={caseStudy} />
      <PortfolioCaseStudyPage caseStudy={caseStudy} />
    </>
  );
}

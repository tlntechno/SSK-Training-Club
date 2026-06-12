import {
  portfolioCaseStudies,
  portfolioContact,
  portfolioContactEmail,
  portfolioProjects,
  portfolioServices,
  type PortfolioCaseStudy
} from "@/content/portfolio";
import { portfolioBaseUrl } from "@/content/urls";

const siteId = `${portfolioBaseUrl}/#website`;
const personId = `${portfolioBaseUrl}/#pontus-thelin`;
const serviceId = `${portfolioBaseUrl}/#pt-studio`;

function absoluteUrl(path: string) {
  if (path.startsWith("http")) {
    return path;
  }

  return new URL(path, portfolioBaseUrl).toString();
}

function structuredDataScript(data: unknown) {
  return {
    __html: JSON.stringify(data).replace(/</g, "\\u003c")
  };
}

const socialLinks = portfolioContact
  .filter((link) => link.href.startsWith("https://"))
  .map((link) => link.href);

const personNode = {
  "@type": "Person",
  "@id": personId,
  name: "Pontus Thelin",
  url: portfolioBaseUrl,
  email: portfolioContactEmail,
  sameAs: socialLinks,
  jobTitle: "Frontend and low-code developer",
  knowsAbout: [
    "Next.js",
    "React",
    "TypeScript",
    "Mendix",
    "Low-code apps",
    "Internal tools",
    "Automation",
    "API integrations",
    "AI-assisted workflows"
  ]
};

const websiteNode = {
  "@type": "WebSite",
  "@id": siteId,
  name: "Pontus Thelin",
  url: portfolioBaseUrl,
  description:
    "Sharp websites, internal tools, Mendix solutions, integrations and automation flows built by Pontus Thelin.",
  inLanguage: "en",
  publisher: {
    "@id": personId
  }
};

export function PortfolioHomeStructuredData() {
  const graph = {
    "@context": "https://schema.org",
    "@graph": [
      personNode,
      websiteNode,
      {
        "@type": "ProfessionalService",
        "@id": serviceId,
        name: "PT Studio",
        url: portfolioBaseUrl,
        email: portfolioContactEmail,
        founder: {
          "@id": personId
        },
        areaServed: "Sweden",
        serviceType: portfolioServices.map((service) => service.title),
        hasOfferCatalog: {
          "@type": "OfferCatalog",
          name: "Digital product services",
          itemListElement: portfolioServices.map((service, index) => ({
            "@type": "Offer",
            position: index + 1,
            itemOffered: {
              "@type": "Service",
              name: service.title,
              description: `${service.text} ${service.outcome}`
            }
          }))
        },
        workExample: portfolioCaseStudies.map((caseStudy) => ({
          "@type": "CreativeWork",
          name: caseStudy.title,
          url: absoluteUrl(`/work/${caseStudy.slug}`),
          description: caseStudy.subtitle
        }))
      }
    ]
  };

  return <script type="application/ld+json" dangerouslySetInnerHTML={structuredDataScript(graph)} />;
}

export function PortfolioWorkStructuredData() {
  const data = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    "@id": `${portfolioBaseUrl}/work#collection`,
    name: "Work | Pontus Thelin",
    url: absoluteUrl("/work"),
    description: "Selected websites, tools, Mendix widgets, automation concepts and experiments by Pontus Thelin.",
    isPartOf: {
      "@id": siteId
    },
    author: {
      "@id": personId
    },
    mainEntity: {
      "@type": "ItemList",
      itemListElement: portfolioProjects.map((project, index) => ({
        "@type": "ListItem",
        position: index + 1,
        url: absoluteUrl(project.href),
        name: project.title,
        description: `${project.problem} ${project.built} ${project.outcome}`
      }))
    }
  };

  return <script type="application/ld+json" dangerouslySetInnerHTML={structuredDataScript(data)} />;
}

export function PortfolioCaseStudyStructuredData({ caseStudy }: { caseStudy: PortfolioCaseStudy }) {
  const caseStudyUrl = absoluteUrl(`/work/${caseStudy.slug}`);
  const data = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "BreadcrumbList",
        "@id": `${caseStudyUrl}#breadcrumb`,
        itemListElement: [
          {
            "@type": "ListItem",
            position: 1,
            name: "Home",
            item: portfolioBaseUrl
          },
          {
            "@type": "ListItem",
            position: 2,
            name: "Work",
            item: absoluteUrl("/work")
          },
          {
            "@type": "ListItem",
            position: 3,
            name: caseStudy.title,
            item: caseStudyUrl
          }
        ]
      },
      {
        "@type": "CreativeWork",
        "@id": `${caseStudyUrl}#case-study`,
        name: caseStudy.title,
        headline: caseStudy.snapshotTitle,
        url: caseStudyUrl,
        description: `${caseStudy.subtitle} ${caseStudy.snapshotTitle}`,
        image: caseStudy.image ? absoluteUrl(caseStudy.image) : absoluteUrl("/brand/pontus-thelin-mark.svg"),
        dateCreated: caseStudy.year,
        keywords: caseStudy.tags,
        author: {
          "@id": personId
        },
        creator: {
          "@id": personId
        },
        publisher: {
          "@id": personId
        },
        isPartOf: {
          "@id": siteId
        },
        mainEntityOfPage: caseStudyUrl,
        about: caseStudy.client,
        workExample: caseStudy.liveHref.startsWith("/#contact") ? undefined : absoluteUrl(caseStudy.liveHref)
      }
    ]
  };

  return <script type="application/ld+json" dangerouslySetInnerHTML={structuredDataScript(data)} />;
}

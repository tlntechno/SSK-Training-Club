import type { MetadataRoute } from "next";
import { portfolioCaseStudies } from "@/content/portfolio";
import { portfolioBaseUrl } from "@/content/urls";

const lastModified = new Date("2026-06-12T00:00:00.000Z");

const sskRoutes = [
  "/ssk",
  "/ssk/om-oss",
  "/ssk/traningspass",
  "/ssk/pt",
  "/ssk/bli-medlem",
  "/ssk/oppettider",
  "/ssk/kontakt"
];

function entry(path: string, priority: number, changeFrequency: MetadataRoute.Sitemap[number]["changeFrequency"]) {
  return {
    url: `${portfolioBaseUrl}${path}`,
    lastModified,
    changeFrequency,
    priority
  };
}

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    entry("/", 1, "monthly"),
    entry("/work", 0.84, "monthly"),
    ...portfolioCaseStudies.map((caseStudy) => entry(`/work/${caseStudy.slug}`, 0.72, "monthly")),
    ...sskRoutes.map((route) => entry(route, route === "/ssk" ? 0.68 : 0.58, "weekly"))
  ];
}

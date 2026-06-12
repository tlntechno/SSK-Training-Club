import { createPortfolioOgImage, portfolioOgContentType, portfolioOgSize } from "@/lib/portfolio-og";

export const alt = "Pontus Thelin portfolio preview";
export const size = portfolioOgSize;
export const contentType = portfolioOgContentType;

export default function Image() {
  return createPortfolioOgImage({
    eyebrow: "PT Studio",
    title: "Sharp websites and tools for teams that need things to work.",
    description:
      "Client-first websites, internal tools, Mendix widgets and automation flows by Pontus Thelin.",
    tags: ["Websites", "Tools", "Mendix", "Automation"]
  });
}

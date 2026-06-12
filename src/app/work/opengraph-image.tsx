import { createPortfolioOgImage, portfolioOgContentType, portfolioOgSize } from "@/lib/portfolio-og";

export const alt = "Pontus Thelin selected work preview";
export const size = portfolioOgSize;
export const contentType = portfolioOgContentType;

export default function Image() {
  return createPortfolioOgImage({
    eyebrow: "Selected work",
    title: "Project proof for websites, tools, widgets and automation.",
    description:
      "Live builds, Mendix widgets, React tools, AI evaluation flows and automation concepts by Pontus Thelin.",
    tags: ["Case studies", "Live proof", "Low-code", "AI"]
  });
}

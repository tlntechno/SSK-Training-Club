import type { MetadataRoute } from "next";
import { portfolioBaseUrl } from "@/content/urls";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/"
    },
    sitemap: `${portfolioBaseUrl}/sitemap.xml`,
    host: portfolioBaseUrl
  };
}

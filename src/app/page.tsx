import { PortfolioHomeStructuredData } from "@/components/portfolio/PortfolioStructuredData";
import { PortfolioHome } from "@/components/portfolio/PortfolioHome";

export default function Home() {
  return (
    <>
      <PortfolioHomeStructuredData />
      <PortfolioHome />
    </>
  );
}

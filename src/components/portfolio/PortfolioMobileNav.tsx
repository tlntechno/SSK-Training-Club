"use client";

import { useEffect, useState } from "react";
import { Menu, X } from "lucide-react";
import { PortfolioNavLinks } from "@/components/portfolio/PortfolioNavLinks";
import type { PortfolioNavItem } from "@/content/portfolio";

export function PortfolioMobileNav({ items }: { items: PortfolioNavItem[] }) {
  const [isOpen, setIsOpen] = useState(false);

  useEffect(() => {
    if (!isOpen) {
      return;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setIsOpen(false);
      }
    };

    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen]);

  return (
    <div className="portfolio-mobile-nav">
      <button
        aria-expanded={isOpen}
        aria-label={isOpen ? "Close portfolio menu" : "Open portfolio menu"}
        className="portfolio-mobile-nav__toggle"
        onClick={() => setIsOpen((current) => !current)}
        type="button"
      >
        {isOpen ? <X size={18} /> : <Menu size={18} />}
      </button>
      {isOpen ? (
        <div className="portfolio-mobile-menu">
          <nav aria-label="Mobile portfolio navigation">
            <PortfolioNavLinks items={items} onNavigate={() => setIsOpen(false)} variant="mobile" />
          </nav>
        </div>
      ) : null}
    </div>
  );
}

"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowRight } from "lucide-react";
import type { PortfolioNavItem } from "@/content/portfolio";

type PortfolioNavLinksProps = {
  items: PortfolioNavItem[];
  onNavigate?: () => void;
  variant?: "desktop" | "mobile";
};

function getHashId(href: string) {
  const hashIndex = href.indexOf("#");
  return hashIndex >= 0 ? href.slice(hashIndex + 1) : "";
}

function getStaticActiveHref(pathname: string, items: PortfolioNavItem[]) {
  if (pathname.startsWith("/work")) {
    return "/work";
  }

  if (pathname.startsWith("/ssk")) {
    return "/ssk";
  }

  return items.find((item) => item.href === pathname)?.href ?? "";
}

export function PortfolioNavLinks({ items, onNavigate, variant = "desktop" }: PortfolioNavLinksProps) {
  const pathname = usePathname();
  const hashNavItems = useMemo(() => items.filter((item) => item.href.startsWith("/#")), [items]);
  const [sectionActiveHref, setSectionActiveHref] = useState("");
  const routeActiveHref = getStaticActiveHref(pathname, items);
  const activeHref = pathname === "/" ? sectionActiveHref : routeActiveHref;

  useEffect(() => {
    if (pathname !== "/") {
      return;
    }

    function updateActiveFromScroll() {
      const headerOffset = 120;
      const viewportAnchor = headerOffset + window.innerHeight * 0.22;
      let nextHref = "";

      for (const item of hashNavItems) {
        const target = document.getElementById(getHashId(item.href));

        if (target && target.getBoundingClientRect().top <= viewportAnchor) {
          nextHref = item.href;
        }
      }

      if (!nextHref && window.location.hash) {
        const hashId = window.location.hash.slice(1);
        nextHref = hashNavItems.find((item) => getHashId(item.href) === hashId)?.href ?? "";
      }

      setSectionActiveHref(nextHref);
    }

    updateActiveFromScroll();
    const initialFrame = window.requestAnimationFrame(updateActiveFromScroll);
    window.addEventListener("scroll", updateActiveFromScroll, { passive: true });
    window.addEventListener("resize", updateActiveFromScroll);
    window.addEventListener("hashchange", updateActiveFromScroll);

    return () => {
      window.cancelAnimationFrame(initialFrame);
      window.removeEventListener("scroll", updateActiveFromScroll);
      window.removeEventListener("resize", updateActiveFromScroll);
      window.removeEventListener("hashchange", updateActiveFromScroll);
    };
  }, [hashNavItems, pathname]);

  return (
    <>
      {items.map((item) => {
        const isActive = item.href === activeHref;

        return (
          <Link
            aria-current={isActive ? (item.href.startsWith("/#") ? "location" : "page") : undefined}
            data-active={isActive ? "true" : undefined}
            href={item.href}
            key={item.href}
            onClick={onNavigate}
          >
            {item.label}
            {variant === "mobile" ? <ArrowRight size={16} /> : null}
          </Link>
        );
      })}
    </>
  );
}

"use client";

import { useEffect, useMemo, useState } from "react";
import { SlidersHorizontal } from "lucide-react";
import { ProjectCard } from "@/components/portfolio/ProjectCard";
import type { PortfolioProject, PortfolioWorkFilter } from "@/content/portfolio";

type WorkGalleryProps = {
  filters: PortfolioWorkFilter[];
  initialFilter?: PortfolioWorkFilter["id"];
  projects: PortfolioProject[];
};

function isWorkFilterId(value: string | null, filters: PortfolioWorkFilter[]): value is PortfolioWorkFilter["id"] {
  return Boolean(value && filters.some((filter) => filter.id === value));
}

export function WorkGallery({ filters, initialFilter = "all", projects }: WorkGalleryProps) {
  const [activeFilter, setActiveFilter] = useState<PortfolioWorkFilter["id"]>(initialFilter);
  const selectedFilter = filters.find((filter) => filter.id === activeFilter) ?? filters[0];
  const visibleProjects = useMemo(
    () => projects.filter((project) => project.categories.includes(activeFilter)),
    [activeFilter, projects]
  );

  useEffect(() => {
    function syncFilterFromUrl() {
      const nextFilter = new URLSearchParams(window.location.search).get("filter");
      setActiveFilter(isWorkFilterId(nextFilter, filters) ? nextFilter : "all");
    }

    syncFilterFromUrl();
    window.addEventListener("popstate", syncFilterFromUrl);

    return () => {
      window.removeEventListener("popstate", syncFilterFromUrl);
    };
  }, [filters]);

  function selectFilter(filterId: PortfolioWorkFilter["id"]) {
    setActiveFilter(filterId);

    const url = new URL(window.location.href);
    if (filterId === "all") {
      url.searchParams.delete("filter");
    } else {
      url.searchParams.set("filter", filterId);
    }

    const nextUrl = `${url.pathname}${url.search}${url.hash}`;
    window.history.pushState(null, "", nextUrl);
  }

  return (
    <div className="work-gallery">
      <div className="work-gallery__toolbar">
        <div>
          <p>Project lens</p>
          <strong>
            <SlidersHorizontal size={16} />
            {visibleProjects.length} {visibleProjects.length === 1 ? "case" : "cases"}
          </strong>
        </div>
        <div className="work-gallery__filters" role="tablist" aria-label="Work filters">
          {filters.map((filter) => (
            <button
              aria-selected={activeFilter === filter.id}
              aria-controls="work-gallery-results"
              data-active={activeFilter === filter.id}
              id={`work-filter-${filter.id}`}
              key={filter.id}
              onClick={() => selectFilter(filter.id)}
              role="tab"
              type="button"
            >
              {filter.label}
            </button>
          ))}
        </div>
      </div>
      <p className="work-gallery__text">{selectedFilter.text}</p>
      <div
        aria-labelledby={`work-filter-${activeFilter}`}
        aria-live="polite"
        className="project-grid project-grid--page"
        data-work-filter={activeFilter}
        id="work-gallery-results"
        role="tabpanel"
      >
        {visibleProjects.map((project) => (
          <ProjectCard project={project} key={project.title} />
        ))}
      </div>
    </div>
  );
}

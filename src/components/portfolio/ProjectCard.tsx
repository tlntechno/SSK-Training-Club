import Image from "next/image";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import type { PortfolioProject } from "@/content/portfolio";

export function ProjectVisual({ image, visual }: { image?: string; visual: PortfolioProject["visual"] }) {
  if (visual === "ssk" || image) {
    const imageSrc = image ?? "/images/hero-gym.png";
    const className = image
      ? "project-visual project-visual--image project-visual--asset"
      : "project-visual project-visual--image";

    return (
      <div className={className}>
        <Image
          src={imageSrc}
          alt=""
          fill
          loading={visual === "ssk" ? "eager" : "lazy"}
          sizes="(max-width: 620px) calc(100vw - 24px), (max-width: 900px) calc(100vw - 32px), (max-width: 1180px) calc((100vw - 82px) / 2), 520px"
        />
      </div>
    );
  }

  return (
    <div className={`project-visual project-visual--${visual}`} aria-hidden="true">
      {visual === "time" ? <span>09:30</span> : null}
      {visual === "map" ? (
        <>
          <span />
          <span />
          <span />
        </>
      ) : null}
      {visual === "ai" ? <span /> : null}
      {visual === "slot" ? (
        <div>
          <span>7</span>
          <span>7</span>
          <span>7</span>
        </div>
      ) : null}
      {visual === "automation" ? (
        <div>
          <span />
          <span />
          <span />
          <span />
          <span />
        </div>
      ) : null}
    </div>
  );
}

export function ProjectCard({ project }: { project: PortfolioProject }) {
  const actionLabel = project.featured
    ? "Read case study"
    : project.href.includes("#contact")
      ? "Discuss similar build"
      : "View case";

  return (
    <article className={project.featured ? "project-card project-card--featured" : "project-card"}>
      {project.featured ? <p className="project-card__flag">Featured live build</p> : null}
      <ProjectVisual image={project.image} visual={project.visual} />
      <div className="project-card__body">
        <h3>{project.title}</h3>
        <div className="project-tags">
          {project.tags.map((tag) => (
            <span key={tag}>{tag}</span>
          ))}
        </div>
        <dl>
          <div>
            <dt>Problem</dt>
            <dd>{project.problem}</dd>
          </div>
          <div>
            <dt>Built</dt>
            <dd>{project.built}</dd>
          </div>
          <div>
            <dt>Outcome</dt>
            <dd>{project.outcome}</dd>
          </div>
        </dl>
        <Link href={project.href}>
          {actionLabel} <ArrowRight size={16} />
        </Link>
      </div>
    </article>
  );
}

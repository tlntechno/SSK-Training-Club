import Image from "next/image";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import "./landing.css";

const projects = [
  {
    id: "ssk",
    href: "/ssk",
    name: "Södertälje SK Training Club",
    kind: "Website",
    line: "The gym's site: training sessions, personal trainers, opening hours and membership sign-up.",
    tags: ["Next.js", "Membership flow", "Swedish"],
    image: "/images/ssk-original-hero.jpg",
    logo: "/brand/ssk-training-club-logo.svg",
    logoAlt: "Södertälje SK"
  },
  {
    id: "spark",
    href: "/training",
    name: "Spark",
    kind: "App · AI training coach",
    line: "A training app that plans each session around how you feel today, coaches every set and learns from it.",
    tags: ["PWA", "AI coach", "Offline first"],
    image: "/images/hero-gym.png",
    logo: "/brand/spark/spark-logo-chalk.svg",
    logoAlt: "Spark"
  }
] as const;

/** pontusthelin.se: just the projects on the site (user request 2026-11-18). */
export function ProjectsLanding() {
  return (
    <main id="main-content" tabIndex={-1} className="landing">
      <header className="landing__head">
        <span className="landing__name">Pontus Thelin</span>
        <h1>Things I&rsquo;ve built.</h1>
        <p>Two projects live on this site. Pick one.</p>
      </header>

      <ul className="landing__projects">
        {projects.map((project, index) => (
          <li key={project.id} style={{ animationDelay: `${120 + index * 110}ms` }}>
            <Link href={project.href} className="landing-card" data-project={project.id} aria-label={`${project.name}: ${project.kind}. Open`}>
              <Image className="landing-card__image" src={project.image} alt="" fill sizes="(min-width: 900px) 50vw, 100vw" priority={index === 0} />
              <span className="landing-card__shade" aria-hidden="true" />
              <span className="landing-card__top">
                <Image className="landing-card__logo" src={project.logo} alt={project.logoAlt} width={project.id === "spark" ? 150 : 64} height={project.id === "spark" ? 34 : 64} />
                <span className="landing-card__open" aria-hidden="true"><ArrowUpRight size={20} /></span>
              </span>
              <span className="landing-card__body">
                <small>{project.kind}</small>
                <strong>{project.name}</strong>
                <span className="landing-card__line">{project.line}</span>
                <span className="landing-card__tags">{project.tags.map((tag) => <em key={tag}>{tag}</em>)}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>

      <footer className="landing__foot">© {new Date().getFullYear()} Pontus Thelin</footer>
    </main>
  );
}

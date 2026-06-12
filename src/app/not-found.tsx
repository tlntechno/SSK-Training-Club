import Link from "next/link";
import { ArrowRight, Compass, Home, Layers, Mail, ShieldCheck } from "lucide-react";
import { PortfolioFooter, PortfolioHeader } from "@/components/portfolio/PortfolioHome";

const recoveryLinks = [
  {
    title: "Back to the portfolio",
    text: "Return to the client-first homepage and pick up the main story.",
    href: "/",
    icon: Home
  },
  {
    title: "Open work archive",
    text: "Browse the case studies, experiments and live SSK proof point.",
    href: "/work",
    icon: Layers
  },
  {
    title: "Visit SSK",
    text: "Go to the live SSK Training Club site now living under /ssk.",
    href: "/ssk",
    icon: ShieldCheck
  },
  {
    title: "Start a brief",
    text: "Jump straight to the contact panel if this missing link was about a project.",
    href: "/#contact",
    icon: Mail
  }
];

export default function NotFound() {
  return (
    <div className="portfolio-page">
      <PortfolioHeader />
      <main id="main-content" className="portfolio-not-found" tabIndex={-1}>
        <section className="portfolio-shell portfolio-not-found__grid" aria-labelledby="not-found-title">
          <div className="portfolio-not-found__copy">
            <p>404 / Missing route</p>
            <h1 id="not-found-title">This route is not part of the build.</h1>
            <span>
              The link may be old, mistyped or waiting for a future case study. The useful paths are still one click
              away.
            </span>
            <div className="portfolio-actions">
              <Link className="portfolio-button portfolio-button--accent" href="/">
                Back to the portfolio <ArrowRight size={18} />
              </Link>
              <Link className="portfolio-button portfolio-button--ghost" href="/work">
                Open work archive <ArrowRight size={18} />
              </Link>
            </div>
          </div>

          <div className="portfolio-not-found__panel" aria-label="Route recovery options">
            <div className="portfolio-not-found__panel-top">
              <Compass size={30} />
              <div>
                <span>Route recovery</span>
                <strong>Useful next paths</strong>
              </div>
            </div>
            <div className="portfolio-not-found__links">
              {recoveryLinks.map((link) => {
                const Icon = link.icon;
                return (
                  <Link href={link.href} key={link.title}>
                    <Icon size={20} />
                    <span>
                      <strong>{link.title}</strong>
                      <small>{link.text}</small>
                    </span>
                    <ArrowRight size={17} />
                  </Link>
                );
              })}
            </div>
          </div>
        </section>
      </main>
      <PortfolioFooter />
    </div>
  );
}

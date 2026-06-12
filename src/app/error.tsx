"use client";

import Link from "next/link";
import { AlertTriangle, ArrowRight, Home, Layers, RefreshCw } from "lucide-react";

const recoveryLinks = [
  {
    title: "Back to the portfolio",
    href: "/",
    icon: Home
  },
  {
    title: "Open work archive",
    href: "/work",
    icon: Layers
  }
];

export default function ErrorBoundary({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="portfolio-page">
      <header className="portfolio-header">
        <div className="portfolio-header__inner">
          <Link className="portfolio-brand" href="/" aria-label="Pontus Thelin startsida">
            <span>PT</span>
            <strong>Pontus Thelin</strong>
          </Link>
          <nav className="portfolio-nav" aria-label="Portfolio recovery navigation">
            {recoveryLinks.map((link) => (
              <Link href={link.href} key={link.title}>
                {link.title}
              </Link>
            ))}
          </nav>
          <div className="portfolio-header-actions">
            <button className="portfolio-button portfolio-button--ghost portfolio-button--small" onClick={reset} type="button">
              Retry <RefreshCw size={16} />
            </button>
            <Link className="portfolio-button portfolio-button--accent portfolio-button--small" href="/#contact">
              Contact <ArrowRight size={16} />
            </Link>
          </div>
        </div>
      </header>

      <main id="main-content" className="portfolio-not-found portfolio-error-boundary" tabIndex={-1}>
        <section className="portfolio-shell portfolio-not-found__grid" aria-labelledby="error-title">
          <div className="portfolio-not-found__copy">
            <p>Runtime recovery</p>
            <h1 id="error-title">Something in this view failed cleanly.</h1>
            <span>
              The rest of the site is still available. Retry the view, jump back to the portfolio, or open the work
              archive while this path gets fixed.
            </span>
            <div className="portfolio-actions">
              <button className="portfolio-button portfolio-button--accent" onClick={reset} type="button">
                Retry this view <RefreshCw size={18} />
              </button>
              <Link className="portfolio-button portfolio-button--ghost" href="/work">
                Open work archive <ArrowRight size={18} />
              </Link>
            </div>
          </div>

          <div className="portfolio-not-found__panel" aria-label="Runtime recovery options">
            <div className="portfolio-not-found__panel-top">
              <AlertTriangle size={30} />
              <div>
                <span>Error boundary</span>
                <strong>Recovery paths</strong>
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
                      <small>Leave the failed view and continue with a stable portfolio route.</small>
                    </span>
                    <ArrowRight size={17} />
                  </Link>
                );
              })}
              <button onClick={reset} type="button">
                <RefreshCw size={20} />
                <span>
                  <strong>Retry current view</strong>
                  <small>Ask Next.js to render this route again without leaving the page.</small>
                </span>
                <ArrowRight size={17} />
              </button>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}

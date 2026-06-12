import Image from "next/image";
import Link from "next/link";
import type { CSSProperties } from "react";
import { ArrowLeft, ArrowRight, ExternalLink, Plus, ShieldCheck } from "lucide-react";
import { ArchitectureInspector } from "@/components/portfolio/ArchitectureInspector";
import { BuildPathSelector } from "@/components/portfolio/BuildPathSelector";
import { ClientPreviewStudio } from "@/components/portfolio/ClientPreviewStudio";
import { LaunchProofChecklist } from "@/components/portfolio/LaunchProofChecklist";
import { ProjectBriefComposer } from "@/components/portfolio/ProjectBriefComposer";
import { PortfolioHashScroller } from "@/components/portfolio/PortfolioHashScroller";
import { PortfolioMobileNav } from "@/components/portfolio/PortfolioMobileNav";
import { PortfolioNavLinks } from "@/components/portfolio/PortfolioNavLinks";
import { PortfolioQuickLauncher } from "@/components/portfolio/PortfolioQuickLauncher";
import { ProjectCard, ProjectVisual } from "@/components/portfolio/ProjectCard";
import { ReadinessAudit } from "@/components/portfolio/ReadinessAudit";
import { ScopeChooser } from "@/components/portfolio/ScopeChooser";
import { TransformationDiagnostic } from "@/components/portfolio/TransformationDiagnostic";
import { WorkGallery } from "@/components/portfolio/WorkGallery";
import { ScrollReveal } from "@/components/ScrollReveal";
import {
  heroCapabilities,
  portfolioAbout,
  portfolioArchitecture,
  portfolioBuildPaths,
  portfolioClientPreviews,
  portfolioContact,
  portfolioContactEmail,
  portfolioDeliverySignals,
  portfolioDeliveryStandards,
  portfolioEngagementModels,
  portfolioExperience,
  portfolioHandoverItems,
  portfolioHandoverSignals,
  portfolioLaunchOutcomes,
  portfolioLaunchPlan,
  portfolioLaunchProofItems,
  portfolioNav,
  portfolioProcess,
  portfolioProjects,
  portfolioCaseStudies,
  portfolioQuickActions,
  portfolioQuestions,
  portfolioReadinessItems,
  portfolioReadinessOutcomes,
  portfolioScopeBudgets,
  portfolioScopeFrictions,
  portfolioScopeRecommendations,
  portfolioScopeTimelines,
  portfolioServices,
  portfolioSkills,
  portfolioTransformations,
  portfolioWorkFilters,
  type PortfolioCaseStudy,
  type PortfolioWorkFilter,
} from "@/content/portfolio";

export function PortfolioHeader() {
  return (
    <header className="portfolio-header">
      <div className="portfolio-header__inner">
        <Link className="portfolio-brand" href="/" aria-label="Pontus Thelin startsida">
          <span>PT</span>
          <strong>Pontus Thelin</strong>
        </Link>
        <nav className="portfolio-nav" aria-label="Portfolio navigation">
          <PortfolioNavLinks items={portfolioNav} />
        </nav>
        <div className="portfolio-header-actions">
          <PortfolioQuickLauncher actions={portfolioQuickActions} />
          <Link className="portfolio-button portfolio-button--accent portfolio-button--small" href="/#contact">
            Build with me <ArrowRight size={16} />
          </Link>
          <PortfolioMobileNav items={portfolioNav} />
        </div>
      </div>
    </header>
  );
}

function MiniSitePreview() {
  return (
    <div className="studio-site-preview">
      <div className="studio-window-bar">
        <span />
        <span />
        <span />
      </div>
      <div className="studio-site-preview__nav">
        <strong>SSK</strong>
        <span>Training Club</span>
        <small>Live build</small>
      </div>
      <div className="studio-site-preview__image">
        <Image
          src="/images/hero-gym.png"
          alt="SSK Training Club website preview"
          fill
          sizes="(max-width: 900px) 100vw, 520px"
          priority
        />
      </div>
      <div className="studio-site-preview__copy">
        <h3>Starkare tillsammans. Varje pass räknas.</h3>
        <p>A premium local business site with story, structure and conversion flow.</p>
        <div>
          <span>Bli medlem</span>
          <span>Våra pass</span>
        </div>
      </div>
    </div>
  );
}

function InternalToolPreview() {
  const rows = [
    ["#10234", "New", "2m ago"],
    ["#10233", "Processing", "15m ago"],
    ["#10232", "Shipped", "1h ago"],
    ["#10231", "Review", "2h ago"]
  ];

  return (
    <div className="studio-tool-preview" aria-label="Internal tool preview">
      <div className="preview-heading">
        <span>Internal tool</span>
        <button type="button" aria-label="Add order">
          <Plus size={14} />
        </button>
      </div>
      <div className="tool-layout">
        <div className="tool-sidebar">
          <span data-active="true" />
          <span />
          <span />
          <span />
        </div>
        <div className="tool-rows">
          {rows.map(([id, status, time]) => (
            <div className="tool-row" key={id}>
              <strong>{id}</strong>
              <span data-status={status.toLowerCase()}>{status}</span>
              <small>{time}</small>
            </div>
          ))}
        </div>
      </div>
      <div className="tool-health">
        <ShieldCheck size={16} />
        <span>System health</span>
        <strong>Up</strong>
      </div>
    </div>
  );
}

function AutomationPreview() {
  return (
    <div className="studio-flow-preview" aria-label="Automation flow preview">
      <div className="preview-heading">
        <span>Automation flow</span>
      </div>
      <div className="flow-chain">
        {["New form submission", "Validate & enrich data", "Create record in system", "Send email confirmation"].map(
          (step) => (
            <span key={step}>{step}</span>
          )
        )}
      </div>
      <div className="integration-stack">
        {["Mendix", "Salesforce", "REST API", "Slack"].map((integration) => (
          <p key={integration}>
            <span>{integration}</span>
            <strong>Connected</strong>
          </p>
        ))}
      </div>
    </div>
  );
}

function MobilePreview() {
  return (
    <div className="studio-mobile-preview" aria-label="Mobile website preview">
      <div className="mobile-shell">
        <div className="mobile-top" />
        <strong>SSK</strong>
        <h3>Träning som passar dig.</h3>
        <p>Responsive, fast and built around the next action.</p>
        <span>Bli medlem</span>
        <div className="mobile-image">
          <Image src="/images/ssk-group-training-selfdefense.jpg" alt="" fill sizes="160px" />
        </div>
      </div>
    </div>
  );
}

function HeroProductCanvas() {
  return (
    <div className="hero-product-canvas" aria-label="Examples of products Pontus can build">
      <div className="hero-product-canvas__capabilities" aria-hidden="true">
        {heroCapabilities.map((capability) => {
          const Icon = capability.icon;
          return (
            <span key={capability.label}>
              <Icon size={14} />
              {capability.label}
            </span>
          );
        })}
      </div>
      <MiniSitePreview />
      <div className="canvas-secondary-grid">
        <InternalToolPreview />
        <AutomationPreview />
        <MobilePreview />
      </div>
      <Link className="live-example-link" href="/ssk">
        <span />
        Live example: SSK Training Club
        <strong>/ssk</strong>
        <ArrowRight size={16} />
      </Link>
    </div>
  );
}

function PortfolioHero() {
  return (
    <section className="portfolio-hero" id="top">
      <div className="portfolio-hero__grid portfolio-shell">
        <div className="portfolio-hero__copy">
          <h1>Sharp websites and tools for teams that need things to work.</h1>
          <p>
            I turn messy ideas into polished websites, internal apps, Mendix widgets, integrations and automation flows
            that are useful from day one.
          </p>
          <div className="portfolio-actions">
            <Link className="portfolio-button portfolio-button--accent" href="#contact">
              Build with me <ArrowRight size={18} />
            </Link>
            <Link className="portfolio-button portfolio-button--ghost" href="#work">
              View live work <ArrowRight size={18} />
            </Link>
            <a
              className="portfolio-button portfolio-button--quiet"
              href="https://www.linkedin.com/in/pontus-thelin/"
              target="_blank"
              rel="noreferrer"
            >
              LinkedIn <ExternalLink size={16} />
            </a>
          </div>
        </div>
        <HeroProductCanvas />
      </div>
    </section>
  );
}

function ClientPreviewSection() {
  return (
    <ScrollReveal delay="short">
      <section className="portfolio-section portfolio-section--client-preview" id="client-preview">
        <div className="portfolio-shell">
          <div className="portfolio-section-heading">
            <div>
              <p>Your project preview</p>
              <h2>This is how your website, tool or flow could look.</h2>
            </div>
            <Link href="/#contact">
              Shape your version <ArrowRight size={17} />
            </Link>
          </div>
          <ClientPreviewStudio previews={portfolioClientPreviews} />
        </div>
      </section>
    </ScrollReveal>
  );
}

function AboutArchitectureSection() {
  const architectureLayers = portfolioArchitecture.map((layer) => ({
    label: layer.label,
    title: layer.title,
    text: layer.text,
    tools: layer.tools,
    iconKey: layer.iconKey,
    flow: layer.flow,
    decisions: layer.decisions,
    risk: layer.risk,
    proof: layer.proof,
    handoff: layer.handoff
  }));

  return (
    <ScrollReveal delay="short">
      <section className="portfolio-section portfolio-section--about" id="about">
        <div className="portfolio-shell about-architecture-grid">
          <div className="about-panel">
            <p>About the builder</p>
            <h2>{portfolioAbout.title}</h2>
            <p>{portfolioAbout.text}</p>
            <div className="about-highlights">
              {portfolioAbout.highlights.map((highlight) => (
                <span key={highlight}>{highlight}</span>
              ))}
            </div>
          </div>
          <div className="architecture-panel" id="architecture">
            <div className="portfolio-section-heading portfolio-section-heading--stacked">
              <div>
                <p>Architecture showcase</p>
                <h2>How the pieces should connect.</h2>
              </div>
            </div>
            <ArchitectureInspector layers={architectureLayers} />
          </div>
        </div>
      </section>
    </ScrollReveal>
  );
}

function ServicesSection() {
  return (
    <ScrollReveal>
      <section className="portfolio-section portfolio-section--services" id="services">
        <div className="portfolio-shell">
          <div className="portfolio-section-heading">
            <div>
              <p>What I can build for you</p>
              <h2>Useful systems with a polished front door.</h2>
            </div>
            <Link href="#work">
              Explore services <ArrowRight size={17} />
            </Link>
          </div>
          <div className="service-lanes">
            {portfolioServices.map((service) => {
              const Icon = service.icon;
              return (
                <article className="service-lane" key={service.title}>
                  <Icon size={34} strokeWidth={1.8} />
                  <h3>{service.title}</h3>
                  <p>{service.text}</p>
                  <strong>
                    Outcome: <span>{service.outcome}</span>
                  </strong>
                </article>
              );
            })}
          </div>
        </div>
      </section>
    </ScrollReveal>
  );
}

function TransformationSection() {
  return (
    <ScrollReveal delay="short">
      <section className="portfolio-section portfolio-section--transformation" id="transformation">
        <div className="portfolio-shell">
          <div className="portfolio-section-heading">
            <div>
              <p>Transformation diagnostic</p>
              <h2>From messy to useful, with the gaps made visible.</h2>
            </div>
            <Link href="/#contact">
              Request audit <ArrowRight size={17} />
            </Link>
          </div>
          <TransformationDiagnostic transformations={portfolioTransformations} />
        </div>
      </section>
    </ScrollReveal>
  );
}

function BuildPathSection() {
  const buildPathItems = portfolioBuildPaths.map((path) => ({
    id: path.id,
    label: path.label,
    title: path.title,
    text: path.text,
    timeline: path.timeline,
    proof: path.proof,
    deliverables: path.deliverables,
    stack: path.stack
  }));

  return (
    <ScrollReveal delay="short">
      <section className="portfolio-section portfolio-section--build-paths" id="build-paths">
        <div className="portfolio-shell">
          <div className="portfolio-section-heading">
            <div>
              <p>Choose your build</p>
              <h2>This is how your idea could take shape.</h2>
            </div>
            <Link href="/#contact">
              Start with a brief <ArrowRight size={17} />
            </Link>
          </div>
          <BuildPathSelector paths={buildPathItems} />
        </div>
      </section>
    </ScrollReveal>
  );
}

function SkillsSection() {
  return (
    <ScrollReveal delay="short">
      <section className="portfolio-section portfolio-section--skills" id="skills">
        <div className="portfolio-shell">
          <div className="portfolio-section-heading">
            <div>
              <p>Technical range</p>
              <h2>The stack behind the polish.</h2>
            </div>
            <Link href="/work">
              See proof <ArrowRight size={17} />
            </Link>
          </div>
          <div className="skills-matrix">
            {portfolioSkills.map((skill) => {
              const Icon = skill.icon;
              return (
                <article key={skill.title}>
                  <div className="skill-card__topline">
                    <span>{skill.label}</span>
                    <Icon size={28} strokeWidth={1.7} />
                  </div>
                  <h3>{skill.title}</h3>
                  <p>{skill.text}</p>
                  <div
                    aria-label={`${skill.title} capability level ${skill.level} percent`}
                    className="skill-meter"
                    role="img"
                    style={{ "--skill-level": `${skill.level}%` } as CSSProperties}
                  >
                    <span />
                  </div>
                  <div className="skill-tools">
                    {skill.tools.map((tool) => (
                      <small key={tool}>{tool}</small>
                    ))}
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      </section>
    </ScrollReveal>
  );
}

function DeliveryQualitySection() {
  return (
    <ScrollReveal delay="short">
      <section className="portfolio-section portfolio-section--delivery" id="delivery">
        <div className="portfolio-shell">
          <div className="portfolio-section-heading">
            <div>
              <p>Delivery standard</p>
              <h2>The polish is backed by practical delivery checks.</h2>
            </div>
            <Link href="/work">
              Review proof <ArrowRight size={17} />
            </Link>
          </div>

          <div className="delivery-quality-layout">
            <aside className="delivery-quality-panel">
              <p>What you should get</p>
              <h3>A sharp first version that is useful, testable and easier to own.</h3>
              <span>
                Good-looking work is only valuable if the structure, route behavior and handover make the next change
                less painful.
              </span>
              <div className="delivery-quality-signals">
                {portfolioDeliverySignals.map((signal) => (
                  <article key={signal.label}>
                    <span>{signal.label}</span>
                    <strong>{signal.value}</strong>
                    <p>{signal.text}</p>
                  </article>
                ))}
              </div>
            </aside>

            <div className="delivery-quality-grid">
              {portfolioDeliveryStandards.map((standard) => {
                const Icon = standard.icon;

                return (
                  <article key={standard.title}>
                    <div>
                      <span>{standard.label}</span>
                      <Icon size={28} strokeWidth={1.7} />
                    </div>
                    <h3>{standard.title}</h3>
                    <p>{standard.text}</p>
                    <strong>{standard.proof}</strong>
                  </article>
                );
              })}
            </div>
          </div>
        </div>
      </section>
    </ScrollReveal>
  );
}

function LaunchProofSection() {
  return (
    <ScrollReveal delay="short">
      <section className="portfolio-section portfolio-section--launch-proof" id="launch-proof">
        <div className="portfolio-shell">
          <div className="portfolio-section-heading">
            <div>
              <p>Before launch</p>
              <h2>Make the quality bar visible.</h2>
            </div>
            <Link href="/#contact">
              Use this checklist <ArrowRight size={17} />
            </Link>
          </div>
          <LaunchProofChecklist items={portfolioLaunchProofItems} />
        </div>
      </section>
    </ScrollReveal>
  );
}

function HandoverSection() {
  return (
    <ScrollReveal delay="medium">
      <section className="portfolio-section portfolio-section--handover" id="handover">
        <div className="portfolio-shell">
          <div className="portfolio-section-heading">
            <div>
              <p>After launch ownership</p>
              <h2>The handover should make the next change easier.</h2>
            </div>
            <Link href="/#contact">
              Plan the handoff <ArrowRight size={17} />
            </Link>
          </div>

          <div className="handover-layout">
            <aside className="handover-panel">
              <p>Handover pack</p>
              <h3>You get the useful trail, not just the finished screen.</h3>
              <span>
                A good delivery leaves behind evidence: where content lives, which routes matter, what changed, what was
                checked and what should improve next.
              </span>
              <div className="handover-signals">
                {portfolioHandoverSignals.map((signal) => (
                  <article key={signal.label}>
                    <span>{signal.label}</span>
                    <strong>{signal.value}</strong>
                    <p>{signal.text}</p>
                  </article>
                ))}
              </div>
            </aside>

            <div className="handover-grid">
              {portfolioHandoverItems.map((item) => {
                const Icon = item.icon;

                return (
                  <article key={item.title}>
                    <div className="handover-card__topline">
                      <span>{item.label}</span>
                      <Icon size={27} strokeWidth={1.65} />
                    </div>
                    <h3>{item.title}</h3>
                    <p>{item.text}</p>
                    <strong>{item.artifact}</strong>
                  </article>
                );
              })}
            </div>
          </div>
        </div>
      </section>
    </ScrollReveal>
  );
}

function CaseStudyVisual({ caseStudy }: { caseStudy: PortfolioCaseStudy }) {
  if (caseStudy.image) {
    const className = caseStudy.visual
      ? `case-study-visual case-study-visual--asset case-study-visual--${caseStudy.visual}`
      : "case-study-visual";

    return (
      <div className={className}>
        <Image
          src={caseStudy.image}
          alt={`${caseStudy.client} preview`}
          fill
          priority
          sizes="(max-width: 900px) calc(100vw - 32px), 620px"
        />
      </div>
    );
  }

  return (
    <div className="case-study-visual case-study-visual--generated">
      <ProjectVisual visual={caseStudy.visual ?? "automation"} />
    </div>
  );
}

function ExperienceSection() {
  return (
    <ScrollReveal delay="medium">
      <section className="portfolio-section portfolio-section--experience" id="experience">
        <div className="portfolio-shell">
          <div className="portfolio-section-heading">
            <div>
              <p>Experience timeline</p>
              <h2>Enterprise context, builder speed, platform direction.</h2>
            </div>
            <Link href="/work">
              View project page <ArrowRight size={17} />
            </Link>
          </div>
          <div className="experience-timeline">
            {portfolioExperience.map((item, index) => (
              <article key={item.role}>
                <span>{String(index + 1).padStart(2, "0")}</span>
                <div>
                  <p>{item.period}</p>
                  <h3>{item.role}</h3>
                  <p>{item.text}</p>
                  <div>
                    {item.focus.map((focus) => (
                      <small key={focus}>{focus}</small>
                    ))}
                  </div>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>
    </ScrollReveal>
  );
}

function EngagementSection() {
  return (
    <ScrollReveal delay="short">
      <section className="portfolio-section portfolio-section--engagement" id="engagement">
        <div className="portfolio-shell">
          <div className="portfolio-section-heading">
            <div>
              <p>How we can work</p>
              <h2>Choose the collaboration shape.</h2>
            </div>
            <Link href="/#contact">
              Talk scope <ArrowRight size={17} />
            </Link>
          </div>
          <div className="engagement-layout">
            <aside className="engagement-intro">
              <p>Not a handoff after a pretty mockup.</p>
              <h3>Design taste, technical delivery and practical launch thinking in one loop.</h3>
              <span>Pick the smallest shape that can prove momentum, then improve from evidence.</span>
            </aside>
            <div className="engagement-grid">
              {portfolioEngagementModels.map((model) => {
                const Icon = model.icon;
                return (
                  <article key={model.title}>
                    <div className="engagement-card__topline">
                      <span>{model.label}</span>
                      <Icon size={30} strokeWidth={1.65} />
                    </div>
                    <h3>{model.title}</h3>
                    <p>{model.text}</p>
                    <dl>
                      <div>
                        <dt>Pace</dt>
                        <dd>{model.pace}</dd>
                      </div>
                      <div>
                        <dt>Best for</dt>
                        <dd>{model.bestFor}</dd>
                      </div>
                    </dl>
                    <div className="engagement-included">
                      {model.included.map((item) => (
                        <small key={item}>{item}</small>
                      ))}
                    </div>
                    <p className="engagement-proof">{model.proof}</p>
                  </article>
                );
              })}
            </div>
          </div>
        </div>
      </section>
    </ScrollReveal>
  );
}

function LaunchPlanSection() {
  return (
    <ScrollReveal delay="medium">
      <section className="portfolio-section portfolio-section--launch-plan" id="launch-plan">
        <div className="portfolio-shell">
          <div className="portfolio-section-heading">
            <div>
              <p>First sprint plan</p>
              <h2>What the first useful week can look like.</h2>
            </div>
            <Link href="/#contact">
              Start this sprint <ArrowRight size={17} />
            </Link>
          </div>

          <div className="launch-plan-layout">
            <aside className="launch-plan-intro">
              <p>No mystery proposal.</p>
              <h3>From rough context to a shippable slice.</h3>
              <span>
                The first sprint is built to make your idea visible, useful and easier to decide on before it
                becomes a heavy project.
              </span>
              <Link className="portfolio-button portfolio-button--accent" href="/#contact">
                Start this sprint <ArrowRight size={17} />
              </Link>
            </aside>

            <div className="launch-plan-timeline">
              {portfolioLaunchPlan.map((step) => {
                const Icon = step.icon;

                return (
                  <article key={step.day}>
                    <div className="launch-plan-day">
                      <span>{step.day}</span>
                      <small>{step.label}</small>
                    </div>
                    <div className="launch-plan-icon">
                      <Icon size={26} strokeWidth={1.65} />
                    </div>
                    <div className="launch-plan-copy">
                      <h3>{step.title}</h3>
                      <p>{step.text}</p>
                      <strong>{step.artifact}</strong>
                    </div>
                    <div className="launch-plan-decisions">
                      {step.decisions.map((decision) => (
                        <small key={decision}>{decision}</small>
                      ))}
                    </div>
                  </article>
                );
              })}
            </div>

            <aside className="launch-plan-outcomes">
              <p>Sprint room output</p>
              <h3>Artifacts you can use, even before a larger build.</h3>
              <div className="launch-plan-outcome-grid">
                {portfolioLaunchOutcomes.map((outcome) => {
                  const Icon = outcome.icon;

                  return (
                    <article key={outcome.label}>
                      <Icon size={23} strokeWidth={1.65} />
                      <span>{outcome.label}</span>
                      <strong>{outcome.title}</strong>
                      <p>{outcome.text}</p>
                    </article>
                  );
                })}
              </div>
            </aside>
          </div>
        </div>
      </section>
    </ScrollReveal>
  );
}

function ScopeSection() {
  return (
    <ScrollReveal delay="short">
      <section className="portfolio-section portfolio-section--scope" id="scope">
        <div className="portfolio-shell">
          <div className="portfolio-section-heading">
            <div>
              <p>Scope fit</p>
              <h2>Estimate the right first scope.</h2>
            </div>
            <Link href="/#contact">
              Talk through it <ArrowRight size={17} />
            </Link>
          </div>
          <ScopeChooser
            budgets={portfolioScopeBudgets}
            timelines={portfolioScopeTimelines}
            frictions={portfolioScopeFrictions}
            recommendations={portfolioScopeRecommendations}
          />
        </div>
      </section>
    </ScrollReveal>
  );
}

function QuestionsSection() {
  return (
    <ScrollReveal delay="short">
      <section className="portfolio-section portfolio-section--questions" id="questions">
        <div className="portfolio-shell">
          <div className="portfolio-section-heading">
            <div>
              <p>Questions before we start</p>
              <h2>Useful answers before a sales call.</h2>
            </div>
            <Link href="/#contact">
              Ask your version <ArrowRight size={17} />
            </Link>
          </div>

          <div className="questions-layout">
            <aside className="questions-panel">
              <p>Less guesswork</p>
              <h3>You should know what kind of collaboration you are buying.</h3>
              <span>
                A good first conversation is specific. These answers make the common tradeoffs visible before the
                calendar invite.
              </span>
              <div className="questions-panel__signals" aria-label="Question section signals">
                <span>Scope</span>
                <span>Ownership</span>
                <span>Launch</span>
              </div>
            </aside>

            <div className="questions-list">
              {portfolioQuestions.map((item, index) => (
                <details key={item.question} open={index === 0}>
                  <summary>
                    <span>{String(index + 1).padStart(2, "0")}</span>
                    <strong>{item.question}</strong>
                    <Plus aria-hidden="true" size={18} />
                  </summary>
                  <div>
                    <p>{item.answer}</p>
                    <small>{item.signal}</small>
                  </div>
                </details>
              ))}
            </div>
          </div>
        </div>
      </section>
    </ScrollReveal>
  );
}

function ReadinessSection() {
  return (
    <ScrollReveal delay="short">
      <section className="portfolio-section portfolio-section--readiness" id="readiness">
        <div className="portfolio-shell">
          <div className="portfolio-section-heading">
            <div>
              <p>Before the first call</p>
              <h2>Check whether the idea is ready to build.</h2>
            </div>
            <Link href="/#contact">
              Bring the result <ArrowRight size={17} />
            </Link>
          </div>
          <ReadinessAudit items={portfolioReadinessItems} outcomes={portfolioReadinessOutcomes} />
        </div>
      </section>
    </ScrollReveal>
  );
}

function WorkSection() {
  return (
    <ScrollReveal delay="short">
      <section className="portfolio-section portfolio-section--work" id="work">
        <div className="portfolio-shell">
          <div className="portfolio-section-heading">
            <div>
              <p>Recent builds and experiments</p>
              <h2>Real problems. Useful solutions.</h2>
            </div>
            <Link href="/work">
              View all work <ArrowRight size={17} />
            </Link>
          </div>
          <div className="project-grid">
            {portfolioProjects.map((project) => (
              <ProjectCard project={project} key={project.title} />
            ))}
          </div>
        </div>
      </section>
    </ScrollReveal>
  );
}

function ProcessSection() {
  return (
    <ScrollReveal delay="medium">
      <section className="portfolio-section portfolio-section--process" id="process">
        <div className="portfolio-shell process-contact-grid">
          <div className="process-panel">
            <div className="portfolio-section-heading portfolio-section-heading--stacked">
              <div>
                <p>My process</p>
                <h2>A clear path from idea to impact.</h2>
              </div>
            </div>
            <div className="process-steps">
              {portfolioProcess.map((step, index) => {
                const Icon = step.icon;
                return (
                  <article key={step.title}>
                    <Icon size={34} strokeWidth={1.7} />
                    <span>{String(index + 1).padStart(2, "0")}</span>
                    <h3>{step.title}</h3>
                    <p>{step.text}</p>
                  </article>
                );
              })}
            </div>
            <p className="process-summary">Practical. Collaborative. Built to last.</p>
          </div>
          <div className="contact-panel" id="contact">
            <p>Let&apos;s work together</p>
            <h2>Tell me what you want to build.</h2>
            <div className="contact-links">
              {portfolioContact.map((link) => {
                const Icon = link.icon;
                return (
                  <a
                    href={link.href}
                    key={link.label}
                    target={link.href.startsWith("http") ? "_blank" : undefined}
                    rel="noreferrer"
                  >
                    <Icon size={24} />
                    <span>
                      <small>{link.label}</small>
                      {link.value}
                    </span>
                    <ArrowRight size={18} />
                  </a>
                );
              })}
            </div>
            <a className="portfolio-button portfolio-button--accent contact-cta" href={`mailto:${portfolioContactEmail}`}>
              Let&apos;s build something useful. <ArrowRight size={18} />
            </a>
            <ProjectBriefComposer />
          </div>
        </div>
      </section>
    </ScrollReveal>
  );
}

export function PortfolioFooter() {
  return (
    <footer className="portfolio-footer">
      <div className="portfolio-shell portfolio-footer__grid">
        <Link className="footer-live-card" href="/ssk">
          <span>Live example</span>
          <strong>SSK Training Club</strong>
          <small>/ssk</small>
          <ArrowRight size={18} />
        </Link>
        <p>© 2026 Pontus Thelin. All rights reserved.</p>
        <p>
          <CodeMark />
          Built by Pontus Thelin. Useful first, polished always.
        </p>
      </div>
    </footer>
  );
}

function CodeMark() {
  return (
    <span className="code-mark" aria-hidden="true">
      &lt;/&gt;
    </span>
  );
}

function CaseStudyList({ title, items }: { title: string; items: string[] }) {
  return (
    <article className="case-study-list">
      <h2>{title}</h2>
      <ul>
        {items.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
    </article>
  );
}

function CaseStudyClientFit({ caseStudy }: { caseStudy: PortfolioCaseStudy }) {
  return (
    <ScrollReveal delay="short">
      <section className="portfolio-section portfolio-section--case-fit">
        <div className="portfolio-shell case-study-fit">
          <aside className="case-study-fit__intro">
            <p>Could this be your version?</p>
            <h2>Translate the proof into a useful first move.</h2>
            <span>
              Every project starts faster when the first conversation connects a real symptom to a concrete next
              action.
            </span>
            <Link className="portfolio-button portfolio-button--accent" href="/#contact">
              Shape a similar build <ArrowRight size={17} />
            </Link>
          </aside>

          <div className="case-study-fit__cards">
            {caseStudy.clientFit.map((item) => (
              <article key={item.label}>
                <span>{item.label}</span>
                <h3>{item.title}</h3>
                <p>{item.text}</p>
              </article>
            ))}
          </div>
        </div>
      </section>
    </ScrollReveal>
  );
}

function CaseStudyNavigator({ currentSlug }: { currentSlug: string }) {
  const currentIndex = portfolioCaseStudies.findIndex((caseStudy) => caseStudy.slug === currentSlug);

  if (currentIndex < 0 || portfolioCaseStudies.length < 2) {
    return null;
  }

  const previousCaseStudy =
    portfolioCaseStudies[(currentIndex - 1 + portfolioCaseStudies.length) % portfolioCaseStudies.length];
  const nextCaseStudy = portfolioCaseStudies[(currentIndex + 1) % portfolioCaseStudies.length];
  const relatedCases = [
    { label: "Previous proof", direction: "previous", caseStudy: previousCaseStudy },
    { label: "Next proof", direction: "next", caseStudy: nextCaseStudy }
  ];

  return (
    <ScrollReveal delay="short">
      <section className="portfolio-section portfolio-section--case-nav" aria-labelledby="case-study-nav-title">
        <div className="portfolio-shell case-study-nav">
          <div className="case-study-nav__intro">
            <p>Keep exploring</p>
            <h2 id="case-study-nav-title">Different proof for the next kind of client problem.</h2>
            <Link className="portfolio-button portfolio-button--ghost" href="/work">
              View all work <ArrowRight size={18} />
            </Link>
          </div>
          <div className="case-study-nav__cards">
            {relatedCases.map(({ label, direction, caseStudy: relatedCaseStudy }) => (
              <Link
                className={`case-study-nav-card case-study-nav-card--${direction}`}
                href={`/work/${relatedCaseStudy.slug}`}
                key={`${label}-${relatedCaseStudy.slug}`}
              >
                <span>{label}</span>
                <strong>{relatedCaseStudy.title}</strong>
                <small>
                  {relatedCaseStudy.client} / {relatedCaseStudy.year}
                </small>
                <p>{relatedCaseStudy.snapshotTitle}</p>
                <div className="project-tags">
                  {relatedCaseStudy.tags.slice(0, 3).map((tag) => (
                    <span key={tag}>{tag}</span>
                  ))}
                </div>
                {direction === "previous" ? <ArrowLeft size={18} /> : <ArrowRight size={18} />}
              </Link>
            ))}
          </div>
        </div>
      </section>
    </ScrollReveal>
  );
}

export function PortfolioHome() {
  return (
    <div className="portfolio-page">
      <PortfolioHashScroller />
      <PortfolioHeader />
      <main id="main-content" tabIndex={-1}>
        <PortfolioHero />
        <ClientPreviewSection />
        <BuildPathSection />
        <ServicesSection />
        <TransformationSection />
        <SkillsSection />
        <WorkSection />
        <AboutArchitectureSection />
        <DeliveryQualitySection />
        <LaunchProofSection />
        <HandoverSection />
        <ExperienceSection />
        <EngagementSection />
        <ScopeSection />
        <LaunchPlanSection />
        <ReadinessSection />
        <QuestionsSection />
        <ProcessSection />
      </main>
      <PortfolioFooter />
    </div>
  );
}

export function PortfolioWorkPage({ initialFilter = "all" }: { initialFilter?: PortfolioWorkFilter["id"] }) {
  return (
    <div className="portfolio-page">
      <PortfolioHeader />
      <main id="main-content" tabIndex={-1}>
        <section className="portfolio-work-hero">
          <div className="portfolio-shell">
            <p>Selected work</p>
            <h1>Project proof for websites, tools, widgets and automation.</h1>
            <p>
              A focused view of the builds and experiments behind the homepage promise. Each project is written as a
              practical case: what was wrong, what got built and what changed.
            </p>
            <div className="portfolio-actions">
              <Link className="portfolio-button portfolio-button--accent" href="/#contact">
                Start a conversation <ArrowRight size={18} />
              </Link>
              <Link className="portfolio-button portfolio-button--ghost" href="/ssk">
                Open live SSK site <ArrowRight size={18} />
              </Link>
            </div>
          </div>
        </section>
        <section className="portfolio-section portfolio-section--work">
          <div className="portfolio-shell">
            <WorkGallery filters={portfolioWorkFilters} initialFilter={initialFilter} projects={portfolioProjects} />
          </div>
        </section>
        <ProcessSection />
      </main>
      <PortfolioFooter />
    </div>
  );
}

export function PortfolioCaseStudyPage({ caseStudy }: { caseStudy: PortfolioCaseStudy }) {
  const primaryActionLabel = caseStudy.liveHref.startsWith("/#contact") ? "Discuss this build" : "Open live site";

  return (
    <div className="portfolio-page">
      <PortfolioHeader />
      <main id="main-content" tabIndex={-1}>
        <section className="case-study-hero">
          <div className="portfolio-shell case-study-hero__grid">
            <div className="case-study-hero__copy">
              <Link href="/work" className="case-study-back-link">
                <ArrowLeft size={16} />
                Back to work
              </Link>
              <p>{caseStudy.client}</p>
              <h1>{caseStudy.title}</h1>
              <p>{caseStudy.subtitle}</p>
              <div className="portfolio-actions">
                <Link className="portfolio-button portfolio-button--accent" href={caseStudy.liveHref}>
                  {primaryActionLabel} <ArrowRight size={18} />
                </Link>
                <Link className="portfolio-button portfolio-button--ghost" href="/#contact">
                  Build something similar <ArrowRight size={18} />
                </Link>
              </div>
            </div>
            <CaseStudyVisual caseStudy={caseStudy} />
          </div>
        </section>
        <ScrollReveal>
          <section className="portfolio-section">
            <div className="portfolio-shell case-study-meta">
              <div className="case-study-meta__summary">
                <p>Case snapshot</p>
                <h2>{caseStudy.snapshotTitle}</h2>
              </div>
              <div className="case-study-metrics">
                {caseStudy.metrics.map((metric) => (
                  <article key={metric.label}>
                    <strong>{metric.value}</strong>
                    <span>{metric.label}</span>
                  </article>
                ))}
              </div>
              <div className="project-tags case-study-tags">
                {[caseStudy.year, ...caseStudy.tags].map((tag) => (
                  <span key={tag}>{tag}</span>
                ))}
              </div>
            </div>
          </section>
        </ScrollReveal>
        <ScrollReveal delay="short">
          <section className="portfolio-section">
            <div className="portfolio-shell case-study-grid">
              <CaseStudyList title="Challenge" items={caseStudy.challenge} />
              <CaseStudyList title="Solution" items={caseStudy.solution} />
              <CaseStudyList title="Outcome" items={caseStudy.outcomes} />
            </div>
          </section>
        </ScrollReveal>
        <ScrollReveal delay="medium">
          <section className="portfolio-section">
            <div className="portfolio-shell case-study-stack">
              <div>
                <p>Stack and patterns</p>
                <h2>{caseStudy.stackTitle}</h2>
              </div>
              <div>
                {caseStudy.stack.map((item) => (
                  <span key={item}>{item}</span>
                ))}
              </div>
            </div>
          </section>
        </ScrollReveal>
        <CaseStudyClientFit caseStudy={caseStudy} />
        <CaseStudyNavigator currentSlug={caseStudy.slug} />
        <ProcessSection />
      </main>
      <PortfolioFooter />
    </div>
  );
}

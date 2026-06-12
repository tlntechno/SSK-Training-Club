import Link from "next/link";
import { ArrowRight, CheckCircle2 } from "lucide-react";
import { PageHero } from "@/components/PageHero";
import { benefits, sskBasePath, whyPremium } from "@/content/site";

export const metadata = {
  title: "Om oss",
  description: "Läs om SSK Training Clubs premiumgym, klubbkänsla och inkluderade förmåner i Scaniarinken."
};

export default function AboutPage() {
  return (
    <>
      <PageHero
        title="Premiumgym med klubbkänsla"
        text="Södertälje SK Training Club är ett premiumgym för en hållbar och flexibel träningsupplevelse."
      />
      <section className="content-section">
        <div className="section-shell two-column">
          <div>
            <p className="section-label">Glädje. Passion. Kunskap.</p>
            <h2>Personligt, engagerat och byggt för vardagen.</h2>
          </div>
          <div className="rich-copy">
            <p>
              Hos oss tränar du i fräscha lokaler med engagerade instruktörer, personliga tränare och en gymledning
              med hög kompetens inom träning. Med ett tak på antal medlemmar får gymmet en lugnare, mer personlig
              klubbkänsla.
            </p>
            <p>
              Du kan låna handduk och Craft-träningskläder, parkera lätt och gratis samt avsluta passet med dusch och
              bastu. På plats finns även AUSTROSWEDE Sports Competence med möjlighet till konditions- och kroppsanalyser.
            </p>
          </div>
        </div>
      </section>
      <section className="benefits-section benefits-section--compact">
        <div className="section-shell benefit-grid">
          {benefits.map((benefit) => {
            const Icon = benefit.icon;
            return (
              <article className="benefit-item" key={benefit.title}>
                <Icon size={38} />
                <h3>{benefit.title}</h3>
                <p>{benefit.text}</p>
              </article>
            );
          })}
        </div>
      </section>
      <section className="content-section content-section--dark">
        <div className="section-shell why-layout">
          <div>
            <p className="section-label section-label--yellow">Skillnaden</p>
            <h2>Premium syns i detaljerna.</h2>
          </div>
          <ul>
            {whyPremium.map((item) => (
              <li key={item}>
                <CheckCircle2 size={20} /> {item}
              </li>
            ))}
          </ul>
        </div>
        <div className="section-shell page-cta-row">
          <Link className="button button--primary" href={`${sskBasePath}/bli-medlem`}>
            Bli medlem <ArrowRight size={18} />
          </Link>
          <Link className="button button--ghost" href={`${sskBasePath}/kontakt`}>
            Kontakta oss <ArrowRight size={18} />
          </Link>
        </div>
      </section>
    </>
  );
}

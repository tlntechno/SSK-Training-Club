import Image from "next/image";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { BenefitStorySlider } from "@/components/BenefitStorySlider";
import { ContactBand } from "@/components/ContactBand";
import { InstagramFeed } from "@/components/InstagramFeed";
import { ScrollSnapAssist } from "@/components/ScrollSnapAssist";
import { ScrollReveal } from "@/components/ScrollReveal";
import { contact, includedFeatures, sskBasePath } from "@/content/site";
import { getInstagramPosts } from "@/lib/instagram";

const clubPillars = [
  {
    title: "Nyrenoverade lokaler",
    text: "Ett premiumgym i Scaniarinken med lugn klubbkänsla och gott om yta för fokuserad träning."
  },
  {
    title: "Personlig vägledning",
    text: "Engagerade instruktörer hjälper dig hitta rätt nivå, rätt pass och en hållbar väg framåt."
  },
  {
    title: "Gemenskap på riktigt",
    text: "Personlighet, engagemang och gemenskap är inte en slogan här. Det är känslan i rummet."
  }
];

const pathways = [
  {
    title: "Träningspass",
    text: "Funktionella pass för styrka, kondition och energi i vardagen.",
    href: `${sskBasePath}/traningspass`,
    cta: "Se passen",
    image: "/images/ssk-group-training-selfdefense.jpg"
  },
  {
    title: "PT",
    text: "Personlig träning när du vill få riktning, teknik och en plan som håller.",
    href: `${sskBasePath}/pt`,
    cta: "Möt våra PT:s",
    image: "/images/pt-alex.jpg"
  },
  {
    title: "Bli medlem",
    text: "Ta första steget mot en lugnare, mer personlig träningsvardag.",
    href: `${sskBasePath}/bli-medlem`,
    cta: "Bli kontaktad",
    image: "/images/ssk-member-shoulder-press.jpg"
  }
];

export default async function Home() {
  const instagram = await getInstagramPosts();

  return (
    <>
      <ScrollSnapAssist />
      <section className="landing-hero" id="start" data-snap-section data-section-label="Start">
        <Image
          src="/images/ssk-original-hero.jpg"
          alt="Tränande personer på Södertälje SK Training Club"
          fill
          preload
          loading="eager"
          sizes="100vw"
        />
        <div className="landing-hero__shade" />
        <div className="landing-hero__motion" aria-hidden="true" />
        <div className="landing-hero__content section-shell">
          <div className="landing-hero__copy">
            <h1>
              Kom till gymmet
              {" "}
              <span>utan att packa väskan.</span>
            </h1>
            <p>
              SSK Training Club är premiumgymmet i Scaniarinken där kläder, handduk, parkering, personlig vägledning
              och återhämtning är en del av upplevelsen.
            </p>
            <div className="hero-actions">
              <Link className="button button--primary" href={`${sskBasePath}/bli-medlem`}>
                Bli kontaktad <ArrowRight size={20} />
              </Link>
              <a className="button button--ghost" href={contact.bookingUrl} target="_blank" rel="noreferrer">
                Boka pass <ArrowRight size={20} />
              </a>
            </div>
          </div>
        </div>
      </section>

      <ScrollReveal>
        <BenefitStorySlider features={includedFeatures} />
      </ScrollReveal>

      <ScrollReveal delay="short">
        <section
          className="club-section"
          id="scaniarinken"
          aria-labelledby="club-title"
          data-snap-section
          data-section-label="Scaniarinken"
        >
          <div className="section-shell club-layout">
            <div className="club-image">
              <Image
                src="/images/hero-gym.png"
                alt="Träningsyta i Scaniarinken"
                fill
                sizes="(max-width: 900px) 100vw, 560px"
              />
            </div>
            <div className="club-copy">
              <p className="section-label">Training Club i Scaniarinken</p>
              <h2 id="club-title">Premium är känslan av att vilja stanna kvar.</h2>
              <p>
                Här tränar du i nyrenoverade lokaler med personlig närvaro, tydliga pass och en klubbkänsla som gör
                premiumpriset lättare att förstå.
              </p>
              <div className="club-pillar-grid">
                {clubPillars.map((pillar) => (
                  <article key={pillar.title}>
                    <h3>{pillar.title}</h3>
                    <p>{pillar.text}</p>
                  </article>
                ))}
              </div>
            </div>
          </div>
        </section>
      </ScrollReveal>

      <ScrollReveal delay="medium">
        <section
          className="pathway-section"
          id="nasta-steg"
          aria-labelledby="pathway-title"
          data-snap-section
          data-section-label="Nästa steg"
        >
          <div className="section-shell">
            <div className="section-heading section-heading--row">
              <div>
                <p className="section-label">Välj nästa steg</p>
                <h2 id="pathway-title">Tre vägar in i klubben.</h2>
              </div>
            </div>
            <div className="pathway-grid">
              {pathways.map((path) => (
                <Link className="pathway-card" href={path.href} key={path.title}>
                  <span className="pathway-card__media">
                    <Image src={path.image} alt="" fill sizes="(max-width: 720px) 100vw, 360px" />
                  </span>
                  <span className="pathway-card__body">
                    <span>{path.title}</span>
                    <p>{path.text}</p>
                    <strong>
                      {path.cta} <ArrowRight size={18} />
                    </strong>
                  </span>
                </Link>
              ))}
            </div>
          </div>
        </section>
      </ScrollReveal>

      <ScrollReveal>
        <InstagramFeed posts={instagram.posts} source={instagram.source} />
      </ScrollReveal>

      <ScrollReveal delay="short">
        <ContactBand />
      </ScrollReveal>
    </>
  );
}

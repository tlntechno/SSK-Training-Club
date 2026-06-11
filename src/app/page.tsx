import Image from "next/image";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { BenefitStorySlider } from "@/components/BenefitStorySlider";
import { ContactBand } from "@/components/ContactBand";
import { InstagramFeed } from "@/components/InstagramFeed";
import { ScrollReveal } from "@/components/ScrollReveal";
import { contact, includedFeatures } from "@/content/site";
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
    href: "/traningspass",
    cta: "Se passen",
    image: "/images/ssk-original-hero.jpg"
  },
  {
    title: "PT",
    text: "Personlig träning när du vill få riktning, teknik och en plan som håller.",
    href: "/pt",
    cta: "Möt våra PT:s",
    image: "/images/ssk-pt-action.jpeg"
  },
  {
    title: "Bli medlem",
    text: "Ta första steget mot en lugnare, mer personlig träningsvardag.",
    href: "/bli-medlem",
    cta: "Bli kontaktad",
    image: "/images/ssk-gym-wide.jpg"
  }
];

export default async function Home() {
  const instagram = await getInstagramPosts();

  return (
    <>
      <section className="landing-hero">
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
              <span>utan att packa väskan.</span>
            </h1>
            <p>
              SSK Training Club är premiumgymmet i Scaniarinken där kläder, handduk, parkering, personlig vägledning
              och återhämtning är en del av upplevelsen.
            </p>
            <div className="hero-actions">
              <Link className="button button--primary" href="/bli-medlem">
                Bli kontaktad <ArrowRight size={20} />
              </Link>
              <a className="button button--ghost" href={contact.bookingUrl} target="_blank" rel="noreferrer">
                Boka pass <ArrowRight size={20} />
              </a>
            </div>
          </div>
          <div className="landing-hero__media" aria-hidden="true">
            <div className="hero-gallery hero-gallery--main">
              <Image src="/images/ssk-gym-wide.jpg" alt="" fill sizes="(max-width: 900px) 72vw, 420px" />
            </div>
            <div className="hero-gallery hero-gallery--portrait">
              <Image src="/images/ssk-pt-portrait.jpeg" alt="" fill sizes="180px" />
            </div>
            <div className="hero-gallery hero-gallery--action">
              <Image src="/images/ssk-pt-action.jpeg" alt="" fill sizes="220px" />
            </div>
          </div>
        </div>
      </section>

      <ScrollReveal>
        <BenefitStorySlider features={includedFeatures} />
      </ScrollReveal>

      <ScrollReveal delay="short">
        <section className="club-section" aria-labelledby="club-title">
          <div className="section-shell club-layout">
            <div className="club-image">
              <Image
                src="/images/ssk-gym-wide.jpg"
                alt="Träningsyta i Scaniarinken"
                fill
                sizes="(max-width: 900px) 100vw, 560px"
              />
              <div className="club-image__float club-image__float--portrait" aria-hidden="true">
                <Image src="/images/ssk-pt-portrait.jpeg" alt="" fill sizes="180px" />
              </div>
              <div className="club-image__float club-image__float--action" aria-hidden="true">
                <Image src="/images/ssk-pt-action.jpeg" alt="" fill sizes="220px" />
              </div>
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
        <section className="pathway-section" aria-labelledby="pathway-title">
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

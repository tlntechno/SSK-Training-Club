import Image from "next/image";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { BenefitStorySlider } from "@/components/BenefitStorySlider";
import { ContactBand } from "@/components/ContactBand";
import { InstagramFeed } from "@/components/InstagramFeed";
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
    cta: "Se passen"
  },
  {
    title: "PT",
    text: "Personlig träning när du vill få riktning, teknik och en plan som håller.",
    href: "/pt",
    cta: "Möt våra PT:s"
  },
  {
    title: "Bli medlem",
    text: "Ta första steget mot en lugnare, mer personlig träningsvardag.",
    href: "/bli-medlem",
    cta: "Bli kontaktad"
  }
];

export default async function Home() {
  const instagram = await getInstagramPosts();

  return (
    <>
      <section className="landing-hero">
        <Image
          src="/images/hero-gym.png"
          alt="Premiumgym med blå sprintbana i Scaniarinken"
          fill
          preload
          loading="eager"
          sizes="100vw"
        />
        <div className="landing-hero__shade" />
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
            <div className="media-orbit media-orbit--main">
              <Image src="/images/apparel-towel.png" alt="" fill sizes="360px" />
            </div>
            <div className="media-orbit media-orbit--small">
              <Image src="/images/sauna-shower.png" alt="" fill sizes="220px" />
            </div>
          </div>
        </div>
      </section>

      <BenefitStorySlider features={includedFeatures} />

      <section className="club-section" aria-labelledby="club-title">
        <div className="section-shell club-layout">
          <div className="club-image">
            <Image src="/images/hero-gym.png" alt="Träningsyta i Scaniarinken" fill sizes="(max-width: 900px) 100vw, 560px" />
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
                <span>{path.title}</span>
                <p>{path.text}</p>
                <strong>
                  {path.cta} <ArrowRight size={18} />
                </strong>
              </Link>
            ))}
          </div>
        </div>
      </section>

      <InstagramFeed posts={instagram.posts} source={instagram.source} />

      <ContactBand />
    </>
  );
}

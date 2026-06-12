import Image from "next/image";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { PageHero } from "@/components/PageHero";
import { sskBasePath, trainers } from "@/content/site";

export const metadata = {
  title: "PT",
  description: "Personlig träning hos SSK Training Club med Alex, Bettina och Benjamin."
};

export default function PtPage() {
  return (
    <>
      <PageHero
        title="Personlig träning som håller"
        text="Vill du komma igång, bygga vidare eller nå ett specifikt mål? Våra tränare hjälper dig med ett upplägg som passar din vardag."
        image="/images/pt-alex.jpg"
      />
      <section className="content-section">
        <div className="section-shell section-heading section-heading--center">
          <p className="section-label">Våra personliga tränare</p>
          <h2>Kompetens nära träningsgolvet</h2>
        </div>
        <div className="section-shell trainer-list">
          {trainers.map((trainer, index) => (
            <article className="trainer-card" key={trainer.name}>
              <div className="trainer-card__image">
                <Image src={trainer.image} alt={trainer.name} fill sizes="(max-width: 800px) 100vw, 360px" />
              </div>
              <div className="trainer-card__body">
                <p className="section-label">PT {String(index + 1).padStart(2, "0")}</p>
                <h3>{trainer.name}</h3>
                <strong>{trainer.title}</strong>
                <p>{trainer.text}</p>
                <p className="trainer-contact">{trainer.contact}</p>
              </div>
            </article>
          ))}
        </div>
      </section>
      <section className="content-section content-section--dark">
        <div className="section-shell page-cta">
          <h2>Vill du träna med en PT?</h2>
          <p>Gör en förfrågan så matchar vi dig med rätt tränare och upplägg.</p>
          <Link className="button button--primary" href={`${sskBasePath}/bli-medlem`}>
            Skicka förfrågan <ArrowRight size={18} />
          </Link>
        </div>
      </section>
    </>
  );
}

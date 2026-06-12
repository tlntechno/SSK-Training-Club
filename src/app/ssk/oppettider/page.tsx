import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { PageHero } from "@/components/PageHero";
import { openingHours, sskBasePath, upcomingOpeningExceptions } from "@/content/site";

export const metadata = {
  title: "Öppettider",
  description: "Öppettider för Södertälje SK Training Club i Scaniarinken."
};

export default function HoursPage() {
  return (
    <>
      <PageHero
        title="Öppettider"
        text="Träna tidigt, efter jobbet eller på helgen. Här är våra ordinarie tider och aktuella avvikelser."
      />
      <section className="content-section">
        <div className="section-shell hours-grid">
          {openingHours.map((item) => (
            <article className="hours-card" key={item.label}>
              <h2>{item.label}</h2>
              <p>{item.value}</p>
            </article>
          ))}
        </div>
      </section>
      <section className="content-section content-section--tight">
        <div className="section-shell">
          <div className="section-heading">
            <p className="section-label">Aktuella avvikelser</p>
            <h2>Kommande specialtider</h2>
          </div>
          <div className="exception-list">
            {upcomingOpeningExceptions.map((item) => (
              <article key={item.label}>
                <h3>{item.label}</h3>
                <p>{item.value}</p>
              </article>
            ))}
          </div>
          <Link className="button button--primary" href={`${sskBasePath}/kontakt`}>
            Fråga oss <ArrowRight size={18} />
          </Link>
        </div>
      </section>
    </>
  );
}

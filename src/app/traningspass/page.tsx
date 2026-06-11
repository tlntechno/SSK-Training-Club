import { ArrowRight } from "lucide-react";
import { PageHero } from "@/components/PageHero";
import { classSchedule, contact } from "@/content/site";

export const metadata = {
  title: "Träningspass",
  description: "Se träningspass hos SSK Training Club och boka via Zoezi."
};

export default function ClassesPage() {
  return (
    <>
      <PageHero
        title="Träningspass som passar flera nivåer"
        text="Funktionella pass, styrka, kondition och en personlig gruppkänsla. Boka i Zoezi-appen eller via länken."
        image="/images/ssk-group-training-selfdefense.jpg"
      />
      <section className="content-section">
        <div className="section-shell section-heading section-heading--row">
          <div>
            <p className="section-label">Aktuellt schema</p>
            <h2>Veckans pass</h2>
          </div>
          <a className="button button--primary" href={contact.bookingUrl} target="_blank" rel="noreferrer">
            Se pass och boka <ArrowRight size={18} />
          </a>
        </div>
        <div className="section-shell schedule-grid">
          {classSchedule.map((day) => (
            <article className="schedule-day" key={day.day}>
              <h3>{day.day}</h3>
              {day.slots.map((slot) => (
                <p key={slot}>{slot}</p>
              ))}
            </article>
          ))}
        </div>
      </section>
      <section className="content-section content-section--dark">
        <div className="section-shell two-column">
          <div>
            <p className="section-label section-label--yellow">Boka smidigt</p>
            <h2>Alla pass finns i Zoezi.</h2>
          </div>
          <div className="rich-copy">
            <p>
              Schemat uppdateras löpande i bokningssystemet. Använd knappen för att se aktuella tider, platser och
              instruktörer innan du kommer.
            </p>
            <a className="button button--primary" href={contact.bookingUrl} target="_blank" rel="noreferrer">
              Öppna Zoezi <ArrowRight size={18} />
            </a>
          </div>
        </div>
      </section>
    </>
  );
}

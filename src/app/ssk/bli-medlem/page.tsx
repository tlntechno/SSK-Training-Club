import { ContactBand } from "@/components/ContactBand";
import { PageHero } from "@/components/PageHero";
import { benefits } from "@/content/site";

export const metadata = {
  title: "Bli medlem",
  description: "Ansök om medlemskap hos SSK Training Club och bli kontaktad för ett personligt upplägg."
};

export default function JoinPage() {
  return (
    <>
      <PageHero
        title="Bli en del av Training Club"
        text="Skicka dina uppgifter så kontaktar vi dig för ett personligt upplägg och berättar mer om medlemskapet."
        image="/images/ssk-member-shoulder-press.jpg"
      />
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
      <ContactBand />
    </>
  );
}

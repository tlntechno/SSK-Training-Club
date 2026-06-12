import Image from "next/image";
import { Mail, MapPin, Phone } from "lucide-react";
import { contact } from "@/content/site";
import { MemberForm } from "@/components/MemberForm";

export function ContactBand() {
  return (
    <section
      className="contact-band"
      id="kontakt"
      aria-labelledby="member-title"
      data-snap-section
      data-section-label="Kontakt"
    >
      <div className="contact-band__image">
        <Image src="/images/hero-gym.png" alt="Träningsgolvet på SSK Training Club" fill sizes="50vw" />
        <div className="contact-card">
          <p>
            <MapPin size={22} />
            <span>{contact.address}</span>
          </p>
          <p>
            <Phone size={22} />
            <a href={`tel:${contact.phone.replaceAll(" ", "")}`}>{contact.phone}</a>
          </p>
          <p>
            <Mail size={22} />
            <a href={`mailto:${contact.email}`}>{contact.email}</a>
          </p>
        </div>
      </div>
      <div className="contact-band__form">
        <p className="section-label section-label--yellow">Bli kontaktad</p>
        <h2 id="member-title">Frågor om medlemskap?</h2>
        <p>Fyll i dina uppgifter så kontaktar vi dig för ett personligt upplägg.</p>
        <MemberForm />
      </div>
    </section>
  );
}

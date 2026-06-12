import { ContactBand } from "@/components/ContactBand";
import { PageHero } from "@/components/PageHero";

export const metadata = {
  title: "Kontakt",
  description: "Kontakta SSK Training Club i Scaniarinken."
};

export default function ContactPage() {
  return (
    <>
      <PageHero
        title="Välkommen att kontakta oss"
        text="Vi hjälper dig gärna med frågor om medlemskap, pass, PT och hur du kommer igång."
      />
      <ContactBand />
    </>
  );
}

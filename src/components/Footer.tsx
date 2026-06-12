import { Mail, MapPin, Phone } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { contact, navItems } from "@/content/site";
import { FacebookIcon, InstagramIcon } from "@/components/BrandIcons";
import { Logo } from "@/components/Logo";

export function Footer() {
  return (
    <footer className="site-footer" data-snap-section data-section-label="Footer">
      <div className="site-footer__top section-shell">
        <div className="footer-brand">
          <div className="footer-brand__identity">
            <Logo />
            <Image
              className="footer-brand__club"
              src="/brand/sodertalje-sk-logo.svg"
              alt="Södertälje SK"
              width={54}
              height={58}
            />
          </div>
          <p>
            Ett premiumgym i Scaniarinken med personlig service, kvalitet och gemenskap för en hållbar
            träningsupplevelse.
          </p>
        </div>
        <div>
          <h2>Snabblänkar</h2>
          <div className="footer-links">
            {navItems.map((item) => (
              <Link key={item.href} href={item.href}>
                {item.label}
              </Link>
            ))}
          </div>
        </div>
        <div className="footer-contact">
          <h2>Kontakt</h2>
          <a href="https://maps.google.com/?q=Genetaleden%201%20S%C3%B6dert%C3%A4lje" target="_blank" rel="noreferrer">
            <MapPin size={18} /> {contact.address}
          </a>
          <a href={`tel:${contact.phone.replaceAll(" ", "")}`}>
            <Phone size={18} /> {contact.phone}
          </a>
          <a href={`mailto:${contact.email}`}>
            <Mail size={18} /> {contact.email}
          </a>
        </div>
        <div>
          <h2>Följ oss</h2>
          <div className="social-row">
            <a href={contact.facebook} aria-label="Facebook" target="_blank" rel="noreferrer">
              <FacebookIcon size={22} />
            </a>
            <a href={contact.instagram} aria-label="Instagram" target="_blank" rel="noreferrer">
              <InstagramIcon size={22} />
            </a>
          </div>
        </div>
      </div>
      <div className="site-footer__bottom section-shell">
        <span>© 2026 Södertälje SK Training Club</span>
        <span>Made with ❤️ by Pontus Thelin</span>
      </div>
    </footer>
  );
}

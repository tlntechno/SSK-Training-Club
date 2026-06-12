import type { ComponentType } from "react";
import {
  Dumbbell,
  HeartPulse,
  ParkingCircle,
  ShieldCheck,
  ShowerHead,
  Shirt,
  TowelRack,
  Users
} from "lucide-react";

export type NavItem = {
  label: string;
  href: string;
};

export type Benefit = {
  title: string;
  text: string;
  icon: ComponentType<{ size?: number; strokeWidth?: number }>;
};

export type Feature = {
  title: string;
  text: string;
  image: string;
};

export type Trainer = {
  name: string;
  title: string;
  text: string;
  contact: string;
  image: string;
};

export type ClassSlot = {
  day: string;
  slots: string[];
};

export type InstagramPost = {
  id: string;
  caption: string;
  mediaType: "IMAGE" | "VIDEO" | "CAROUSEL_ALBUM" | "REELS";
  mediaUrl: string;
  thumbnailUrl?: string;
  permalink: string;
  timestamp: string;
};

export const sskBasePath = "/ssk";

export const navItems: NavItem[] = [
  { label: "Om oss", href: `${sskBasePath}/om-oss` },
  { label: "Träningspass", href: `${sskBasePath}/traningspass` },
  { label: "PT", href: `${sskBasePath}/pt` },
  { label: "Bli medlem", href: `${sskBasePath}/bli-medlem` },
  { label: "Öppettider", href: `${sskBasePath}/oppettider` },
  { label: "Kontakt", href: `${sskBasePath}/kontakt` }
];

export const contact = {
  name: "Södertälje SK Training Club",
  address: "Genetaleden 1, Scaniarinken, 151 59 Södertälje",
  phone: "08 550 122 00",
  email: "gym@sodertaljesk.se",
  instagram: "https://www.instagram.com/ssktrainingclub/",
  facebook: "https://www.facebook.com/tctrainingclub/",
  bookingUrl: "https://sodertaljesportklubb.zoezi.se/"
};

export const heroStats: Benefit[] = [
  {
    title: "Begränsat antal medlemmar",
    text: "En personlig klubbkänsla.",
    icon: Users
  },
  {
    title: "Engagerade instruktörer",
    text: "Vägledning när du behöver den.",
    icon: ShieldCheck
  },
  {
    title: "Funktionella pass",
    text: "För alla nivåer.",
    icon: HeartPulse
  },
  {
    title: "Hållbar träning",
    text: "På riktigt, över tid.",
    icon: Dumbbell
  }
];

export const benefits: Benefit[] = [
  {
    title: "Träningskläder",
    text: "Låna träningskläder från Craft när du tränar.",
    icon: Shirt
  },
  {
    title: "Handduk",
    text: "Ren handduk och produkter finns redo efter passet.",
    icon: TowelRack
  },
  {
    title: "Parkering",
    text: "Lätt och gratis parkering vid Scaniarinken.",
    icon: ParkingCircle
  },
  {
    title: "Instruktörer & PT",
    text: "Personlig vägledning av kunniga tränare.",
    icon: Users
  },
  {
    title: "Träningspass",
    text: "Funktionella pass som passar flera nivåer.",
    icon: HeartPulse
  },
  {
    title: "Dusch & bastu",
    text: "Återhämtning som fulländar passet.",
    icon: ShowerHead
  }
];

export const includedFeatures: Feature[] = [
  {
    title: "Craft-kläder",
    text: "Träningskläder i premiumkvalitet att låna varje gång du tränar.",
    image: "/images/apparel-towel.png"
  },
  {
    title: "Handduk",
    text: "Fräsch handduk samt tvål, hårvård och lotion finns redo efter passet.",
    image: "/images/towel-products-locker-room.png"
  },
  {
    title: "Parkering",
    text: "Gratis parkering precis utanför Scaniarinken.",
    image: "/images/hero-gym.png"
  },
  {
    title: "PT & personlig service",
    text: "Våra PT:s och instruktörer hjälper dig nå dina mål.",
    image: "/images/pt-alex.jpg"
  },
  {
    title: "Träningspass",
    text: "Styrka, kondition och funktion i pass för alla.",
    image: "/images/ssk-group-training-selfdefense.jpg"
  },
  {
    title: "Dusch & bastu",
    text: "Återhämtning som gör upplevelsen komplett.",
    image: "/images/sauna-shower.png"
  }
];

export const trainers: Trainer[] = [
  {
    name: "Alexander Karlsson",
    title: "Personlig tränare",
    text:
      "Alex har arbetat som personlig tränare sedan 2017 och bygger träningen kring stabila basövningar, tydliga mål och en plan som passar din vardag.",
    contact: "076-555 84 94 eller gym@sodertaljesk.se",
    image: "/images/pt-alex.jpg"
  },
  {
    name: "Bettina Strömwall MSc.",
    title: "Sports Scientist, AUSTROSWEDE Sports Competence",
    text:
      "Betti arbetar med funktionell styrka, hjärtfrekvens- och kroppsanalyser samt hållbar träning med över 25 års erfarenhet.",
    contact: "076-188 17 26, be@austroswede.com eller gym@sodertaljesk.se",
    image: "/images/pt-bettina.jpeg"
  },
  {
    name: "Benjamin Wahlgren",
    title: "Personlig tränare",
    text:
      "Benjamin har flera års erfarenhet som personlig tränare och arbetar med funktionell träning, styrketräning och hållbara upplägg.",
    contact: "070-660 21 68 eller gym@sodertaljesk.se",
    image: "/images/pt-benjamin.jpeg"
  }
];

export const classSchedule: ClassSlot[] = [
  {
    day: "Måndag",
    slots: ["06:30 Tabata med Kathrine", "18:15 Spinning med Jocke"]
  },
  {
    day: "Tisdag",
    slots: ["18:15 HIIT med Ella"]
  },
  {
    day: "Onsdag",
    slots: ["06:30 Frukostcirkel med Alex", "18:05 Styrka med Alex"]
  },
  {
    day: "Torsdag",
    slots: ["18:15 Styrka med Ella"]
  },
  {
    day: "Fredag",
    slots: ["06:30 Frukostcirkel med Kathrine"]
  },
  {
    day: "Lördag",
    slots: ["09:00 HIIT eller cirkel"]
  },
  {
    day: "Söndag",
    slots: ["14:30 Styrka med Viktoria"]
  }
];

export const openingHours = [
  { label: "Måndag - Torsdag", value: "06.00 - 21.00" },
  { label: "Fredag", value: "06.00 - 19.00" },
  { label: "Lördag - Söndag", value: "08.00 - 17.00" }
];

export const upcomingOpeningExceptions = [
  {
    label: "Midsommar 2026",
    value: "Midsommarafton stängt, midsommardagen stängt, söndag 21/6 08.00 - 14.00"
  },
  {
    label: "Sommar 2026, vecka 27-32",
    value: "Måndag - torsdag 06.00 - 20.00, fredag 06.00 - 18.00, lördag - söndag 08.00 - 14.00"
  }
];

export const fallbackInstagramPosts: InstagramPost[] = [
  {
    id: "fallback-strength",
    caption: "Personlig träning med tydlig riktning, teknik och ett upplägg som håller.",
    mediaType: "IMAGE",
    mediaUrl: "/images/pt-bettina.jpeg",
    permalink: contact.instagram,
    timestamp: "2026-06-05T08:00:00+02:00"
  },
  {
    id: "fallback-perks",
    caption: "Små detaljer som gör stor skillnad: handduk och produkter redo efter passet.",
    mediaType: "IMAGE",
    mediaUrl: "/images/towel-products-locker-room.png",
    permalink: contact.instagram,
    timestamp: "2026-06-03T08:00:00+02:00"
  },
  {
    id: "fallback-morning",
    caption: "Börja dagen tillsammans. Frukostcirkel onsdag 06.30.",
    mediaType: "IMAGE",
    mediaUrl: "/images/ssk-group-training-selfdefense.jpg",
    permalink: contact.instagram,
    timestamp: "2026-05-30T08:00:00+02:00"
  },
  {
    id: "fallback-team",
    caption: "Vårt team finns här för dig. Personlig service varje dag.",
    mediaType: "IMAGE",
    mediaUrl: "/images/ssk-pt-portrait.jpeg",
    permalink: contact.instagram,
    timestamp: "2026-05-27T08:00:00+02:00"
  },
  {
    id: "fallback-recovery",
    caption: "Avsluta passet i bastun. Din stund, varje dag.",
    mediaType: "IMAGE",
    mediaUrl: "/images/sauna-shower.png",
    permalink: contact.instagram,
    timestamp: "2026-05-23T08:00:00+02:00"
  }
];

export const whyPremium = [
  "Nyrenoverade lokaler i Scaniarinken.",
  "Tak på antal medlemmar för en lugnare klubbkänsla.",
  "Craft-kläder, handduk och produkter finns redo när du tränar.",
  "Gratis parkering, dusch och bastu gör besöket smidigt.",
  "PT, analyser och personlig vägledning finns nära till hands."
];

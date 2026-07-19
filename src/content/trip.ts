export type TripScheduleItem = {
  time: string;
  title: string;
  description: string;
  duration?: string;
  price?: string;
  link?: string;
  linkLabel?: string;
};

export type TripDay = {
  id: string;
  date: string;
  weekday: string;
  title: string;
  summary: string;
  distance: string;
  driveTime: string;
  forecastDate: string;
  weatherCityId: string;
  mapUrl: string;
  schedule: TripScheduleItem[];
  food: string[];
  charging: string;
  weatherFallback: string;
};

export type TripBooking = {
  name: string;
  dates: string;
  description: string;
  price: string;
  status: "Bokad" | "Kontrollera och boka nu";
  checkedAt: string;
  href: string;
  hrefLabel: string;
  note: string;
};

export type FriendHotel = {
  name: string;
  proximity: string;
  recommendation: string;
  href: string;
};

export type TripWeatherStop = {
  id: string;
  city: string;
  latitude: number;
  longitude: number;
  dates: Array<{
    date: string;
    label: string;
    moment: string;
  }>;
};

export type TripBudgetItem = {
  label: string;
  amount: string;
  note: string;
};

export type TripRestaurant = {
  name: string;
  area: string;
  priceLevel: "Prisvärd" | "Mellan" | "Unna er";
  recommendation: string;
  href: string;
};

const directions = (
  origin: string,
  destination: string,
  waypoints: string[] = [],
  travelmode: "driving" | "walking" = "driving"
) => {
  const params = new URLSearchParams({ api: "1", origin, destination, travelmode });

  if (waypoints.length) {
    params.set("waypoints", waypoints.join("|"));
  }

  return `https://www.google.com/maps/dir/?${params.toString()}`;
};

export const tripSummary = {
  dates: "26–31 juli 2026",
  travelers: "2 vuxna · kompisar ansluter 28 eller 29 juli",
  route: "Södertälje → Ystad → Helsingborg → Södertälje",
  budget: "15 000 kr för er två",
  nextAction: "Kompisarna bokar eget rum nära Home Hotel Grand",
  checkedAt: "19 juli 2026"
};

export const tripWeatherStops: TripWeatherStop[] = [
  {
    id: "ystad",
    city: "Ystad",
    latitude: 55.4297,
    longitude: 13.8204,
    dates: [
      { date: "2026-07-26", label: "Sön 26 juli", moment: "Ankomst och middag" },
      { date: "2026-07-27", label: "Mån 27 juli", moment: "Kväll i Ystad" },
      { date: "2026-07-28", label: "Tis 28 juli", moment: "Förmiddag och avresa" }
    ]
  },
  {
    id: "simrishamn",
    city: "Simrishamn",
    latitude: 55.5565,
    longitude: 14.3504,
    dates: [
      { date: "2026-07-27", label: "Mån 27 juli", moment: "Utflykt 12.30–16.00" }
    ]
  },
  {
    id: "helsingborg",
    city: "Helsingborg",
    latitude: 56.0465,
    longitude: 12.6945,
    dates: [
      { date: "2026-07-28", label: "Tis 28 juli", moment: "Incheckning och kväll" },
      { date: "2026-07-29", label: "Ons 29 juli", moment: "Strand och första barrundan" },
      { date: "2026-07-30", label: "Tors 30 juli", moment: "Strand och huvudkvällen" },
      { date: "2026-07-31", label: "Fre 31 juli", moment: "Frukost och hemresa" }
    ]
  }
];

export const tripDays: TripDay[] = [
  {
    id: "sondag-26",
    date: "26 juli",
    weekday: "Söndag",
    title: "Södertälje → Ystad",
    summary: "En ren resdag med två riktiga pauser och en lugn första kväll på Fritiden.",
    distance: "cirka 650 km",
    driveTime: "7–8 timmars körning + pauser",
    forecastDate: "2026-07-26",
    weatherCityId: "ystad",
    mapUrl: directions("Södertälje", "Fritiden Hotell & Kongress, Ystad", ["Brahehus", "Värnamo"]),
    schedule: [
      {
        time: "07.00",
        title: "Avresa från Södertälje",
        description: "Starta fulladdat och håll första etappen enkel. Målet är att nå Ystad med ork kvar till middag."
      },
      {
        time: "09.30",
        title: "Bensträckare vid Brahehus",
        description: "Kort utsiktspaus över Vättern. Håll stoppet till ungefär en halvtimme.",
        duration: "25–35 min"
      },
      {
        time: "12.30",
        title: "Lunch och laddning i Värnamotrakten",
        description: "Välj en snabbladdare med mat och toalett inom gångavstånd.",
        duration: "50–70 min",
        price: "250–350 kr för två"
      },
      {
        time: "16.00–17.00",
        title: "Checka in på Fritiden",
        description: "Superior dubbelrum, frukost och wifi ingår. Parkera i garaget och anslut bilen via ChargeNode.",
        link: "https://hotellfritiden.se/",
        linkLabel: "Fritiden Hotell & Kongress"
      },
      {
        time: "19.00",
        title: "Lugn middag i Ystad",
        description: "Välj Trampolino på hotellet för minsta möjliga logistik eller Grändens Mat för en första promenad genom centrum.",
        price: "500–800 kr för två",
        link: "https://hotellfritiden.se/restaurang-trampolino/",
        linkLabel: "Trampolino"
      }
    ],
    food: ["Lunch under laddstoppet", "Trampolino på hotellet", "Grändens Mat om ni vill gå en sväng"],
    charging: "Samtliga garageplatser på Fritiden uppges ha ChargeNode-laddare. Kontrollera parkerings- och laddavgiften i receptionen.",
    weatherFallback: "Resdagen påverkas knappt av regn. Checka in, ät på hotellet och spara Ystadpromenaden till nästa kväll."
  },
  {
    id: "mandag-27",
    date: "27 juli",
    weekday: "Måndag",
    title: "Ales stenar, Simrishamn och Ystad",
    summary: "Resans stora utflyktsdag i en enkel slinga längs sydöstkusten.",
    distance: "cirka 105 km",
    driveTime: "2 timmar fördelat över dagen",
    forecastDate: "2026-07-27",
    weatherCityId: "simrishamn",
    mapUrl: directions("Fritiden Hotell & Kongress, Ystad", "Fritiden Hotell & Kongress, Ystad", [
      "Ales stenar",
      "Kåseberga Fisk",
      "Simrishamn hamn"
    ]),
    schedule: [
      {
        time: "08.30",
        title: "Avresa efter frukost",
        description: "Ta med vatten, vindjacka och skor som fungerar i gräsbacken upp från Kåseberga."
      },
      {
        time: "09.00",
        title: "Ales stenar före lunchrusningen",
        description: "Gå från stora parkeringen upp till skeppssättningen, stanna vid utsikten och gå tillbaka via hamnen.",
        duration: "75–90 min",
        link: "https://visitskane.com/sv/sevardheter/ales-stenar",
        linkLabel: "Visit Skåne"
      },
      {
        time: "10.45",
        title: "Tidig fisklunch i Kåseberga",
        description: "Ta lunch när ni ändå är i hamnen. Då kan eftermiddagen i Simrishamn hållas helt flexibel.",
        price: "350–550 kr för två",
        link: "https://www.kaseberga-fisk.se/",
        linkLabel: "Kåseberga Fisk"
      },
      {
        time: "12.30",
        title: "Simrishamn i egen takt",
        description: "Parkera nära hamnen och promenera genom de äldre kvarteren. Ta fika, glass eller en tidig bit mat utan att lägga till fler utflyktsmål.",
        duration: "3–3,5 tim",
        link: "https://www.simrishamn.se/kultur/uppleva-och-gora",
        linkLabel: "Upplev Simrishamn"
      },
      {
        time: "16.15",
        title: "Tillbaka mot Ystad",
        description: "Sikta på hotellet runt 17.00, lämna bilen och utforska centrum till fots under kvällen."
      },
      {
        time: "18.30",
        title: "Ystadskväll i gränderna",
        description: "Gå via Stortorget, Sankta Maria kyrka och korsvirkeskvarteren. Ät på Grändens Mat eller håll kvällen spontan.",
        link: "https://www.grandensmat.se/",
        linkLabel: "Grändens Mat"
      }
    ],
    food: ["Kåseberga Fisk – tidig lunch", "Fika eller glass i Simrishamn", "Grändens Mat eller Trampolino i Ystad"],
    charging: "Bilen bör klara dagsloopen på en laddning. Låt den annars ladda i Fritidens garage när ni är tillbaka i Ystad.",
    weatherFallback: "Vid hård vind kortas Ales stenar. Lägg mer tid på caféer, butiker och lunch i Simrishamn och behåll Ystadskvällen."
  },
  {
    id: "tisdag-28",
    date: "28 juli",
    weekday: "Tisdag",
    title: "Ystad, Greveholm och Helsingborg",
    summary: "En kontrollerad transferdag med Ystad på förmiddagen och Hjularöd som enda omväg.",
    distance: "cirka 160 km",
    driveTime: "2,5–3 timmars körning",
    forecastDate: "2026-07-28",
    weatherCityId: "helsingborg",
    mapUrl: directions("Fritiden Hotell & Kongress, Ystad", "Home Hotel Grand, Helsingborg", ["Hjularöds slott"]),
    schedule: [
      {
        time: "08.00",
        title: "Frukost, packning och utcheckning",
        description: "Packa bilen före promenaden och checka ut senast 10.00, även om hotellets ordinarie sluttid är 11.00."
      },
      {
        time: "10.00",
        title: "Ystad på riktigt",
        description: "Promenera via Klostret, Stortorget, Sankta Maria kyrka och de bäst bevarade korsvirkesgränderna.",
        duration: "2–2,25 tim",
        link: "https://www.visitystad.se/",
        linkLabel: "Visit Ystad"
      },
      {
        time: "12.15",
        title: "Lunch och avresa",
        description: "Ät i Ystad och lämna staden omkring 12.30 för att behålla marginal till incheckningen.",
        price: "300–500 kr för två"
      },
      {
        time: "13.45",
        title: "Hjularöd – verklighetens Greveholm",
        description: "Slottet är ett privat hem. Håll minst 100 meters avstånd från vallgraven, följ besöksreglerna och försök inte gå in i byggnaderna.",
        duration: "40–45 min",
        link: "https://hjularod.se/about/",
        linkLabel: "Hjularöd Gods"
      },
      {
        time: "15.30–16.00",
        title: "Checka in på Home Hotel Grand",
        description: "Ställ bilen för resten av dagen. Kompisarna kan ansluta redan ikväll eller när det passar under morgondagen.",
        link: "https://www.strawberryhotels.com/hotels/sweden/helsingborg/home-hotel-grand-helsingborg/",
        linkLabel: "Home Hotel Grand"
      },
      {
        time: "18.00",
        title: "Inkluderad middag och valfri välkomstdrink",
        description: "Ät hotellets inkluderade middag och prova ginbaren om energin finns. Håll första Helsingborgskvällen lätt."
      }
    ],
    food: ["Lunch i Ystad före avresa", "Inkluderad middag på Home Hotel Grand", "Ginbar på hotellet som frivillig start"],
    charging: "Kontrollera hotellgaragets laddare och avgifter i förväg. När alkoholen kommer fram står bilen parkerad resten av kvällen.",
    weatherFallback: "Ystadpromenaden kan kortas och Hjularöd göras till ett snabbt stopp från tillåtet avstånd. Helsingborgsdelen är vädersäker."
  },
  {
    id: "onsdag-29",
    date: "29 juli",
    weekday: "Onsdag",
    title: "Fria Bad, kompisar och första barrundan",
    summary: "En öppen anslutningsdag med strand om solen visar sig och inga fasta tider före kvällen.",
    distance: "4–6 km till fots",
    driveTime: "Ingen bil behövs",
    forecastDate: "2026-07-29",
    weatherCityId: "helsingborg",
    mapUrl: directions("Home Hotel Grand, Helsingborg", "Home Hotel Grand, Helsingborg", ["Fria Bad", "Gröningen Helsingborg"], "walking"),
    schedule: [
      {
        time: "09.30",
        title: "Lång frukost och noll stress",
        description: "Håll förmiddagen tom så planen fungerar oavsett om kompisarna kom igår kväll eller ansluter idag."
      },
      {
        time: "11.00",
        title: "Fria Bad och Gröningen",
        description: "Vid sol går ni till den centrala sandstranden. Ta bad, strandhäng och lunch utan någon sluttid som måste passas.",
        duration: "3–4 tim",
        link: "https://helsingborg.se/uppleva-och-gora/friluftsliv-och-motion/badplatser-och-strander/badplatser-i-helsingborg/fria-bad/",
        linkLabel: "Fria Bad"
      },
      {
        time: "15.00",
        title: "Kompisarna ansluter när det passar",
        description: "Möt dem vid hotellet, stranden eller på eftermiddagsfikan. Deras eget hotellrum behöver inte styra dagens schema."
      },
      {
        time: "18.00",
        title: "Fika och middag på hotellet",
        description: "Använd den inkluderade maten som en stabil grund före kvällens dryck och håll parets matbudget intakt."
      },
      {
        time: "20.30",
        title: "Mjuk barrunda till fots",
        description: "Börja i hotellets ginbar, fortsätt till Barski eller Telegrafen och avsluta på Utposten endast om gruppen vill ha en sen kväll.",
        price: "Sikta på högst 800–1 000 kr för paret",
        link: "https://www.utposten.com/",
        linkLabel: "Utposten"
      }
    ],
    food: ["Hotellfrukost och eftermiddagsfika ingår", "Enkel strandlunch", "Inkluderad hotellmiddag före barrundan"],
    charging: "Låt bilen stå vid hotellet hela dagen. Gå mellan stranden, hotellet och barerna; ingen kör efter första drinken.",
    weatherFallback: "Vid regn: Dunkers kulturhus, Kärnan, hotellfika och tidigare start på en lugn barrunda."
  },
  {
    id: "torsdag-30",
    date: "30 juli",
    weekday: "Torsdag",
    title: "Strandhäng och huvudkvällen",
    summary: "Sen start, ett enkelt väderval och resans tydligaste utekväll med bilen parkerad.",
    distance: "3–6 km till fots",
    driveTime: "Ingen bil behövs",
    forecastDate: "2026-07-30",
    weatherCityId: "helsingborg",
    mapUrl: directions("Home Hotel Grand, Helsingborg", "Home Hotel Grand, Helsingborg", [
      "Tropical Beach Helsingborg",
      "Norra hamnen Helsingborg",
      "Utposten Helsingborg"
    ], "walking"),
    schedule: [
      {
        time: "10.30",
        title: "Sen frukost och återhämtning",
        description: "Lägg inga måsten före lunch. Vatten, ordentlig frukost och en lugn förmiddag vinner över ännu ett sevärdhetsrace."
      },
      {
        time: "12.30",
        title: "Välj rätt strand för humöret",
        description: "Fria Bad är bäst för längre strandhäng. Tropical Beach är närmare centrum och passar bättre för ett kortare bad med servering.",
        duration: "2–4 tim",
        link: "https://helsingborg.se/uppleva-och-gora/friluftsliv-och-motion/badplatser-och-strander/badplatser-i-helsingborg/tropical-beach/",
        linkLabel: "Tropical Beach"
      },
      {
        time: "15.30",
        title: "Hotellfika, dusch och paus",
        description: "Gå tillbaka i god tid och använd den inkluderade fikan. Lägg minst två lugna timmar mellan stranden och kvällen."
      },
      {
        time: "18.00",
        title: "Inkluderad middag",
        description: "Ät ordentligt på hotellet innan ni går ut. Det sparar både budget och morgondagens energi."
      },
      {
        time: "20.30",
        title: "Norra Hamnen till Utposten",
        description: "Ta första glaset vid hamnen, fortsätt genom centrum/Södra Storgatan och använd Utposten som sent vardagsalternativ. Kontrollera kvällens öppettider samma dag.",
        price: "Sikta på högst 1 000–1 200 kr för paret",
        link: "https://www.utposten.com/",
        linkLabel: "Utposten"
      }
    ],
    food: ["Sen hotellfrukost", "Lätt lunch vid stranden", "Inkluderad fika och middag på hotellet"],
    charging: "Bilen står parkerad hela dygnet. All förflyttning under kvällen sker till fots eller med taxi.",
    weatherFallback: "Byt stranden mot Dunkers kulturhus, Kärnan, hotellsauna och fika. Behåll middag och barrunda men börja tidigare."
  },
  {
    id: "fredag-31",
    date: "31 juli",
    weekday: "Fredag",
    title: "Helsingborg → Södertälje",
    summary: "En rak hemresedag med hotellfrukost, två pauser och marginal efter utekvällen.",
    distance: "cirka 560 km",
    driveTime: "6,5–7 timmar + pauser",
    forecastDate: "2026-07-31",
    weatherCityId: "helsingborg",
    mapUrl: directions("Home Hotel Grand, Helsingborg", "Södertälje", ["Ljungby", "Gränna"]),
    schedule: [
      {
        time: "08.30",
        title: "Frukost, vatten och packning",
        description: "Ta en lugn morgon men lämna tillräcklig tid för en säker hemresa. Föraren ska vara helt återställd."
      },
      {
        time: "10.00",
        title: "Utcheckning och avresa",
        description: "Checka ut före 11.00 och undvik att lägga in fler sevärdheter."
      },
      {
        time: "12.00–12.30",
        title: "Lunch och laddning i Ljungbytrakten",
        description: "Gör dagens längsta stopp här och välj mat inom gångavstånd från laddaren.",
        duration: "50–70 min",
        price: "250–350 kr för två"
      },
      {
        time: "15.00",
        title: "Kaffe vid Gränna eller Brahehus",
        description: "Kort paus för kaffe, toalett och förarbyte före sista etappen.",
        duration: "25–35 min"
      },
      {
        time: "18.00–19.00",
        title: "Hemma i Södertälje",
        description: "Behåll minst en timmes marginal för trafik och laddning."
      }
    ],
    food: ["Inkluderad hotellfrukost", "Lunch under laddstoppet", "Kaffe i Grännatrakten"],
    charging: "Lämna Helsingborg med hög laddnivå och låt bilens ruttplanerare styra stoppen efter faktisk räckvidd och trafik.",
    weatherFallback: "Hemresan är vädersäker. Lägg till mer marginal vid kraftigt regn eller om föraren behöver extra återhämtning."
  }
];

export const tripBookings: TripBooking[] = [
  {
    name: "Fritiden Hotell & Kongress",
    dates: "26 juli kl. 16.00 – 28 juli kl. 11.00",
    description: "Superior dubbelrum i centrala Ystad med frukost och wifi. Hotellet har restaurang, wellness och garage med ChargeNode-laddning.",
    price: "4 600 kr · betalt/bokat",
    status: "Bokad",
    checkedAt: "19 juli 2026",
    href: "https://hotellfritiden.se/",
    hrefLabel: "Öppna hotellets webbplats",
    note: "Parkering, laddning och spa räknas inte som kostnadsfria om det inte uttryckligen står i bokningsbekräftelsen."
  },
  {
    name: "Home Hotel Grand, Helsingborg",
    dates: "28 juli kl. 15.00 – 31 juli kl. 11.00",
    description: "Standardrum med dubbelsäng. Frukost, eftermiddagsfika, middag och wifi ingår enligt hotellets information.",
    price: "6 400 kr · betalt/bokat",
    status: "Bokad",
    checkedAt: "19 juli 2026",
    href: "https://www.strawberryhotels.com/hotels/sweden/helsingborg/home-hotel-grand-helsingborg/",
    hrefLabel: "Öppna hotellets webbplats",
    note: "Kontrollera garage, laddpris och eventuell platsreservation direkt med hotellet innan avresa."
  }
];

export const friendHotels: FriendHotel[] = [
  {
    name: "Home Hotel Grand",
    proximity: "Samma hotell · förstahandsval",
    recommendation: "Minst logistik och enklast om kompisarna ansluter sent den 28:e eller under den 29:e.",
    href: "https://www.strawberryhotels.com/hotels/sweden/helsingborg/home-hotel-grand-helsingborg/"
  },
  {
    name: "Elite Hotel Mollberg",
    proximity: "Vid Stortorget · kort promenad",
    recommendation: "Närmaste tydliga reserv om Home Hotel Grand är fullt eller dyrt.",
    href: "https://www.elite.se/hotell/helsingborg/elite-hotel-mollberg-helsingborg/"
  },
  {
    name: "Radisson Blu Metropol",
    proximity: "Centralt · promenadavstånd",
    recommendation: "Bra andra reserv med enkel väg till centrum, stationen och kvällsstråken.",
    href: "https://www.radissonhotels.com/sv-se/hotell/radisson-blu-helsingborg-metropol"
  }
];

export const tripBudget: TripBudgetItem[] = [
  { label: "Fritiden Ystad · 2 nätter", amount: "4 600 kr", note: "Bokat superior dubbelrum" },
  { label: "Home Hotel Grand · 3 nätter", amount: "6 400 kr", note: "Bokat rum med frukost, fika och middag" },
  { label: "Mat utöver inkluderade mål", amount: "1 500 kr", note: "Kåseberga, Ystad, Simrishamn och vägmat" },
  { label: "Alkohol och uteliv", amount: "2 000 kr", note: "Gemensamt tak för parets två Helsingborgskvällar" },
  { label: "Reserv", amount: "500 kr", note: "Parkering, fika och mindre prisavvikelser" }
];

export const tripRestaurants: TripRestaurant[] = [
  {
    name: "Trampolino",
    area: "Fritiden · Ystad",
    priceLevel: "Mellan",
    recommendation: "Italienskt på hotellet – bäst när ni vill minimera logistiken första kvällen.",
    href: "https://hotellfritiden.se/restaurang-trampolino/"
  },
  {
    name: "Grändens Mat",
    area: "Ystad",
    priceLevel: "Mellan",
    recommendation: "Kvällsmeny i centrum och ett bra ankare för Ystadpromenaden.",
    href: "https://www.grandensmat.se/"
  },
  {
    name: "Kåseberga Fisk",
    area: "Kåseberga",
    priceLevel: "Prisvärd",
    recommendation: "Tidig fisklunch direkt efter Ales stenar.",
    href: "https://www.kaseberga-fisk.se/"
  },
  {
    name: "Gårdens Vedugn",
    area: "Simrishamn",
    priceLevel: "Mellan",
    recommendation: "Vedugnspizza om fikat utvecklas till en tidig middag.",
    href: "https://gardensvedugn.se/"
  },
  {
    name: "Home Hotel Grand",
    area: "Helsingborg",
    priceLevel: "Prisvärd",
    recommendation: "Frukost, fika och middag ingår – använd det innan båda utekvällarna.",
    href: "https://www.strawberryhotels.com/hotels/sweden/helsingborg/home-hotel-grand-helsingborg/"
  },
  {
    name: "Barski",
    area: "Helsingborg",
    priceLevel: "Mellan",
    recommendation: "Avslappnad ölstart innan gruppen bestämmer om kvällen ska fortsätta.",
    href: "https://barski.se/"
  },
  {
    name: "Utposten",
    area: "Helsingborg",
    priceLevel: "Mellan",
    recommendation: "Sent vardagsalternativ när ni vill ha mer puls än en vanlig pub.",
    href: "https://www.utposten.com/"
  }
];

export const tripFunFacts = [
  "Ales stenar består av 59 stenblock i en 67 meter lång skeppssättning, sannolikt rest för omkring 1 400 år sedan.",
  "Fritiden är byggt i Ystads tidigare badhus från 1961 – därför finns fortfarande badhusdetaljer kvar i hotellet.",
  "Hjularöd byggdes 1894–1897 efter franska slottsförebilder och spelade Greveholm både 1996 och 2012.",
  "Helsingborg och Helsingør ligger bara omkring fyra kilometer från varandra över Öresund.",
  "Tropical Beach anlades till bomässan H99 och får riktiga palmer varje sommar."
];

export const tripSources = [
  { label: "Väderprognos · Open-Meteo", href: "https://open-meteo.com/en/docs" },
  { label: "Ales stenar · Visit Skåne", href: "https://visitskane.com/sv/sevardheter/ales-stenar" },
  { label: "Ystad · officiell besöksguide", href: "https://www.visitystad.se/" },
  { label: "Simrishamn · uppleva och göra", href: "https://www.simrishamn.se/kultur/uppleva-och-gora" },
  { label: "Hjularöd Gods · besöksregler", href: "https://hjularod.se/about/" },
  { label: "Fritiden · faciliteter och laddning", href: "https://hotellfritiden.se/bekvamligheter/" },
  { label: "Home Hotel Grand · hotellinformation", href: "https://www.strawberryhotels.com/hotels/sweden/helsingborg/home-hotel-grand-helsingborg/" },
  { label: "Fria Bad · Helsingborgs stad", href: "https://helsingborg.se/uppleva-och-gora/friluftsliv-och-motion/badplatser-och-strander/badplatser-i-helsingborg/fria-bad/" },
  { label: "Tropical Beach · Helsingborgs stad", href: "https://helsingborg.se/uppleva-och-gora/friluftsliv-och-motion/badplatser-och-strander/badplatser-i-helsingborg/tropical-beach/" },
  { label: "Utposten · öppettider", href: "https://www.utposten.com/öppettider-bra-att-veta-33901494" }
];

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
  status: "Kontrollera och boka nu";
  checkedAt: string;
  href: string;
  hrefLabel: string;
  note: string;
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

const directions = (origin: string, destination: string, waypoints: string[] = []) => {
  const params = new URLSearchParams({
    api: "1",
    origin,
    destination,
    travelmode: "driving"
  });

  if (waypoints.length) {
    params.set("waypoints", waypoints.join("|"));
  }

  return `https://www.google.com/maps/dir/?${params.toString()}`;
};

export const tripSummary = {
  dates: "26–31 juli 2026",
  travelers: "2 vuxna · 4 vuxna från 29 juli",
  route: "Södertälje → Österlen → Ystad → västra Skåne",
  budget: "Cirka 15 000 kr för er två",
  nextAction: "Boka Simrishamn och laddstuga först",
  checkedAt: "19 juli 2026"
};

export const tripDays: TripDay[] = [
  {
    id: "sondag-26",
    date: "26 juli",
    weekday: "Söndag",
    title: "Södertälje → Simrishamn",
    summary: "En ren resdag med två riktiga pauser och en mjuk landning vid havet.",
    distance: "cirka 660 km",
    driveTime: "7–8 timmars körning + pauser",
    mapUrl: directions("Södertälje", "Hotel Svea, Simrishamn", ["Brahehus", "Värnamo"]),
    schedule: [
      {
        time: "07.00",
        title: "Avresa från Södertälje",
        description: "Starta med fulladdad bil och sikta på en lugn morgon längs E4."
      },
      {
        time: "09.30",
        title: "Bensträckare vid Brahehus",
        description: "Kort utsiktspaus över Vättern. Håll stoppet till 25–35 minuter så dagen inte drar iväg.",
        duration: "30 min"
      },
      {
        time: "12.30",
        title: "Lunch och laddning i Värnamotrakten",
        description: "Välj ett laddläge nära mat och toalett. Ät ordentligt men snabbt nog för att undvika sen ankomst.",
        duration: "60 min",
        price: "250–350 kr för två"
      },
      {
        time: "16.30–17.30",
        title: "Checka in i Simrishamn",
        description: "Parkera, lämna väskorna och ta en kort promenad genom de gamla kvarteren ner till hamnen.",
        link: "https://hotellsvea.se/",
        linkLabel: "Hotel Svea"
      },
      {
        time: "19.00",
        title: "Vedugnsmiddag",
        description: "Boka bord på Gårdens Vedugn och dela gärna pizza eller mindre rätter efter kördagen.",
        price: "450–700 kr för två",
        link: "https://gardensvedugn.se/",
        linkLabel: "Gårdens Vedugn"
      }
    ],
    food: ["Lunch under laddstoppet", "Gårdens Vedugn i Simrishamn", "Kvällspromenad och glass i hamnen om energin finns"],
    charging: "Starta fulladdat. Lägg huvudladdningen till lunchstoppet; kontrollera operatör och effekt i bilens laddapp samma morgon.",
    weatherFallback: "Regn påverkar bara kvällspromenaden. Checka in tidigare och ta en lång middag om vädret är dåligt."
  },
  {
    id: "mandag-27",
    date: "27 juli",
    weekday: "Måndag",
    title: "Brösarps backar, Stenshuvud och Kivik",
    summary: "Resans stora naturdag: böljande kullar på förmiddagen och kustutsikt på eftermiddagen.",
    distance: "cirka 90 km",
    driveTime: "2 timmar fördelat över dagen",
    mapUrl: directions("Hotel Svea, Simrishamn", "Hotel Svea, Simrishamn", [
      "Brösarps norra backar",
      "Brösarps Gästgifveri",
      "Stenshuvuds nationalpark",
      "Buhres på Kivik"
    ]),
    schedule: [
      {
        time: "08.00",
        title: "Frukost och vattenflaskor",
        description: "Ät på hotellet och ta med vatten, solskydd och skor med grepp."
      },
      {
        time: "09.15",
        title: "Norra Brösarps backar",
        description: "Gå den cirka 6 km långa rundan via Backaleden. Den är måttlig men innehåller några branta sandiga stigningar.",
        duration: "2–2,5 tim",
        link: "https://www.skaneleden.se/en/item/rundvandring-langs-brosarps-backar/9x0kv3zfvytwsxrepaesxb5ulkiy5eum",
        linkLabel: "Officiell vandringsbeskrivning"
      },
      {
        time: "12.15",
        title: "Skånsk lunch på Gästis",
        description: "Boka bord och välj sommarens lunch eller klassisk äggakaga om ni vill gå fullt Skåne.",
        duration: "75 min",
        price: "cirka 450–650 kr för två",
        link: "https://www.gastis.se/restaurang",
        linkLabel: "Brösarps Gästgifveri"
      },
      {
        time: "14.15",
        title: "Stenshuvuds utsikt",
        description: "Ta den röda leden från huvudentrén. Turen till utsikterna och tillbaka är cirka 2 km; lägg till stranden om vädret är bra.",
        duration: "1,5–2 tim",
        link: "https://www.sverigesnationalparker.se/sv/upptack-nationalparkerna/stenshuvuds-nationalpark/att-gora-i-parken/sevardheter/utsikten-fran-stenshuvud",
        linkLabel: "Stenshuvuds nationalpark"
      },
      {
        time: "16.30",
        title: "Kivik och hamnen",
        description: "Strosa i hamnen och ta fika eller tidig fiskmiddag på Buhres. Håll stoppet kort om vandringarna tagit längre tid.",
        duration: "60–90 min",
        link: "https://www.buhres.se/verandan",
        linkLabel: "Buhres på Kivik"
      }
    ],
    food: ["Brösarps Gästgifveri – boka lunch", "Buhres på Kivik – fisk, fika eller tidig middag", "En enkel kväll hemma i Simrishamn om lunchen blev stor"],
    charging: "Ladda vid Simrishamns station under kvällen eller välj laddning i samband med ett Kivikstopp. Kontrollera livebeläggning innan ni lämnar Stenshuvud.",
    weatherFallback: "Vid ihållande regn: kort stopp vid södra backarnas rastplats, lång lunch på Gästis och mer tid i Kivik/Simrishamn."
  },
  {
    id: "tisdag-28",
    date: "28 juli",
    weekday: "Tisdag",
    title: "Ales stenar, Ystad och Greveholm",
    summary: "Tre tydliga stopp på vägen från Österlen till västra Skåne – utan onödig tillbakakörning.",
    distance: "cirka 185 km",
    driveTime: "3,5 timmar fördelat över dagen",
    mapUrl: directions("Hotel Svea, Simrishamn", "First Camp Sibbarp, Malmö", [
      "Ales stenar",
      "Ystad centrum",
      "Hjularöds slott"
    ]),
    schedule: [
      {
        time: "07.30",
        title: "Frukost och utcheckning",
        description: "Packa bilen direkt så ni kan vara i Kåseberga innan den värsta sommartrafiken."
      },
      {
        time: "09.00",
        title: "Ales stenar",
        description: "Gå från stora parkeringen upp till skeppssättningen, njut av utsikten och gå tillbaka via hamnen.",
        duration: "75–90 min",
        link: "https://visitskane.com/sv/sevardheter/ales-stenar",
        linkLabel: "Visit Skåne"
      },
      {
        time: "11.00",
        title: "Tidig fisklunch i Kåseberga",
        description: "Välj Kåseberga Fisk för en enkel lunch från havet innan ni fortsätter mot Ystad.",
        price: "350–500 kr för två",
        link: "https://www.kaseberga-fisk.se/",
        linkLabel: "Kåseberga Fisk"
      },
      {
        time: "12.30",
        title: "Ystads gamla kvarter",
        description: "Promenera runt Stortorget, klostret och korsvirkeskvarteren. Ta kaffe eller glass, men spara marginal till Hjularöd.",
        duration: "1,5 tim"
      },
      {
        time: "15.00",
        title: "Hjularöd – verklighetens Greveholm",
        description: "Vandra i slottsparken men respektera att slottet är ett privat hem: gå inte närmare än 100 meter från vallgraven och försök inte komma in i byggnaderna.",
        duration: "40–50 min",
        link: "https://hjularod.se/about/",
        linkLabel: "Hjularöd Gods"
      },
      {
        time: "17.00–18.00",
        title: "Checka in i Bunkeflostugan",
        description: "Handla frukost och snacks på vägen. Ni har stugan själva första kvällen och kompisarna ansluter dagen efter.",
        link: "https://firstcamp.se/destinationer/sibbarp-malmo/stugor/bunkeflostuga-8734",
        linkLabel: "First Camp Sibbarp"
      }
    ],
    food: ["Kåseberga Fisk – dagens viktigaste måltid", "Kaffe eller glass i Ystad", "Enkel stugmiddag eller bistron på First Camp"],
    charging: "Boka uttryckligen Bunkeflostuga 61, 62 eller 63 för egen laddstolpe. Om de är upptagna: planera publik laddning i Hyllie eller Limhamn.",
    weatherFallback: "Ales stenar flyttas till ett kortare stopp om vinden är hård. Lägg mer tid i Ystad och gör Hjularöd som ett kort fotostopp från tillåtet avstånd."
  },
  {
    id: "onsdag-29",
    date: "29 juli",
    weekday: "Onsdag",
    title: "Skanör och Falsterbo med vännerna",
    summary: "En social och flexibel kustdag där kompisarna kan ansluta utan att ett tajt schema spricker.",
    distance: "cirka 65 km",
    driveTime: "1,5 timmar fördelat över dagen",
    mapUrl: directions("First Camp Sibbarp, Malmö", "First Camp Sibbarp, Malmö", ["Skanörs hamn", "Falsterbo strandbad"]),
    schedule: [
      {
        time: "09.00",
        title: "Långsam morgon vid Sibbarp",
        description: "Frukost i stugan, promenad vid Öresund och tid att stämma av kompisarnas ankomst."
      },
      {
        time: "11.30",
        title: "Kompisarna ansluter",
        description: "Möt dem vid stugan eller direkt i Skanör beroende på deras körtid. Ingen förbokad aktivitet före lunch."
      },
      {
        time: "13.00",
        title: "Skanörs hamn och badhytter",
        description: "Lunch nära hamnen följt av strandpromenad, bad och de klassiska färgglada badhytterna.",
        duration: "2–3 tim"
      },
      {
        time: "16.30",
        title: "Falsterbo i egen takt",
        description: "Fortsätt till Falsterbo strandbad eller hyr cyklar om vädret och energin är rätt. Måkläppens skyddade delar lämnas ifred under sommarens tillträdesförbud."
      },
      {
        time: "19.00",
        title: "Gemensam middag",
        description: "Välj Gässlingen för skånsk hotellkrog eller Alm’s för vedugnspizza och en mer avslappnad kväll.",
        price: "cirka 1 000–1 800 kr för fyra",
        link: "https://gasslingen.com/restaurang/",
        linkLabel: "Gässlingen"
      }
    ],
    food: ["Lunch vid Skanörs hamn", "Gässlingen – boka för en finare kväll", "Alm’s – prisvärd pizza och burgare"],
    charging: "Låt bilen ladda vid stugan under natten. Om två elbilar kommer behöva laddning, turas om och bestäm ordningen redan vid ankomst.",
    weatherFallback: "Vid regn: sen lunch på Gässlingen, fika i Skanör och gemensam stugkväll med spel."
  },
  {
    id: "torsdag-30",
    date: "30 juli",
    weekday: "Torsdag",
    title: "Malmö, privat spa och middag",
    summary: "Stad, mat och resans gemensamma lyxpunkt – med bilen parkerad större delen av dagen.",
    distance: "cirka 35 km",
    driveTime: "50 minuter fördelat över dagen",
    mapUrl: directions("First Camp Sibbarp, Malmö", "First Camp Sibbarp, Malmö", [
      "Malmö Saluhall",
      "Västra Hamnen Malmö",
      "AromaSpa Malmö",
      "Ruths Malmö"
    ]),
    schedule: [
      {
        time: "10.30",
        title: "Malmö Saluhall och centrum",
        description: "Börja med kaffe eller tidig lunch i Saluhallen och gå vidare genom Slottsparken mot centrum.",
        duration: "2 tim"
      },
      {
        time: "13.00",
        title: "Västra hamnen och havet",
        description: "Promenera runt Bo01 och Scaniabadet. Välj bad, kaffe eller bara utsikten beroende på vädret."
      },
      {
        time: "16.00",
        title: "Privat bubbelpool för fyra",
        description: "Boka en timmes egen spa-avdelning på AromaSpa. Ta med badkläder; kontrollera avbokningsvillkoren vid bokning.",
        duration: "1 tim",
        price: "1 750 kr totalt",
        link: "https://aromaspamalmo.se/behandlingar/egen-spa-avdelning/",
        linkLabel: "AromaSpa"
      },
      {
        time: "19.00",
        title: "Middag på Ruths",
        description: "Boka bord för fyra. Dela flera mellanrätter och håll dryckesbudgeten tydlig om totalen ska stanna nära 15 000 kr.",
        price: "cirka 1 400–2 200 kr för fyra",
        link: "https://ruthsmalmo.se/en/",
        linkLabel: "Ruths"
      }
    ],
    food: ["Malmö Saluhall – flexibel lunch", "Ruths – resans bokade middagsupplevelse", "Reserv: falafel eller take-away till stugan"],
    charging: "Låt bilen stå vid stugan om någon annan kör. Annars: välj parkeringsgarage med laddning och undvik att flytta bilen mellan varje Malmöstopp.",
    weatherFallback: "Planen fungerar även vid regn: förläng Saluhallen, lägg till Malmöhus och behåll spa samt middag."
  },
  {
    id: "fredag-31",
    date: "31 juli",
    weekday: "Fredag",
    title: "Västkusten → Södertälje",
    summary: "En lugn hemresedag med marginal för semestertrafik och två väl valda stopp.",
    distance: "cirka 620 km",
    driveTime: "7 timmar + pauser",
    mapUrl: directions("First Camp Sibbarp, Malmö", "Södertälje", ["Ljungby", "Gränna"]),
    schedule: [
      {
        time: "08.00",
        title: "Frukost och städning",
        description: "Fördela städningen mellan fyra personer, packa bilen och kontrollera laddnivån före utcheckning."
      },
      {
        time: "10.00",
        title: "Avresa",
        description: "Lämna Malmöområdet innan lunchtrafiken och undvik att lägga in fler sevärdheter."
      },
      {
        time: "12.00",
        title: "Lunch och laddning i Ljungbytrakten",
        description: "Gör dagens längsta stopp här och välj mat inom gångavstånd från laddaren.",
        duration: "50–70 min",
        price: "250–350 kr för två"
      },
      {
        time: "15.00",
        title: "Kaffe vid Gränna eller Brahehus",
        description: "Kort paus för kaffe, toalett och förarbyte innan sista etappen.",
        duration: "25–35 min"
      },
      {
        time: "18.30–19.30",
        title: "Hemma i Södertälje",
        description: "Ankomsttiden beror på trafik och laddning. Behåll minst en timmes marginal."
      }
    ],
    food: ["Frukost i stugan", "Lunch under laddstoppet", "Kaffe i Grännatrakten"],
    charging: "Lämna Sibbarp med hög laddnivå och välj nästa stopp efter bilens aktuella räckvidd, temperatur och trafik – inte efter en låst procentsiffra.",
    weatherFallback: "Hemresan är redan vädersäker. Lägg till extra tidsmarginal vid kraftigt regn."
  }
];

export const tripBookings: TripBooking[] = [
  {
    name: "Hotel Svea, BW Signature Collection",
    dates: "26–28 juli · 2 vuxna",
    description: "Havsnära läge mitt i Simrishamn, frukost, bastu och kostnadsfri parkering enligt hotellets aktuella information.",
    price: "Dynamiskt pris – jämför två nätter direkt hos hotellet",
    status: "Kontrollera och boka nu",
    checkedAt: "19 juli 2026",
    href: "https://hotellsvea.se/",
    hrefLabel: "Kontrollera pris och boka",
    note: "Måltak: 4 500 kr för två nätter. Laddstation uppges finnas på plats, men be hotellet bekräfta pris, effekt och möjlighet att reservera."
  },
  {
    name: "Bunkeflostuga · First Camp Sibbarp",
    dates: "28–31 juli · 2 vuxna, sedan 4",
    description: "40 m², två sovrum, kök, badrum och 4+2 bäddar. Kompisarna delar kostnaden från den 29:e.",
    price: "Dynamiskt pris – kontrollera totalen innan betalning",
    status: "Kontrollera och boka nu",
    checkedAt: "19 juli 2026",
    href: "https://firstcamp.se/destinationer/sibbarp-malmo/stugor/bunkeflostuga-8734",
    hrefLabel: "Kontrollera stuga 61–63",
    note: "Be uttryckligen om stuga 61, 62 eller 63 för egen laddare. Er budgeterade andel är högst 3 500 kr."
  }
];

export const tripBudget: TripBudgetItem[] = [
  { label: "Hotel Svea · 2 nätter", amount: "4 500 kr", note: "Måltak inklusive frukost; dynamiskt pris" },
  { label: "Sibbarp · er andel", amount: "3 500 kr", note: "Hela första natten, halva de två sista" },
  { label: "Mat för er två", amount: "5 000 kr", note: "Blandning av restaurang, lunch och stugfrukost" },
  { label: "Privat spa · er andel", amount: "875 kr", note: "Hälften av 1 750 kr för fyra" },
  { label: "Reserv", amount: "1 125 kr", note: "Prisändringar, fika och oförutsett" }
];

export const tripRestaurants: TripRestaurant[] = [
  {
    name: "Gårdens Vedugn",
    area: "Simrishamn",
    priceLevel: "Mellan",
    recommendation: "Vedugnspizza och avslappnad första kväll.",
    href: "https://gardensvedugn.se/"
  },
  {
    name: "Brösarps Gästgifveri",
    area: "Brösarp",
    priceLevel: "Mellan",
    recommendation: "Sommarens lunch eller skånsk äggakaga efter vandringen.",
    href: "https://www.gastis.se/restaurang"
  },
  {
    name: "Buhres på Kivik",
    area: "Kivik",
    priceLevel: "Mellan",
    recommendation: "Fisk, fika eller tidig middag med hamnläge.",
    href: "https://www.buhres.se/verandan"
  },
  {
    name: "Kåseberga Fisk",
    area: "Kåseberga",
    priceLevel: "Prisvärd",
    recommendation: "Tidig fisklunch direkt efter Ales stenar.",
    href: "https://www.kaseberga-fisk.se/"
  },
  {
    name: "Gässlingen",
    area: "Skanör",
    priceLevel: "Unna er",
    recommendation: "Skånska smaker för gruppens finare kustmiddag.",
    href: "https://gasslingen.com/restaurang/"
  },
  {
    name: "Alm’s",
    area: "Falsterbo",
    priceLevel: "Prisvärd",
    recommendation: "Vedugnspizza eller smashburgare när ni vill hålla kvällen enkel.",
    href: "https://www.almsifalsterbo.com/"
  },
  {
    name: "Ruths",
    area: "Malmö",
    priceLevel: "Unna er",
    recommendation: "Dela mellanrätter efter spa; boka bord för fyra.",
    href: "https://ruthsmalmo.se/en/"
  }
];

export const tripFunFacts = [
  "Ales stenar består av 59 stenblock i en 67 meter lång skeppssättning, sannolikt rest för omkring 1 400 år sedan.",
  "Brösarps backar formades när inlandsisen smälte för cirka 13 000 år sedan och spelade Nangijala i Bröderna Lejonhjärta.",
  "Stenshuvuds högsta punkt ligger 97 meter över havet; vid klart väder kan Bornholm synas som en blå skugga.",
  "Hjularöd byggdes 1894–1897 efter franska slottsförebilder och användes som Greveholms exteriör både 1996 och 2012.",
  "En flygel vid Hjularöd uppfördes inför ett planerat besök av den ryske tsaren – ett besök som aldrig blev av."
];

export const tripSources = [
  { label: "Ales stenar · Visit Skåne", href: "https://visitskane.com/sv/sevardheter/ales-stenar" },
  { label: "Brösarps backar · Skåneleden", href: "https://www.skaneleden.se/en/item/rundvandring-langs-brosarps-backar/9x0kv3zfvytwsxrepaesxb5ulkiy5eum" },
  { label: "Stenshuvud · Sveriges nationalparker", href: "https://www.sverigesnationalparker.se/sv/upptack-nationalparkerna/stenshuvuds-nationalpark/att-gora-i-parken/sevardheter/utsikten-fran-stenshuvud" },
  { label: "Hjularöd Gods · besöksregler", href: "https://hjularod.se/about/" },
  { label: "Hotel Svea · officiell webbplats", href: "https://hotellsvea.se/" },
  { label: "Hotel Svea · Best Western", href: "https://www.bestwestern.com/en_US/book/hotel-details.56009.html" },
  { label: "Bunkeflostuga · First Camp", href: "https://firstcamp.se/destinationer/sibbarp-malmo/stugor/bunkeflostuga-8734" },
  { label: "AromaSpa · privat spabad", href: "https://aromaspamalmo.se/behandlingar/egen-spa-avdelning/" }
];

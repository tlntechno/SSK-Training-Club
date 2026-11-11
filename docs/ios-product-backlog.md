# iOS-appen: epics, user stories och acceptanskriterier

Datum: 2026-11-11. Mottagare: Jarvis och ansvarig iOS-projektsamordnare.
Status: planeringsunderlag, inte implementerad eller verifierad iOS-funktionalitet.
Arbetsnamn: Training Coach. Spark är namnförslag, inte juridiskt klarerat produktnamn.

## Produktmål och omfattning

En personlig, AI-first digital PT som hjälper användaren att börja, genomföra och
anpassa träningen med så lite administration som möjligt. Huvudloopen är:

**Today → Start workout → check-in → AI-plan → explicit val → uppvärmning →
träna/logga → anpassa → efterkontroll → tydligt avslutskvitto.**

Utgå från användarens styrke-, hälso- och kontinuitetsmål, inte bodybuilding eller
generisk SaaS-onboarding. Stöd styrka, två löppass i veckan som preferens,
kompletterande kondition, återhämtning och ibland två pass samma dag. Mål och
preferenser är kontext, inte kvoter som överordnas dagsform eller säkerhet.

VALT: kravbaserad backlog med stabila ID:n, källspårning, gränsfall och stegvis
leverans. SKIPPAT: implementation, nya arkitekturval, nya träningsregler,
browser-/provideranrop och bred säkerhetsaudit. Underlaget ändrar ingen appdata.

### Kravstatus och prioritet

- **K**: uttryckligt användarkrav eller godkänd produktregel från samtalet/AGENTS.
- **P**: PWA-beteende/tekniskt kontrakt att bevara; inte en ny affärsregel.
- **F**: föreslaget iOS-acceptanskrav. Jarvis bekräftar före implementation.
- **B**: öppet beslut. Berörda delar får inte byggas på ett dolt antagande.
- **P0**: säker och användbar kärnloop samt datakontinuitet; första interna vertikalen.
- **P1**: återstående beställd PWA-paritet; ingår i full första release om inte användaren uttryckligen skjuter upp den.
- **P2**: framtida tillval; ingår inte automatiskt i första release.

Varje numrerad punkt under en story är ett separat testbart acceptanskriterium.
Föreslagen teknik och publiceringsform är beslut B01–B09, inte godkända krav.

### Epicöversikt

| Epic | Stories | Resultat |
| --- | --- | --- |
| E01 Design och navigation | IOS-01–03 | Luftig mörk premiumapp, tydlig Start/Continue och åtkomlig loggning. |
| E02 Check-in | IOS-04–06 | Aktuell dagsform, direkt muskelval, sjukdom och samma-dag-kontext. |
| E03 AI-first | IOS-07–11 | Personlig generering, explicit passval, rätt avslag, adaptation och kostnad. |
| E04 Passgenomförande | IOS-12–16 | Aktivt set i fokus, feedback efter Save, warmup/byten och kvitto. |
| E05 Belastning och timing | IOS-17–20 | Kontextmatchad historik, dosanpassning, gemensamma gränser och ärlig tid. |
| E06 Cardio och recovery | IOS-21–23 | Samma enheter/logg överallt, AI-cardiomål och kompakt återhämtning. |
| E07 Bibliotek | IOS-24–27 | Specifik teknik, preferenser/variation och synkade personliga definitioner. |
| E08 Momentum | IOS-28–30 | XP/poäng, vanor/quests, verkliga belöningar och tillgängliga firanden. |
| E09 Progress och Settings | IOS-31–32 | Synliga markörer/cykler och enkla primärformulär. |
| E10 Data och synk | IOS-33–36 | Durable lokal logg, kompatibel backup, konflikt och säker reset. |
| E11 iOS-systembeteende | IOS-37–38 | Beständig vilotimer och valbara ljud/röst med verifierat musikbeteende. |
| E12 Release och paritet | IOS-39–40 | Gemensamma kontrakt, fysisk acceptans och kontrollerad distribution. |

## Källor och hur paritet ska användas

| Källa | Äger följande |
| --- | --- |
| Användarens planer och korrigeringar i denna tråd | AI-first, kontextvikter, sjukdom, kondition, bibliotek, Momentum, design, iOS-mål och ljudpreferenser. |
| `AGENTS.md` | Kärnloop, personliga mål, flerpassdagar och AI:s säkerhets-/acceptansgräns. |
| `src/features/training/types.ts` | Datakontrakt, faktiska set, prescription snapshot, feedback, cardio och backup. |
| `readinessFreshness.ts`, `loadPrescription.ts`, `planner.ts`, `adaptiveCoach.ts`, `workoutIntegrity.ts` under `src/features/training/` | Aktualitet, belastning, planering, timing och integritet. |
| `src/features/training/aiCoach.ts` och API-routes under `src/app/api/training/` | Strukturerade AI-svar, validering och requestgränser. |
| `cardio.ts`, `exercisePreferences.ts`, `exerciseOverrides.ts`, `personalExerciseSync.ts`, `gamification.ts`, `restAlertCues.ts` under `src/features/training/` | Respektive domänkontrakt. |
| `src/components/training/` | Faktiska PWA-vyer och interaktioner, inte automatiskt oracle för en businessregel. |
| `docs/training-ux-20261109/REPORT.md` och `INDEPENDENT-REREVIEW-FINAL.md` | Senaste feedbackpanel, personliga definitioner och revisionsskyddad synk/reset. |
| `docs/training-resume-handover.md`, `docs/training-ux-review.md`, `docs/training-ux-rereview.md` | Tidigare UI-beslut och observerade regressionsfall, exempelvis kvitto före reload. |
| `scripts/*tests.mjs` och `e2e/` | Återanvändbara fixtures och regressioner; gröna tester i sig godkänner inte en regel. |

Versionsgräns: nuvarande backup är V1–V3, PWA-lagring DB5 med personliga
övningsdefinitioner. Det äldre önskemålet att undvika IndexedDB-uppgradering är
överspelat av senare implementerad DB4→DB5-utökning. iOS behöver inte använda
IndexedDB men måste bevara innehållets betydelse och kompatibilitet.

Den senaste PWA-rapporten anger att slutlig synk/reset granskats via kod/Node,
men inte browsertestats efter en paus. Detta är en kvarstående paritetskontroll,
inte bevisad end-to-end-acceptans. Ingen ny PWA-testkörning gjordes för denna backlog.

Vid motsägelse mellan ett godkänt krav och implementationen: registrera avvikelsen,
bevara historiska data och be Jarvis avgöra regeln. Kopiera inte en känd bugg till iOS.

## Epic E01: Premiumdesign och lågfriktionsnavigation

Mål: en luftig, tydlig och engagerande mobilupplevelse som fungerar på gymmet.

### IOS-01 — Today med en tydlig huvudhandling
**P0 · K/P · Beroenden: IOS-04, IOS-10, IOS-16**
Som användare vill jag direkt se vad jag ska göra nu, så att jag kommer igång utan administration.
1. Utan aktivt pass är Start workout den visuellt primära handlingen och öppnar check-in; ingen stor generisk onboarding ligger i vägen.
2. Med startad uppvärmning eller pågående pass visas Continue workout och samma pass återupptas, även efter omstart före första sparade setet.
3. Efter avslutat pass syns passpecifikt kvitto först och Plan another session går via aktuell check-in/samma-dag-kontext.
4. Tom Today so far visas inte; styrka, cardio eller återhämtning ger exakt en sammanhållen dagsöversikt före stödpaneler.
5. Workout-navigation öppnar aktivt/valt pass; utan sådant leder den till startflödet, inte tyst till ett fallbackpass. Detta är föreslagen lösning på en tidigare navigationslucka, status F.

### IOS-02 — Sammanhållen visuell identitet
**P0 · K · Beroenden: B02, B03**
Som användare vill jag ha en ren premiumapp som känns inspirerande utan informationsöverlast.
1. Alla skärmar, inklusive AI-placeholder, generering, resultat, avslag och disabled-lägen, använder sammanhållen mörk charcoal-design med läsbar ljus text, blå AI-accenter och gröna huvudhandlingar.
2. Ingen dubblerad global Adaptive Coach/cardio-header, statisk 1 Check-in/2 Plan/3 Log-remsa eller framgångsrik syncstatus konkurrerar med huvudhandlingen.
3. Menyn har modern, konsekvent navigation; Today, Workout, Library och Progress är huvudmål, Profile och Heatmap nås som sekundära mål utan att förlora passdata.
4. Undvik dekorativa borders, paneler i paneler och duplicerade stora hero-bilder. Använd referensbildernas luft och hierarki, inte en pixelkopia eller nya marknadsföringssidor.
5. Rationale, coach note och sekundär hjälp finns under More/Options. Direkt relevant säkerhetsvarning och smärtmarkering får inte döljas där.

### IOS-03 — Tillgängliga handlingar i gymmiljö
**P0 · K/F · Beroenden: B02, B03**
Som användare vill jag kunna logga med en hand, stor text och tangentbord öppet.
1. Föreslaget mätbart minimum: primära touchmål är minst 44×44 pt; alla ikonknappar har tillgängligt namn och rätt VoiceOver-tillstånd.
2. Fält har synliga etiketter och enheter; tangentbord, safe areas, navigering och timer täcker inte fokuserat fält, smärtval eller Save.
3. På minsta stödda telefon och en större iPhone kan text växa utan klippning eller oavsiktlig horisontell scroll. Endast avsedda carousels/tidslinjer scrollar horisontellt.
4. Fokus flyttas avsiktligt vid modalöppning, avslut och övningsbyte och återgår begripligt vid avbryt; vanliga bakgrundsuppdateringar flyttar inte fokus/scroll.
5. Reduced Motion tar bort icke-nödvändiga rörelser. VoiceOver kan slutföra hela kärnloopen utan att tolka färg som enda informationsbärare.

## Epic E02: Check-in och aktuell dagsform

### IOS-04 — Snabb check-in som går att avbryta
**P0 · K/P · Beroenden: IOS-33**
Som användare vill jag beskriva kroppen och min tillgängliga tid innan passet skapas.
1. Tre begripliga steg samlar kroppssignaler, passupplägg och ömma områden: sömn, energi, motivation/fokus, stress, generell ömhet, tid, tid på dagen, smärta och valfri not.
2. Sickness/recovery har fem befintliga värden: frisk, börjar bli sjuk, sjuk, mycket sjuk/febrig, återhämtar sig. Svåra symtom kan markeras separat.
3. Muskelval visar Fresh/Mild/Sore/Very sore/Pain uttryckligen och tillåter direkt val/reset; ingen cykel av upprepade tryck krävs.
4. Tillbaka fungerar även med ogiltig tid. Spara med ogiltig tid visar och fokuserar rätt fält; inget ogiltigt eller dolt fält sparas.
5. Avbryt lämnar sparad check-in oförändrad. Spara ger en redigerbar kompakt summering; Generate my workout sparar först och startar sedan explicit AI-generering.

### IOS-05 — Samma regler för aktualitet som PWA
**P0 · K/P · Beroenden: IOS-04, IOS-16**
Som användare vill jag slippa upprepa giltig check-in men få en ny bedömning när den blivit inaktuell.
1. Check-in är aktuell bara på samma lokala datum; ingen check-in eller gårdagens check-in betonar Start check-in och ger ingen planstart/AI-generering före insamlingen.
2. Efter avslutat workout med post-session check är en äldre check-in aktuell vid +59 minuter men inaktuell vid exakt +60 minuter.
3. En ny check-in sparad efter avslutet är aktuell till nästa kvalificerande avslut eller byte av lokalt datum.
4. Snabbloggad cardio/återhämtning startar inte 60-minutersfönstret. Avslut utan den kvalificerande efterkontrollen får inte tyst behandlas som ett sådant avslut.
5. Appen omprövar aktualitet när den blir aktiv och vid datumskifte, utan krav på omstart. Resa/tidszonsbyte testas mot samma lokaldatumsregel; inga dolda 24-timmarsantaganden.

### IOS-06 — Smärta, sjukdom och flera pass samma dag
**P0 · K/P · Beroenden: IOS-19, IOS-20**
Som användare vill jag att dagens begränsningar påverkar både AI och fallback.
1. Strukturerad lokal ömhet och painAreas skickas till planering och nästa-set-kontext. Fritext visas men används inte som deterministiskt parsad säkerhetsflagga.
2. Börjar bli sjuk/återhämtar sig ger befintlig lugn policy utan cardio; sjuk, mycket sjuk eller svåra symtom ger rest-only enligt befintlig policy. Ingen ny medicinsk rådgivningsregel införs.
3. Smärta i relevant primär/sekundär muskel och global pain-flagga respekteras av exkludering/ingen arbetsbelastningsrekommendation enligt befintliga gränser.
4. Ett eftermiddagspass tar hänsyn till morgonens set, cardio, återhämtning och fatigue; ett extra pass ger inte automatiskt lika aggressiv progression.
5. Ändrad sjukdom/smärta/dagsform gör ett äldre AI-utkast inaktuellt för acceptans tills det omprövats mot aktuell kontext. Gamla nätverkssvar får inte återaktivera det.

## Epic E03: AI först, begriplig planreview och kostnad

### IOS-07 — Personlig AI-generering som huvudupplevelse
**P0 · K · Beroenden: IOS-04, IOS-09, IOS-34**
Som användare vill jag känna att coachen skapar ett pass för mig, inte väljer en generisk mall.
1. Ett tydligt AI-kort finns i svepbara passval även innan generering; AI-handlingen är mer framträdande än prebuilt/fallback.
2. Generering visar begriplig status för kontext, passbygge och kontroll samt möjlighet att avbryta. Visa inte påhittad procent eller avslutad generering innan svar finns.
3. AI får mål, readiness, sjukdom, ömhet, painAreas, veckogap, cykel, utrustning, preferenser, relevant historik och dagens tidigare aktivitet samt exakt samma explicita begränsningar som lokal validering.
4. Nätfel, timeout, avbryt eller requestgräns ger begriplig status och ett uttryckligt fallbackval; de sparar/startar inte ett pass och raderar inte föregående utkast.
5. Ingen faktisk modellträning på användaren utlovas. Anpassningen visas genom sparad kontext/historik och motiverade rekommendationer, inte påståenden om ett eget självlärande neuralt nät.

### IOS-08 — Välja mellan AI-pass och alternativ
**P0 · K/P · Beroenden: IOS-07, IOS-09**
Som användare vill jag granska och välja ett pass innan det ersätter min plan.
1. Titel, typ, kort varför, ärlig uppskattad tid och Choose workout syns tillsammans vid ankomst på normal telefon; regenerera och dekorativ media kommer inte före valet.
2. Före val kan jag granska övningar, set, reps/tids-/distansmål, RIR eller RPE och effektiva vilomål. RIR förklaras som reps kvar i reserv.
3. AI, prebuilt och relevanta alternativ kan svepas och väljas med VoiceOver utan att svep eller preview startar träning.
4. Ett accepterat AI-utkast blir atomärt källa för titel, sammanfattning, sessionstyp, badges, dosering och notices i Today och Workout; fallback/rejected får inte låna godkänd AI-identitet.
5. More samlar alternativ, preview, rationale, warnings, återhämtning, nästa pass och coach note utan separat duplicerad Coach details-panel. Omedelbar säkerhetsvarning förblir synlig.

### IOS-09 — Strukturerad AI med rätt slags avslag
**P0 · K/P · Beroenden: IOS-19, IOS-20, IOS-22**
Som användare vill jag se AI:s idé även när den behöver revideras, utan osäkra genvägar.
1. Alla AI-svar valideras strukturellt och domänmässigt; titel och typ krävs, titel saneras och valfria/null-fält normaliseras utan att kasta bort ett användbart utkast.
2. Tids-/volymkompromiss visar förslag, konkret avvikelse och ett explicit manuellt acceptansval; det går inte att acceptera genom bara swipe eller stängning.
3. Smärta, sjukdom, återhämtningsgräns eller osäker belastning ger synlig review-only med förklaring/regenerera; Use AI anyway är inte en genväg runt dessa spärrar.
4. Okänd övning eller obrukbar struktur ger läsbar preview där möjligt, men ingen körbar plan med påhittat ID. Ett avslag ändrar inte sparade set eller aktivt pass.
5. Validering, promptbegränsningar och fallback använder samma versionsbestämda domänpolicy. AI får avvika från prebuilt inom gränserna, inte avvisas bara för att den är annorlunda.

### IOS-10 — AI-coach under pågående träning
**P0 · K/P · Beroenden: IOS-14, IOS-19**
Som användare vill jag få nästa set eller resten av passet anpassat till nya uppgifter.
1. Nästa-set-request innehåller bara faktiskt sparade set, aktuell prescription, strukturerad feedback, aktuell ömhet/smärta och kompakt kontextuell historik.
2. Förslag visar last/assistans, reps, reserv och kort motivering; Apply krävs innan det blir ett nytt redigerbart setutkast. Genomförda set skapas aldrig av AI.
3. AI kan föreslå övningsbyte eller anpassning av kvarvarande arbete med begriplig preview och explicit acceptans; utfört arbete bevaras.
4. Ny feedback, borttaget/redigerat set, övningsbyte eller ny kontext ogiltigförklarar tidigare förslag och sena svar för fel set/entry.
5. Slutligt planerat set ger inte ett automatiskt onödigt nästa-set-anrop. Offline/fel visar befintligt deterministiskt förslag inom samma gränser; duplicerad statisk progressionstext visas inte separat.

### IOS-11 — Modellval och ärlig kostnadsbild
**P1 · K/F · Beroenden: B04, B05**
Som användare vill jag välja stödd AI och förstå ungefärlig förbrukning.
1. Inställningar visar verifierat tillgängliga modeller, inklusive efterfrågat GPT 6.1 Sol endast om provider faktiskt stöder det; gamla/fiktiva modell-ID:n presenteras inte som fungerande.
2. Pass, nästa set, chat och övningsutkast har kostnadsintervall baserat på vald modells input-/outputpris och dokumenterade tokenantaganden, med valuta och prisernas kontrolldatum.
3. En uppskattad sessionskostnad uppdateras när antalet förväntade anrop ändras; okänt pris visas som okänt, aldrig som noll.
4. Retry, återstående kvot och rate-limit-fel hanteras utan dold obegränsad förbrukning. Ett avbrutet klientanrop lovas inte vara gratis om providern redan behandlar det.
5. Modellbyte får inte ändra valideringsgränser; serverhemligheter följer inte med i appbundle, loggar eller exporter. Ny pris-/modellverifiering görs vid implementation, inte utifrån denna backlog.

## Epic E04: Genomföra och återuppta ett pass

### IOS-12 — Kompakt passhuvud och aktiv övning
**P0 · K/P · Beroenden: IOS-08**
Som användare vill jag se rätt övning och kunna börja logga direkt.
1. Workout visar liten Today's workout-etikett, stor faktisk passtittel, övningsantal och uppskattad tid; ingen preferred time eller duplicerad session-/övningsrubrik.
2. Fullbredd Tools följs av tydlig övningstidslinje; aktiv övning, sparad progress och parade supersetben är begripliga utan att rubriker upptar hela skärmen.
3. Efter warmup, Continue och övningsbyte fokuseras aktiv övning/loggyta; på normal telefon syns last/reps/RIR och Save utan sökande efter formuläret.
4. Options ligger direkt under hela övningshuvudet inklusive badges, med begriplig expanderingsindikator. Teknik, preview, byte, preferens och personlig redigering ligger där.
5. Smärtval för setet är direkt åtkomligt. Nederpanel och tidslinje täcker inte inmatning eller Save på liten telefon med tangentbord.

### IOS-13 — Sparade set är verkligt utförd träning
**P0 · K/P · Beroenden: IOS-19, IOS-33**
Som användare vill jag snabbt logga, rätta och ta bort set utan tvetydiga vikter.
1. Första setet öppnas som redigerbart utkast med dagens rekommendation. Det räknas inte som utfört förrän användaren sparar giltig prestation.
2. Vikt/assistans/per hand, reps eller rätt dosenhet, RIR/RPE, settyp, smärta och note kan loggas; inga numeriska fält saknar enhet/etikett.
3. Save ger kompakt kvittens och stabilt set-ID; dubbeltryck, omstart eller retry ger inte dubbla utförda set.
4. Edit uppdaterar samma set; Delete tar bort just valt set och dess beroende suggestion/feedbackmål utan att flytta feedback till ett annat set.
5. Nytt set får faktisk prescription snapshot. Redigering av ett sparat set skriver inte om dess ursprungliga ordination till den nya dagens plan.

### IOS-14 — Valfri feedback först efter Save
**P0 · K/P · Beroenden: IOS-13, IOS-10**
Som användare vill jag enkelt tala om hur setet kändes för att förbättra nästa råd.
1. Ingen difficulty-rating visas före första sparandet av det aktuella setet. Efter Save finns valfri skala 1–5 från lätt till extremt svårt.
2. Senaste PWA-paritet: i den sparade setlistan ligger hela editorn bakom normalt stängd More feedback, även när en rating redan finns; kompakt rating syns i setsummary.
3. Nederpanelen erbjuder feedback för det nyss sparade setets exakta entry-ID/set-ID, även om användaren byter aktiv övning. Ingen öppen full editor dubbleras samtidigt i lista och panel.
4. Mer feedback rymmer repskvalitet, mer/samma/mindre kapacitet och önskat fokus. Värden kan rensas; tom feedback är inte automatiskt medelsvår prestation.
5. Målset och feedback överlever reload, navigation, minimering, vila skip/expiry; borttaget set får ingen ersättare. Uppdatering når nästa-set-kontext och ogiltigförklarar gammalt råd.

### IOS-15 — Uppvärmning, superset och övningsbyten
**P0 · K/P · Beroenden: IOS-12, IOS-25**
Som användare vill jag kunna följa passet eller anpassa det när utrustning är upptagen.
1. Warmup har konkret rörelse/dos och klart/skip; det egna uppvärmningsflödet bevaras vid återupptagning.
2. Superset visar båda övningarna och separat loggning/progress; turordning, vila och möjlighet att dela paret bevaras utan dubblerade set.
3. Change exercise erbjuder kompatibla alternativ och en skrollbar All-lista med sök-, kategori- och utrustningsfilter; hela biblioteket går att nå utan godtycklig 80-träffsgräns.
4. Sökning utan träff ger tomläge. Avbryt ändrar inget; explicit byte bevarar genomförda set och gör ändringen av återstående arbete begriplig.
5. Tillagt manuellt/Ai-föreslaget byte omprövas mot aktuell utrustning och begränsningar; historiska övnings-ID:n skrivs inte om.

### IOS-16 — Efterkontroll och omedelbart avslutskvitto
**P0 · K/P · Beroenden: IOS-13, IOS-33**
Som användare vill jag veta att rätt pass verkligen sparats och vad jag kan göra sedan.
1. Post-session samlar befintlig session-RPE, energi efteråt, smärta och eventuell bastu/kallplanering; Finish utan någon sparad aktivitet nekas begripligt.
2. Finish bevarar faktisk aktivitet och skiljer faktisk mätt duration från uppskattad duration; appen hittar inte på slutförda set för att fylla planen.
3. Från en nedscrollad efterkontroll landar Today direkt på fokuserat kvitto med passnamn och sparbekräftelse, utan reload. Kvitto ligger före Momentum och chat.
4. Kvittot består efter omstart; vanlig Today-interaktion eller bakgrundssynk återspelar inte avslutets scroll/fokus.
5. Dagens passdetaljer och andra-session-val är tillgängliga från kompakt summering. Ett nytt pass följer samma-dag-/readinessregler, inte samma gamla rekommendation okritiskt.

## Epic E05: Belastning, dosering och timing

### IOS-17 — Kontextmatchad prestationshistorik
**P0 · K/P · Beroenden: IOS-13, IOS-35**
Som användare vill jag få råd som matchar dagens sorts arbete, inte bara senaste vikten.
1. Varje nytt sparat set lagrar träningsfokus, intensitetszon, målrepsintervall, mål-RIR/RPE, load mode, sessionstyp och passtittel i snapshot.
2. Referensval prioriterar senaste användbara smärtfria set för exakt övning med matchande settyp/fokus/intensitet/load mode, sedan närmast kompatibelt repsintervall och sist annan användbar historik för övningen.
3. Legacy-set härleder sammanhang från parent exercise/workout utan destruktiv migration eller påhittad faktisk prestation.
4. Kontextprov innehåller både gammal tung styrka och nyare lätt prehab; valet och dess skäl kan granskas. Ett tungt max/bästa-set vinner inte bara för att vikten är störst.
5. AI får kompakta samples med faktiskt set, snapshot, session identity och completion time; inga vanor, rewards eller Momentum följer med.

### IOS-18 — Reps och intensitet påverkar vikten
**P0 · K/P · Beroenden: IOS-17**
Som användare vill jag att högre reps och lugnare arbete får rimligt annorlunda belastning.
1. Historik översätts med befintlig kalibrerad e1RM-/reps+RIR-logik till dagens dos; loggen omtolkas inte som ett faktiskt maxlyft.
2. Godkända intensitetstak är heavy 92%, moderate 82%, easy 72%, recovery 60% av tillämplig uppskattad maxförmåga, innan tillämplig lokal ömhetsjustering.
3. 120 kg deadlift för sex styrkereps får inte återkomma oförändrat som high-rep recovery bara för att det var senaste setet. Omvänt räknas prehabhistorik om till styrkedos men ger inte godtycklig aggressiv progression.
4. Progression får ske bara från exakt/nära kompatibel prestation som nått mål med tillräcklig reserv. Låg readiness, return-ramp, smärta och falling performance behåller sina begränsningar.
5. Utan pålitlig historik visas Choose by target RIR/feel utan uppfunnen siffra. Golden cases fastställs oberoende; ett Swift-portat test får inte använda sin egen produktionsfunktion som facit.

### IOS-19 — Lokal ömhet, assistance och AI-tak
**P0 · K/P · Beroenden: IOS-17, IOS-18**
Som användare vill jag ha samma säkra belastningsgräns för AI, fallback och nästa set.
1. Primärmuskler har mild/sore/very sore-cap 95/90/75%; sekundärmuskler 100/95/90%. Orelaterad ömhet sänker inte automatiskt den övningens vikt.
2. Mild ömhet hindrar progression; sore använder lägre repmål och mer reserv. Very sore primärmuskel substitueras normalt; tillåten recovery/prehab/manuell fortsättning kräver minst 4 RIR och befintliga övriga gränser.
3. Reps hålls inom dagens föreskrivna intervall. Flera begränsningar ger den mest konservativa tillämpliga rekommendationen, inte staplad progression från fel referens.
4. Per-hand bevarar normaliserad total. Assistance går åt rätt håll: lättare arbete/högre reserv kan kräva mer hjälp, aldrig felaktigt större extern last. Ingen ny unilateral regel införs från personlig not.
5. Samma ceiling-/RIR-policy används i plan, next-set och AI-validering. Över tak eller för låg reserv avvisas; ett konservativare giltigt alternativ accepteras.
6. Avvikelse att lösa före portning: ursprungligt krav säger minst en extra RIR vid mild/sore; nuvarande helper använder RIR-golv 3. Utfall för befintligt mål 4 RIR är därför öppet, se B08. Bevara inte en eventuell kodavvikelse som nytt godkänt krav.

### IOS-20 — Ärlig passduration och mindre onödig väntan
**P0 · K/P · Beroenden: IOS-12, IOS-22**
Som användare vill jag kunna lita på tidsuppskattningen och vila där det behövs.
1. Uppskattningen räknar uppvärmning, faktiskt planerat setantal, arbetstid, vila, övnings-/utrustningsbyten och cardio; inte en fast tid per passnamn.
2. Ändrat setantal, vilomål, exercise selection eller cardiomål uppdaterar samma estimat i review och workout; preferred tid redovisas inte som faktisk duration.
3. Nästa övnings övergångsvila kan kortas om befintlig interferenslogik bedömer dem icke-konkurrerande. Konkurrerande lyft behåller nödvändig återhämtning.
4. Superset, sista setet och avslut räknas enligt befintlig timingpolicy så att sista setet inte automatiskt får full oanvänd vila tillagd till schemat.
5. Distansbaserad cardio utan planerad tidsuppskattning får konservativ mode-specifik approximation, tydligt markerad ungefärlig; den blir aldrig registrerade träningsminuter.

## Epic E06: Kondition och återhämtning överallt

### IOS-21 — Samma cardiologg i Quick Log och Workout
**P0 · K/P · Beroenden: IOS-13, IOS-33**
Som användare vill jag kunna logga min cardiotyp utan att lämna passet.
1. Running, walking, cycling, crosstrainer, rowing, stairClimber och skiErg stöds av samma validerade inmatningsmodell; Workout Tools har Log cardio även under styrkepass.
2. Rodd och SkiErg framhäver meter med valfri duration och medelwatt. Löpning/gång/cykling stödjer distans och duration; övriga maskiner framhäver tid med valfria watt.
3. Intensitet, effort/RPE, intervaller, note och valfria kalorier kan anges utan att belamra primärfälten. En giltig distanslogg kräver inte påhittad tid.
4. Sparade meter/watt/duration och humaniserad typ överlever historik, backup, synk och omstart; distans renderas aldrig som styrkereps.
5. En workout-bout ger ingen extra duplicate Quick Log-post. Gemensam rapportering summerar bara registrerad duration till faktiska veckominuter och rätt intensitetstotaler.

### IOS-22 — AI kan föreskriva verklig cardio
**P0 · K/P · Beroenden: IOS-09, IOS-21**
Som användare vill jag att AI använder samma cardioformat som jag kan logga.
1. Övningen har explicit cardiomode och planen kan behålla duration, meter, medelwatt och intensitet genom schema → validering → preview → edit → accept → logg.
2. Ett distansmål har en schemaläggningsduration eller tydligt ungefärlig fallback; föreskrivet mål fyller inte automatiskt faktisk logg.
3. Sjukdom, fatigue, pain och intensitetsbegränsningar gäller samtliga sju modes, inte bara running/crosstrainer.
4. Rodd/stair climber/SkiErg bidrar till duration och intensitet normalt utan att felaktigt öka run-/crosstrainer-specifika räknare.

### IOS-23 — Snabb återhämtning och kroppsmått
**P1 · K/P · Beroenden: IOS-33**
Som användare vill jag snabbt logga bastu/kallt och mått utan stora rådpaneler.
1. Quick Log stödjer befintliga recoveryfält och kroppsvikt/midjemått; korrekt datum/enhet bevaras i historik, synk och backup.
2. Bastu/kallt visas kompakt med små begripliga ikoner där relevant. Generell Hydrate-panel och återkommande bastuvarningsparagraf tas inte tillbaka till Quick Log.
3. Dedikerad medicinsk försiktighetsinformation finns kvar i Settings; omedelbar relevant säkerhetsvarning får inte försvinna genom layoutförenkling.
4. Återhämtning räknas inte som genomförda styrkeset i heatmap och gör inte check-in inaktuell.

## Epic E07: Övningsbibliotek och personlig variation

### IOS-24 — Rätt övning med konkreta instruktioner
**P0 · K/P · Beroenden: IOS-03**
Som användare vill jag hitta rätt rörelse och förstå hur jag utför den.
1. Biblioteket täcker cirka 120–160 distinkta rörelser över styrka, maskin, kabel, hantlar, kroppsvikt, cardio, mobility, prehab, carries och atletiskt arbete; antalet är täckningsmål, inte skäl att duplicera rörelser.
2. Varje valbar övning har rörelsespecifik setup, execution, andning, vanliga misstag, praktiska tips och cautions. Ny vägledning källkontrolleras mot auktoritativa övningsreferenser.
3. Sökning kan filtreras på kategori, muskel, utrustning och preferens; noll träffar ger ett klart tomläge utan gammal detalj.
4. Vald detalj är alltid ett uttryckligt valt matchande resultat; ny sökning kan inte visa Leg press-instruktion när resultatet är Lat pulldown.
5. Mobility är kategori med namngivna rörelser, exempelvis ankle rocks, hip switches och thoracic rotations. Legacy generic Mobility bevaras som ospecificerad och föreslås inte i nya planer.

### IOS-25 — Favoriter och lagom utforskning
**P1 · K/P · Beroenden: IOS-24, IOS-07**
Som användare vill jag träna sådant jag gillar men också få passande variation.
1. Avoid/Neutral/Like/Love finns i övningsdetalj och via kompakt workout-alternativ och är separat från setets upplevda svårighet.
2. Profile har Favorites–Explore 0–40% i tioprocentsteg, default 20%; saknad legacyinställning normaliseras till Neutral/20%.
3. Liked/loved prioriteras inom kompatibel muskel-/rörelsegrupp; variation sker främst bland tillbehör och mindre använda lämpliga övningar, medan huvudlyft hålls relativt stabila.
4. Avoid exkluderas från nya automatiska och AI-planer men kan väljas manuellt. Befintliga pass/historik ändras inte retroaktivt.
5. Preferenser och variety går till AI men överordnas inte pain/utrustning/illness. Små pass lovas inte exakt utforskningskvot.

### IOS-26 — Personliga namn och teknikdefinitioner
**P1 · K/P · Beroenden: IOS-24, IOS-34**
Som användare vill jag kunna anpassa instruktioner och benämningar till hur jag tränar.
1. Från övningens Options kan namn, technique cues, setup, execution, andning, misstag, tips och loggningsanteckningar redigeras med Save/Cancel/Reset to standard.
2. Edit behåller bas-ID, klassificering, muskler, utrustning, varningar, programlogik, preferenser och genomförda set; seedobjekt muteras inte.
3. Anteckningar kan förtydliga per arm/per hand/total och reps per sida, men namnbyte/anteckning ändrar inte kg, normalisering eller stöd för assistance.
4. Definitioner följer befintlig single-user-synk och JSON-backup, inte bara en telefon. Ny app ska hantera serverrevision, explicit reset till tom lista och konflikt enligt IOS-34.
5. En framtida strukturerad unilateral logg/progression är separat scope B09; textanteckningen är ingen ersättning för godkänd domänregel.

### IOS-27 — AI-utkast till biblioteksövning
**P1 · K/P · Beroenden: IOS-09, IOS-24**
Som användare vill jag kunna beskriva en saknad rörelse och själv välja om den ska sparas.
1. AI builder är tillgänglig i Library men ligger inte före den primära sökningen; den tar prompt om rörelse/utrustning/användning.
2. Utkast visar namn, kategori, relevanta doser, specifik teknik, rationale och cautions före Add to library; generering sparar inget automatiskt.
3. Ogiltig struktur, okända/otillåtna värden eller nätfel ger begriplig återkoppling utan korrupt bibliotek eller dubbla ID:n.
4. Accepterad custom exercise följer backup/synk och blir tillgänglig för ny planering; äldre pass ändras inte. Idempotent save skapar inte dubbla övningar.

## Epic E08: Momentum, vanor och verkliga belöningar

### IOS-28 — Poäng för att dyka upp, inte för att överträna
**P1 · K/P · Beroenden: IOS-16, IOS-21, IOS-23, IOS-34**
Som användare vill jag bli belönad för kontinuitet och hälsosamma handlingar.
1. Dagliga systemawards är check-in 5, första avslutade workout 40, komplett setlogg + post-session 10, cardio/kvalificerande morning walk 15, recovery/mobility 10.
2. Samma aktivitet kan inte ge poäng två gånger vid retry, omstart eller synk; stabil activity-ID/quest+lokaldatum används och träningsawards är dagscappade.
3. Tyngre vikter, mer volym eller flera extrapass höjer inte award; genomförda aktiviteter före Momentum-aktivering ger inga retroaktiva poäng.
4. Livstids-XP och spenderbara poäng härleds från completion-/redemptionposter. En reward minskar bara spenderbara poäng, aldrig livstidsnivå.
5. Nivågränser är Spark 0, Drive 250, Momentum 600, Peak 1200, Mastery 2000 XP; namn på nivån Spark är inte ett beslut om appens produktnamn.

### IOS-29 — Hälsovanor och egna uppdrag
**P1 · K/P · Beroenden: IOS-28**
Som användare vill jag även få stöd för de små vardagssakerna som är svåra att starta.
1. Low mobile use 15, No candy 10 och No porn 15 kan bekräftas manuellt per lokalt datum; mobilvanans redigerbara default är två timmar.
2. Ingen automatisk Screen Time-läsning utlovas eller krävs. Sensitiva vanor följer normal backup/synk men aldrig AI-payloads eller notisinnehåll utan separat godkännande.
3. Egna one-off/återkommande quests stödjer exempelvis disk, tvätt, städning, promenad och uppskjutet ärende med Tiny 5, Standard 10, Big 20, Challenge 30.
4. En Momentum-dag kräver workout/cardio/walk eller två health/home quests; en automatisk grace day tillåts per sjudagarsstreak och comeback +5 högst en gång per sju dagar.
5. Missad dag tar inte bort intjänade poäng. Kvalifikationer för morning walk, gracegräns och korrigering/ångra måste låsas enligt B07 innan gränstester godkänns.

### IOS-30 — Belöningar och firanden utan informationsbrus
**P1 · K/P · Beroenden: IOS-28, IOS-29, IOS-03**
Som användare vill jag se vad jag närmar mig och känna att framstegen är värda något.
1. Today visar kompakt Momentum med nästa quest, de tre vanorna, spenderbara poäng och nästa reward; det får inte tränga undan Start/Continue eller avslutskvitto.
2. Progress har Rewards-vy för quests, nivåer, streakhistorik, completions och redemptions, inte en statisk placeholder-Wins.
3. Editable defaults är Gaming night, guilt-free 150, Luxury meal 300, Buy something I've wanted 600; belöningar kan vara one-time eller repeatable och kräver bekräftelse och tillräcklig balans.
4. Dubbeltryck eller retry på inlösen drar inte dubbla poäng. Appen köper, bokar eller verkställer ingen verklig belöning.
5. Små uppgifter ger kort blå/grön point burst och räknarrespons; nivå/reward ger större blå/guld-firande. Allt går att avvisa, respekterar Reduced Motion och har valfritt ljud/haptik.

## Epic E09: Progress, Heatmap och enkla inställningar

### IOS-31 — Träningsutveckling utan yttre accordions
**P1 · K/P · Beroenden: IOS-16, IOS-21**
Som användare vill jag se progression utan att först öppna flera informationslager.
1. Progress Overview börjar med cykelprogress och projicerade faser, följt av direkt synliga markörer för styrka, volym, vikt och midja samt Weekly Insights.
2. Stöd cyklerna Strength Cut/Recomp, Strength Intensification, Hypertrophy Support, Explosive/Athletic, Endurance/Work Capacity och Deload/Recovery utan att andra kvaliteter överges godtyckligt.
3. Cardio/Muscles/Wins finns inom Weekly Insights; Wins visar riktig Momentum-summering. Coverage gaps/protected areas ligger under Muscles, inte som dashboardpaneler.
4. Heatmap visar kropp och hard-set-progress direkt under visualiseringen; muscle selector är initialt kollapsad. Befintliga scoringregler, inte färgdesignen, avgör belastningen.
5. Historik skiljer check-ins, genomförda pass, cardio och recovery; redigerade personliga namn förvanskar inte historisk prestation eller måttenheter.

### IOS-32 — Settings med enkla primärformulär
**P1 · K/P · Beroenden: IOS-11, IOS-25, IOS-34**
Som användare vill jag ändra vardagsinställningar utan att möta alla avancerade verktyg.
1. Profile/Training/Tools saknar numeriska prefix. Profile essentials, Training setup och Access/sync visas direkt i respektive vy.
2. Mål, kroppsmått, tillgänglig utrustning och variety är redigerbara och ger kommande planering uppdaterad kontext, utan retroaktiv ändring av sparade set.
3. Providerconfig, backup/reset, medicinsk försiktighet och andra avancerade verktyg finns bakom tydliga disclosures.
4. Framgångsrik sync visas inte som ständigt huvudbudskap; actionable fel, konflikt och osparade ändringar kommuniceras tydligt och konsekvent.

## Epic E10: Lokal persistens, PWA-migrering och synk

### IOS-33 — Lokal först och återställbart pågående pass
**P0 · K/P/F · Beroenden: B01, B02, B04**
Som användare vill jag att verkliga loggar och mitt pågående pass finns kvar utan nät.
1. Save bekräftas först när motsvarande lokala skrivning är durable; appkill, bakgrund och tillfälligt nätfel förlorar inte redan kvitterade set.
2. Aktivt pass, warmup/övning/expanderat utkast, lastläge, feedbackmål och timerdeadline kan återställas utan nya genomförda set.
3. Lokal träningsloop och fallback fungerar offline. AI som behöver nät visas som otillgänglig eller väntande, aldrig som ett falskt nytt AI-resultat.
4. Alla ID:n, tidsstämplar, prescription och faktisk kontra uppskattad duration bevaras genom serialisering. Appkod får inte omtolka tomt/okänt till nollprestation.
5. Föreslaget F: tydligt lokalt fel med retry vid misslyckad skrivning; UI får inte påstå saved om data bara finns i minnet.

### IOS-34 — Säker single-user-synk och explicit konflikt
**P0 · P/F · Beroenden: B04, IOS-33**
Som användare vill jag fortsätta mellan PWA och iPhone utan att äldre kopior skriver över nyare arbete.
1. Första privata iOS-klienten kan följa befintligt single-user-scope först efter explicit B04-beslut; delad primary-user är inte fleranvändarisolering och får inte lanseras som sådan.
2. Historik behåller nuvarande whole-backup/copy-choice-beteende tills separat mergebeslut finns; appen utlovar inte automatisk konfliktfri sammanslagning av två offlinepass.
3. Personliga definitioner har serverutfärdad opak revision. Missing field från äldre klient bevarar lista/revision; explicit tom lista är clear med bestående ny revision.
4. Stale ändrad definitionslista nekas före mutation, exempelvis med befintlig HTTP 409. Användaren jämför/väljer explicit kopia; gamla auto-retries återupplivar inte raderade definitioner.
5. Samtidiga skrivningar använder serverns befintliga villkorade uppdateringskontrakt. Retry, avbruten synk och sena callbacks får inte ge gammalt innehåll en nyare revisionsmarkör.
6. Momentum och de tre vanorna ingår i sync/backup men AI-requestbuilders använder en explicit separat kontext utan hela gamification-state.

### IOS-35 — Import och export med bibehållen betydelse
**P0 · K/P · Beroenden: IOS-33, IOS-34**
Som användare vill jag ta med min PWA-historik utan förlust eller tysta omräkningar.
1. V1/V2/V3 JSON läses och valideras före mutation. V3 roundtrip bevarar workouts, cardio, recovery, metrics, readiness, coach notes, providerconfig, custom exercises, Momentum och valfria personliga definitioner/revision.
2. Legacy utan Momentum normaliseras med ny aktivering utan retroaktiva awards; äldre payload utan personliga definitioner kan importeras enligt befintlig dokumenterad importpolicy.
3. Felaktig struktur, okända otillåtna fält, extrema värden, dubblett-ID eller reserverat metadata-ID avvisas före skrivning; import är atomär och nuvarande data består vid fel.
4. Personlig definition och seed-ID bevaras; per-hand totals och assistance återimporteras utan dubblering/halvering. Metadata-raden exponeras inte som övning.
5. Export/import i båda riktningar PWA↔iOS verifieras med golden backuper. En nödvändig framtida versionsändring kräver explicit kompatibilitetsplan, inte tyst bortfall av okända data.

### IOS-36 — Reset utan återupplivad gammal data
**P0 · P/F · Beroenden: IOS-34, IOS-35**
Som användare vill jag kunna återställa med tydliga konsekvenser och utan race conditions.
1. Destruktiv handling kräver explicit bekräftelse och skiljer lokal rensning från synkad reset. Avbryt ändrar inget.
2. Inloggad full reset kvitterar serverns clear innan lokal rensning; nekad serverreset bevarar lokala data och den rätta revisionsrelationen.
3. Pending autosync, import och definition-save får inte publicera gammal data efter clear. Reset spärrar gamla callbacks och väntar på pågående skrivningar enligt befintligt kontrakt.
4. Om en lokal save/import redan committat och reset sedan nekas, återläses den committade kopian före normal synk/export; en äldre minneskopia får inte ersätta den.
5. Om återläsning/rensning inte kan garanteras hålls berörd synk/export/edit spärrad med begriplig recovery, inte falsk framgång. Demo får inte ersätta riktiga användardata utan uttryckligt val.

## Epic E11: iOS-vila, musik och systemlivscykel

### IOS-37 — Pålitlig vilotimer över appens livscykel
**P0 · K/P/F · Beroenden: IOS-33, B02, B06**
Som användare vill jag veta när nästa set börjar även efter låst skärm eller appbyte.
1. Timer beräknas från beständig deadline/status, inte antal UI-ticks; pause, resume, +30 sek och skip ger korrekt återstående tid efter bakgrund/omstart.
2. Rest är knuten till rätt set/övning. Nästa icke-interfererande övergång använder befintlig kortningsregel, inte ett nytt generellt kortare viloläge.
3. Native lokal alert när behörighet finns är föreslagen F; vid nekad behörighet fungerar timern och appen visar begränsningen utan att blockera träning.
4. Inga dubbla completion-alerts från foreground + background. Försenat återinträde spelar inte upp alla missade nedräkningsmeddelanden i följd.
5. Föreslaget F: godkänd fysisk iPhone-matris för foreground, skärmlås, bakgrund, appkill och systemavbrott. Exakta garantier beslutas i B06 före löften om bakgrundsröst.

### IOS-38 — Valbar röst/ljud utan onödiga musikavbrott
**P0 · K/F · Beroenden: IOS-37, B06**
Som användare vill jag höra vilosignaler på det sätt som fungerar med min musik.
1. Settings erbjuder ljud/toner, röst eller båda; ljud av och valfri haptik är föreslagna F-val. Val består efter omstart och gäller utan att passdata ändras.
2. Befintlig cue-paritet omfattar 2 min, 1 min, 30 s, 10 s, 3–2–1 och Go vid noll; varje relevant cue spelas högst en gång per timer.
3. Det cirka 9,6 sekunder långa uplifterljudet har relativ volymskala 0,7 mot sin tidigare nivå och tajmas mot noll; detta lovar inte 70% av telefonens systemvolym.
4. Röst och effekter ska blandas med pågående musik där iOS stödjer det. Om en avbrotts-/duckingkompromiss krävs visas faktiskt beteende och användaren kan välja toner istället; ingen universell garanti utan fysisk verifiering.
5. Spotify/Apple Music, Bluetooth/hörlurar, tyst läge och telefon-/Siri-avbrott provas på fysisk stödd iPhone. Appen lämnar inte annan musik permanent pausad efter en cue i de godkända testkombinationerna.

## Epic E12: Leveransbarhet, paritetsbevis och lansering

### IOS-39 — Gemensamma kontrakt med PWA, inte en fristående ny coach
**P0 · F/P · Beroenden: B01, IOS-09, IOS-19, IOS-35**
Som produktägare vill jag att iOS och PWA ger förenliga råd och tolkar historik lika.
1. API-/backup-/domänkontrakt versionsbestäms och golden fixtures körs mot båda implementationerna; en eventuell Swift-port kontrolleras med oberoende förväntade värden.
2. Samma kontext ger samma deterministiska säkerhetsgränser och dosenheter. Skillnader dokumenteras som kravavvikelse, inte döljd plattformsvariation.
3. AI är tillåten att ge olika giltiga pass; paritetstest kräver säker struktur och rätt kontext, inte identisk språkmodellstext eller samma övningsordning.
4. Produktgränsen gamification→AI testas negativt för planner, next-set, chat och exercise builder; exempel med No porn och reward proximity får inte läcka till någon request.
5. Misslyckad import, auth/syncfel och omstart får inte tyst byta användardata mot demo eller fallbackhistorik.

### IOS-40 — Release som klarar faktisk telefonanvändning
**P0/P1 releasegate · F · Beroenden: B02–B06 och levererade stories**
Som användare vill jag ha en stabil app, inte bara en fungerande simulator-demo.
1. Kärnloopen passerar från kallstart till kvitto på minsta stödda iPhone och en större fysisk iPhone, med tangentbord, VoiceOver, Reduced Motion och nätavbrott.
2. Alla P0 och beslutad första-release-P1 har krav→test→utfall→evidens. Ingen öppen blockerare för dataförlust, otillåten AI-planstart eller blockerad kärnloggning accepteras som kosmetik.
3. Automatiska tester använder syntetiska data och mockad AI/sync, aldrig verklig användarhistorik eller betalda provideranrop. Separat godkänt liveprov mäter provider-/musikfunktion där mock inte är bevis.
4. Föreslaget F: releasebuild, signering/distribution, sekretess-/behörighetstexter och metadata stämmer med verklig databehandling och beslutad målgrupp. Namn och publiceringsrättigheter är kontrollerade före offentlig lansering.
5. TestFlight/publik lansering är ett separat uttryckligt steg efter B04/B05, inte en bieffekt av ett grönt lokalt bygge; verifierad backup/recovery finns före migrering av riktig historik.

## Föreslagen genomförandeordning

| Milstolpe | Leverans och grind |
| --- | --- |
| M0: lås scope | Bekräfta B01–B06, källa/kontrakt och minsta iPhone. Besluta B07/B08 innan berörda domäntester. Ritning/prototyp kan ske parallellt utan riktiga data. |
| M1: intern vertikal | IOS-01–10, 12–22, 24, 33–39 i minsta nödvändiga vertikal: importera syntetisk profil → check-in → mockad AI → välj → ett sparat set → feedback → vila → kvitto → omstart. Inte ett påstående att hela dessa stories är klara efter ett demo. |
| M2: full beställd paritet | Slutför återstående P0 och P1: modell/kostnad, recovery, bibliotek/preferences/personliga definitioner, Momentum, Progress/Settings och full synk/reset. |
| M3: releasekandidat | IOS-40 och full kravmatris med fysisk telefon, dataåterställning, negativa AI-fall och explicit användaracceptans; därefter separat publicering. |
| Senare P2 | HealthKit, Apple Watch, widgets/Live Activities, automatisk Screen Time och prenumerationer är inte beställd basfunktion. Kräver eget beslut om nytta, behörigheter, stöd och drift. |

Parallellt arbete får delas mellan design, appskal och kontraktstester med exklusivt
filägarskap; inga två aktörer ändrar samma domän-/datakontrakt oberoende av varandra.
Relevant oberoende review väljs för ny migration/auth/belastningsport eller delad
design; inte en obligatorisk bred agentpipeline för varje caption.

## Öppna beslut och avvikelser för Jarvis

| ID | Beslut | Förslag / vad som påverkas |
| --- | --- | --- |
| B01 | Native app, wrapper eller annan klient? Hur delas domänlogik? | Föreslagen native iOS-upplevelse; välj teknik efter kort kontrakts-/återanvändningsspike. SwiftUI är kandidat, inte användarbeslut. Ingen total omskrivning av valideringsregler utan paritetsbevis. |
| B02 | Minsta iOS-version, minsta telefon och iPad-scope? | iPhone först; välj version efter nödvändiga API:er och faktisk telefon. Inga aktuella Apple-API-garantier fastslås i denna backlog. |
| B03 | Svenska, engelska eller båda? Slutligt produktnamn? | Behåll begripliga träningsord men välj konsekvent språk. Spark är arbetsförslag; tidigare namnundersökning är inte juridisk klarering. |
| B04 | Personlig TestFlight-app eller publik fleranvändarprodukt? | Befintlig PWA har delad single-user-synk. Fleranvändare kräver separat beslutad identitet/isolation och migrationsplan före offentlig drift; antas inte finnas idag. |
| B05 | Provider-/betalningsmodell och backendägande? | Besluta vem som betalar, kvoter, eventuell egen nyckel och faktisk provider. Inga in-app-köp eller abonnemang beställs indirekt av kostnadsestimatet. |
| B06 | Bakgrundsröst, notiser och musikkompromisser? | Verifiera fysiskt innan krav på exakt bakgrundsbeteende låses; tydligt tones-only-alternativ. Inga system-/behörighetsändringar utan användarval. |
| B07 | Exakt morning-walk-kvalifikation, gracefönster och ångra-award? | Lås befintligt verifierat PWA-kontrakt eller korrigera uttryckligen mot användarkrav; hitta inte på minutgräns, retroaktiv poängregel eller XP-avdrag. |
| B08 | Extra RIR vid redan hög target RIR? | Godkänt tidigare krav säger extra reserv; helpern sätter golv 3. Avgör exempel target 4 + mild/sore innan IOS-19 porteras; övriga tydliga caps kan testas separat. |
| B09 | Unilateral loggning/progression? | Senaste godkända funktion är displayanteckningar. Separata vänster/höger-loggar eller omräkningsregler är inte beställd paritet och ska inte smygas in. |

## Gemensam Definition of Done

1. Storyns kriterier har bestämda förutsättningar, indatavärden och observerbara utfall; varje avvikelse har ägare och kravstatus.
2. UI-acceptans granskas på verklig rendering med scroll/fokus/touch, inte bara komponenttester. Domän- och datakriterier har positiva, negativa och relevanta gräns-/raceprov.
3. Ändringen bevarar faktisk historik, ID:n, vikttolkning och befintliga säkerhetsgränser; inga silently accepted AI-förslag eller uppfunna slutförda set.
4. Tester är isolerade från riktig lagring, betalprovider och produktionssynk. Simulator, fysisk telefon, mock och liveprov redovisas som olika evidens.
5. Tillgänglighet, text/enheter, mörka states, tomläge, loading, avbryt, offline, fel och retry kontrolleras där relevanta.
6. Backup/API-kompatibilitet och privacy-/AI-kontextgränser verifieras för ändrad yta; inget krav att köra alla tester för en ren textändring.
7. Ingen story markeras Done enbart för att koden finns eller PWA-testet är grönt. Ej körd iOS-acceptans markeras Ej körd, inte ärvd Pass.

## Minsta tvärgående acceptansmatris

| Scenario | Kopplade stories | Oberoende förväntat utfall | Föreslagen nivå |
| --- | --- | --- | --- |
| Frisk ny användare utan aktuell check-in | 01, 04, 05, 07 | Check-in före planstart; AI primär efter sparande. | UI / fysisk telefon |
| Avslut 59:59 respektive 60:00; nytt datum | 05 | Aktuell före gränsen, inaktuell på gränsen; lokalt datum bryter aktualitet. | Domän + app-resume |
| Ny check-in efter workout; bara quick log | 05, 06 | Ny check-in kvarstår; quick log invalidaterar inte. | Domän |
| Coming down/recovering kontra ill/severe | 06, 09, 22 | Lugn befintlig policy utan cardio respektive rest-only, för AI och fallback. | Domän + mockad API-integration |
| AI accepterad titel/typ, avvisad tradeoff, unsafe | 08, 09 | Identitet byts atomärt; tradeoff kräver val; unsafe synlig men ej startbar. | Kontrakt + UI |
| Gammalt AI-svar efter ny smärta | 06, 10 | Äldre kontext får inte ersätta den nya eller starta osäkert pass. | Integration |
| 120 kg × 6 styrka → recovery/högre reps | 17–19 | Ingen oförändrad kopiering av tung last; rätt referens och lokal ceiling gäller. | Golden domänfall |
| Mild/sore/very sore, primär/sekundär och pain | 06, 19 | Angivna caps, lokal påverkan, substitution/reserv; B08 isoleras som öppet. | Domän |
| Per-hand/assistance, sedan personligt namnbyte | 13, 19, 26, 35 | Samma normaliserade prestation och assistancekapabilitet. | Domän + roundtrip |
| Save → byta övning → rating → restskip → reload | 13, 14, 37 | Feedback hör till rätt set-ID, ingen duplicerad editor och sparade värden kvar. | UI + persistens |
| Finish från nedscrollad vy | 16 | Hela kvittot synligt/fokuserat direkt och efter reload; vanliga Todayuppdateringar flyttar inte scroll. | UI / fysisk telefon |
| Rowing 1 000 m, 180 W, ingen duration | 20–22 | Mått bevaras, inga uppfunna faktisk-minuter eller dubbla loggar. | Domän + UI + backup |
| Lat pulldown-sökning efter tidigare Leg press | 24 | Ingen stale instruktion; explicit val öppnar rätt detalj. | UI |
| Avoid/love + Explore + sjukdom | 06, 25 | Preferens påverkar lämpliga val men kringgår aldrig säkerhetsgränser. | Domän + AI-request |
| Samma award/inlösen dubbelt, före activation | 28–30 | Ingen dubbelpoäng/dubbeldragning, ingen retroaktiv award; XP består vid spending. | Domän + sync |
| Export med känsliga vanor, därefter AI-request | 29, 34, 39 | Export innehåller vanor; samtliga AI-requesttyper saknar dem och rewards. | Negativa kontraktsprov |
| V1/V2/V3 import, trasig fil, distans/personlig definition | 35 | Giltigt innehåll bevaras; ogiltigt avvisas atomärt utan dataförlust. | Integration / golden backuper |
| Stale definition revision, missing field, explicit clear | 26, 34 | Stale nekas, missing bevarar, clear består med ny revision. | API-/synkintegration |
| Pending save/import/autosync + reset som lyckas/nekas | 36 | Clear återupplivas inte; committade ändringar återhämtas vid nekad reset. | Negativa raceprov |
| Spotify/Apple Music + låst skärm + röst/tones | 37, 38 | Korrekt tid/cues och verifierat musikbeteende enligt B06, inte simulatorantagande. | Fysisk iPhone |

## Startinstruktion att ge Jarvis

Använd denna backlog som kravunderlag, inte som bevisad leverans. Börja med att
lås B01–B06 och etablera en versionsbestämd PWA-baseline. Identifiera öppna
domänavvikelser B07/B08 innan deras portning; fortsätt övrigt oberoende arbete.
Bygg därefter en körbar iOS-vertikal med mockad AI och syntetiska data enligt M1,
och utveckla mot full PWA-paritet enligt M2. Prioritera aktiv setloggning,
AI-planval och datakontinuitet före stöddashboards eller nya integrationer.

Behåll användarens historia och övriga pågående projektändringar. Starta ingen
migration av riktiga data, providerförbrukning, namnregistrering eller publicering
som bieffekt av planeringen. Föreslaget dokumentationscommit, inte utfört:
`docs(training): define iOS epics and acceptance criteria from PWA requirements`.

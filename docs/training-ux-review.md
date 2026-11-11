# Training Club – fokuserad mobil UX-granskning

Michelangelo · 2026-11-03 · lokal arbetskopia på `master`, med befintliga osparade Git-ändringar.

Den visuella grunden fungerar: lugn mörk palett, tydlig grön huvudknapp, bra rubriker och fyra begripliga huvudmål. Nästa förbättring bör göra **den aktuella uppgiften synlig direkt**: granska planen, logga ett set och se vad som blev gjort. Behåll formspråket; bygg ingen ny dashboard.

## Omfattning och evidens

**VALT:** en avgränsad Michelangelo-review av faktisk mobilwebb, kodläsning för berörda vyer och egna screenshots. Mål: mindre friktion i den personliga träningsloopen. Risk: låg eftersom appkällorna är read-only; osäkerhet: UX i aktuell runtime och parallella ändringar. Acceptans för detta uppdrag: reproducerbara observationer, tydliga förbättringsuppdrag och ärliga provgränser.

**SKIPPAT:** implementation, ISec/Mauritz, externa designtrender, film, ny grafik, bred testpipeline och publicering; de behövs inte för denna granskning. Inga egna agenter startades.

- Runtime verifierad via Orca ports: projektägd Next-server på `http://localhost:3000/training`, pid 96000. Ingen server startades.
- Egen headless Chromium med ny, icke-persistent browser-context; inga delade browserflikar, cookies eller verklig användarstorage. Service workers blockerades. Samtliga `/api/training/*` interceptades, inklusive auth, sync och AI; externa nätverksmål blockerades. Auth/sync var lokala mocks, AI-planen var befintlig `ai-success-response.json`.
- Syntetisk träningshistorik från projektets E2E-fixture. Faktiskt klickflöde: Today → tre check-in-steg → mockad AI-plan → explicit val → start → warmup → ett syntetiskt sparat set → vila → Today/Continue → återupptaget pass → återstående övningar hoppades över → post-session → avslut → Library → Progress/historik. Detta var ett kort testpass, inte ett fullständigt träningspass.
- Huvudflöde vid **390×844**; check-in, Library och sidbredd även vid **320×740** och **375×812**. Ingen horisontell sidöverströmning i dessa kompletterande vyer. Ingen full flödesomkörning vid de två smalare bredderna.
- Lokal bildreferens finns: `public/training/design-concept.png`, en äldre tät Dashboard-skiss. Ingen Figma-länk eller verifierad aktuell designspecifikation finns i uppdraget; ingen Figma-fidelity påstås.

Screenshots nedan ligger i [artifacts/training-ux-review](../artifacts/training-ux-review/). De visar syntetiska data. `TIME`-panelen och Next-ikonen hör till utvecklingsmiljön och räknas inte som produktfynd.

## Fem prioriterade förbättringsuppdrag

### 1. P2 – gör det aktiva setet till mobilens arbetsyta

**Observerat:** efter “I'm done with warmup” är passrubrik, Tools, tidslinje, övningsrubrik och hjälpfunktioner synliga, medan setets numeriska fält börjar under nedre navigationen. Save set ligger ännu längre ned. Användaren måste först scrolla för att logga. Samma pass kan återupptas korrekt, men landar åter på passöversikten. Detta är uppgiftsfriktion, inte felaktigt sparande.

**Repro/evidens:** välj fixtureplanen → Start workout → klar med warmup. Se [första övningsvyn](../artifacts/training-ux-review/09-exercise-top.png), [hela loggningsytan](../artifacts/training-ux-review/09b-exercise-full.png) och [återupptaget pass](../artifacts/training-ux-review/13-resumed.png).

**Uppdrag:** `GuidedWorkoutScreen.tsx` och `training-premium.css`; vid behov avstånd till dockan i `globals.css`/`WorkoutNextActions.tsx`. Komprimera passhuvudet i aktivt läge och scrolla medvetet till aktiv övning/set vid warmup→övning och Continue. Behåll lättåtkomlig övningsöversikt och vilotimer. Gör sekundär information utfällbar före obligatorisk loggning; flytta inte smärtmarkering djupare.

**Acceptans:** på 390×844 visar övergången till första setet övning, last/reps/RIR och en tydlig Save set-väg utan inledande sökscroll. Vid 320/375 kan allt nås utan överlappande fasta ytor. Continue visar samma aktiva övning och sparade set. Numeriska etiketter, lasttyp, setinnehåll och säkerhetslogik bevaras. Mjukvarutangentbord kräver separat enhetsprov.

### 2. P2 – prioritera granskning och val före regenerering

**Observerat:** efter generering står “Regenerate AI plan” ovanför passet. Därefter följer ännu en stor gymbild; “Choose workout” ligger cirka **y=1084** vid scrolltoppen, utanför 844 px-vyn. Förhandsvisningen visar set/reps men inte övningarnas befintliga RIR-/vilomål. De finns i fixturedata och visas senare i passet. Visuell hierarki och informationsurval gör det svårare att avgöra hur hårt passet ska vara innan valet.

**Repro/evidens:** slutför check-in och generera mockplan. Se [planens första skärm](../artifacts/training-ux-review/05-ai-review-top.png) och [hela planvyn](../artifacts/training-ux-review/06-ai-review-full.png).

**Uppdrag:** `AiWorkoutStudio.tsx`, `training-premium.css`. Minska dekorationshöjden i review, gör Regenerate sekundär och samla titel, tid, kort “varför”, ansträngning och explicit val närmare varandra. Visa redan beräknade mål; skapa inga nya träningsregler. Alternativ kan fortsatt väljas i befintlig karusell.

**Acceptans:** vald plans identitet och huvudhandling framgår före regenerering; normal fixtureplan kan granskas och väljas utan att först passera en andra hero. Effort/vila framgår före val, med begriplig RIR-förklaring tillgänglig. Ingen automatisk acceptans eller ändring av review-only/override-spärrar. Planen får fortfarande scrolla när innehållet kräver det.

### 3. P2 – visa dagens avslut och nästa steg före stödpanelerna

**Observerat:** efter Finish session återkommer samma stora “Start workout”-hero. “1 session done today” ligger cirka **y=1097**, efter Momentum och Coach chat. När den korta belöningsanimationen försvunnit ser första skärmen nästan ut som före passet. Sparandet fungerar och passet finns i historiken; bristen gäller var kvittot och nästa beslut visas.

**Repro/evidens:** spara ett syntetiskt set, hoppa över resterande arbete, avsluta passet och vänta ut animationen. Se [stabil första skärm](../artifacts/training-ux-review/15b-completed-today-clean.png), [hela Today efter avslut](../artifacts/training-ux-review/15c-completed-today-full.png) och [historiken](../artifacts/training-ux-review/19-history.png).

**Uppdrag:** `TrainingCoachDashboard.tsx`, `training-premium.css`. Lyft ett bestående kompakt kvitto och dagens logg före Momentum/chat. Anpassa hero/knapptext till att ett pass redan genomförts, med tydlig ingång till nästa check-in eller befintlig recovery-rekommendation. Behåll stödpanelerna men låt träningsloopen komma först.

**Acceptans:** efter avslut syns vilket pass som sparats och att det är klart utan scroll. En eventuell andra session går genom befintlig readiness-/samma-dag-logik. Ingen ny träningsrekommendation eller sänkt skyddsnivå införs av layoutändringen.

### 4. P2 – koppla Library-detaljen tydligt till användarens val

**Observerat funktionsproblem:** öppna Library och sök `lat pulldown`. En träff visas, men “Selected exercise” öppnas automatiskt för **Leg press**, inklusive instruktioner och preferensknappar. Först efter klick på träffen ändras detaljen korrekt till Lat pulldown. Sökning öppnar alltså vägledning för en övning utanför resultatet. AI-builder och fyra filter placerar dessutom själva träffen långt ned på små skärmar.

**Repro/evidens:** nytt Library-besök → skriv sökningen utan att välja träffen. Se [sökning på 320 px](../artifacts/training-ux-review/21-library-filter-320.png) och [mismatch mellan träff och detalj](../artifacts/training-ux-review/24-library-mismatch-visible.png).

**Uppdrag:** `LibraryScreen.tsx`, vid behov `training-premium.css`. Visa inte automatiskt en detalj som fallit utanför sökresultatet: stäng den och be om ett val. Efter explicit träffval, öppna/scrolla till rätt detalj. Lägg sökningen före AI-builder; samla sekundära filter under en tydlig Filters-kontroll på mobil.

**Acceptans:** en sökning visar bara matchande träffar och ingen missvisande automatöppnad instruktion. Klick på Lat pulldown visar dess rubrik, teknik, preferenser och cautions. Noll träffar visar ett begripligt tomläge utan kvarvarande Leg press-instruktion. Sökning ändrar aldrig övningspreferens eller träningspass.

### 5. P2 – gör lokal smärta till ett tydligt val

**Observerat:** på “Sore areas” går samma muskelknapp runt mellan Fresh → Mild → Sore → Very sore → Pain. Chest behöver **fyra tryck** för att bli Pain. Rubriken och färgnyckeln beskriver inte att upprepade tryck väljer svårighetsgrad. Det finns en allmän pain-flagga på föregående steg; detta fynd gäller tydligheten i den lokala markeringen, inte att pain-skydd saknas.

**Repro/evidens:** öppna Sore areas med färsk Chest → tryck en gång och sedan tre gånger till. Se [första trycket](../artifacts/training-ux-review/25-sore-first-tap.png) och [fjärde trycket](../artifacts/training-ux-review/26-sore-pain-fourth-tap.png).

**Uppdrag:** `WorkoutCheckIn.tsx`, `training-premium.css`. Låt muskelval öppna ett litet uttryckligt val av Fresh/Mild/Sore/Very sore/Pain, med aktuell nivå i text. Behåll samma befintliga lagrade värden och tydlig ångra/rensa-väg.

**Acceptans:** lokal Pain kan väljas direkt efter muskelval utan att gå igenom alla mellannivåer. Nivån är synlig i text och kan ändras med tangentbord. Ingen readiness-/pain-beräkning ändras; osparade ändringar försvinner vid avbruten check-in som tidigare.

## Redan korrigerat under granskningen

I första runtimeprovet täckte en sticky check-in-footer sjukdomsfältet: illness-reglaget låg y775–803 och footern y706–844. Continue var samtidigt klickbar. Se [ursprungligt överlapp](../artifacts/training-ux-review/02-checkin-body.png) och [fälten efter scroll](../artifacts/training-ux-review/02b-checkin-body-bottom.png).

Appkällan ändrades parallellt under granskningen: aktuell `training-premium.css:153` har inte längre sticky-positionering på footern. Senare egna prov på 320/375/390 visade att fälten kan scrollas fram utan den överlappningen, exempel [390 px med synlig fokusmarkering](../artifacts/training-ux-review/20-checkin-390.png). Detta är **inte ett öppet fel eller min implementation**. Återinför inte den tidigare footeröverlagringen när layouten görs kompaktare.

## Kontroller och praktiska gränser

Faktiskt verifierat: Escape stänger check-in och återför fokus till startknappen; piltangenter växlar check-in-flik; synlig blå fokusram; explicit AI-val före passstart; sparat syntetiskt set och vila; Continue till samma pass; slutförd logg i workout history; separat check-in-historik. Fyra huvudmål i navigationen fungerar. Stora huvudknappar och muskelchips har rimliga tryckytor; en del sekundäretiketter är 10–11 px och bör få plats utan att bli mindre i komprimeringen.

Beräknade exempel ur faktisk CSS: sekundär check-in-text `#a5afa7` mot `#181e1a` ≈ **7,5:1** och knapptext `#173527` mot `#b9efce` ≈ **10,4:1**. Det stöder att grundpaletten kan behållas; detta är ingen full kontrast-/tillgänglighetscertifiering, särskilt inte för text ovanpå foto.

Ej provat: verklig AI/provider, autentisering/sync mot server, avvisade AI-utkast i denna omgång, fysisk iPhone/PWA, ljud/wake lock, verkligt mjukvarutangentbord eller full skärmläsarupplevelse. Inga verkliga set eller användardata skrevs. Befintliga appkällor, paket, AGENTS, staging och Git-historik lämnades av mig orörda.

Samordnaren kan ge en builder ett sammanhållet presentationsuppdrag för punkt 1–3 och avgränsade interaktionsfixar för punkt 4–5, med ovanstående acceptans. Föreslagen framtida commitrubrik efter implementation och kontroll: `fix(training): focus daily actions and clarify exercise selection`; ingen commit har skapats här.

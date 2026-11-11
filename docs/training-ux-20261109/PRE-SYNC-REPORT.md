# Training Club · lokal reviewkandidat 2026-11-09

Status: säker implementation finns i arbetsytan och väntar på oberoende review via Jarvis. Ingen commit, push eller deploy. Strukturerad ensidig loggning är en öppen domänfråga, inte implementerad som en påhittad kg-/volymregel.

## Ändrat beteende

- Sparade set har hela rating-/feedbackeditorn bakom normalt stängd **… More feedback**, inklusive befintlig rating, extra val och clear. Sammanfattningen behåller kompakt rating.
- Befintlig nederpanel visar valfri feedback för det avslutade setets stabila entry-ID och set-ID. Mål sparas med workout-flow; värden sparas omedelbart i befintlig draftlagring. Navigation, minimering, skip och timeravslut ändrar inte mål eller redan gjorda val. Borttaget målset får ingen ersättare av misstag. En öppen seteditor döljer motsvarande fulla nedereditor; flera öppna listeditorer spåras separat och städas vid unmount.
- Nederpanelen har begränsad höjd och egen scroll. Under pågående setkomposition ligger den i dokumentflödet så Save set och fält förblir åtkomliga. Navigeringen behåller sin plats.
- **Options** ligger direkt under hela titel-/huvudinformationsdelen inklusive badges, med chevron under texten. Native details/summary ger tangentbord, fokus och expanderat tillstånd; teknik, preview, byte och personlig redigering ligger i utfällningen.
- Personlig övningsdefinition omfattar namn, teknikcues, setup, execution, breathing, common mistakes, tips och loggningsanteckningar; spara/avbryt/återställ standard. Bas-ID, preferenser, gamla set, övningsklassificering, säkerhetsvarningar och programmering ändras inte. Ursprungliga seedobjekt muteras inte. Namnbyte ändrar inte stöd för assistansloggning.

## Verifierad scope och datagräns

Ägande källor: storage.ts har local-user och en gemensam IndexedDB; serverAuth.ts använder en accesskodssession utan konto-ID; serverSyncStore.ts har primary-user. Det finns ingen individuell kontogräns eller stödd kontoväxling att verifiera. Det här inför ingen ny auth eller kontomigrering.

Definitioner är uttryckligen **lokala på denna enhet/webbläsare**, med synlig produkttext, och ingår i explicita JSON-backuper. De utesluts från clientens syncpayload och från serverns sparade backup, och syncens innehållshash tar inte med dem. Serverrestore bevarar den lokala storen inom samma importtransaktion och ignorerar motsvarande remote-fält. Det är inte bevis för verklig provider-/kontosynk.

DB4 → DB5 skapar en separat store utan omskrivning av befintliga stores. Backup v1/v2/v3 utan nytt fält fungerar som tidigare och ger tom lokal override-store vid explicit import. Nya definitioner valideras före skrivtransaktionen med strikt allowlist, text-/arraygränser, struktur och unika ID:n; ogiltig backup lämnar tidigare historik och definitioner oförändrade. Full lokal reset/demo använder befintlig clear/delete-väg även för nya storen.

## Genomförda kontroller

| Kontroll | Verkligt utfall |
| --- | --- |
| npm run typecheck | Pass efter implementation och disclosurefix. |
| npm run lint | Pass efter implementation och disclosurefix. |
| Next production build via Playwright webServer | Pass; testbygget aktiverar befintliga dev tools för syntetiska fixtureprov. |
| scripts/personal-exercise-tests.mjs | Pass: äldre/nya backuper, nekade okända fält/felaktiga värden/duplikat/gränser, basisolering, stabil identitet/historik/preferenser, återställning och sync-omission. |
| set-feedback/load-prescription/production/coach-model/illness domain scripts | Pass, enbart lokala eller stubbade anrop. |
| training-personal-exercise.spec.ts | 8/8 headlessprov passerade efter disclosurefix; slutlig utökning med observerad serverrestore, full reset och timerexpiry körs separat och redovisas nedan. |
| training-ux.spec.ts | 6/6 mobile/desktop passerade; inklusive Save set över mobilnav, smala vyer, completion, library och AI-review/picker. |
| training.spec.ts: set feedback stays compact… | 2/2 passerade: feedback till stubbad next-set coach och reload. |
| Options och vald rating | 4/4 riktade mobil/desktopprov passerade med beräknad textkontrast ≥4.5:1. |
| git diff --check | Pass. |
| npm test | Stoppas på befintlig statisk assertion i scripts/domain-tests.mjs:1936 som kräver exakt DB_VERSION 4. Den filen ligger utanför tilldelad scripts-ägaryta; ingen dold modifiering har gjorts. Verkligt DB4→5-migreringsprov passerar. Begär smalt ägarskap för att ändra assertionen och köra hela kommandot igen. |

Headless Chrome använder syntetiska data på 320/390 CSS-px och 1280px desktop. Systemets light/dark-preferenser provas, men produkten har en fast mörk Training-tema; det är inte stöd för en separat ljus produktdesign. Skärmbilder finns i artifacts/training-ux-20261109/. Visuell kontroll upptäckte och rättade befintlig CSS-interaktion som annars gav dålig färg på vald rating.

Tidigare prov hittade en återanvänd CSS-klass som kolliderade med sparat-toast, en mobilmarginal där Save låg 0.58px under navets överkant, samt testselektorer/fixtureordning som behövde uppdateras. Dessa är rättade; passerande omkörningar redovisas ovan. Ingen fysisk iPhone, verklig screenreader, produktion eller verklig provider har verifierats.

## Kvarstående beslut och review

1. Jarvis behöver tilldela read-only reviewer den färdiga faktiska diffen, med fokus på ID-bindning, disclosurelivscykel, DB-migration/atomicitet, lokal-only gräns och historik/säkerhetsbevarande. Ingen andra implementeringsskrivare eller nested Run.
2. Smalt filägarskap behövs för scripts/domain-tests.mjs:1936 (statisk versionsassertion) så hela npm test kan avslutas.
3. Exercise saknar unilateral/reps-per-side-fält. Befintligt perHand betyder uttryckligen två-hands-total för progression. Personliga anteckningar kan nu beskriva per arm/per hand/total och reps per sida/total utan talomräkning. För strukturerad ensidighet behöver användaren välja om en loggrad avser båda armarna med reps per arm och kabelstackens oförändrade kg, eller om varje sida ska loggas separat; volym/progression måste sedan få en uttrycklig domänregel. Nuvarande implementation påstår inte att detta är löst med anteckningar.

Exakt egen skrivyta och SHA-256 finns i artifacts/training-ux-20261109/SOURCE-SHA256.json; den granskbara patchen inkluderar även nya filer och utesluter tidigare AGENTS.md/next-env.d.ts samt andra docs/artifacts. Inga dependency-/lockändringar eller authfiländringar.

Commitförslag efter godkänd review: `feat(training): move set feedback into workout dock and add personal exercise definitions`.

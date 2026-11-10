# Training Club · färdig lokal reviewkandidat 2026-11-09

Lokal implementation och oberoende kod-/Node-granskning är klara. Slutomgranskningen stänger både P1 i reset/autosync och P2 vid committad lokal save/import följd av nekad reset, utan nya konkreta fynd på de 23 frysta källfilerna. Senaste synk-/resetrevisionens browseracceptans är fortsatt pausad och inte påstått utförd. Ingen commit, push eller deploy. Användarens senaste beslut gäller: personliga övningsdefinitioner följer befintlig **single-user-sync mellan enheter**. Den tidigare device-only-lösningen är ersatt, inte slutresultatet.

VALT: ensam implementeringsskrivare, negativa domän-/lagringsprov, tidigare genomförd headless-acceptans och oberoende read-only reviewer efter faktisk diff. SKIPPAT: extra designagent, ny auth-/kontoarkitektur och release. Den senare synkutökningen har fått separata versions-/konkurrensprov. Inga underagenter eller nested Runs.

## Slutligt beteende

Sparade set har **hela** feedbackeditorn bakom normalt stängd **… More feedback**, även med befintlig rating. Kompakt rating finns kvar i setsummary; clear, extra fält och gamla värden behålls. Befintlig nederpanel visar valfri feedback för det nyss sparade setets entry-ID och set-ID, oberoende av nu visad övning. Flow-målet och valen består över reload, navigation, minimering, restskip och timeravslut. Borttaget målset får ingen felaktig ersättare. Listeditorers öppna tillstånd spåras separat och städas vid unmount så samma fulla editor inte dubbleras i nederpanelen.

Nederpanelen har maxhöjd och egen scroll. Vid setkomposition ligger den i dokumentflödet, vilket gör fält/Save set åtkomliga. **Options** ligger direkt under hela titel-/huvudinformationen inklusive badges, med chevron under texten. Native details/summary ger tangentbord, fokus och expanderat tillstånd. Teknik, preview, byte och personlig övningsredigering ligger i utfällningen.

Personlig definition omfattar namn, technique cues, setup, execution, breathing, common mistakes, tips och loggningsanteckningar; spara/avbryt/återställ standard. Bas-ID, preferenser, genomförda set, klassificering, utrustning, muskler, säkerhetsvarningar och programmering bevaras. Ursprungliga seedobjekt muteras inte. Namnbyte kan inte ändra stöd för assistansloggning. Inga kg eller reps dubbleras/halveras av redigeringen.

Exercise saknar strukturerade unilateral-/reps-per-side-fält och befintligt perHand betyder tvåhands-total för progression. Anteckningar kan beskriva per arm/per hand/total och reps per sida/total, och visas vid övningen. Detta är den godkända displayfunktionen, inte en ny enarmsprogressionsregel. Eventuell framtida struktur för en loggrad för båda armarna respektive separata sidor behöver en separat domänregel; ingen ny fråga krävs för den nu färdiga funktionen enligt Jarvis styrning.

## Sync, backup och reset

Ägande källor har local-user i IndexedDB, accesskodssession utan individuellt konto-ID och primary-user i serverSyncStore. Slutresultatet använder exakt denna gemensamma single-user-scope. Det inför varken fleranvändarisolering eller ny auth. Produkttexten säger att definitionerna sparas här och synkas mellan enheter vid inloggning; de ingår i JSON-backuper.

DB4 → DB5 skapar en separat store utan att skriva om äldre stores. Samma store håller en reserverad metadata-rad för serverns revisionsmarkör, som aldrig visas som en övning eller exporteras bland definitionerna. Spara/standardreset behåller basidentitet och historik. Export/import behåller definitioner och revisionsmarkör; äldre backuper utan tillägget importeras som en tom personlig lista. Strikt allowlist, gränser, struktur, unika ID:n och reserverat metadata-ID valideras före import-/syncskrivning. Importen är en enda transaktion.

Definitionerna ingår i befintlig syncpayload och innehållsjämförelse; revisionsmarkören är metadata och orsakar ingen egen synkloop. Serverrestore importerar samma definitioner som den andra enheten. Följande skydd gäller:

- Varje ändrad definitionslista får en ny serverutfärdad opak revision, inklusive reset till **tom lista**. Den tomma listans revision bevaras beständigt.
- En äldre payload som **saknar fältet** bevarar aktuell serverlista och revision. Den räknas inte som en clear.
- En gammal enhet som skickar en annan lista med föråldrad revision får HTTP 409 innan serverdata ändras. Borttagna overrides kan därför inte återupplivas genom automatisk synk. En identisk lista kan få den aktuella revisionen utan innehållsförändring.
- Befintlig explicit konfliktlösning i Profile > Tools finns kvar. Sync now använder revisionen från den serverkopia användaren just jämförde; ytterligare samtidiga ändringar kan fortfarande ge konflikt.
- Netlify-adaptern använder installerat Blobs-API:s strong reads och ETag-villkor (onlyIfNew/onlyIfMatch). Misslyckad CAS eller saknad ETag ger ingen ovillkorlig skrivning. Ingen verklig Netlify-/provideranslutning har testats.
- Lokal utvecklingsfallback serialiserar skrivningarna i en Node-process och publicerar via atomic rename. Den är inte ett verifierat flerprocess-/distribuerat filsystemslås.
- Inloggad full reset synkar den tomma listan innan lokala data tas bort. Konflikt/fel före serverreset bevarar lokala data. Lokal rensning utan inloggning är fortfarande lokal, enligt befintlig produktscope; ingen obevakad radering av serverdata införs.

Appens övriga historiksynk behåller befintliga hela-backup-/copy-choice-semantik. Det här är inte en ny generell merge av samtidiga träningshistoriker.

## Faktiska kontroller och gränser

| Kontroll | Utfall och kodversion |
| --- | --- |
| npm run typecheck | PASS på slutlig synkimplementation. |
| npm run lint | PASS på slutlig synkimplementation och tester. |
| npm run build | PASS, Next 16.4.3, 41 statiska sidor. Ingen browser startas av kommandot. |
| npm test | PASS på synkimplementationen: domain, production boundaries, coach models, load prescription, illness, set feedback, nya personal exercise/sync-prov samt route-smoke (98 sidor, 5 källkontroller, 8 redirects). |
| Nya Node-domänprov efter sista testutökningen | PASS: gamla/nya backuper, invalid struktur/extra fält/duplikat/reserverat ID/revision, stabil identitet/historik/preferenser, isolerade seedobjekt, synced round-trip, clear som består, gamla payloads, stale/concurrent rejection och ogiltig skrivning utan servermutation. |
| Stubbad Netlify-adapter | PASS: strong-read-inställning, create/update-villkor, föråldrad revision, CAS-race och saknad ETag utan fallbackskrivning. Endast temporär syntetisk teststore; ingen live Blobs-körning. |
| DB-migreringskontroll | Tidigare faktiskt DB4→5-headlessprov passerade. scripts/domain-tests.mjs har nu kompletterande kontraktskontroll av minimumversion, missing-store-guard och frånvaro av clear/delete i upgradeblocket, inte bara blind ersättning av 4 med 5. |
| Headless UI före Chrome-paus | 8/8 nya mobil/desktopprov, 6/6 befintliga UX-prov och 2/2 befintliga feedback-to-coach-prov passerade. Sista 8-provskörningen inkluderade serverrestore/JSON-import/reset, timerexpiry, flera disclosures, snabba byten och borttaget målset. Den använde **den tidigare device-only-synkversionen**. |
| Contrast/wrap/keyboard före paus | Options och vald ratings textkontrast ≥4.5:1; 320/390 CSS-px och 1280px, native keyboard expand/collapse, lång titel och Save set över mobilnav. Appen behåller sin fasta mörka Training-design även med system light-preferens. |
| git diff --check | PASS med befintlig Homebrew Git; inga commits/staging. |

Alla nya Chrome/Chromium/headlessstarter är pausade enligt Jarvis. **Den slutliga synkrevisions-/metadata-/resetändringen har inte körts i browser efter pausen.** E2E-källan är uppdaterad för synkat fält och serverrestore, men dessa nya synkförväntningar är ännu inte browserbevis. Oberoende reviewer ska bedöma denna gräns och de genomförda Node-proven; ingen paus kringgås. Ingen fysisk iPhone, verklig screenreader, produktion, credential eller verklig provider har verifierats.

Bildkontroll under tidigare UI-prov hittade och rättade CSS-kollision med sparat-toast, vald ratingfärg och en mobilmarginal där Save låg 0.58px under navets överkant. Passerande omkörningar och bilder avser koden före synkutökningen. PRE-SYNC-UI-SHA256.json och pre-sync-ui.patch bevarar dess källversion; bilderna är inte bevis för senare synkbeteende.

macOS system-python3/system-git började under arbetet kräva Xcode-licens. Ingen licens/systeminställning ändrades; Node och redan installerad /opt/homebrew/bin/git användes. Detta är separat från Chrome-pausen. Befintliga AGENTS.md/next-env.d.ts-diffar och andra docs/artifacts ingår inte i vår patch; ingen manuell redigering av dessa gjordes.

## Reviewöverlämning

Färdig faktisk diff inklusive nya filer: artifacts/training-ux-20261109/implementation.patch. Exakta egna filer och SHA-256: SOURCE-SHA256.json i samma katalog. Bas är master 68482cc0dbfcf6d3ffd4b3bbeabf0c722f1ab6db. Ägarskapet omfattar de listade trainingfilerna, fokuserade e2e/domäntester, package.json:s testkedja och sync/route.ts för 409; ingen authfil eller dependency-/lockändring.

En första oberoende read-only reviewer startades av projektsamordnaren enligt nya koordineringsregeln; dess fynd följs av omgranskning i samma workspace, utan annan implementeringsskrivare/nested Run och utan Chrome. Fokus: set-ID och disclosurelivscykel, migration/atomicitet, metadata/revision, gammal payload kontra clear, CAS-konkurrens, resetfelfall och bibehållen historik/vikttolkning. Appuppdraget är inte slutgodkänt före denna review och hanterad browsergräns.

Commitförslag efter godkänd review: `feat(training): move set feedback into dock and sync personal exercise definitions`.


## P1 från första reviewn · rättad och oberoende stängd

INDEPENDENT-REVIEW.md återger granskarens reproducerade reset/autosync-fynd (callback msg_8b1fe28bcee1). Den revision-only-uppdatering som kunde ge kvarhållna gamla data resetens giltiga revision är borttagen från resetvägen. Reset spärrar normal synk, byter generation för redan schemalagda callbacks och väntar på verkligt pågående skrivningar innan clear publiceras. Gamla nät-/metadata-callbacks får ingen gammal render att bli synkbar under reset; en kvitterad clear ger i stället en tom minneskopia medan lokal rensning pågår.

Väntande backupimporter och personliga definitionssparningar omfattas av samma skrivbarriär; en filinläsning som avslutas efter reset kan inte starta en gammal import. Nekad reset-POST lämnar lokal kopia och säker revisionsrelation kvar. Om både lokala rensningsvägar misslyckas efter serverclear förblir normal synk spärrad tills reload; lyckad fallback återupptar bara den tomma kvitterade kopian.

Nytt scripts/training-reset-tests.mjs exekverar TypeScript-AST-utdrag av de faktiska klientcallbackarna och riktig reconciliation, med kontrollerade transporter, rendergränser, gamla timerclosures, lagringsskrivningar och rensning. PASS för fördröjd rensning över 1400 ms, gammal schemalagd callback, lyckade/misslyckade inflight-skrivningar, nekad reset, senare explicit retry, båda cleanup-fel, säker fallback, fördröjd filimport och pending personlig sparning. Detta är kontrollflödesbevis, inte React/browser/IndexedDB-E2E. Testet ingår i npm test.

Efter sista fixen: typecheck, lint, build och hela npm test PASS igen, route-smoke 98/5/8; inga Chrome-/browserstarter. SOURCE-SHA256.json omfattar nu 23 egna käll-/testfiler. REVIEW-V1-SHA256.json och review-v1.patch bevarar den först granskade versionen; den nya implementation.patch är omgranskningskandidat. Ursprunglig reviewslot har släppts på faktiskt worker_done och första fyndrapporten har inte redigerats.


## P2 från omgranskningen · rättad och oberoende stängd

INDEPENDENT-REREVIEW.md stänger ursprungligt P1 men reproducerar P2 när en lokal definition eller backupimport committar under resetbarriären och serverreset sedan nekas: gamla minnesdata kunde återöppnas trots nyare durable data. Callback msg_0a6da3851333 bevaras; första två rapporterna har inte redigerats.

Slutkandidaten skiljer nu på committade och publicerade lokala ändringar. Vid nekad reset återläses och publiceras eventuella slutförda men generation-stoppade sparningar innan normal synk återupptas. Personlig save återställer den committade definitionslistan och biblioteket, utan att kasta bort andra minnesdata; committad import återställer hela den importerade kopian genom samma publiceringsväg som vanlig import, inklusive dess egen revisionsrelation och workout-/AI-/rest-state. En import som redan committat före reset men fortfarande väntar på UI-inläsning fångas också. Kvitterad clear överordnas fortsatt dessa äldre ändringar.

Om återhämtningen inte kan läsa den committade kopian hålls barriären kvar med tydlig reload-anvisning; gammal personlig redigering och backupexport tillåts inte i det läget. Resetens revision ges aldrig den gamla kopian. Notice beskriver att befintlig data och färdiga sparningar behålls, i stället för att felaktigt kalla allt oförändrat.

Actual-TSX-AST-provet har nya kombinationsfall för både personlig save och import + nekad reset med skilda före-/eftervärden, jämförelse av minne/durable/bibliotek, faktisk exportpayload, efterföljande autosyncpayload och senare notändring utan namnregression. Det testar också import som redan är durable innan reset och fel vid återläsning efter committad save. Samtliga passerar; efter sista fixen passerade typecheck, lint, build och hela npm test igen, inklusive 98/5/8 route-smoke. Inga Chrome-/browser-/providerstarter.

SOURCE-SHA256.json/implementation.patch är uppdaterade för samma 23 filer; endast TrainingApp.tsx och training-reset-tests.mjs ändrades sedan den andra granskade versionen. REVIEW-V2-SHA256.json/review-v2.patch bevarar den. Oberoende slutomgranskning i INDEPENDENT-REREVIEW-FINAL.md stänger P2 och bekräftar att P1 förblir stängt; det är teknisk kod-/Node-acceptans med oförändrad browser-/providergräns.


## Slutligt integrationsbeslut

Callback msg_91ef68143ab6 från Granskare task_876fc44efd98/ctx_a576606e21cd bekräftar stängt P2, fortsatt stängt P1 och inga nya konkreta fynd inom omgranskat scope. Granskaren körde dessutom fyra egna kombinationsfall: två pending personliga sparningar med minnes-only profiländring, import→save, save→import och import med egen revision samt misslyckad återläsning efter nekad reset. Dessa passerade, liksom fokuserade prov; alla 23 hashvärden och båda äldre fyndrapporterna var oförändrade. Samordnarens efterkontroll bekräftar 23/23 hashmatchning och diffcheck.

Samtliga tre project-ägda reviewerreservationer har avslutats endast på respektive faktiskt worker_done (msg_8b1fe28bcee1, msg_0a6da3851333, msg_91ef68143ab6). Parentuppdraget rapporteras till Jarvis med sitt ursprungliga task-/dispatch-ID; ingen annan projektägares uppdrag har stängts eller flyttats.

Den lokalt reviewbara leveransen är färdig och koden behålls utan commit/push/deploy. Browserprov av sista synk-/resetdiffen, live provider/Netlify, fysisk telefon, screenreader och produktion kvarstår enligt dokumenterad paus/gräns; tidigare UI-evidens ersätter inte dem. Ingen full app-/produktionsacceptans hävdas. Commitförslaget ovan gäller först i separat auktoriserat Git-/publiceringssteg.

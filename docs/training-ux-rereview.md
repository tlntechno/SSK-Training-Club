# Training Club – oberoende UX-eftergranskning

Michelangelo · 2026-11-03 · aktuell arbetskopia på `master` · `http://localhost:3000/training`.

De fem UX-punkterna och de två användartilläggen fungerar i huvudsak i den riktade granskningen. **Ett P2-fel återstår som blockerar full acceptans av avslutskvittot på mobil:** efter Finish session behålls en nedscrollad position, så det nya kvittot hamnar ovanför skärmen. Sparandet fungerar och kvittot syns efter reload. Ingen P1 eller ytterligare konkret blockerare hittades inom denna avgränsning.

## Uppdrag och metod

Mål/typ/omfång: oberoende visuell eftergranskning av de levererade vyerna och interaktionerna, med appkod read-only. Risk: låg för projektdata genom separat syntetisk browser-context; osäkerhet: faktiska scroll-/fokustillstånd och responsiv rendering. Acceptans hämtas från uppdraget, projektets AGENTS och de fem förbättringspunkterna i `training-ux-review.md`, inte enbart från byggarens tester.

**VALT:** en ansvarig Michelangelo, faktisk Chromium-rendering, egna klick/tangentbordsprov, DOM-geometri/hit-test och egen bildinspektion. **SKIPPAT:** bred säkerhets-/produktionsaudit, nya affärsregler, omdesign, bred testsuite och nya build/lint/typecheck-körningar; byggaren har redan rapporterat dessa kontroller och denna granskning ändrar ingen appkod. Inga medhjälpare eller egna OS-notiser användes.

- Browser-pluginen saknade tillgänglig browser efter dokumenterad felsökning (`No browser is available`, tom inventory). Egen headless Chromium användes därefter med nya icke-persistenta contexts, inte användarens browser eller lagring. Browserstart behövde sandbox-escalation; ingen trust-/behörighetsinställning ändrades.
- Befintliga `fresh-user` och `demo-strength-ready-user` importerades endast i dessa temporära contexts. AI var lokal `ai-success-response.json`. Varje `/api/training/*` interceptades, inklusive auth/sync/AI; externa nätverksmål blockerades och service workers var blockerade. Inga riktiga provideranrop, produktionssynkningar eller verkliga användarloggar skrevs.
- Faktisk huvudvy **390×844**, kompletterande set/AI/check-in/Library **320×844** och **375×844**, desktop **1280×900** (AI/picker även 1280×844). Smalare bredder är riktade vyprov, inte full träningsloop vid varje bredd. Reduced motion och avstängda finite animationer i captures ger stabila bilder; celebration stängdes före kvittobedömningen.
- Återanvända hjälpare: fixtureimport och navigering genom kvarvarande övningar till Finish. Granskningsassertions, skärmbilder, geometri och bedömning är separata från byggarens UX-svit.

Evidens och körbar granskningsharness: [artifacts/training-ux-rereview](../artifacts/training-ux-rereview/). Bilderna nedan har jag själv öppnat och granskat; assertions ensamma räknas inte som visuell acceptans. `TIME` och Next-symbolen är utvecklingsverktyg och räknas inte som produktfynd.

## Kvarstående fynd

### P2 – avslutskvittot hamnar ovanför mobilens viewport

**Repro, syntetisk fixture, 390×844:**

1. Importera `demo-strength-ready-user`, välj befintlig plan, Start workout och slutför warmup.
2. Spara Bench press set 1 med 40 kg, 6 reps och 2 RIR; välj difficulty 4. Redigera och spara samma set.
3. Today → Continue; samma aktiva övning och set återkommer. Reload återställer direkt pågående pass korrekt.
4. Hoppa över vila och kvarvarande övningar, öppna Post-session check och välj Finish session.
5. Stäng celebration. Today visar Plan another session men det passpecifika kvittot är inte synligt utan att scrolla uppåt.

**Mätt utfall:** `scrollY=403`; kvittot finns i DOM men dess y är **−277 till −162 px**, synlig andel 0 och det kan inte hit-testas. Reload ger `scrollY=0` och exakt samma sparade kvitto vid **y126–241**, synligt och hit-testbart. Felet reproducerades i två mobilkörningar. Desktopflödet klarade viewportassertionen.

Se [direkt efter avslut](../artifacts/training-ux-rereview/mobile-05-completion.png), [geometri efter avslut](../artifacts/training-ux-rereview/mobile-05-completion.json), [efter reload](../artifacts/training-ux-rereview/mobile-06-completion-reload.png) och [geometri efter reload](../artifacts/training-ux-rereview/mobile-06-completion-reload.json).

**Påverkan/allvar:** P2, blockerar den uttryckliga UX-acceptansen ”vilket pass som sparats och att det är klart utan scroll efter avslut”. Det är inte ett observerat dataförlustfel: passnamn och sparbekräftelse finns kvar efter reload. Dagens mer generella sessionssummering syns längre ned, men ersätter inte det beställda kvittot.

**Kodanknytning, läst men inte ändrat:** `TrainingApp.tsx:1480` (`persistWorkout`) går till dashboard vid rad 1517 utan motsvarande scrollhantering som navigationens `onNavigate` vid rad 2641. `TrainingCoachDashboard.tsx:167` placerar kvittot korrekt först i innehållet. Detta stöder en scrollorsak; ingen ny träningsregel eller dataändring behövs för att lösa fyndet.

**Avgränsad åtgärd och ny acceptans:** låt avslutets övergång till Today landa på kvittot med lämplig scroll/fokus efter rendering. Vid 390×844 ska kvittots passnamn och sparbekräftelse synas efter Finish även när post-session-vyn varit nedscrollad; samma kvitto ska finnas efter reload. Bevara den normala check-in-footern; återinför inte sticky footer. Ingen fix genomförd i detta uppdrag.

## Verifierad acceptans i övrigt

| Krav | Oberoende observation | Evidens |
| --- | --- | --- |
| Aktivt set och Save på 390×844 | Efter warmup är Bench press fokuserad; märkta last/reps/RIR, direkt No pain och hela Save syns. Save y689–737 ligger ovanför navigationen och hit-testar korrekt. Ingen feedback finns före första Save. | [ankomst](../artifacts/training-ux-rereview/mobile-01-active-arrival.png), [geometri](../artifacts/training-ux-rereview/mobile-01-active-arrival.json) |
| 320/375 och desktop | Save går att nå och klicka utan överlappning eller horisontell sidöverströmning. Desktop visar set och tydlig övningsöversikt samtidigt. | [320](../artifacts/training-ux-rereview/mobile-02-active-320.png), [375](../artifacts/training-ux-rereview/mobile-02-active-375.png), [desktop](../artifacts/training-ux-rereview/desktop-01-active-arrival.png) |
| Continue och sparat set | Today/Continue fokuserar rätt rubrik; 40 kg × 6, 2 RIR och difficulty 4/5 kvarstår. Reload bevarar pass/set och återgår direkt till workout. | [Continue](../artifacts/training-ux-rereview/mobile-04-continue-saved.png), [geometri/fokus](../artifacts/training-ux-rereview/mobile-04-continue-saved.json) |
| Fokus vid övningsbyte och native tangentbord | Klick på Barbell row i tidslinjen byter övning, fokuserar dess rubrik och visar hela Save på 390×844. I check-in väljer End direkt Pain och Home återställer Fresh med selecten fokuserad. | [övningsbyte](../artifacts/training-ux-rereview/mobile-30-exercise-switch.png), [fokus/geometri](../artifacts/training-ux-rereview/mobile-30-exercise-switch.json) |
| Feedback efter Save, även redigering | Feedback visas först för sparat set. Difficulty 4 ändrar samma sparade rad till 4/5; återöppnad redigering visar feedback och sparar samma set. | [sparat set med feedback](../artifacts/training-ux-rereview/mobile-03-saved-feedback.png) |
| AI-planens identitet och val före regenerering | Titel, sammanfattning och Choose syns på första mobilskärmen. Upprepad gymhero saknas i draften; regenerate kommer efter preview. Inget workout startas innan explicit Choose. | [390](../artifacts/training-ux-rereview/mobile-10-ai-arrival.png), [320](../artifacts/training-ux-rereview/mobile-12-ai-320.png), [desktop](../artifacts/training-ux-rereview/desktop-10-ai-arrival.png) |
| Effort och vila före val | Ovalt utkast visar exempelvis 2 reps in reserve och 210s rest; hela previewn kan scrollas innan val, inklusive 75s för övriga fixtureövningar. Orden reps in reserve förklarar RIR i previewn. Knappen ligger före detaljlistan, men dosen är tillgänglig medan planen fortfarande är ovalt utkast. | [doser före val](../artifacts/training-ux-rereview/mobile-11-ai-dose-before-choice.png) |
| Kvitto efter reload och ny session | Passnamn och Workout and post-session check saved syns på första skärmen efter reload. Plan another session öppnar befintlig check-in. Dagens logg ligger före Momentum. Direkt efter avslut har P2 ovan. | [persistens](../artifacts/training-ux-rereview/mobile-06-completion-reload.png) |
| Library kräver korrekt explicit val | Sök Lat pulldown visar ingen detalj före klick. Val fokuserar och scrollar korrekt detalj med teknik/preferenser. Ny sökning rensar vald detalj; Leg press kräver eget val. Noll träffar lämnar inget missvisande innehåll. | [före val](../artifacts/training-ux-rereview/mobile-22-library-unselected.png), [efter val](../artifacts/training-ux-rereview/mobile-23-library-selected.png), [320](../artifacts/training-ux-rereview/mobile-24-library-320.png), [tomläge](../artifacts/training-ux-rereview/mobile-25-library-empty.png) |
| Direkt pain och cancel/save | Chest kan sättas direkt till Pain i explicit native select. Escape lämnar osparat val och återför fokus; återöppning visar Fresh. Alla fem befintliga nivåer kan väljas. Save av Pain finns kvar vid återöppning. | [direkt Pain](../artifacts/training-ux-rereview/mobile-21-direct-pain.png) |
| Check-in utan gammal sticky footer | Vid 320/375/390 är illness-reglaget hit-testbart. Footer är static efter innehållet, på 320 vid y957 medan illness är y775–803; inget footeröverlägg täcker fältet. | [320](../artifacts/training-ux-rereview/mobile-20-checkin-320.png), [geometri](../artifacts/training-ux-rereview/mobile-20-checkin-320.json) |
| Scrollbar och filtrerbar picker | All-listan har fler än 80 alternativ och större scrollHeight än clientHeight. Scroll når slutet, inklusive Outdoor cycling. Category=mobility + Equipment=mat + ankle ger Ankle rocks och utesluter Back squat; fel sökord ger begripligt tomläge. Close fungerar. | [hela listans start](../artifacts/training-ux-rereview/mobile-13-picker-all.png), [listans slut](../artifacts/training-ux-rereview/mobile-14-picker-last.png), [filter](../artifacts/training-ux-rereview/mobile-15-picker-filtered.png), [tomläge](../artifacts/training-ux-rereview/mobile-16-picker-empty.png) |

## Körningar och gränser

Den riktade omkörningen av set/completion och AI/picker gav **3 godkända, 1 underkänt**: mobilens completion-assertion är avsiktligt kvar underkänd för fyndet ovan, medan resten av samma flöde fortsatte och bevisade reload/persistens. Library/pain/check-in gav dessförinnan **2 godkända** på mobil och desktop; sista extrakontrollen av övningsbyte och tangentbordsval gav **1 godkänt**. Sammantaget sex godkända granskningsscenarier och ett underkänt, inte sju fullständiga produktionsflöden. Maskinresultat finns i `results.json` respektive `baseline-results.json`; trace för mobilfyndet finns under `run/` och extrakontrollens receipt i `focus-result.md`.

Två tidiga harnessantaganden korrigerades innan bedömningen: reload av pågående pass öppnar redan workout, och Ankle rocks har fixtureutrustning mat, inte bodyweight. En avbruten extrakontroll använde fel knapp för check-in från Today. Dessa är inte produktfynd och räknas inte som lyckade körningar. Den första sandbox-blockerade browserstarten gav inga appobservationer.

Ingen fullaudit eller fysisk iPhone/PWA-, skärmläsar-, ljud-, wake-lock- eller mjukvarutangentbordsacceptans påstås. Verklig provider, autentiserad sync och nya negativa AI-säkerhetsfall har inte provats här; byggarens fyra guardfall har inte omkörts eftersom uppdraget är visuell eftergranskning och inget nytt guardfel observerades. Ingen aktuell Figma-specifikation ingick, så ingen Figma-fidelity påstås. Små sekundärtexter i AI-preview/picker är fortfarande relativt kompakta, men inget ytterligare läsbarhetsfel som motiverar blockerare konstaterades i dessa vyer.

Rapportens lokala bildlänkar kontrollerades utan saknade filer. Fokuserad ESLint på de två nya harnessfilerna passerade; metrics-hjälparen typades efter körningarna utan ändrad mätlogik. Endast denna rapport och den tilldelade evidensmappen har skrivits av mig. Appkod, tidigare ändringar, staging och historik har bevarats; ingen kodfix, commit, push eller deploy utfördes. Efter avgränsad scrollfix och riktad omkontroll föreslås commitrubrik: `fix(training): reveal completion receipt after finishing a session`.

## Slutkontroll av Finish → Today efter scrollfix, 2026-11-03

**Den enda tidigare blockeraren, P2 ovan, är löst inom den granskade avgränsningen.** Detta tillägg ersätter rapportens tidigare status om kvarstående scrollfel; före-fix-observationer och evidens är bevarade som historik. Två nya riktade scenarier godkändes, ett per viewport, utan att köra om de sex redan godkända scenarierna eller göra en bred audit.

**VALT:** egen isolerad Chromium, ursprungligt syntetiskt set-/resume-/post-session-flöde och fokuserad vanlig Today-regression. **SKIPPAT:** implementation, bred suite/build/typecheck och nya agenter; detta uppdrag ändrar endast rapport och granskningsartefakter. Läst aktuell handover och berörd diff: engångsmarkör vid lyckad Finish, konsumerad fokus/scroll efter Today-rendering samt `tabIndex={-1}` på kvittot. Den tidigare harnessens `contextOptions.reducedMotion` är bevarad; dess assertions och före-fix-resultat ändrades inte.

Repro: syntetisk `demo-strength-ready-user` → befintlig plan → warmup → Bench press 40 kg × 6, 2 RIR, difficulty 4 → redigera/spara samma set → Today/Continue → reload av pågående pass → hoppa över återstående övningar → nedscrollad post-session → Finish → stäng celebration. Ingen reload mellan Finish och den omedelbara kvittobedömningen.

| Kontroll | Mobil 390×844 | Desktop 1280×900 |
| --- | --- | --- |
| Scroll före Finish | 403 px | 31 px |
| Today direkt efter Finish | scrollY 0; kvitto y126–240,75; fokuserat | scrollY 0; kvitto y140–254,75; fokuserat |
| Efter klick på Dismiss celebration | Hela kvittot synligt och hit-testbart; scrollY 0 | Hela kvittot synligt och hit-testbart; scrollY 0 |
| Vanlig Today: scrolla, öppna/stäng check-in | 400 → 400; fokus tillbaka på nästa-session-knappen, ingen kvittofokusering | 400 → 400; fokus tillbaka på nästa-session-knappen, ingen kvittofokusering |
| Reload därefter | Samma passnamn och sparbekräftelse, scrollY 0 | Samma passnamn och sparbekräftelse, scrollY 0 |

Fokus är verifierat på kvittot vid själva Finish-övergången. Det senare uttryckliga klicket på celebration flyttar fokus till dess knapp och därefter till body när knappen tas bort; kvittot förblir synligt. Jag påstår därför inte att kvittot behåller fokus efter dismiss eller reload. Detta återöppnar inte det tidigare P2-fyndet om ett dolt avslutskvitto, men fysisk skärmläsaracceptans ingår fortfarande inte.

Jag har öppnat och visuellt granskat [mobil före Finish](../artifacts/training-ux-rereview/mobile-final-before-finish.png), [mobil direkt efter Finish/dismiss](../artifacts/training-ux-rereview/mobile-final-completion.png), [mobil efter reload](../artifacts/training-ux-rereview/mobile-final-reload.png) och [desktop direkt efter Finish/dismiss](../artifacts/training-ux-rereview/desktop-final-completion.png). Passnamnet **Do planned Upper Strength**, sparbekräftelsen och Plan another session är läsbara direkt; inget celebration-överlägg täcker kvittot i slutbilderna.

Körning: `npx playwright test -c artifacts/training-ux-rereview/completion-final.config.ts` → **2 passed**. Separat [harness](../artifacts/training-ux-rereview/completion-final.spec.ts), [config](../artifacts/training-ux-rereview/completion-final.config.ts), [maskinresultat](../artifacts/training-ux-rereview/completion-final-results.json), [mobilens geometri/nätverk](../artifacts/training-ux-rereview/mobile-final-summary.json) och [desktopens geometri/nätverk](../artifacts/training-ux-rereview/desktop-final-summary.json). Alla training-API:er interceptades, inklusive sync/AI/auth/rest-alert/next-set; externa mål och service workers blockerades. Inga omockade training-anrop observerades och inga AI-genereringsanrop behövdes i detta flöde. Användarens browser, lagring och data användes inte.

Fokuserad ESLint på de två nya harnessfilerna, `git diff --check` och kontroll av rapportens lokala evidenslänkar passerade.

Kvarvarande gränser är oförändrade: ingen fysisk iPhone/PWA, skärmläsare, ljud, mjukvarutangentbord, verklig provider eller autentiserad sync verifieras här. Ingen ytterligare blockerare observerades i den riktade kontrollen. Appkod, staging och historik är orörda av mig; commit/push hanteras separat enligt uppdraget. Föreslagen commitrubrik kvarstår: `fix(training): reveal completion receipt after finishing a session`.

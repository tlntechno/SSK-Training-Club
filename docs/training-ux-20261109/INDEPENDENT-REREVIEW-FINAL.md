# Oberoende slutomgranskning · Training Club · 2026-11-09

**P2 är stängt inom granskad kod och Node-kontrollflöde. Det tidigare P1 förblir stängt; inga nya konkreta fynd identifierades inom detta omgranskade scope.** Detta är ett tekniskt read-only-besked, inte browser-/produktionsacceptans.

Uppdrag `task_876fc44efd98`, dispatch `ctx_a576606e21cd`; owning samordnare `term_8f6a1d70-dada-4e28-aa8a-0f36460360a3`. Ingen delegering eller implementation. Enda nya projektfilen är denna rapport; de två äldre granskningsrapporterna är oförändrade.

VALT: faktisk v2→v3-källändring, kontroll av committad/publicerad data och återhämtningsgrenar, fokuserade negativa Nodeprov samt egna kombinationsfall. SKIPPAT: implementation/release, full upprepning av tidigare byggkontroller och alla Chrome-/browser-/GUI-/providerstarter enligt uppdragets gränser.

## P2-stängning

- `TrainingApp.tsx:2457–2473` och `2557–2574` registrerar slutförd lokal save/import separat från publicerad minneskopia. En commit vars äldre render stoppas av reset försvinner därför inte ur återhämtningsbeslutet.
- `TrainingApp.tsx:2605–2635` återhämtar dessa commits **innan** normal synk återöppnas när serverreset nekas. Personlig save återläser definitionslistan och biblioteket och behåller övriga minnesdata. En importerad kopia publiceras i sin helhet via helpern vid `2538–2555`, med sin egen revisionsrelation och samma workout-/AI-/rest-state som vanlig import. Import som redan committat men väntar på UI-load fångas av samma räknare.
- De tidigare reproduktionerna ”durable B men UI/export/autosync A” passerar nu med B i minne, lagring, bibliotek, faktisk JSON-export och senare synkpayload. En senare notändring behåller det återhämtade namnet B.
- Misslyckad återläsning lämnar barriären kvar vid `2628–2630`; export spärras vid `2526`, personlig save vid `2458` och normal synk av befintlig barriär/generationskontroll. Den lagrade kopian/revisionen bevaras i de körda felproven och användaren får en reload-anvisning.

## P1-regression

Reset spärrar fortsatt normal synk och byter generation innan väntan på tidigare skrivningar. Resetpushen ger fortsatt inte den gamla minneskopian clear-revisionen. Kvitterad clear ger tom minneskopia före väntande rensning (`2577–2603`); äldre commits markeras då som överspelade. Lyckad lokal fallback återöppnar bara den tomma kopian, medan misslyckad fallback efter kvitterad clear behåller barriären (`2637–2664`).

De körda proven täcker lång rensning över autosyncens 1 400 ms, redan schemalagd gammal closure, lyckad/misslyckad inflight-push, nekad reset, explicit retry, väntande import/save och både lyckad och misslyckad lokal fallback. Ingen återupplivning av reset identifierades.

## Egna extra negativa kombinationsprov

Kört:

```sh
node /private/tmp/training-final-review-combinations.mjs
```

Exit 0. Utöver implementationens befintliga tester verifierades följande med separat formulerade förväntningar:

1. Två samtidigt väntande personliga sparningar, därefter nekad reset: båda committade definitionerna återhämtas och exporteras, samtidigt som en annan profiländring som bara finns i minnet behålls.
2. Väntande import följd av personlig save, därefter nekad reset: återhämtningen speglar den faktiska commitordningen, importerad historik och importerad revision. Export och senare autosync använder den återhämtade kopian.
3. Omvänd ordning, personlig save följd av import: samma kontroll med importens senare committade värden som förväntat slutresultat.
4. Committad import med egen revision, nekad reset och misslyckad återläsning: durable kopia/revision är oförändrad och gammal export, personlig save och autosync blockeras.

Det temporära provet återanvänder harnessen i `scripts/training-reset-tests.mjs` och lägger till dessa kombinationsfall. Aktuella TSX-AST-callbackar och riktig reconciliation exekveras; React-gränser, lagring, timers och transport är syntetiska. Det är inte riktig IndexedDB/React/browser-E2E. Inga projektkällor eller tester ändrades.

## Faktisk verifiering och kvarstående gränser

| Kontroll | Utfall |
| --- | --- |
| `node scripts/training-reset-tests.mjs` | PASS, inklusive båda tidigare P2-fallen, redan committad import, export/senare autosync och fel vid återläsning. |
| `node scripts/personal-exercise-tests.mjs` | PASS på definitions-/backup-/revisions-/CAS-proven. |
| Eget kombinationsprov ovan | PASS i samtliga fyra extra scenarier. |
| Aktuellt `SOURCE-SHA256.json` | Alla 23 filer matchade före och efter granskning/prov. |
| Förändring sedan v2 | Endast `TrainingApp.tsx` och `scripts/training-reset-tests.mjs` skiljer i implementationens manifest. |
| Två tidigare granskningsrapporter | SHA-256 oförändrade under uppdraget. |
| Homebrew Git HEAD | `68482cc0dbfcf6d3ffd4b3bbeabf0c722f1ab6db`. |
| `/opt/homebrew/bin/git diff --check` | PASS. |

Typecheck/lint/build och hela npm-testkedjans senaste PASS är tidigare samordnarevidens och har inte körts om här. Den slutliga synk-/resetrevisionens browserscenarier är fortsatt ej körda efter Chrome-pausen; äldre UI-bilder/pass från tidigare version styrker inte senare synkbeteende. Ingen live Netlify/provider, fysisk telefon, screenreader eller produktion har verifierats. Inga commits, staging, push, deploy, beroendeändringar, verkliga användardata eller hemligheter ingick.

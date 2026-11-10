# Oberoende omgranskning · Training Club · 2026-11-09

**Det ursprungliga P1-fyndet är stängt inom granskad kod och Node-kontrollflöde. Ett nytt reproducerbart P2-fynd återstår i kombinationen väntande lokal skrivning + nekad serverreset.** Detta besked är inte browser-/produktionsacceptans.

Uppdrag `task_808c7f2c05a1`, dispatch `ctx_8ef5286dd254`; owning samordnare `term_8f6a1d70-dada-4e28-aa8a-0f36460360a3`. Ingen delegering eller appfix. Enda nya projektfilen är denna rapport; första fyndrapporten har lämnats oförändrad.

VALT: oberoende läsning av faktisk v1→v2-förändring, revisions-/resetlivscykel, fokuserade Nodeprov och egna negativa kombinationsfall. SKIPPAT: implementation, release, upprepning av redan rapporterade fulla byggkontroller samt all browser-/GUI-körning enligt gällande paus.

## Ursprungligt P1: stängt

`TrainingApp.tsx:2564–2588` spärrar normal synk, byter generation, inväntar registrerade skrivningar och publicerar därefter clear. Resetens specialpush vid `699–719` ger inte längre kvarhållna gamla data den nya clear-revisionen. Efter serverkvittot sätts minneskopian till tom data innan lokal rensning väntas in. Autosyncens timeout och svarscallbackar vid `1152–1185` kontrollerar både barriär och generation.

Den ursprungliga vägen ”kvitterad clear → gamla data med clear-revision → autosync efter 1 400 ms” är därmed bruten. De körda faktiska TSX-AST-proven passerar för lång rensning, gammal schemalagd closure, lyckad/misslyckad inflight-push, nekad reset, explicit senare retry, båda lokala cleanup-fel och säker fallback. Vid misslyckad lokal fallback efter kvitterad clear förblir barriären aktiv; lyckad fallback återöppnar med tom kvitterad kopia.

## P2 · Nekad reset återupptar en äldre minneskopia efter slutförd lokal save/import

**Primär plats:** `src/components/training/TrainingApp.tsx:2590–2599`. Berörda platser: personlig save `2453–2466`, backupimport `2538–2545` och backupexport `2519–2521`.

Reset väntar korrekt på redan pågående lokal save/import. Dessa operationer kan därför **committa** sina data i IndexedDB under väntan, men deras callback returnerar sedan på generations-/barriärkontrollen utan att publicera den slutförda skrivningen i minneskopian. Om serverreset därefter nekas återöppnar catch-grenen normal synk genom att bara uppdatera revisionen i den äldre minneskopian; den återläser eller återställer inte den data som faktiskt hann committa.

Resultatet är två olika lokala kopior: exempelvis det nya personliga namnet B i IndexedDB, men gamla namnet A i övningsbiblioteket/UI och kommande autosync. En senare vanlig ändring kan autosynka A, och en ny sparning från editorn med gamla A kan skriva över det redan lyckat sparade B i IndexedDB. För backupimport kan importerad historik B ligga i IndexedDB medan UI och Export JSON fortfarande använder historik A. Meddelandet ”Your local data is unchanged” döljer denna skillnad.

### Reproduktion: personlig definition

1. Börja med synkad definition A och aktuell revision.
2. Starta save av definition B och håll den lokala skrivningen väntande.
3. Starta reset; den går in i barriären och väntar på saven.
4. Låt saven committa B. Dess callback publicerar inte B eftersom reset bytt generation.
5. Låt reset-POST nekas, exempelvis HTTP 409 eller transportfel före serverändring.
6. Kontrollera att IndexedDB har B men UI/minnesdata fortfarande A och att normal synk är återöppnad.
7. Gör en annan vanlig ändring: autosync skickar fortfarande definition A. En efterföljande save av exempelvis en loggningsanteckning från den gamla editorn skriver även tillbaka namnet A i den lokala definitionen.

Samma rotfel finns om steg 2 är en pågående backupimport med annan historik: importen committar, den gamla generationens render släpps, reset nekas och den återupptagna minneskopian/backupexporten visar den tidigare historiken.

### Egen negativ evidens

Kört:

```sh
node /private/tmp/training-rereview-pending-rejected.mjs
```

Exit 0; provet bekräftade uttryckligen de felaktiga tillstånden:

```text
REPRODUCED personal save + rejected reset: durable=Saved before rejected reset; UI=Synthetic personal raise
Later ordinary autosync still publishes the stale UI definition, while the successful local save remains invisible.
A subsequent save based on the stale editor overwrites the previously committed personal name in durable storage.
REPRODUCED import + rejected reset: durable history=imported-history; UI history=synthetic-history
```

Det temporära provet återanvänder testharnessen i `scripts/training-reset-tests.mjs` och lägger till två självständigt formulerade negativa kombinationsfall: `blockPersonalSave + failReset` respektive `blockImport + failReset`, med olika data före/efter skrivningen. Harnessen transpilierar aktuella TSX-AST-callbackar och använder riktig reconciliation; transport, React-gränser, timers och lagring är syntetiska. Det är inte riktig IndexedDB/React-E2E. Inga projektkällor/tester ändrades.

De befintliga testen täcker väntande save/import tillsammans med **lyckad** reset och nekad reset utan dessa lokala skrivningar. De passerar därför samtidigt som de två nya kombinationsfallen reproducerar felet.

### Avgränsad nästa kontroll

Återhämtningen efter nekad serverreset behöver lämna minne, övningsbibliotek, durable data och revisionsrelation samstämmiga även när en tidigare lokal skrivning hann committa under barriären. Verifiera båda kombinationsfallen, efterföljande export och vanlig autosync samt att en senare personlig redigering inte utgår från den äldre definitionen. Ingen viss implementation föreskrivs och ingen appfix har gjorts av granskaren.

## Verifiering och gränser

| Kontroll | Faktiskt utfall |
| --- | --- |
| HEAD | `68482cc0dbfcf6d3ffd4b3bbeabf0c722f1ab6db` via Homebrew Git. |
| Aktuellt `SOURCE-SHA256.json` | Alla 23 filer matchade före och efter omgranskning/prov. |
| V1→v2-källändring | Endast `TrainingApp.tsx`, `package.json` och nya `scripts/training-reset-tests.mjs` skiljer i implementationens manifest. |
| `node scripts/training-reset-tests.mjs` | PASS på implementationens befintliga negativa resetfall. |
| `node scripts/personal-exercise-tests.mjs` | PASS på definitions-/backup-/revisions-/CAS-proven. |
| Eget kombinationsprov ovan | Reproducerade P2 i båda varianter; visade även senare stale autosync och överskrivning av sparat namn. |
| `/opt/homebrew/bin/git diff --check` | PASS. |
| Första `INDEPENDENT-REVIEW.md` | SHA-256 oförändrad under detta uppdrag. |

Typecheck/lint/build och hela npm-testkedjans senaste PASS är samordnarens tidigare evidens och har inte körts om här. Ingen browser/GUI, provider, fysisk telefon, screenreader eller produktion har körts; Chrome-pausen har följts. Inga commits, staging, push, deploy, beroendeändringar, verkliga användardata eller hemligheter ingick. Senaste synk-/resetrevisionens browseracceptans förblir oprövad och är en separat känd gräns, inte det nya P2-fyndet.

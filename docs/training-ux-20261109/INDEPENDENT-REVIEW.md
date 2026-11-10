# Oberoende granskning · Training Club · 2026-11-09

**Resultat: ett konkret P1-fynd. Kandidaten behöver rättas före godkännande.** Detta är en slutförd read-only-granskning, inte ett godkännande av appen, senaste browserbeteendet eller produktion.

Uppdrag: `task_29f28cc38a10`, dispatch `ctx_91d1dd099cd5`. Ägande projektsamordnare: `term_8f6a1d70-dada-4e28-aa8a-0f36460360a3`. Granskare är avgränsad specialist; inga underagenter har startats.

VALT: oberoende läsning av faktisk diff och berörda körvägar, källidentitet, befintliga fokuserade Nodeprov samt ett nytt syntetiskt negativt prov av reset/autosync. SKIPPAT: implementation, design/release, full omkörning av redan rapporterade byggkontroller och alla browser-/GUI-starter enligt den uttryckliga Chrome-pausen. Betydande datamodell-/synkpåverkan motiverar här negativ kontroll av reset och revisionslivscykel.

## P1 · Full reset kan automatiskt återuppliva definitioner och historik

**Primär plats:** `src/components/training/TrainingApp.tsx:2532–2538`. Berörda rader: `696–701` och `1135–1162` i samma fil.

Efter en lyckad serverreset gör `pushTrainingBackup(fresh)` en revisionsuppdatering av det befintliga React-tillståndet: rad 701 behåller gamla definitioner och gammal historik och byter enbart revision. `resetLocalData` sätter därefter `lastSyncHashRef` till den tomma kopians hash, men lämnar `syncReadyRef` aktiv och gamla data i minnet medan `clearTrainingRuntimeState()` och databasradering pågår. Den nya renderingen ser därför gamla data som osynkade och planerar vanlig autosync efter 1 400 ms, nu med resetens **nya giltiga revision**.

Om runtime-/lagringsrensningen dröjer längre än detta, accepterar servern den automatiska gamla kopian: revisionskontrollen kan inte avvisa den eftersom klienten just gav de gamla definitionerna den nya revisionen. Detta kringgår därmed skyddet mot att en reset återupplivas genom autosync. Efter lokal radering/reload kan appens färska lokala kopia dessutom dra tillbaka den återupplivade serverhistoriken.

### Reproduktion

1. Utgå från en inloggad, synkad enhet med en personlig övningsdefinition, minst ett historikobjekt och revision `revision-1`.
2. Kör full reset; låt resetens POST lyckas med tom lista och tom historik, revision `revision-2`.
3. Håll den efterföljande asynkrona runtime-rensningen väntande, exempelvis service-worker-/cacherensningen, över autosyncens 1 400 ms.
4. Låt React rendera revisionsuppdateringen och låt autosyncens timeout löpa ut.
5. Servern får gamla definitioner och historik med `revision-2`, accepterar dem och publicerar dem med `revision-3`; ingen explicit copy-choice har gjorts.

### Egen negativ evidens

Kört:

```sh
node /private/tmp/training-review-reset-race.cjs
```

Utfall: exit 0, med följande verifierade observation:

```text
REPRODUCED: reset published [] at revision-2; its revision-only setData retained the old definition/history; the 1400-ms auto-sync accepted them at revision-2 and resurrected both at revision-3.
```

Provet använder TypeScript-AST för att läsa och transpilera de **aktuella** implementationerna av `pushTrainingBackup`, `resetLocalData`, `syncContentHash` och autosyncens effect ur `TrainingApp.tsx`; det kör också aktuell `reconcilePersonalExerciseSync`. Endast transport, persistens, React-tillståndsschemaläggning och runtime-rensning är syntetiska: en lyckad POST, efterföljande rendering, väntande runtime-rensning och kontrollerad timeout. Det är ett deterministiskt kontrollflödesprov av det identifierade interleavet, **inte** ett körprov i React/browser eller riktig IndexedDB/Netlify. Samtliga data är syntetiska och provfilen ligger endast i `/private/tmp`.

### Avgränsad rättningsriktning och acceptans

Samordnaren behöver spärra vanlig autosync under reset, inklusive redan schemalagda/inflight-körningar, och undvika att stämpla den kvarhållna gamla kopian med resetens revision. Skydda också misslyckad reset så tidigare lokal data och revisionsrelation förblir säkra. Ingen appfix har gjorts av granskaren.

Verifiera minst att lyckad reset består när runtime-/databasrensning hålls väntande över 1 400 ms, att ett gammalt schemalagt/inflight autosyncförsök inte kan återuppliva reseten och att nekad reset-POST lämnar lokal kopia oförändrad. Ett nytt Nodeprov kan täcka styrflödet medan browserpausen gäller; verklig browserkontroll får endast ske efter hävd paus.

## Granskad omfattning och övrigt utfall

- `GuidedWorkoutScreen`, `SavedSetFeedback`, `flow.feedbackTarget`, `WorkoutNextActions` och feedback-CSS: mål binds till entry-ID + set-ID, borttaget mål får ingen ersättare, listans hela editor ligger bakom native disclosure och öppna listeditorers tillstånd städas vid unmount. Options ligger i källstrukturen under hela titel-/badgesblocket. Ingen ytterligare konkret defekt identifierad; senaste visuella/tangentbordsbeteende har inte körts om.
- `PersonalExerciseEditor`, overridevalidering, seed/base-objekt och planner: stabilt ID, separat personlig representation, oförändrade kg/reps och assistansstöd via basnamnet. Namn/instruktioner/anteckningar ändrar inte utrustning, klassificering eller gamla set. Inga nya unilateralformler har införts. Ingen ytterligare konkret defekt identifierad.
- IndexedDB5 och import: upgrade skapar saknade stores; definitioner och reserverad revisionsrad hålls i den extra storen; import valideras före en gemensam skrivtransaktion och aborteras vid fel. Detta är källgranskning, inte ett nytt faktiskt IndexedDB-fel-/migreringsprov.
- Sync/reconciliation/server/API: skillnaden mellan saknat fält och explicit tom lista, beständig clear-revision, avvisning av stale ändrade listor, explicit copy-choice med senast läst revision, strong read/ETag-CAS, lokal enkelprocesskö/atomic rename och HTTP 409 har granskats. Serverns isolerade revisionskontroll fungerar i de körda proven; fyndet ovan gäller klientens resetlivscykel. Befintlig whole-backup-semantik för annan historik är ingen ny generell merge och har inte presenterats som sådan.

## Faktiskt körda kontroller

| Kontroll | Utfall |
| --- | --- |
| HEAD via `/opt/homebrew/bin/git rev-parse HEAD` | `68482cc0dbfcf6d3ffd4b3bbeabf0c722f1ab6db` |
| SHA-256 mot `artifacts/training-ux-20261109/SOURCE-SHA256.json` | Alla 22 egna källfiler matchade före och efter granskning/prov. |
| `node scripts/personal-exercise-tests.mjs` | PASS; gamla/nya backuper, validering, identitet/historik, seedisolering, persistent clear, gammal payload, stale/concurrent rejection samt stubbade strong-read/CAS-fel. |
| `node /private/tmp/training-review-reset-race.cjs` | Negativt scenario reproducerade P1 enligt ovan. |
| `/opt/homebrew/bin/git diff --check` | PASS. |

Typecheck/lint/build/full npm-testkedja har inte körts om; deras PASS i implementeringsrapporten är tidigare evidens. Inga riktiga provideranrop, person-/träningsdata, hemligheter, browserstarter, GUI-åtgärder, commits, staging, push eller deploy har gjorts. Enda nya projektfilen från reviewn är denna rapport; källhasharna är oförändrade.

Den slutliga synk-/revisions-/resetändringens browserscenarier är fortsatt **ej körda** efter Chrome-pausen. Tidigare UI-bilder och den tidigare device-only-versionens passerande browserprov styrker inte den senare synkrevisionen. Ingen live Netlify, fysisk telefon eller screenreader har verifierats; dessa kända gränser är separata från det konkreta P1-fyndet.

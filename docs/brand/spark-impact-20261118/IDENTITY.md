# SPARK — Controlled Impact

Visuell riktning godkänd av användaren · vektororiginal och lokal appimplementation levererade 2026-11-18.

## Idé

Spark som i en kick: ögonblicket när avsikt blir rörelse. Identiteten kombinerar fysisk kraft med lugn precision. Appen hjälper dig att välja rätt insats för kroppen idag; märket står för riktad energi.

**Kärnrad:** Kraft i rätt ögonblick.

## Symbol och ordmärke

Ett kompakt, asymmetriskt träffmärke. En tung framåtriktad form möter ett tydligt negativt snitt och ett fåtal kraftiga fragment. Det ska kännas som ett avtryck av kraft, med en enkel silhuett. Samma symbol används på appikon, ordmärke och material.

SPARK sätts i tung versal grotesk med optisk kerning och diskret skurna terminaler. Skärningarna återkommer i symbolen. Neutral sans serif i gränssnittet; systemfont är fortsatt ett praktiskt val för appen. Bildens bokstavsformer är en visuell riktning, inte en levererad font.

## Färger från appens nuvarande palette.css

| Roll | Namn | Hex |
| --- | --- | --- |
| Bakgrund | Carbon | #110F0D |
| Kort | Surface | #191613 |
| Text / enfärgstryck | Chalk | #F2ECE4 |
| Identitet / primär handling | Ember | #F59A5C |
| Text på Ember | Dark ink | #241004 |

Låt mörka ytor dominera. Använd Ember som koncentrerad energi i symbol och huvudsaklig handling. Befintliga semantiska färger för återhämtning, varning och smärta behåller sina betydelser.

## Användning

- Appikon: en stor centrerad symbol på Carbon eller Ember. Ingen text. Plattformen sköter hörnmasken.
- Sidhuvud: symbol och SPARK, med lugn yta runt låsningen.
- Monokromt: symbolen ska fungera helt i svart eller benvitt.
- Preliminär frizon: minst en fjärdedel av symbolens bredd. Slutlig frizon och minsta storlek fastställs efter vektorisering och småskaliga prov.
- Träningsvyn: håll varumärket lugnt så att nästa handling och träningsdata förblir tydliga.

## Röst

Kort, rak, trygg. Kraft utan överdriven aggressivitet. Exempel: ”Dags att köra.”, ”Stabilt. Nästa set.” och ”Lättare idag. Starkare över tid.” Ingen skam kring vila och inga löften om maximal prestation varje dag.

## Underlag och leverans

Granskat: AGENTS.md, docs/CONTEXT.md, docs/decisions.md, aktuell src/components/training/palette.css, befintliga Spark-SVG-förslag samt sparade mobilbilder från docs/pwa-fixes-20261116. Mobilbilderna visar tidigare grön färgsättning; den aktuella källans Ember-färger styr detta förslag. docs/DESIGN.md saknas. Ingen liveapp eller fysisk telefon har kontrollerats i detta designuppdrag.

Genererat med det inbyggda imagegen-verktyget:

- `spark-identity-board.png`: identitetstavla, 1536 × 1024 px. Exakt prompt i PROMPT.txt.
- `spark-impact-transparent.png`: separat mörk symbol, 1254 × 1254 px, transparent PNG. Exakt redigeringsprompt i ICON-PROMPT.txt.

Telefonvyn är en konceptmockup. Tavlan och symbolen är rasteroriginal; de är visuellt granskade men inte separerade vektororiginal eller produktionsfärdiga appikoner. Vektorisering, optisk finjustering och storleksprov återstår när riktningen väljs. PNG-symbolens alfakanal har kontrollerats separat.

## Vektorleverans

Användaren bad efter tavlan om vektororiginal och att allt tidigare innehåll i `public/brand/spark` skulle ersättas.
Symbolen är omritad som fyra rena polygonbanor. SPARK är optiskt omritat med raka linjer och Bézierkurvor, med
utskurna bokstavsöppningar. Detta är normaliserade vektororiginal baserade på rasterförslaget, inte en pixelidentisk spårning.

Leverans: 12 SVG-original och 11 PNG-exporter samt README i `public/brand/spark`. Symbol, ordmärke och horisontell
logotyp finns i Carbon, Chalk och Ember. Appikoner finns med Carbon- och Ember-bakgrund och rasterstorlekar
180/192/512/1024. Favicons finns som SVG och 16/32/48 PNG. Inga SVG-filer kräver bilder eller installerade typsnitt.

Vektorerna renderades med Sharp och granskades visuellt i `vector-preview.png`: ljus/mörk logotyp, separata delar,
appikoner och faviconstorlekar. Ingen förändring av appgränssnittet gjordes, så denna kontroll avser levererade
grafikfiler; fysisk hemskärmsinstallation är inte testad.

Alla 153 tidigare filer i public-katalogen arkiverades i `previous-experiments.zip` före ersättning.
Ny reproducerbar generator: `scripts/brand/generate-spark-impact.mjs`. Den äldre experimentgeneratorn finns kvar
utanför public-katalogen, men ska inte köras. Efterföljande appimplementation på användarens begäran dokumenteras i IMPLEMENTATION.md.

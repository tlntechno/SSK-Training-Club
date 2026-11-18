# SPARK — Controlled Impact

Vektororiginal · 2026-11-18

Alla SVG-filer innehåller riktiga banor med explicit färg, transparent bakgrund och viewBox. Inga inbäddade bilder, externa resurser eller typsnitt krävs. Bokstäverna är specialritade konturer, inte en font. SVG-originalen är optiskt omritade från den godkända identitetstavlan, inte en pixelidentisk automatisk spårning.

## Välj fil

| Fil | Användning |
| --- | --- |
| `spark-logo-{carbon,chalk,ember}.svg` | Symbol + SPARK, horisontell logotyp |
| `spark-symbol-{carbon,chalk,ember}.svg` | Fristående symbol |
| `spark-wordmark-{carbon,chalk,ember}.svg` | Fristående SPARK-ordmärke |
| `spark-app-icon-{carbon,ember}.svg` | Kvadratisk appikon med heltäckande bakgrund |
| `spark-app-icon-{carbon,ember}-{180,192,512,1024}.png` | Rasterexporter för plattformar som kräver PNG |
| `spark-favicon.svg`, `spark-favicon-{16,32,48}.png` | Ember-symbol med transparent bakgrund |

Carbon #110F0D används på ljusa ytor; Chalk #F2ECE4 på mörka; Ember #F59A5C som accent. Appikonens namn avser bakgrundsfärgen. SVG-filerna har tillgängligt namn via title.

Frizon: minst 25% av symbolens synliga bredd utanför symbolen/logotypen i layout. Filernas viewBox innehåller bara en liten teknisk marginal; lägg till frizonen vid placering. Rekommenderad minsta logotypbredd: 120 CSS-px. Fristående symbol: 24 CSS-px; särskilda faviconexporter finns för mindre storlekar. Behåll proportionerna och lägg inte till skuggor, konturer eller gradienter. Appikonerna saknar inbakade rundade hörn; plattformen sköter maskningen. Symbolen ryms inom maskable-ikonens centrala säkerhetscirkel.

Originalgeometri och reproducerbara PNG-exporter: `scripts/brand/generate-spark-impact.mjs` från projektroten. Kör inte den äldre `generate-spark-brand.mjs`, som återskapar tidigare experiment.

Identitetstavla, promptar och granskad vektorförhandsvisning finns i `docs/brand/spark-impact-20261118/`. Tidigare kataloginnehåll är undanlagt i `previous-experiments.zip` där. Identiteten är nu också inkopplad lokalt i appens navigation, inloggning, laddningsvyer, metadata, manifest och offline-cache; se IMPLEMENTATION.md i dokumentationsmappen.

# Adaptive Training Coach Product Rules

## Core loop

The app exists for one user and has one main loop:

1. How does my body feel today?
2. Generate today’s plan from readiness, recent training, same-day sessions,
   current cycle, fatigue, cardio, recovery, and goals.
3. Log what actually happened.
4. Adapt the next recommendation.

Everything else supports this loop.

## User

The app is for a male user in his early 30s, almost 2 meters tall, around 112
kg, fairly muscular, estimated 20–30% body fat.

Main goals:

- Get stronger
- Improve health
- Reduce belly fat
- Maintain or slightly improve muscle
- Keep cardio capacity
- Train consistently
- Get variation and guidance
- Avoid bodybuilding-first programming

Preferences:

- Strength training
- Running 2x/week
- Crosstrainer after gym
- Sauna after gym
- Short cold showers/contrast sometimes
- Sometimes two training sessions in one day
- ADD-friendly low-friction UX

## Product rules

This is not a generic SaaS app. Do not optimize for broad onboarding. Optimize
for this user’s daily training decisions.

Dashboard should become Today:

- Check-in
- Recommendation
- Generate/update plan
- Start/continue/log session
- Completed today
- This week
- Current cycle

## Multi-session days

The app must support morning and afternoon/evening sessions on the same day. A
later session must consider earlier sessions that day. A later session works
other muscle groups than earlier ones that day; it is lighter only after a very
hard earlier session or when the user asks.

## Long-term training

Support cycles:

- Strength Cut / Recomp
- Strength Intensification
- Hypertrophy Support
- Explosive / Athletic
- Endurance / Work Capacity
- Deload / Recovery

Switching blocks should not fully abandon other qualities. Strength exposure
should remain present unless deload or injury/pain says otherwise.

## AI rules

AI is the primary planning experience. Deterministic coaching supplies shared
safety limits and a reliable fallback, not a requirement to copy the prebuilt
workout. Send the same explicit planning limits used by local validation to AI.
AI may personalize exercise selection, session identity, order, sets, reps,
effort, and rest within those limits. AI must not
silently save changes. AI must not override pain/fatigue/safety constraints. AI
must not invent completed sets. AI must not recommend aggressive progression
when readiness is low. AI output must be structured and locally validated. No
real AI calls in E2E tests. Keep readable rejected drafts visible for review.
Time and total-volume tradeoffs may offer explicit manual selection; pain,
illness, recovery, and unsafe-load conflicts must remain review-only. Never
hide a usable AI draft because nullable fields or review metadata differ from
local representation.

## UX rules

No unlabeled numeric fields. No internal/debug copy. No "V3" or "rules
suggestion" in user-facing UI. The user should always know:

- what to do now
- why
- how hard
- what to avoid
- how to log it

Mobile gym usability matters more than dashboard density.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN ORCA PROJECT COORDINATION v2 -->
## Projektsamordning och rapportering

Denna aktuella samordningsregel ersätter endast äldre regler om vem som startar,
bokför och namnger specialister och vem som rapporterar till användaren. Övriga
projektregler, modellval, filägarskap, behörigheter och GUI-förbud gäller oförändrat.
En projektsamordnare får välja, starta, namnge, följa upp och avsluta avgränsade
specialistuppdrag inom redan godkänt projektomfång. Specialister får inte delegera
eller skapa underteam; ingen ytterligare samordnarnivå tillkommer.

Läs rollkontrakt i /Users/pthzxe/orca/control-center/team/roles.json och metoden i
/Users/pthzxe/orca/control-center/team/skills/jarvis-project-routing/SKILL.md. Startande samordnare
reserverar före start och binder kvitto i gemensam team/slots.py med stabil egen
project:<projekt-id>-ägare och samma --project-id. Samordnaren ansvarar för exakt
filägarskap, verifierat handle, namngivning/återläsning och verkliga avslutskvitton.
Okänd start/liveness behåller reservationen. Bevara befintliga uppdrag, ID:n och
callbacks; byt inte ägare, starta om eller flytta pågående arbete för denna regel.
Använd stödd lokal helper-routing och egen mailbox; läs inte Jarvis Run-inbox.

Specialister rapporterar internt endast till sin projektsamordnare. Samordnaren
sammanfattar meningsfulla resultat, blockerare och användarbeslut endast till Jarvis.
Bara Jarvis skickar användarrapporter och initierar OS-/ljudnotiser. Inga extra
commentary/final-sammanfattningar, egna notiser eller samma rapport till både
samordnare och Jarvis. Behåll ask/reply/worker_done, callbacks och obligatoriska
plattformsgodkännanden. Läs /Users/pthzxe/orca/control-center/team/workflows/reporting.md.
Instruktioner stänger inte av Orcas automatiska notiser: använd endast verifierat
stött snävt filter, aldrig global muting som tystar Jarvis eller callbacks.
<!-- END ORCA PROJECT COORDINATION v2 -->

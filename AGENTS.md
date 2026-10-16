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
later session must consider earlier sessions that day. Default second-session
recommendation should usually be conservative unless readiness and training
history justify more.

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

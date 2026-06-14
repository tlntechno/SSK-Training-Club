# AGENTS.md

## Product identity

This app is Adaptive AI Training Coach: a local-first, mobile-first PWA for
strength, cardio, recovery, sauna/cold exposure, readiness, and adaptive
training guidance.

## Non-negotiable architecture

The deterministic coach is the source of truth. AI is an assistant only.

AI may refine wording, explain reasoning, and propose conservative edits. AI
must never bypass safety rules, pain flags, fatigue zones, or user review. AI
must never silently save changes. AI must never invent completed sets.

## Testing rules

Playwright E2E tests are required for user-critical flows. E2E tests must not
call the real OpenAI API. Mock /api/training/coach in E2E tests. Unit-test pure
logic in planner/adaptiveCoach/aiCoach. Before claiming done, run typecheck,
unit tests, e2e tests, and build where available.

## UX rules

Mobile-first. Gym-friendly. Fast logging. Minimal typing. Large touch targets.
Dark mode friendly. A user should be able to log a normal set in under 3 taps.
Do not make the app feel like a spreadsheet.

## Training rules

The user’s main goal is strength, health, fat loss, and consistency. Do not
optimize primarily for bodybuilding size. During a cut, prioritize strength
preservation, enough accessory volume, and manageable fatigue. Most cardio
should be easy/moderate. Only one hard conditioning session per week by default.
Avoid hard cardio collisions with heavy lower-body days. Sauna/cold exposure is
recovery tracking, not magic.

## Safety rules

This is not medical advice. Pain flags matter. Dizziness, chest pain, severe
pain, unusual symptoms, or heat/cold intolerance should trigger conservative
guidance. Short cold showers under 1 minute should not trigger exaggerated
warnings. Long aggressive cold exposure immediately after priority
strength/hypertrophy sessions may receive a cautious note.

## Data rules

Local-first IndexedDB persistence. No demo data should auto-load for new users.
Import/export backup compatibility must be preserved. No API keys in browser
code.

# SSK Training Club

Custom Next.js website for Södertälje SK Training Club.

## Development

```bash
npm install
npm run dev
```

## Environment

Copy `.env.example` to `.env.local` and fill in:

- `INSTAGRAM_ACCESS_TOKEN`
- `INSTAGRAM_USER_ID`
- `CONTACT_EMAIL`
- optional `SMTP_*` values for production email delivery

When Instagram credentials are missing, the site renders curated fallback posts. In development, the membership form logs email payloads if SMTP is not configured.

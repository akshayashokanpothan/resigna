# modules/jobs

**Status:** Phase 3, built 29 Nov 2026.

Background jobs on [Inngest](https://www.inngest.com) (decision AI2). Each job has a row in `background_jobs` (migration 0012) that the app shows and that keeps it idempotent; Inngest runs it with retries and keeps a run log.

| Job              | Event                     | Handler                                                |
| ---------------- | ------------------------- | ------------------------------------------------------ |
| `extract_source` | `research/source.extract` | `modules/research/extraction/run-extraction.server.ts` |

AI tasks (`ai_task`) and call imports (`import`) become new job kinds on the same runner in Phase 4.

## Runners

- **Inngest** when `INNGEST_EVENT_KEY` (or `INNGEST_DEV` locally) and `SUPABASE_SECRET_KEY` are set. Functions are served at `/api/inngest`, which the proxy leaves public because Inngest signs every request (`INNGEST_SIGNING_KEY`).
- **Inline** otherwise: the job runs inside the request with the signed-in user's client, so RLS still applies. This keeps Beta and local development working before Inngest is set up.

## Setup (once)

1. Create a free Inngest account and an app for Resigna.
2. In Vercel, add `INNGEST_EVENT_KEY`, `INNGEST_SIGNING_KEY` and `SUPABASE_SECRET_KEY` (Supabase → Project Settings → API keys → secret key) to Preview and Production.
3. In Inngest, sync the app at `https://<app host>/api/inngest` (or install the Inngest Vercel integration, which syncs every deploy).

Local: `npx inngest-cli@latest dev -u http://localhost:3000/api/inngest` and `INNGEST_DEV=1`.

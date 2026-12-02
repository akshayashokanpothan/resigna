# Integrations

Phase 7 (roadmap): Resigna working where teams already work.

## 7a: API and plugin sign-in

- **`/api/v1`** (routes in `app/api/v1`): projects, studies, themes, observations, quotes,
  insights, artifacts and a change feed, plus the plugin's writes (move an observation
  between themes, rename a theme, add a draft theme or observation). See `docs/api/v1.md`.
- **Every call runs as the token's owner through RLS.** `server/http.server.ts` checks the
  bearer token with `api_authenticate()` (migration 0023), then calls Supabase with a JWT for
  that person that lives five minutes (`server/jwt.server.ts`). The API can never see more
  than the app does. Consent rules live in the database (`api_quotes()`).
- **Tokens:** personal access tokens in Settings → Integrations (read, or read and write;
  revocable; optional expiry) and plugin tokens from the device-code sign-in
  (`/api/v1/auth/device`, approve at `/connect/<code>`, poll `/api/v1/auth/token`).
  Only a SHA-256 hash of a token is stored.

Server-only code is in `server/` and is imported by route files directly, never through
`index.ts` (which is for the browser).

### Configuration

`RESIGNA_API_JWT_KEY` (server only) signs the short-lived JWTs. Supabase must trust it:

- **Production / preview:** a private JWK (ES256) generated with
  `supabase gen signing-key --algorithm ES256`, imported into Supabase → Project Settings →
  JWT Keys as a **standby** key, and the same JSON pasted into the Vercel env var.
- **Local / CI:** the local stack's JWT secret (`JWT_SECRET` from `supabase status -o env`).

Without it, `/api/v1` answers `503 not_configured` and the rest of the app is unaffected.

## 7d: Meeting imports (Google Meet, Zoom, Microsoft Teams)

- **Connect** in Settings → Integrations → Meeting recordings. `meetings/` holds the code:
  `providers.ts` (pure: sign-in addresses, token handling, turning each provider's answers into
  meetings and Google's transcript entries into WebVTT), `meetings.server.ts` (the calls),
  `import.server.ts` (meeting → source), and the browser side (`client.ts`, `use-meetings.ts`,
  `MeetingImportPanel.tsx`).
- **Tokens never touch a table or the browser.** Migration 0026 keeps them in Supabase Vault;
  `meeting_connection_save / _tokens / _store_tokens` work only for the owner, and the `_admin`
  versions only for the service role (the daily job). Disconnecting deletes the secret.
- **Import:** Add source → From a meeting lists the last 30 days (Google keeps transcripts 30
  days). Each meeting is a source keyed by `(project, external_provider, external_id)`
  (`google_meet`, `zoom`, `microsoft_teams`), so importing it again updates the transcript and
  reads it again instead of adding a copy. Unchanged transcripts are left alone. Transcripts are
  stored as WebVTT, so speakers and times come through the existing extraction.
- **Daily import (optional):** per connection, a project, study and title filter.
  `/api/cron/meeting-imports` runs once a day (Vercel Cron, `vercel.json`), checks
  `Authorization: Bearer $CRON_SECRET`, and imports new meetings with a finished transcript
  (up to 20 per account per day), skipping ones already imported. It only imports into projects
  the owner still belongs to.
- **Scopes:** Google `meetings.space.readonly` (Meet REST API; no Drive access), Zoom
  `cloud_recording:read` and `user:read` (set on the Zoom app), Microsoft Graph delegated
  `OnlineMeetingTranscript.Read.All`, `OnlineMeetings.Read`, `User.Read`, `offline_access`.
  Many companies need an admin to approve the Microsoft app before people can connect it.

### Configuration

| Variable                                               | What                                                   |
| ------------------------------------------------------ | ------------------------------------------------------ |
| `GOOGLE_OAUTH_CLIENT_ID`, `GOOGLE_OAUTH_CLIENT_SECRET` | Google Cloud OAuth client (web), Meet REST API enabled |
| `ZOOM_CLIENT_ID`, `ZOOM_CLIENT_SECRET`                 | Zoom Marketplace general app (user-managed OAuth)      |
| `MICROSOFT_CLIENT_ID`, `MICROSOFT_CLIENT_SECRET`       | Microsoft Entra app registration (multitenant)         |
| `CRON_SECRET`, `SUPABASE_SECRET_KEY`                   | Daily import only                                      |

Redirect URI for each: `<NEXT_PUBLIC_APP_URL>/api/integrations/meetings/<google|zoom|microsoft>/callback`.
A provider without its keys shows "not set up yet" and nothing else changes.

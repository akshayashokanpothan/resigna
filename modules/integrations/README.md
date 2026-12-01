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

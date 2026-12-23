import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { env } from '@/config/env';
import {
  LOOKBACK_DAYS,
  PROVIDERS,
  googleEntriesToVtt,
  googleMeetings,
  googleSpeakers,
  googleUpcoming,
  needsRefresh,
  parseStoredTokens,
  redirectUri,
  sortMeetings,
  teamsMeetings,
  tokensFromResponse,
  zoomMeetings,
  type AccountProvider,
  type MeetingProvider,
  type MeetingSummary,
  type StoredTokens,
  type UpcomingMeeting,
} from './providers';

/**
 * Talking to Google, Zoom and Microsoft for meeting imports (Phase 7d).
 * Every call uses the connection owner's own sign-in; tokens are read from and
 * written back to Vault through the 0026 functions.
 */

type Json = Record<string, unknown>;

/** The person has to sign in to the provider again (revoked or expired). */
export class ReconnectError extends Error {}
/** The provider app isn't set up on this server (Vercel env vars missing). */
export class NotConfiguredError extends Error {}

export function providerCredentials(provider: AccountProvider): { id: string; secret: string } {
  const names = PROVIDERS[provider].env;
  const id = process.env[names.id];
  const secret = process.env[names.secret];
  if (!id || !secret) {
    throw new NotConfiguredError(
      `${PROVIDERS[provider].meetingLabel} isn't set up on this server yet.`,
    );
  }
  return { id, secret };
}

export function providerConfigured(provider: AccountProvider): boolean {
  const names = PROVIDERS[provider].env;
  return Boolean(process.env[names.id] && process.env[names.secret]);
}

async function tokenRequest(
  provider: AccountProvider,
  body: Record<string, string>,
): Promise<Json> {
  const { id, secret } = providerCredentials(provider);
  const headers: Record<string, string> = { 'Content-Type': 'application/x-www-form-urlencoded' };
  const form = new URLSearchParams(body);
  if (provider === 'zoom') {
    headers.Authorization = `Basic ${Buffer.from(`${id}:${secret}`).toString('base64')}`;
  } else {
    form.set('client_id', id);
    form.set('client_secret', secret);
  }
  // Miro reads the token request from the query string, not the body.
  const res =
    provider === 'miro'
      ? await fetch(`${PROVIDERS.miro.tokenUrl}?${form.toString()}`, { method: 'POST' })
      : await fetch(PROVIDERS[provider].tokenUrl, { method: 'POST', headers, body: form });
  const json = (await res.json().catch(() => ({}))) as Json;
  if (!res.ok) {
    const code = typeof json.error === 'string' ? json.error : `http_${res.status}`;
    if (code === 'invalid_grant' || res.status === 400 || res.status === 401) {
      throw new ReconnectError(`${PROVIDERS[provider].label} sign-in expired (${code}).`);
    }
    throw new Error(`${PROVIDERS[provider].label} token request failed (${code}).`);
  }
  return json;
}

export async function exchangeCode(provider: AccountProvider, code: string): Promise<StoredTokens> {
  const json = await tokenRequest(provider, {
    grant_type: 'authorization_code',
    code,
    redirect_uri: redirectUri(env.NEXT_PUBLIC_APP_URL, provider),
  });
  return tokensFromResponse(json, Date.now());
}

async function refresh(provider: AccountProvider, tokens: StoredTokens): Promise<StoredTokens> {
  if (!tokens.refreshToken) throw new ReconnectError('Sign in again to keep importing.');
  const body: Record<string, string> = {
    grant_type: 'refresh_token',
    refresh_token: tokens.refreshToken,
  };
  if (provider === 'microsoft') body.scope = PROVIDERS.microsoft.scopes.join(' ');
  const json = await tokenRequest(provider, body);
  return tokensFromResponse(json, Date.now(), tokens);
}

async function getJson(url: string, token: string, provider: AccountProvider): Promise<Json> {
  const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
  if (res.status === 401) throw new ReconnectError(`${PROVIDERS[provider].label} sign-in expired.`);
  if (res.status === 403) {
    throw new Error(
      provider === 'microsoft'
        ? 'Microsoft refused access to meeting transcripts. Your organisation’s admin may need to approve Resigna once.'
        : `${PROVIDERS[provider].label} refused access to recordings.`,
    );
  }
  if (!res.ok) {
    // Say why, when the provider does (Google: { error: { message } }).
    const body = (await res.json().catch(() => ({}))) as Json;
    const err = body.error as Json | string | undefined;
    const why = typeof err === 'string' ? err : typeof err?.message === 'string' ? err.message : '';
    throw new Error(
      `${PROVIDERS[provider].label} answered ${res.status}${why ? `: ${why.slice(0, 160)}` : ''}.`,
    );
  }
  return (await res.json()) as Json;
}

async function getText(url: string, token: string, provider: AccountProvider): Promise<string> {
  const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
  if (res.status === 401) throw new ReconnectError(`${PROVIDERS[provider].label} sign-in expired.`);
  if (!res.ok) throw new Error(`Could not download the transcript (${res.status}).`);
  return res.text();
}

/** Who signed in: the account id, email and name to show. */
export async function fetchAccount(
  provider: AccountProvider,
  token: string,
): Promise<{ id: string; email: string | null; name: string | null }> {
  if (provider === 'google') {
    const j = await getJson('https://openidconnect.googleapis.com/v1/userinfo', token, provider);
    return {
      id: String(j.sub ?? ''),
      email: (j.email as string) ?? null,
      name: (j.name as string) ?? null,
    };
  }
  if (provider === 'linear') {
    const res = await fetch('https://api.linear.app/graphql', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        query: '{ viewer { id name email organization { name } } }',
      }),
    });
    if (res.status === 401) throw new ReconnectError('Linear sign-in expired.');
    if (!res.ok) throw new Error(`Linear answered ${res.status}.`);
    const viewer = (((await res.json()) as Json).data as Json | undefined)?.viewer as
      Json | undefined;
    const org = (viewer?.organization as Json | undefined)?.name;
    return {
      id: String(viewer?.id ?? ''),
      email: (viewer?.email as string) ?? null,
      name: [viewer?.name, org].filter((v) => typeof v === 'string' && v).join(' · ') || null,
    };
  }
  if (provider === 'miro') {
    // The token's own details: who signed in, and the Miro team it is for.
    const j = await getJson('https://api.miro.com/v1/oauth-token', token, provider);
    const user = (j.user ?? {}) as Json;
    const team = (j.team ?? {}) as Json;
    const name = [user.name, team.name].filter((v) => typeof v === 'string' && v).join(' · ');
    return {
      id: [user.id, team.id].filter((v) => v != null && v !== '').join(':'),
      email: null,
      name: name || null,
    };
  }
  if (provider === 'zoom') {
    const j = await getJson('https://api.zoom.us/v2/users/me', token, provider);
    const name =
      (j.display_name as string | undefined) ??
      [j.first_name, j.last_name].filter(Boolean).join(' ');
    return { id: String(j.id ?? ''), email: (j.email as string) ?? null, name: name || null };
  }
  const j = await getJson('https://graph.microsoft.com/v1.0/me', token, provider);
  return {
    id: String(j.id ?? ''),
    email: ((j.mail ?? j.userPrincipalName) as string) ?? null,
    name: (j.displayName as string) ?? null,
  };
}

// ── Connections ────────────────────────────────────────────────────────────────

export interface ConnectionRow {
  id: string;
  user_id: string;
  provider: AccountProvider;
  account_id: string;
  status: string;
  auto_project_id: string | null;
  auto_study_id: string | null;
  auto_title_filter: string | null;
}

/**
 * A valid access token for a connection, refreshed and saved when needed.
 * `admin`: the daily job (service-role client), which uses the _admin functions.
 */
export async function accessToken(
  supabase: SupabaseClient,
  connection: Pick<ConnectionRow, 'id' | 'provider'>,
  admin = false,
): Promise<string> {
  const read = admin ? 'meeting_connection_tokens_admin' : 'meeting_connection_tokens';
  const store = admin ? 'meeting_connection_store_tokens_admin' : 'meeting_connection_store_tokens';
  const { data, error } = await supabase.rpc(read, { p_id: connection.id });
  if (error || typeof data !== 'string') throw new Error('Could not read this connection.');
  const tokens = parseStoredTokens(data);
  if (!needsRefresh(tokens, Date.now())) return tokens.accessToken;
  try {
    const fresh = await refresh(connection.provider, tokens);
    await supabase.rpc(store, { p_id: connection.id, p_tokens: JSON.stringify(fresh) });
    return fresh.accessToken;
  } catch (e) {
    if (e instanceof ReconnectError) {
      await supabase.rpc(store, {
        p_id: connection.id,
        p_tokens: null,
        p_status: 'needs_reconnect',
        p_error: e.message,
      });
    }
    throw e;
  }
}

// ── Meetings and transcripts ───────────────────────────────────────────────────

function since(days = LOOKBACK_DAYS): Date {
  return new Date(Date.now() - days * 86_400_000);
}

const day = (d: Date) => d.toISOString().slice(0, 10);

/**
 * Google Meet conference records from the last 30 days. Asks Google to filter by
 * start time; if Google rejects the filter (400), lists everything and filters here.
 */
async function googleRecords(token: string, provider: MeetingProvider): Promise<Json[]> {
  const from = since();
  const list = async (filter: string | null) => {
    const records: Json[] = [];
    let page: string | null = null;
    do {
      const q = new URLSearchParams({ pageSize: '100' });
      if (filter) q.set('filter', filter);
      if (page) q.set('pageToken', page);
      const j = await getJson(
        `https://meet.googleapis.com/v2/conferenceRecords?${q}`,
        token,
        provider,
      );
      records.push(...((j.conferenceRecords as Json[] | undefined) ?? []));
      page = typeof j.nextPageToken === 'string' ? j.nextPageToken : null;
    } while (page && records.length < 300);
    return records;
  };
  try {
    return await list(`start_time>="${from.toISOString().replace(/\.\d{3}Z$/, 'Z')}"`);
  } catch (e) {
    if (
      e instanceof ReconnectError ||
      !(e instanceof Error) ||
      !e.message.includes('answered 400')
    ) {
      throw e;
    }
    const all = await list(null);
    return all.filter((r) => {
      const t = Date.parse(String(r.startTime ?? ''));
      return Number.isFinite(t) && t >= from.getTime();
    });
  }
}

/** Google Meet calls on the primary calendar in the next 14 days, soonest first. */
export async function listUpcomingGoogle(token: string): Promise<UpcomingMeeting[]> {
  const q = new URLSearchParams({
    timeMin: new Date().toISOString(),
    timeMax: new Date(Date.now() + 14 * 86_400_000).toISOString(),
    singleEvents: 'true',
    orderBy: 'startTime',
    maxResults: '50',
  });
  const j = await getJson(
    `https://www.googleapis.com/calendar/v3/calendars/primary/events?${q}`,
    token,
    'google',
  );
  return googleUpcoming(j);
}

/** Meetings from the last 30 days, newest first. */
export async function listMeetings(
  provider: MeetingProvider,
  token: string,
): Promise<MeetingSummary[]> {
  if (provider === 'google') {
    const records = await googleRecords(token, provider);
    const transcripts = new Map<string, Json[]>();
    await Promise.all(
      records.map(async (r) => {
        const name = r.name as string;
        try {
          const j = await getJson(
            `https://meet.googleapis.com/v2/${name}/transcripts`,
            token,
            provider,
          );
          transcripts.set(name, (j.transcripts as Json[] | undefined) ?? []);
        } catch (e) {
          // One meeting Google won't answer for should not hide the others.
          if (e instanceof ReconnectError) throw e;
          transcripts.set(name, []);
        }
      }),
    );
    return sortMeetings(googleMeetings(records, transcripts));
  }

  if (provider === 'zoom') {
    const meetings: MeetingSummary[] = [];
    let page = '';
    do {
      const q = new URLSearchParams({ from: day(since()), to: day(new Date()), page_size: '300' });
      if (page) q.set('next_page_token', page);
      const j = await getJson(`https://api.zoom.us/v2/users/me/recordings?${q}`, token, provider);
      meetings.push(...zoomMeetings(j));
      page = typeof j.next_page_token === 'string' ? j.next_page_token : '';
    } while (page && meetings.length < 600);
    return sortMeetings(meetings);
  }

  const me = await getJson('https://graph.microsoft.com/v1.0/me?$select=id', token, provider);
  const transcripts: Json[] = [];
  let url: string | null =
    `https://graph.microsoft.com/v1.0/me/onlineMeetings/getAllTranscripts(meetingOrganizerUserId='${encodeURIComponent(
      String(me.id),
    )}',startDateTime=${since().toISOString()})`;
  while (url && transcripts.length < 300) {
    const j: Json = await getJson(url, token, provider);
    transcripts.push(...((j.value as Json[] | undefined) ?? []));
    url = typeof j['@odata.nextLink'] === 'string' ? (j['@odata.nextLink'] as string) : null;
  }
  const subjects = new Map<string, string>();
  const meetingIds = [...new Set(transcripts.map((t) => t.meetingId as string).filter(Boolean))];
  await Promise.all(
    meetingIds.map(async (id) => {
      try {
        const m = await getJson(
          `https://graph.microsoft.com/v1.0/me/onlineMeetings/${encodeURIComponent(id)}?$select=subject`,
          token,
          provider,
        );
        if (typeof m.subject === 'string' && m.subject) subjects.set(id, m.subject);
      } catch {
        // The title is a nicety; the transcript is what matters.
      }
    }),
  );
  return sortMeetings(teamsMeetings(transcripts, subjects));
}

/** The meeting's transcript as WebVTT, with speakers. */
export async function fetchTranscript(
  provider: MeetingProvider,
  token: string,
  meeting: MeetingSummary,
): Promise<string> {
  if (!meeting.ref || meeting.transcript !== 'ready') {
    throw new Error('This meeting has no transcript yet.');
  }
  if (provider === 'zoom') return getText(meeting.ref, token, provider);

  if (provider === 'microsoft') {
    const [meetingId, transcriptId] = meeting.ref.split('/');
    return getText(
      `https://graph.microsoft.com/v1.0/me/onlineMeetings/${encodeURIComponent(
        meetingId!,
      )}/transcripts/${encodeURIComponent(transcriptId!)}/content?$format=text/vtt`,
      token,
      provider,
    );
  }

  // Google: entries (paged) plus participant names.
  const transcriptName = meeting.ref;
  const record = transcriptName.split('/transcripts/')[0]!;
  const entries: Json[] = [];
  let page: string | null = null;
  do {
    const q = new URLSearchParams({ pageSize: '100' });
    if (page) q.set('pageToken', page);
    const j = await getJson(
      `https://meet.googleapis.com/v2/${transcriptName}/entries?${q}`,
      token,
      provider,
    );
    entries.push(...((j.transcriptEntries as Json[] | undefined) ?? []));
    page = typeof j.nextPageToken === 'string' ? j.nextPageToken : null;
  } while (page && entries.length < 20_000);
  const participants: Json[] = [];
  page = null;
  do {
    const q = new URLSearchParams({ pageSize: '100' });
    if (page) q.set('pageToken', page);
    const j = await getJson(
      `https://meet.googleapis.com/v2/${record}/participants?${q}`,
      token,
      provider,
    );
    participants.push(...((j.participants as Json[] | undefined) ?? []));
    page = typeof j.nextPageToken === 'string' ? j.nextPageToken : null;
  } while (page && participants.length < 1000);
  return googleEntriesToVtt(entries, googleSpeakers(participants), meeting.startedAt);
}

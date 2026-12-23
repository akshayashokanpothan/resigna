/**
 * Meeting imports (Phase 7d): Google Meet, Zoom and Microsoft Teams.
 *
 * Pure helpers, free of network and secrets so they can be tested: where each
 * provider signs people in, and how its answers become meetings and
 * transcripts. The calls themselves are in meetings.server.ts.
 */

export type MeetingProvider = 'google' | 'zoom' | 'microsoft';

export const MEETING_PROVIDERS: MeetingProvider[] = ['google', 'zoom', 'microsoft'];

export function isMeetingProvider(value: unknown): value is MeetingProvider {
  return value === 'google' || value === 'zoom' || value === 'microsoft';
}

/**
 * Every app people sign in to the same way: the meeting providers, plus Miro
 * (Phase 7f), whose sign-in is kept like a meeting account (0027).
 */
export type AccountProvider = MeetingProvider | 'miro' | 'linear';

export const ACCOUNT_PROVIDERS: AccountProvider[] = [...MEETING_PROVIDERS, 'miro', 'linear'];

export function isAccountProvider(value: unknown): value is AccountProvider {
  return isMeetingProvider(value) || value === 'miro' || value === 'linear';
}

/** Lets Resigna list the Meet calls on your calendar that haven't happened yet. */
export const GOOGLE_CALENDAR_SCOPE = 'https://www.googleapis.com/auth/calendar.events.readonly';

interface ProviderInfo {
  /** Shown to people. */
  label: string;
  meetingLabel: string;
  /** research_sources.external_provider for its imports. */
  sourceProvider: 'google_meet' | 'zoom' | 'microsoft_teams' | 'miro' | 'linear';
  authorizeUrl: string;
  tokenUrl: string;
  /** Requested at sign-in (Zoom's are set on the Zoom app instead). */
  scopes: string[];
  /** Vercel environment variables with the app's id and secret. */
  env: { id: string; secret: string };
}

export const PROVIDERS: Record<AccountProvider, ProviderInfo> = {
  google: {
    label: 'Google',
    meetingLabel: 'Google Meet',
    sourceProvider: 'google_meet',
    authorizeUrl: 'https://accounts.google.com/o/oauth2/v2/auth',
    tokenUrl: 'https://oauth2.googleapis.com/token',
    scopes: [
      'openid',
      'email',
      'profile',
      'https://www.googleapis.com/auth/meetings.space.readonly',
      GOOGLE_CALENDAR_SCOPE,
      // Phase 9b: schedule research sessions as Calendar events with a Meet link.
      'https://www.googleapis.com/auth/calendar.events',
    ],
    env: { id: 'GOOGLE_OAUTH_CLIENT_ID', secret: 'GOOGLE_OAUTH_CLIENT_SECRET' },
  },
  zoom: {
    label: 'Zoom',
    meetingLabel: 'Zoom',
    sourceProvider: 'zoom',
    authorizeUrl: 'https://zoom.us/oauth/authorize',
    tokenUrl: 'https://zoom.us/oauth/token',
    scopes: [],
    env: { id: 'ZOOM_CLIENT_ID', secret: 'ZOOM_CLIENT_SECRET' },
  },
  microsoft: {
    label: 'Microsoft',
    meetingLabel: 'Microsoft Teams',
    sourceProvider: 'microsoft_teams',
    authorizeUrl: 'https://login.microsoftonline.com/common/oauth2/v2.0/authorize',
    tokenUrl: 'https://login.microsoftonline.com/common/oauth2/v2.0/token',
    scopes: [
      'offline_access',
      'openid',
      'email',
      'profile',
      'User.Read',
      'OnlineMeetings.Read',
      'OnlineMeetingTranscript.Read.All',
    ],
    env: { id: 'MICROSOFT_CLIENT_ID', secret: 'MICROSOFT_CLIENT_SECRET' },
  },
  miro: {
    label: 'Miro',
    meetingLabel: 'Miro',
    sourceProvider: 'miro',
    authorizeUrl: 'https://miro.com/oauth/authorize',
    tokenUrl: 'https://api.miro.com/v1/oauth/token',
    // Set on the Miro app (boards:read); Miro doesn't take them at sign-in.
    scopes: [],
    env: { id: 'MIRO_CLIENT_ID', secret: 'MIRO_CLIENT_SECRET' },
  },
  linear: {
    label: 'Linear',
    meetingLabel: 'Linear',
    sourceProvider: 'linear',
    authorizeUrl: 'https://linear.app/oauth/authorize',
    tokenUrl: 'https://api.linear.app/oauth/token',
    // Read the teams and ticket status; create tickets. Linear wants them comma-separated.
    scopes: ['read', 'issues:create'],
    env: { id: 'LINEAR_CLIENT_ID', secret: 'LINEAR_CLIENT_SECRET' },
  },
};

/** How far back the picker and the daily check look (Google keeps transcripts 30 days). */
export const LOOKBACK_DAYS = 30;

export function redirectUri(appUrl: string, provider: AccountProvider): string {
  return `${appUrl.replace(/\/$/, '')}/api/integrations/meetings/${provider}/callback`;
}

export function authorizeUrl(
  provider: AccountProvider,
  input: { clientId: string; redirectUri: string; state: string },
): string {
  const info = PROVIDERS[provider];
  const params = new URLSearchParams({
    client_id: input.clientId,
    redirect_uri: input.redirectUri,
    response_type: 'code',
    state: input.state,
  });
  if (info.scopes.length) params.set('scope', info.scopes.join(provider === 'linear' ? ',' : ' '));
  if (provider === 'google') {
    // A refresh token, so imports keep working after the first hour.
    params.set('access_type', 'offline');
    params.set('prompt', 'consent');
    params.set('include_granted_scopes', 'true');
  }
  if (provider === 'microsoft') params.set('response_mode', 'query');
  return `${info.authorizeUrl}?${params.toString()}`;
}

/** What is stored (encrypted, in Vault) for a connection. */
export interface StoredTokens {
  accessToken: string;
  refreshToken: string | null;
  /** Milliseconds since 1970. */
  expiresAt: number;
}

export function tokensFromResponse(
  json: Record<string, unknown>,
  now: number,
  previous?: StoredTokens | null,
): StoredTokens {
  const accessToken = typeof json.access_token === 'string' ? json.access_token : '';
  if (!accessToken) throw new Error('The sign-in answer had no access token.');
  const expiresIn = typeof json.expires_in === 'number' ? json.expires_in : Number(json.expires_in);
  // Google sends a refresh token only the first time; keep the one we had.
  const refreshToken =
    typeof json.refresh_token === 'string' ? json.refresh_token : (previous?.refreshToken ?? null);
  const lasts = Number.isFinite(expiresIn) && expiresIn > 0;
  return {
    accessToken,
    refreshToken,
    // No expiry and nothing to refresh with (Miro's non-expiring tokens): it lasts until revoked.
    expiresAt: lasts
      ? now + expiresIn * 1000
      : refreshToken
        ? now + 3600 * 1000
        : now + NEVER_EXPIRES_MS,
  };
}

/** Ten years: a token that doesn't expire. */
const NEVER_EXPIRES_MS = 10 * 365 * 24 * 3600 * 1000;

export function needsRefresh(tokens: StoredTokens, now: number): boolean {
  return tokens.expiresAt - 60_000 <= now;
}

export function parseStoredTokens(raw: string): StoredTokens {
  const json = JSON.parse(raw) as Partial<StoredTokens>;
  if (typeof json.accessToken !== 'string') throw new Error('Stored sign-in is unreadable.');
  return {
    accessToken: json.accessToken,
    refreshToken: typeof json.refreshToken === 'string' ? json.refreshToken : null,
    expiresAt: typeof json.expiresAt === 'number' ? json.expiresAt : 0,
  };
}

// ── Meetings ──────────────────────────────────────────────────────────────────

export type TranscriptState = 'ready' | 'processing' | 'none';

export interface MeetingSummary {
  /** Stable across lists: the import key (research_sources.external_id). */
  externalId: string;
  title: string;
  startedAt: string;
  durationMinutes: number | null;
  transcript: TranscriptState;
  /** Where to read the transcript from; provider-specific. */
  ref: string | null;
}

type Json = Record<string, unknown>;
const arr = (v: unknown): Json[] => (Array.isArray(v) ? (v as Json[]) : []);
const str = (v: unknown): string | null => (typeof v === 'string' && v ? v : null);

function minutesBetween(start: string | null, end: string | null): number | null {
  if (!start || !end) return null;
  const ms = Date.parse(end) - Date.parse(start);
  return Number.isFinite(ms) && ms > 0 ? Math.round(ms / 60_000) : null;
}

export function formatMeetingTitle(label: string, startedAt: string): string {
  const d = new Date(startedAt);
  if (Number.isNaN(d.getTime())) return `${label} call`;
  const date = d.toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
  const time = d.toLocaleTimeString('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'UTC',
  });
  return `${label} call, ${date} ${time} UTC`;
}

/**
 * Google Meet: one entry per conference record with a transcript.
 * `transcripts` maps conference record name → its transcripts.
 */
export function googleMeetings(
  records: Json[],
  transcripts: Map<string, Json[]>,
): MeetingSummary[] {
  const out: MeetingSummary[] = [];
  for (const r of records) {
    const name = str(r.name);
    const startedAt = str(r.startTime);
    if (!name || !startedAt) continue;
    const list = transcripts.get(name) ?? [];
    const done = list.find((t) => t.state === 'FILE_GENERATED' || t.state === 'ENDED');
    const any = done ?? list[0];
    out.push({
      externalId: str(any?.name) ?? name,
      title: formatMeetingTitle('Google Meet', startedAt),
      startedAt,
      durationMinutes: minutesBetween(startedAt, str(r.endTime)),
      transcript: done ? 'ready' : any ? 'processing' : 'none',
      ref: str(any?.name),
    });
  }
  return out;
}

/** Zoom: cloud recordings; a meeting is importable when it has a TRANSCRIPT file. */
export function zoomMeetings(json: Json): MeetingSummary[] {
  return arr(json.meetings).flatMap((m) => {
    const uuid = str(m.uuid) ?? (m.id != null ? String(m.id) : null);
    const startedAt = str(m.start_time);
    if (!uuid || !startedAt) return [];
    const file = arr(m.recording_files).find((f) => f.file_type === 'TRANSCRIPT');
    const ready = file && (f(file.status) === 'completed' || !file.status);
    return [
      {
        externalId: uuid,
        title: str(m.topic) ?? formatMeetingTitle('Zoom', startedAt),
        startedAt,
        durationMinutes: typeof m.duration === 'number' ? m.duration : null,
        transcript: ready ? 'ready' : file ? 'processing' : 'none',
        ref: ready ? str(file.download_url) : null,
      },
    ];
  });
}

function f(v: unknown): string {
  return typeof v === 'string' ? v.toLowerCase() : '';
}

/**
 * Microsoft Teams: getAllTranscripts lists transcripts (not meetings); each
 * becomes one importable item. `subjects` maps meeting id → subject.
 */
export function teamsMeetings(
  transcripts: Json[],
  subjects: Map<string, string>,
): MeetingSummary[] {
  return transcripts.flatMap((t) => {
    const id = str(t.id);
    const meetingId = str(t.meetingId);
    const startedAt = str(t.createdDateTime);
    if (!id || !meetingId || !startedAt) return [];
    return [
      {
        externalId: `${meetingId}/${id}`.slice(0, 500),
        title: subjects.get(meetingId) ?? formatMeetingTitle('Teams', startedAt),
        startedAt,
        durationMinutes: minutesBetween(startedAt, str(t.endDateTime)),
        transcript: 'ready' as const,
        ref: `${meetingId}/${id}`,
      },
    ];
  });
}

/** Newest first, without duplicates. */
export function sortMeetings(list: MeetingSummary[]): MeetingSummary[] {
  const seen = new Set<string>();
  return [...list]
    .sort((a, b) => Date.parse(b.startedAt) - Date.parse(a.startedAt))
    .filter((m) => (seen.has(m.externalId) ? false : (seen.add(m.externalId), true)));
}

function vttTime(ms: number): string {
  const clamp = Math.max(0, Math.round(ms));
  const h = Math.floor(clamp / 3_600_000);
  const m = Math.floor((clamp % 3_600_000) / 60_000);
  const s = Math.floor((clamp % 60_000) / 1000);
  const r = clamp % 1000;
  const pad = (n: number, w = 2) => String(n).padStart(w, '0');
  return `${pad(h)}:${pad(m)}:${pad(s)}.${pad(r, 3)}`;
}

const escapeVtt = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/**
 * Google Meet transcript entries as WebVTT (the format the extraction already
 * reads, with speakers), timed from the start of the meeting.
 */
export function googleEntriesToVtt(
  entries: Json[],
  speakers: Map<string, string>,
  meetingStart: string,
): string {
  const base = Date.parse(meetingStart);
  const lines = ['WEBVTT', ''];
  entries.forEach((e, i) => {
    const text = str(e.text)?.trim();
    const start = Date.parse(str(e.startTime) ?? '');
    const end = Date.parse(str(e.endTime) ?? '');
    if (!text || !Number.isFinite(start)) return;
    const from = Number.isFinite(base) ? start - base : 0;
    const to = Number.isFinite(end) && Number.isFinite(base) ? end - base : from + 1000;
    const who = speakers.get(str(e.participant) ?? '') ?? 'Speaker';
    lines.push(String(i + 1), `${vttTime(from)} --> ${vttTime(Math.max(to, from))}`);
    // The reader takes a speaker's name as written up to '>', so leave out < and >.
    lines.push(`<v ${who.replace(/[<>]/g, '').trim() || 'Speaker'}>${escapeVtt(text)}`, '');
  });
  return lines.join('\n');
}

/** Google participant resource name → display name. */
export function googleSpeakers(participants: Json[]): Map<string, string> {
  const map = new Map<string, string>();
  for (const p of participants) {
    const name = str(p.name);
    const user = (p.signedinUser ?? p.anonymousUser ?? p.phoneUser) as Json | undefined;
    const display = str(user?.displayName);
    if (name && display) map.set(name, display);
  }
  return map;
}

/** True when a meeting title matches the auto-import filter (case-insensitive; empty = all). */
export function matchesFilter(title: string, filter: string | null): boolean {
  const f = filter?.trim().toLowerCase();
  return !f || title.toLowerCase().includes(f);
}

// ── Upcoming meetings (Google Calendar) ────────────────────────────────────────

/** A Meet call on the calendar that has not happened yet. */
export interface UpcomingMeeting {
  /** The calendar event's id; the key of a scheduled import. */
  eventId: string;
  title: string;
  startsAt: string;
  endsAt: string;
}

/**
 * Calendar events (events.list answer) that carry a Google Meet link, timed
 * (not all-day) and not cancelled, soonest first.
 */
export function googleUpcoming(json: Json): UpcomingMeeting[] {
  const out: UpcomingMeeting[] = [];
  for (const e of arr(json.items)) {
    const id = str(e.id);
    if (!id || e.status === 'cancelled') continue;
    const hasMeet =
      Boolean(str(e.hangoutLink)) ||
      Boolean(str((e.conferenceData as Json | undefined)?.conferenceId));
    if (!hasMeet) continue;
    const startsAt = str((e.start as Json | undefined)?.dateTime);
    const endsAt = str((e.end as Json | undefined)?.dateTime);
    if (!startsAt || !endsAt || !(Date.parse(endsAt) > Date.parse(startsAt))) continue;
    out.push({
      eventId: id,
      title: str(e.summary)?.slice(0, 200) ?? 'Google Meet call',
      startsAt,
      endsAt,
    });
  }
  return out.sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt));
}

/** How long after the planned start a call may begin and still count as that meeting. */
const START_TOLERANCE_MS = 45 * 60_000;

/**
 * The finished call that a scheduled meeting became: its start within 45
 * minutes of the plan, with a transcript ready. The closest start wins.
 */
export function matchScheduled(
  scheduled: { startsAt: string },
  meetings: MeetingSummary[],
): MeetingSummary | null {
  const planned = Date.parse(scheduled.startsAt);
  let best: MeetingSummary | null = null;
  let bestGap = Infinity;
  for (const m of meetings) {
    if (m.transcript !== 'ready') continue;
    const gap = Math.abs(Date.parse(m.startedAt) - planned);
    if (gap <= START_TOLERANCE_MS && gap < bestGap) {
      best = m;
      bestGap = gap;
    }
  }
  return best;
}

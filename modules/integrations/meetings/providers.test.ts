import { describe, expect, it } from 'vitest';
import { parseCues } from '@/modules/research/extraction/formats';
import {
  authorizeUrl,
  formatMeetingTitle,
  googleEntriesToVtt,
  googleMeetings,
  googleUpcoming,
  googleSpeakers,
  isMeetingProvider,
  matchesFilter,
  matchScheduled,
  needsRefresh,
  parseStoredTokens,
  redirectUri,
  sortMeetings,
  teamsMeetings,
  tokensFromResponse,
  zoomMeetings,
} from './providers';

describe('sign-in', () => {
  it('knows its providers', () => {
    expect(isMeetingProvider('zoom')).toBe(true);
    expect(isMeetingProvider('slack')).toBe(false);
  });

  it('builds the callback address on the app host', () => {
    expect(redirectUri('https://app.example.com/', 'google')).toBe(
      'https://app.example.com/api/integrations/meetings/google/callback',
    );
  });

  it('asks Google for offline access and only the Meet read scope', () => {
    const url = new URL(
      authorizeUrl('google', { clientId: 'id', redirectUri: 'https://x/cb', state: 's1' }),
    );
    expect(url.origin).toBe('https://accounts.google.com');
    expect(url.searchParams.get('access_type')).toBe('offline');
    expect(url.searchParams.get('state')).toBe('s1');
    expect(url.searchParams.get('scope')).toContain('meetings.space.readonly');
    expect(url.searchParams.get('scope')).not.toContain('drive');
  });

  it('leaves Zoom scopes to the Zoom app and asks Microsoft for transcripts', () => {
    const zoom = new URL(authorizeUrl('zoom', { clientId: 'id', redirectUri: 'r', state: 's' }));
    expect(zoom.searchParams.has('scope')).toBe(false);
    const ms = new URL(authorizeUrl('microsoft', { clientId: 'id', redirectUri: 'r', state: 's' }));
    expect(ms.searchParams.get('scope')).toContain('OnlineMeetingTranscript.Read.All');
    expect(ms.searchParams.get('scope')).toContain('offline_access');
    expect(ms.searchParams.get('response_mode')).toBe('query');
  });
});

describe('Linear sign-in', () => {
  it('asks for the scopes comma-separated, as Linear expects', () => {
    const url = new URL(authorizeUrl('linear', { clientId: 'id', redirectUri: 'r', state: 's' }));
    expect(url.origin + url.pathname).toBe('https://linear.app/oauth/authorize');
    expect(url.searchParams.get('scope')).toBe('read,issues:create');
  });
});

describe('tokens', () => {
  it('keeps the old refresh token when a refresh does not send one', () => {
    const first = tokensFromResponse(
      { access_token: 'a', refresh_token: 'r', expires_in: 3600 },
      0,
    );
    const next = tokensFromResponse({ access_token: 'b', expires_in: '1800' }, 1000, first);
    expect(next).toEqual({ accessToken: 'b', refreshToken: 'r', expiresAt: 1000 + 1_800_000 });
  });

  it('refuses an answer without an access token', () => {
    expect(() => tokensFromResponse({ error: 'invalid_grant' }, 0)).toThrow();
  });

  it('refreshes a minute before expiry', () => {
    const t = { accessToken: 'a', refreshToken: null, expiresAt: 100_000 };
    expect(needsRefresh(t, 30_000)).toBe(false);
    expect(needsRefresh(t, 50_000)).toBe(true);
  });

  it('reads stored tokens back', () => {
    expect(parseStoredTokens(JSON.stringify({ accessToken: 'a', expiresAt: 5 }))).toEqual({
      accessToken: 'a',
      refreshToken: null,
      expiresAt: 5,
    });
    expect(() => parseStoredTokens('{}')).toThrow();
  });
});

describe('meeting lists', () => {
  it('titles a meeting by its date in IST', () => {
    expect(formatMeetingTitle('Google Meet', '2026-11-30T09:05:00Z')).toBe(
      'Google Meet call, 30 Nov 2026 14:35 IST',
    );
  });

  it('reads Google conference records and their transcripts', () => {
    const list = googleMeetings(
      [
        {
          name: 'conferenceRecords/a',
          startTime: '2026-11-30T09:00:00Z',
          endTime: '2026-11-30T09:45:00Z',
        },
        { name: 'conferenceRecords/b', startTime: '2026-11-29T09:00:00Z' },
        { name: 'conferenceRecords/c', startTime: '2026-11-28T09:00:00Z' },
      ],
      new Map([
        [
          'conferenceRecords/a',
          [{ name: 'conferenceRecords/a/transcripts/t1', state: 'FILE_GENERATED' }],
        ],
        ['conferenceRecords/b', [{ name: 'conferenceRecords/b/transcripts/t2', state: 'STARTED' }]],
      ]),
    );
    expect(list.map((m) => [m.externalId, m.transcript, m.durationMinutes])).toEqual([
      ['conferenceRecords/a/transcripts/t1', 'ready', 45],
      ['conferenceRecords/b/transcripts/t2', 'processing', null],
      ['conferenceRecords/c', 'none', null],
    ]);
  });

  it('reads Zoom recordings with a transcript file', () => {
    const list = zoomMeetings({
      meetings: [
        {
          uuid: 'u1',
          topic: 'Interview P01',
          start_time: '2026-11-30T09:00:00Z',
          duration: 42,
          recording_files: [
            { file_type: 'MP4' },
            { file_type: 'TRANSCRIPT', status: 'completed', download_url: 'https://zoom/dl' },
          ],
        },
        { uuid: 'u2', start_time: '2026-11-29T09:00:00Z', recording_files: [{ file_type: 'MP4' }] },
        {
          uuid: 'u3',
          start_time: '2026-11-28T09:00:00Z',
          recording_files: [{ file_type: 'TRANSCRIPT', status: 'processing' }],
        },
      ],
    });
    expect(list[0]).toMatchObject({
      externalId: 'u1',
      title: 'Interview P01',
      transcript: 'ready',
      ref: 'https://zoom/dl',
      durationMinutes: 42,
    });
    expect(list[1]).toMatchObject({ externalId: 'u2', transcript: 'none', ref: null });
    expect(list[2]).toMatchObject({ transcript: 'processing', ref: null });
  });

  it('reads Teams transcripts with their meeting subjects', () => {
    const list = teamsMeetings(
      [
        {
          id: 't1',
          meetingId: 'm1',
          createdDateTime: '2026-11-30T09:00:00Z',
          endDateTime: '2026-11-30T09:30:00Z',
        },
        { id: 't2', meetingId: 'm2', createdDateTime: '2026-11-29T09:00:00Z' },
        { id: 't3' },
      ],
      new Map([['m1', 'Customer interview']]),
    );
    expect(list).toHaveLength(2);
    expect(list[0]).toMatchObject({
      externalId: 'm1/t1',
      title: 'Customer interview',
      durationMinutes: 30,
    });
    expect(list[1]!.title).toMatch(/^Teams call, 29 Nov 2026/);
  });

  it('sorts newest first and drops repeats', () => {
    const m = (id: string, at: string) => ({
      externalId: id,
      title: id,
      startedAt: at,
      durationMinutes: null,
      transcript: 'ready' as const,
      ref: null,
    });
    expect(
      sortMeetings([
        m('a', '2026-11-01T00:00:00Z'),
        m('b', '2026-11-03T00:00:00Z'),
        m('a', '2026-11-01T00:00:00Z'),
      ]).map((x) => x.externalId),
    ).toEqual(['b', 'a']);
  });

  it('filters by title, ignoring case', () => {
    expect(matchesFilter('User Interview 3', 'interview')).toBe(true);
    expect(matchesFilter('Standup', 'interview')).toBe(false);
    expect(matchesFilter('Standup', '  ')).toBe(true);
    expect(matchesFilter('Standup', null)).toBe(true);
  });
});

describe('Google transcripts', () => {
  const speakers = googleSpeakers([
    {
      name: 'conferenceRecords/a/participants/1',
      signedinUser: { displayName: 'Asha <Researcher>' },
    },
    { name: 'conferenceRecords/a/participants/2', anonymousUser: { displayName: 'P01' } },
  ]);

  it('becomes WebVTT with speakers, timed from the meeting start', () => {
    const vtt = googleEntriesToVtt(
      [
        {
          participant: 'conferenceRecords/a/participants/1',
          text: 'How do you pay?',
          startTime: '2026-11-30T09:00:05Z',
          endTime: '2026-11-30T09:00:08.5Z',
        },
        {
          participant: 'conferenceRecords/a/participants/2',
          text: 'Card & cash',
          startTime: '2026-11-30T09:01:00Z',
          endTime: '2026-11-30T09:01:03Z',
        },
        { participant: 'x', text: '   ', startTime: '2026-11-30T09:02:00Z' },
      ],
      speakers,
      '2026-11-30T09:00:00Z',
    );
    expect(vtt).toContain('00:00:05.000 --> 00:00:08.500');
    expect(vtt).toContain('<v P01>Card &amp; cash');
    expect(vtt.startsWith('WEBVTT')).toBe(true);
    // The extraction reads it back with the same speakers.
    const cues = parseCues(vtt);
    expect(cues.map((c) => [c.speaker, c.text])).toEqual([
      ['Asha Researcher', 'How do you pay?'],
      ['P01', 'Card & cash'],
    ]);
  });
});

describe('upcoming Google meetings', () => {
  const event = (over: Record<string, unknown>) => ({
    id: 'e1',
    summary: 'Founder call',
    hangoutLink: 'https://meet.google.com/abc-defg-hij',
    start: { dateTime: '2026-12-16T10:00:00Z' },
    end: { dateTime: '2026-12-16T10:30:00Z' },
    ...over,
  });

  it('keeps timed Meet events and drops cancelled, all-day and non-Meet ones', () => {
    const list = googleUpcoming({
      items: [
        event({
          id: 'late',
          start: { dateTime: '2026-12-17T10:00:00Z' },
          end: { dateTime: '2026-12-17T11:00:00Z' },
        }),
        event({}),
        event({ id: 'x', status: 'cancelled' }),
        event({ id: 'y', start: { date: '2026-12-16' }, end: { date: '2026-12-17' } }),
        event({ id: 'z', hangoutLink: undefined }),
      ],
    });
    expect(list.map((m) => m.eventId)).toEqual(['e1', 'late']);
    expect(list[0]!.title).toBe('Founder call');
  });

  it('matches the call that started closest to the plan and has a transcript', () => {
    const call = (externalId: string, startedAt: string, transcript: 'ready' | 'none') => ({
      externalId,
      title: externalId,
      startedAt,
      durationMinutes: 30,
      transcript,
      ref: null,
    });
    const meetings = [
      call('far', '2026-12-16T12:00:00Z', 'ready'),
      call('no-transcript', '2026-12-16T10:00:00Z', 'none'),
      call('near', '2026-12-16T10:08:00Z', 'ready'),
      call('nearer', '2026-12-16T10:03:00Z', 'ready'),
    ];
    expect(matchScheduled({ startsAt: '2026-12-16T10:00:00Z' }, meetings)?.externalId).toBe(
      'nearer',
    );
    expect(matchScheduled({ startsAt: '2026-12-20T10:00:00Z' }, meetings)).toBeNull();
  });
});

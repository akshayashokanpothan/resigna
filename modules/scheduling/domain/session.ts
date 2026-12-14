import type { SessionInput } from '../types/scheduling.types';

/** The Google scope that lets Resigna create, move and cancel events. */
export const CALENDAR_SCOPE = 'https://www.googleapis.com/auth/calendar.events';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export type Validation = { ok: true; value: SessionInput } | { ok: false; error: string };

/** The invite wording the researcher can edit before sending. */
export function defaultConsentNote(studyTitle: string): string {
  const study = studyTitle.trim() || 'this study';
  return (
    `This is a research session for “${study}”. Taking part is voluntary. ` +
    'With your permission the session may be recorded and transcribed so the team can learn from it. ' +
    'You can skip any question, ask us to stop recording, or leave at any time.'
  );
}

export function isValidTimeZone(zone: string): boolean {
  try {
    new Intl.DateTimeFormat('en', { timeZone: zone });
    return true;
  } catch {
    return false;
  }
}

/** Checks what came from the browser; never trusts it. */
export function validateSessionInput(raw: unknown, now: Date = new Date()): Validation {
  const r = (raw ?? {}) as Record<string, unknown>;
  const text = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
  const title = text(r.title, 200);
  if (!title) return { ok: false, error: 'Give the session a title.' };
  const email = text(r.inviteeEmail, 320);
  if (!EMAIL.test(email)) return { ok: false, error: 'Enter the participant’s email address.' };
  const start = typeof r.startsAt === 'string' ? new Date(r.startsAt) : new Date(NaN);
  if (Number.isNaN(start.getTime())) return { ok: false, error: 'Pick a date and time.' };
  if (start.getTime() < now.getTime() - 60_000) {
    return { ok: false, error: 'Pick a time in the future.' };
  }
  const minutes = Number(r.durationMinutes);
  if (!Number.isFinite(minutes) || minutes < 10 || minutes > 480) {
    return { ok: false, error: 'A session runs between 10 minutes and 8 hours.' };
  }
  const zone = text(r.timeZone, 80) || 'UTC';
  if (!isValidTimeZone(zone)) return { ok: false, error: 'That time zone is not recognised.' };
  const consent = text(r.consentNote, 2000);
  if (!consent) return { ok: false, error: 'Add the consent wording that goes in the invite.' };
  return {
    ok: true,
    value: {
      title,
      startsAt: start.toISOString(),
      durationMinutes: Math.round(minutes),
      timeZone: zone,
      inviteeEmail: email,
      inviteeName: text(r.inviteeName, 200) || null,
      participantId:
        typeof r.participantId === 'string' && r.participantId ? r.participantId : null,
      consentNote: consent,
    },
  };
}

export function endsAt(startsAtIso: string, durationMinutes: number): string {
  return new Date(new Date(startsAtIso).getTime() + durationMinutes * 60_000).toISOString();
}

/** The body Google Calendar expects, with a new Meet link when `requestId` is given. */
export function buildEventBody(
  input: Pick<
    SessionInput,
    | 'title'
    | 'startsAt'
    | 'durationMinutes'
    | 'timeZone'
    | 'inviteeEmail'
    | 'inviteeName'
    | 'consentNote'
  >,
  requestId?: string,
): Record<string, unknown> {
  const body: Record<string, unknown> = {
    summary: input.title,
    description: input.consentNote,
    start: { dateTime: input.startsAt, timeZone: input.timeZone },
    end: { dateTime: endsAt(input.startsAt, input.durationMinutes), timeZone: input.timeZone },
    attendees: [
      {
        email: input.inviteeEmail,
        ...(input.inviteeName ? { displayName: input.inviteeName } : {}),
      },
    ],
    guestsCanModify: false,
    guestsCanInviteOthers: false,
  };
  if (requestId) {
    body.conferenceData = {
      createRequest: { requestId, conferenceSolutionKey: { type: 'hangoutsMeet' } },
    };
  }
  return body;
}

/** The Meet link from a Calendar event answer. */
export function meetUrlFromEvent(event: Record<string, unknown>): string | null {
  if (typeof event.hangoutLink === 'string') return event.hangoutLink;
  const entries = (
    event.conferenceData as
      { entryPoints?: { entryPointType?: string; uri?: string }[] } | undefined
  )?.entryPoints;
  return entries?.find((e) => e.entryPointType === 'video')?.uri ?? null;
}

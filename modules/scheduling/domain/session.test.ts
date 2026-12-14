import { describe, expect, it } from 'vitest';
import {
  buildEventBody,
  defaultConsentNote,
  endsAt,
  meetUrlFromEvent,
  validateSessionInput,
} from './session';

const now = new Date('2026-12-14T10:00:00Z');
const good = {
  title: 'Interview with Priya',
  startsAt: '2026-12-16T09:30:00Z',
  durationMinutes: 45,
  timeZone: 'Asia/Kolkata',
  inviteeEmail: 'priya@example.com',
  inviteeName: 'Priya',
  consentNote: 'Voluntary and recorded with permission.',
};

describe('validateSessionInput', () => {
  it('accepts a complete session', () => {
    const r = validateSessionInput(good, now);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.value.participantId).toBeNull();
  });
  it.each([
    ['title', { title: ' ' }],
    ['email', { inviteeEmail: 'not-an-email' }],
    ['date', { startsAt: 'nope' }],
    ['past', { startsAt: '2026-12-01T09:00:00Z' }],
    ['length', { durationMinutes: 5 }],
    ['zone', { timeZone: 'Mars/Base' }],
    ['consent', { consentNote: '' }],
  ])('rejects a bad %s', (_n, patch) => {
    expect(validateSessionInput({ ...good, ...patch }, now).ok).toBe(false);
  });
});

describe('calendar event', () => {
  it('has the guest, the consent text, and asks for a Meet link', () => {
    const body = buildEventBody({ ...good, inviteeName: 'Priya' }, 'req-1') as {
      attendees: { email: string }[];
      description: string;
      end: { dateTime: string };
      conferenceData: { createRequest: { requestId: string } };
    };
    expect(body.attendees[0]?.email).toBe('priya@example.com');
    expect(body.description).toContain('Voluntary');
    expect(body.end.dateTime).toBe(endsAt(good.startsAt, 45));
    expect(body.conferenceData.createRequest.requestId).toBe('req-1');
  });
  it('does not ask for a new Meet link when moving a session', () => {
    expect(buildEventBody(good)).not.toHaveProperty('conferenceData');
  });
  it('reads the Meet link', () => {
    expect(meetUrlFromEvent({ hangoutLink: 'https://meet.google.com/a' })).toBe(
      'https://meet.google.com/a',
    );
    expect(
      meetUrlFromEvent({
        conferenceData: {
          entryPoints: [{ entryPointType: 'video', uri: 'https://meet.google.com/b' }],
        },
      }),
    ).toBe('https://meet.google.com/b');
    expect(meetUrlFromEvent({})).toBeNull();
  });
  it('writes default consent wording naming the study', () => {
    expect(defaultConsentNote('Checkout')).toContain('Checkout');
  });
});

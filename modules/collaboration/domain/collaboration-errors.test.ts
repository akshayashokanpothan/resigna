import { describe, expect, it } from 'vitest';
import { collaborationErrorMessage } from './collaboration-errors';

describe('collaborationErrorMessage', () => {
  it.each([
    ['people_limit', /3 people, guests/],
    ['already_member', /already in the workspace/],
    ['already_guest', /already has access/],
    ['already_invited', /open invitation/],
    ['invalid email', /email address/],
    ['the end date must be in the future', /still ahead/],
    ['invite_email_mismatch', /different email/],
    ['invite_expired', /expired/],
    ['invite_closed', /already used/],
    ['only workspace owners and admins can share a project', /owners and admins/],
  ])('explains %s', (raw, expected) => {
    expect(collaborationErrorMessage(raw)).toMatch(expected);
  });
  it('has a calm fallback', () => {
    expect(collaborationErrorMessage('boom')).toBe('Something went wrong. Please try again.');
    expect(collaborationErrorMessage(undefined)).toBe('Something went wrong. Please try again.');
  });
});

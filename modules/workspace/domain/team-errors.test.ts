import { describe, expect, it } from 'vitest';
import { teamErrorMessage } from './team-errors';

describe('teamErrorMessage', () => {
  it('explains the database refusals', () => {
    expect(teamErrorMessage('people_limit')).toContain('3 people');
    expect(teamErrorMessage('already_member')).toContain('already');
    expect(teamErrorMessage('invite_email_mismatch')).toContain('different email');
    expect(teamErrorMessage('invite_expired')).toContain('expired');
    expect(teamErrorMessage("the owner can't leave; transfer ownership first")).toContain('owner');
    expect(teamErrorMessage(undefined)).toContain('try again');
  });
});

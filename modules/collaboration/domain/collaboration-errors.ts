/** Turns a database or API refusal into a sentence a person can act on. */
export function collaborationErrorMessage(message: string | undefined): string {
  const m = (message ?? '').toLowerCase();
  if (m.includes('people_limit'))
    return 'The free plan holds 3 people, guests and open invitations included. Remove someone or upgrade.';
  if (m.includes('already_member'))
    return 'That person is already in the workspace and can open every project.';
  if (m.includes('already_guest')) return 'That person already has access to this project.';
  if (m.includes('already_invited'))
    return 'That email already has an open invitation for this project.';
  if (m.includes('invalid email')) return 'That email address does not look right.';
  if (m.includes('end date must be in the future'))
    return 'Choose an end date that is still ahead.';
  if (m.includes('days and a date') || m.includes('days or an end date'))
    return 'Choose a number of days or an end date, not both.';
  if (m.includes('invite_email_mismatch'))
    return 'This invitation is for a different email address. Sign in with the invited address.';
  if (m.includes('invite_expired')) return 'This invitation has expired. Ask for a new one.';
  if (m.includes('invite_closed')) return 'This invitation was already used or cancelled.';
  if (m.includes('only workspace owners and admins')) return 'Only owners and admins can do that.';
  return 'Something went wrong. Please try again.';
}

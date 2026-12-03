/** Turns a database or API refusal into a sentence a person can act on. */
export function teamErrorMessage(message: string | undefined): string {
  const m = (message ?? '').toLowerCase();
  if (m.includes('people_limit'))
    return 'The free plan holds 3 people, open invitations included. Remove someone or upgrade.';
  if (m.includes('already_member')) return 'That person is already in this workspace.';
  if (m.includes('already_invited'))
    return 'That email already has an open invitation. Use Resend to send it again.';
  if (m.includes('invalid email')) return 'That email address does not look right.';
  if (m.includes('invite_email_mismatch'))
    return 'This invitation is for a different email address. Sign in with the invited address.';
  if (m.includes('invite_expired')) return 'This invitation has expired. Ask for a new one.';
  if (m.includes('invite_closed')) return 'This invitation was already used or cancelled.';
  if (m.includes('only the owner')) return 'Only the owner can do that.';
  if (m.includes('transfer ownership'))
    return 'The owner can’t leave. Hand the workspace to someone first.';
  if (m.includes('owner can')) return 'The owner can’t leave. Hand the workspace to someone first.';
  if (m.includes('only workspace owners and admins')) return 'Only owners and admins can do that.';
  return 'Something went wrong. Please try again.';
}

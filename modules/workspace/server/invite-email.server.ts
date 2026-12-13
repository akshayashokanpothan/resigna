import 'server-only';
import { APP_NAME } from '@/shared/constants/app.constants';
import { renderEmail } from '@/modules/email/server/layout.server';
import { emailConfigured, sendEmail } from '@/modules/email/server/send.server';
import { ROLE_INFO } from '../domain/roles';
import type { InviteRole } from '../types/workspace.types';

/**
 * Invitation emails go out through Resend's HTTP API. Needs RESEND_API_KEY (server only);
 * RESEND_FROM overrides the sender. Without a key nothing is sent and the Team screen
 * offers the link to copy instead.
 */
export const inviteEmailConfigured = emailConfigured;

export function inviteEmailHtml(input: {
  workspaceName: string;
  inviterName: string;
  role: InviteRole;
  link: string;
}): string {
  const { workspaceName, inviterName, role, link } = input;
  return renderEmail({
    preview: `${inviterName} invited you to ${workspaceName} on ${APP_NAME}`,
    heading: `${inviterName} invited you to ${workspaceName}`,
    paragraphs: [
      'Join the workspace to see its research and work on it together.',
      `${ROLE_INFO[role].label}: ${ROLE_INFO[role].description}`,
    ],
    button: { label: `Join ${workspaceName}`, url: link },
    note: 'This link works for 7 days and only for this email address. If you weren’t expecting it, you can ignore this email.',
  });
}

/** Sends the email. Returns false when email isn't set up or the provider refused. */
export function sendInviteEmail(
  input: {
    to: string;
    workspaceName: string;
    inviterName: string;
    role: InviteRole;
    link: string;
  },
  env: Record<string, string | undefined> = process.env,
  fetchImpl: typeof fetch = fetch,
): Promise<boolean> {
  return sendEmail(
    {
      to: input.to,
      subject: `${input.inviterName} invited you to ${input.workspaceName} on ${APP_NAME}`,
      html: inviteEmailHtml(input),
    },
    env,
    fetchImpl,
  );
}

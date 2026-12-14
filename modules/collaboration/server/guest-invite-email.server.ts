import 'server-only';
import { APP_NAME } from '@/shared/constants/app.constants';
import { renderEmail } from '@/modules/email/server/layout.server';
import { sendEmail } from '@/modules/email/server/send.server';
import type { GuestRole } from '../types/collaboration.types';

const ROLE_TEXT: Record<GuestRole, string> = {
  editor: 'Editor: you can add and edit evidence, observations and tags in this project.',
  viewer: 'Viewer: you can read everything in this project but not change it.',
};

export function guestInviteEmailHtml(input: {
  projectName: string;
  workspaceName: string;
  inviterName: string;
  role: GuestRole;
  periodText: string;
  link: string;
}): string {
  const { projectName, workspaceName, inviterName, role, periodText, link } = input;
  return renderEmail({
    preview: `${inviterName} shared “${projectName}” with you on ${APP_NAME}`,
    heading: `${inviterName} shared “${projectName}” with you`,
    paragraphs: [
      `You can open this one project from ${workspaceName}. You will not see the rest of the workspace.`,
      ROLE_TEXT[role],
      periodText,
    ],
    button: { label: 'Open the project', url: link },
    note: 'This link works for 7 days and only for this email address. If you weren’t expecting it, you can ignore this email.',
  });
}

/** Sends the email. Returns false when email isn't set up or the provider refused. */
export function sendGuestInviteEmail(
  input: {
    to: string;
    projectName: string;
    workspaceName: string;
    inviterName: string;
    role: GuestRole;
    periodText: string;
    link: string;
  },
  env: Record<string, string | undefined> = process.env,
  fetchImpl: typeof fetch = fetch,
): Promise<boolean> {
  return sendEmail(
    {
      to: input.to,
      subject: `${input.inviterName} shared “${input.projectName}” with you on ${APP_NAME}`,
      html: guestInviteEmailHtml(input),
    },
    env,
    fetchImpl,
  );
}

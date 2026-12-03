import 'server-only';
import { APP_NAME } from '@/shared/constants/app.constants';
import { ROLE_INFO } from '../domain/roles';
import type { InviteRole } from '../types/workspace.types';

/**
 * Invitation emails go out through Resend's HTTP API. Needs RESEND_API_KEY (server only);
 * RESEND_FROM overrides the sender (default: the verified mail.* domain). Without a key
 * nothing is sent and the Team screen offers the link to copy instead.
 */
export function inviteEmailConfigured(env: Record<string, string | undefined> = process.env) {
  return Boolean(env.RESEND_API_KEY);
}

function esc(text: string): string {
  return text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

export function inviteEmailHtml(input: {
  workspaceName: string;
  inviterName: string;
  role: InviteRole;
  link: string;
}): string {
  const { workspaceName, inviterName, role, link } = input;
  const roleLine = `${ROLE_INFO[role].label}: ${ROLE_INFO[role].description}`;
  return `<!doctype html><html lang="en"><body style="margin:0;padding:0;background:#0b0d12;font-family:Inter,-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#0b0d12"><tr><td align="center" style="padding:40px 16px">
<table role="presentation" width="480" cellpadding="0" cellspacing="0" style="max-width:480px;background:#11151c;border:1px solid #262c38;border-radius:16px"><tr><td style="padding:32px">
<p style="margin:0 0 16px;font-size:13px;color:#8b93a7">${APP_NAME}</p>
<h1 style="margin:0 0 12px;font-size:20px;line-height:28px;color:#f2f4f8;font-weight:600">${esc(inviterName)} invited you to ${esc(workspaceName)}</h1>
<p style="margin:0 0 8px;font-size:14px;line-height:22px;color:#c3c9d6">Join the workspace to see its research and work on it together.</p>
<p style="margin:0 0 24px;font-size:13px;line-height:20px;color:#8b93a7">${esc(roleLine)}</p>
<a href="${esc(link)}" style="display:inline-block;background:#6e5cf6;color:#ffffff;text-decoration:none;font-size:14px;font-weight:600;padding:10px 18px;border-radius:10px">Join ${esc(workspaceName)}</a>
<p style="margin:24px 0 0;font-size:12px;line-height:18px;color:#8b93a7">This link works for 7 days and only for this email address. If you weren’t expecting it, you can ignore this email.</p>
</td></tr></table></td></tr></table></body></html>`;
}

/** Sends the email. Returns false when email isn't set up or the provider refused. */
export async function sendInviteEmail(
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
  const key = env.RESEND_API_KEY;
  if (!key) return false;
  try {
    const res = await fetchImpl('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: env.RESEND_FROM || `${APP_NAME} <no-reply@mail.akshayashokanpothan.com>`,
        to: [input.to],
        subject: `${input.inviterName} invited you to ${input.workspaceName} on ${APP_NAME}`,
        html: inviteEmailHtml(input),
      }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

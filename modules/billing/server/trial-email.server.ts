import 'server-only';
import { APP_NAME } from '@/shared/constants/app.constants';

export const TRIAL_CODE_MINUTES = 10;

/** The trial code email goes out through Resend (RESEND_API_KEY, optional RESEND_FROM). */
export function trialEmailConfigured(env: Record<string, string | undefined> = process.env) {
  return Boolean(env.RESEND_API_KEY);
}

function esc(text: string): string {
  return text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

export function trialEmailHtml(code: string): string {
  return `<!doctype html><html lang="en"><body style="margin:0;padding:0;background:#0b0d12;font-family:Inter,-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#0b0d12"><tr><td align="center" style="padding:40px 16px">
<table role="presentation" width="480" cellpadding="0" cellspacing="0" style="max-width:480px;background:#11151c;border:1px solid #262c38;border-radius:16px"><tr><td style="padding:32px">
<p style="margin:0 0 16px;font-size:13px;color:#8b93a7">${APP_NAME}</p>
<h1 style="margin:0 0 12px;font-size:20px;line-height:28px;color:#f2f4f8;font-weight:600">Your ${APP_NAME} trial code</h1>
<p style="margin:0 0 20px;font-size:14px;line-height:22px;color:#c3c9d6">Enter this code to start your free 7-day Pro trial. No card is needed.</p>
<p style="margin:0 0 20px;padding:14px 0;text-align:center;background:#0b0d12;border:1px solid #262c38;border-radius:12px;font-size:30px;letter-spacing:8px;font-weight:600;color:#f2f4f8;font-family:'SF Mono',Menlo,Consolas,monospace">${esc(code)}</p>
<p style="margin:0;font-size:12px;line-height:18px;color:#8b93a7">The code works for ${TRIAL_CODE_MINUTES} minutes. If you didn’t ask for it, you can ignore this email; nothing will start.</p>
</td></tr></table></td></tr></table></body></html>`;
}

/** Sends the email. Returns false when email isn't set up or the provider refused. */
export async function sendTrialEmail(
  to: string,
  code: string,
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
        to: [to],
        subject: `${code} is your ${APP_NAME} trial code`,
        html: trialEmailHtml(code),
      }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

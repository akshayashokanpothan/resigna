import 'server-only';
import { APP_NAME } from '@/shared/constants/app.constants';

export const DEFAULT_EMAIL_FROM = `${APP_NAME} <no-reply@mail.resigna.space>`;
export const DEFAULT_EMAIL_REPLY_TO = 'support@resigna.space';

export function emailConfigured(env: Record<string, string | undefined> = process.env) {
  return Boolean(env.RESEND_API_KEY);
}

/**
 * Sends one email through Resend. RESEND_FROM and RESEND_REPLY_TO override the defaults.
 * Returns false when email isn't set up or the provider refused; the refusal is logged
 * (status and provider message only, never the address or body).
 */
export async function sendEmail(
  input: { to: string; subject: string; html: string; replyTo?: string },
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
        from: env.RESEND_FROM || DEFAULT_EMAIL_FROM,
        reply_to: input.replyTo || env.RESEND_REPLY_TO || DEFAULT_EMAIL_REPLY_TO,
        to: [input.to],
        subject: input.subject,
        html: input.html,
      }),
    });
    if (!res.ok) {
      let detail = '';
      try {
        detail = String((await res.json())?.message ?? '');
      } catch {
        // body wasn't JSON
      }
      console.error(`[email] Resend refused (${res.status}) ${detail}`.trim());
    }
    return res.ok;
  } catch (e) {
    console.error('[email] send failed', e instanceof Error ? e.message : 'unknown');
    return false;
  }
}

import 'server-only';
import { APP_NAME } from '@/shared/constants/app.constants';
import { renderEmail } from '@/modules/email/server/layout.server';
import { emailConfigured, sendEmail } from '@/modules/email/server/send.server';

export const TRIAL_CODE_MINUTES = 10;

/** The trial code email goes out through Resend (RESEND_API_KEY, optional RESEND_FROM). */
export const trialEmailConfigured = emailConfigured;

export function trialEmailHtml(code: string): string {
  return renderEmail({
    preview: `Your ${APP_NAME} trial code is ${code}`,
    heading: `Your ${APP_NAME} trial code`,
    paragraphs: ['Enter this code to start your free 7-day Pro trial. No card is needed.'],
    code,
    note: `The code works for ${TRIAL_CODE_MINUTES} minutes. If you didn’t ask for it, you can ignore this email; nothing will start.`,
  });
}

/** Sends the email. Returns false when email isn't set up or the provider refused. */
export function sendTrialEmail(
  to: string,
  code: string,
  env: Record<string, string | undefined> = process.env,
  fetchImpl: typeof fetch = fetch,
): Promise<boolean> {
  return sendEmail(
    { to, subject: `${code} is your ${APP_NAME} trial code`, html: trialEmailHtml(code) },
    env,
    fetchImpl,
  );
}

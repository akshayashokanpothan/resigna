import 'server-only';
import { createHmac, randomInt, timingSafeEqual } from 'node:crypto';
import { NextResponse } from 'next/server';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { createAdminSupabaseClient, hasAdminSupabase } from '@/lib/supabase/admin';
import { sendTrialEmail, trialEmailConfigured, TRIAL_CODE_MINUTES } from './trial-email.server';

/**
 * The Pro trial needs a one-time code sent to the owner's own email (Akshay, 9 Dec 2026).
 * The server makes a 6-digit code, keeps only a keyed hash of it (trial_codes), and emails
 * it through Resend. When the owner enters it right, the server records a short proof
 * (trial_verifications) with the service role; the database function
 * start_workspace_trial() uses that proof once (migration 0041).
 */

const RESEND_AFTER_SECONDS = 60;
const MAX_TRIES = 5;

/** The signed-in person's email, from their session. */
export async function sessionEmail(): Promise<string | null> {
  const supabase = await createServerSupabaseClient();
  const { data } = await supabase.auth.getClaims();
  const email = data?.claims?.email;
  return typeof email === 'string' && email ? email : null;
}

export function trialCodeFailure(message: string, status: number) {
  return NextResponse.json({ error: message }, { status });
}

function hashCode(userId: string, code: string): Buffer {
  const key = process.env.SUPABASE_SECRET_KEY ?? '';
  return createHmac('sha256', key).update(`${userId}:${code}`).digest();
}

/** Makes and emails a code. Returns an error response, or null when the email is on its way. */
export async function sendTrialCode(email: string, userId: string): Promise<NextResponse | null> {
  if (!hasAdminSupabase() || !trialEmailConfigured())
    return trialCodeFailure('not_configured', 503);
  const admin = createAdminSupabaseClient();
  const { data: previous } = await admin
    .from('trial_codes')
    .select('sent_at')
    .eq('user_id', userId)
    .maybeSingle();
  if (
    previous?.sent_at &&
    Date.now() - new Date(previous.sent_at as string).getTime() < RESEND_AFTER_SECONDS * 1000
  ) {
    return trialCodeFailure('rate_limited', 429);
  }
  const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
  const { error } = await admin.from('trial_codes').upsert({
    user_id: userId,
    code_hash: hashCode(userId, code).toString('hex'),
    expires_at: new Date(Date.now() + TRIAL_CODE_MINUTES * 60_000).toISOString(),
    attempts: 0,
    sent_at: new Date().toISOString(),
  });
  if (error) return trialCodeFailure('send_failed', 500);
  if (!(await sendTrialEmail(email, code))) return trialCodeFailure('send_failed', 502);
  return null;
}

/** Checks the code. Returns an error response, or null after recording the proof. */
export async function checkTrialCode(userId: string, code: string): Promise<NextResponse | null> {
  if (!hasAdminSupabase()) return trialCodeFailure('not_configured', 503);
  const admin = createAdminSupabaseClient();
  const { data: row } = await admin
    .from('trial_codes')
    .select('code_hash, expires_at, attempts')
    .eq('user_id', userId)
    .maybeSingle();
  if (!row || new Date(row.expires_at as string).getTime() < Date.now()) {
    return trialCodeFailure('wrong_code', 422);
  }
  if ((row.attempts as number) >= MAX_TRIES) return trialCodeFailure('too_many_tries', 429);

  const expected = Buffer.from(row.code_hash as string, 'hex');
  const given = hashCode(userId, code);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) {
    await admin
      .from('trial_codes')
      .update({ attempts: (row.attempts as number) + 1 })
      .eq('user_id', userId);
    return trialCodeFailure('wrong_code', 422);
  }

  // Right code: it works once.
  await admin.from('trial_codes').delete().eq('user_id', userId);
  const { error } = await admin
    .from('trial_verifications')
    .upsert({ user_id: userId, verified_at: new Date().toISOString() });
  if (error) return trialCodeFailure('verify_failed', 500);
  return null;
}

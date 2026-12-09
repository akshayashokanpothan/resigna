import 'server-only';
import { NextResponse } from 'next/server';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { createAdminSupabaseClient, hasAdminSupabase } from '@/lib/supabase/admin';

/**
 * The Pro trial needs a one-time code sent to the owner's own email (Akshay, 9 Dec 2026).
 * Supabase Auth sends and checks the code (the same mail setup as sign-in codes). When it
 * checks out, the server records a short proof with the service role; the database
 * function start_workspace_trial() uses that proof once (migration 0041).
 */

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

/** Sends the code. Returns an error response, or null when the email is on its way. */
export async function sendTrialCode(email: string): Promise<NextResponse | null> {
  const supabase = await createServerSupabaseClient();
  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: { shouldCreateUser: false },
  });
  if (!error) return null;
  const m = error.message.toLowerCase();
  if (error.status === 429 || m.includes('rate limit') || m.includes('security purposes')) {
    return trialCodeFailure('rate_limited', 429);
  }
  return trialCodeFailure('send_failed', 502);
}

/** Checks the code. Returns an error response, or null after recording the proof. */
export async function checkTrialCode(
  email: string,
  userId: string,
  code: string,
): Promise<NextResponse | null> {
  if (!hasAdminSupabase()) return trialCodeFailure('not_configured', 503);
  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase.auth.verifyOtp({ email, token: code, type: 'email' });
  if (error || data.user?.id !== userId) return trialCodeFailure('wrong_code', 422);
  const { error: saveError } = await createAdminSupabaseClient()
    .from('trial_verifications')
    .upsert({ user_id: userId, verified_at: new Date().toISOString() });
  if (saveError) return trialCodeFailure('verify_failed', 500);
  return null;
}

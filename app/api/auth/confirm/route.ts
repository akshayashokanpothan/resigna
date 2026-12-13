import { NextResponse } from 'next/server';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { ROUTES } from '@/shared/constants/routes';
import { scheduleWelcome } from '@/modules/email/server/events.server';
import { readEmailLinkParams } from '@/modules/auth/utils/email-link';

/**
 * Email link handler: magic link sign-in, signup confirmation and password reset.
 *
 * - `token_hash` + `type` (from our email templates): verified on the server, so the link
 *   works on any device or browser, not only the one that asked for it.
 * - `code` (Supabase's default templates, PKCE): exchanged for a session; only works in the
 *   browser that requested the email.
 */
export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const { tokenHash, type, code, next } = readEmailLinkParams(searchParams, ROUTES.overview);
  const supabase = await createServerSupabaseClient();

  if (tokenHash && type) {
    const { error } = await supabase.auth.verifyOtp({ type, token_hash: tokenHash });
    if (!error) {
      scheduleWelcome(supabase);
      return NextResponse.redirect(`${origin}${next}`);
    }
  } else if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      scheduleWelcome(supabase);
      return NextResponse.redirect(`${origin}${next}`);
    }
  }

  // A used or expired reset link should lead back to asking for a new one, not to sign-in.
  if (type === 'recovery' || next.startsWith(ROUTES.resetPassword)) {
    return NextResponse.redirect(`${origin}${ROUTES.forgotPassword}?error=link_expired`);
  }

  return NextResponse.redirect(`${origin}${ROUTES.login}?error=link_expired`);
}

import { createServerSupabaseClient } from '@/lib/supabase/server';
import { NextResponse } from 'next/server';
import { ROUTES } from '@/shared/constants/routes';
import { safeRedirectPath } from '@/shared/utils/redirect';
import { scheduleWelcome } from '@/modules/email/server/events.server';
import { oauthErrorKey } from '@/modules/auth/utils/oauth-providers';

/**
 * Auth callback handler.
 * Supabase redirects here after Google/Microsoft/GitHub sign-in and after email
 * confirmation links. Exchanges the auth code for a session and redirects
 * to /projects.
 */
export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get('code');
  const next = safeRedirectPath(searchParams.get('next'), ROUTES.overview);
  const providerError = searchParams.get('error');

  // The provider sent the user back without signing in, e.g. they pressed Cancel
  // on the Google or Microsoft account screen (error=access_denied).
  if (providerError && !searchParams.get('code')) {
    return NextResponse.redirect(`${origin}${ROUTES.login}?error=${oauthErrorKey(providerError)}`);
  }

  if (code) {
    const supabase = await createServerSupabaseClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);

    if (!error) {
      scheduleWelcome(supabase);
      return NextResponse.redirect(`${origin}${next}`);
    }
  }

  // No code (Supabase sends `error` instead when a link is expired or used),
  // or the exchange failed, e.g. a confirmation link opened in another browser.
  return NextResponse.redirect(`${origin}${ROUTES.login}?error=auth_failed`);
}

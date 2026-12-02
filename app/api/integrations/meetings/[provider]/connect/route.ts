import { randomBytes } from 'node:crypto';
import { NextResponse, type NextRequest } from 'next/server';
import { env } from '@/config/env';
import { signedIn, unauthorized } from '@/modules/integrations/meetings/http.server';
import {
  providerConfigured,
  providerCredentials,
} from '@/modules/integrations/meetings/meetings.server';
import {
  authorizeUrl,
  isAccountProvider,
  redirectUri,
} from '@/modules/integrations/meetings/providers';

/**
 * GET /api/integrations/meetings/:provider/connect[?returnTo=/path]
 * Sends the signed-in person to Google, Zoom, Microsoft or Miro to allow access
 * (meeting transcripts; Miro boards, read only). A one-time state cookie ties the answer to them.
 */
export async function GET(request: NextRequest, ctx: { params: Promise<{ provider: string }> }) {
  const { provider } = await ctx.params;
  if (!isAccountProvider(provider))
    return NextResponse.json({ error: 'Unknown provider.' }, { status: 404 });
  const { userId } = await signedIn();
  if (!userId) return unauthorized();
  if (!providerConfigured(provider)) {
    return NextResponse.redirect(
      new URL('/settings?tab=integrations&meetings=not_configured', env.NEXT_PUBLIC_APP_URL),
    );
  }
  const returnTo = request.nextUrl.searchParams.get('returnTo');
  const safeReturn =
    returnTo && /^\/(?!\/)[\w\-/?=&%.]*$/.test(returnTo) ? returnTo : '/settings?tab=integrations';
  const state = randomBytes(24).toString('base64url');
  const response = NextResponse.redirect(
    authorizeUrl(provider, {
      clientId: providerCredentials(provider).id,
      redirectUri: redirectUri(env.NEXT_PUBLIC_APP_URL, provider),
      state,
    }),
  );
  response.cookies.set(
    `rsg_meet_${provider}`,
    JSON.stringify({ state, returnTo: safeReturn, userId }),
    {
      httpOnly: true,
      secure: env.NEXT_PUBLIC_APP_URL.startsWith('https://'),
      sameSite: 'lax',
      path: `/api/integrations/meetings/${provider}`,
      maxAge: 600,
    },
  );
  return response;
}

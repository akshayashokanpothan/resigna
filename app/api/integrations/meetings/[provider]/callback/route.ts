import { NextResponse, type NextRequest } from 'next/server';
import { env } from '@/config/env';
import { signedIn } from '@/modules/integrations/meetings/http.server';
import { exchangeCode, fetchAccount } from '@/modules/integrations/meetings/meetings.server';
import { PROVIDERS, isMeetingProvider } from '@/modules/integrations/meetings/providers';

/**
 * GET /api/integrations/meetings/:provider/callback?code&state
 * The provider sends the person back here. Checks the state cookie, swaps the
 * code for tokens and saves them (encrypted, in Vault) for the signed-in person.
 */
export async function GET(request: NextRequest, ctx: { params: Promise<{ provider: string }> }) {
  const { provider } = await ctx.params;
  const back = (path: string, result: string) => {
    const url = new URL(path, env.NEXT_PUBLIC_APP_URL);
    url.searchParams.set('meetings', result);
    const response = NextResponse.redirect(url);
    response.cookies.delete({
      name: `rsg_meet_${provider}`,
      path: `/api/integrations/meetings/${provider}`,
    });
    return response;
  };
  if (!isMeetingProvider(provider)) return back('/settings?tab=integrations', 'failed');

  let saved: { state?: string; returnTo?: string; userId?: string } = {};
  try {
    saved = JSON.parse(request.cookies.get(`rsg_meet_${provider}`)?.value ?? '{}');
  } catch {
    saved = {};
  }
  const returnTo = saved.returnTo ?? '/settings?tab=integrations';
  const params = request.nextUrl.searchParams;
  if (params.get('error')) return back(returnTo, 'declined');
  const code = params.get('code');
  if (!code || !saved.state || params.get('state') !== saved.state) return back(returnTo, 'failed');

  const { supabase, userId } = await signedIn();
  if (!userId || userId !== saved.userId) return back(returnTo, 'failed');

  try {
    const tokens = await exchangeCode(provider, code);
    const account = await fetchAccount(provider, tokens.accessToken);
    if (!account.id) throw new Error('No account id');
    const { error } = await supabase.rpc('meeting_connection_save', {
      p_provider: provider,
      p_account_id: account.id,
      p_account_email: account.email,
      p_account_name: account.name,
      p_scopes: PROVIDERS[provider].scopes,
      p_tokens: JSON.stringify(tokens),
    });
    if (error) throw new Error(error.message);
    return back(returnTo, `connected_${provider}`);
  } catch (e) {
    console.error('[meetings] connect failed', provider, e);
    return back(returnTo, 'failed');
  }
}

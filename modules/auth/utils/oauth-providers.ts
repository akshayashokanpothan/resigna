import type { OAuthProvider } from '../types/auth.types';

/** Every social sign-in Resigna knows how to show, in the order the buttons appear. */
export const OAUTH_PROVIDER_ORDER: readonly OAuthProvider[] = ['google', 'azure', 'github'];

/**
 * Reads NEXT_PUBLIC_AUTH_PROVIDERS, e.g. "google,azure".
 * A button only shows once its provider is switched on in Supabase, so an
 * unset or empty value shows no social buttons at all. Unknown names are
 * ignored, and "microsoft" is accepted as another name for "azure".
 */
export function parseEnabledProviders(raw: string | null | undefined): OAuthProvider[] {
  if (!raw) return [];
  const wanted = new Set(
    raw
      .split(',')
      .map((p) => p.trim().toLowerCase())
      .map((p) => (p === 'microsoft' ? 'azure' : p)),
  );
  return OAUTH_PROVIDER_ORDER.filter((p) => wanted.has(p));
}

/** Where the provider sends the user back to; `next` survives the round trip. */
export function buildOAuthRedirectUrl(appUrl: string, next: string): string {
  const base = appUrl.replace(/\/+$/, '');
  return `${base}/api/auth/callback?next=${encodeURIComponent(next)}`;
}

/**
 * Extra options per provider.
 * - Google: always show the account picker, so people with a work and a
 *   personal Google account can choose.
 * - Microsoft: Supabase needs the `email` scope, or the user comes back
 *   without an email address and sign-in fails.
 */
export function providerOptions(provider: OAuthProvider): {
  scopes?: string;
  queryParams?: Record<string, string>;
} {
  switch (provider) {
    case 'google':
      return { queryParams: { prompt: 'select_account' } };
    case 'azure':
      return { scopes: 'email', queryParams: { prompt: 'select_account' } };
    default:
      return {};
  }
}

/** Maps the `error` a provider sends back to the login page's error key. */
export function oauthErrorKey(providerError: string | null): 'oauth_cancelled' | 'oauth_failed' {
  return providerError === 'access_denied' ? 'oauth_cancelled' : 'oauth_failed';
}

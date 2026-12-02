import { describe, expect, it } from 'vitest';
import {
  buildOAuthRedirectUrl,
  oauthErrorKey,
  parseEnabledProviders,
  providerOptions,
} from './oauth-providers';

describe('parseEnabledProviders', () => {
  it('shows nothing when unset or empty', () => {
    expect(parseEnabledProviders(undefined)).toEqual([]);
    expect(parseEnabledProviders('')).toEqual([]);
  });

  it('keeps a fixed order and ignores unknown names', () => {
    expect(parseEnabledProviders('github, Azure ,google,apple')).toEqual([
      'google',
      'azure',
      'github',
    ]);
  });

  it('accepts microsoft as azure', () => {
    expect(parseEnabledProviders('microsoft')).toEqual(['azure']);
  });
});

describe('buildOAuthRedirectUrl', () => {
  it('points at the callback with an encoded next path', () => {
    expect(buildOAuthRedirectUrl('https://app.example.com/', '/connect/BCDF-GHJK')).toBe(
      'https://app.example.com/api/auth/callback?next=%2Fconnect%2FBCDF-GHJK',
    );
  });
});

describe('providerOptions', () => {
  it('asks Microsoft for the email scope', () => {
    expect(providerOptions('azure').scopes).toBe('email');
  });

  it('asks for no extra Google scopes', () => {
    expect(providerOptions('google').scopes).toBeUndefined();
  });
});

describe('oauthErrorKey', () => {
  it('treats access_denied as a cancel', () => {
    expect(oauthErrorKey('access_denied')).toBe('oauth_cancelled');
    expect(oauthErrorKey('server_error')).toBe('oauth_failed');
  });
});

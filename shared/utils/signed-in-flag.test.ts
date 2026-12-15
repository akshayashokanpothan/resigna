import { describe, expect, it } from 'vitest';
import { signedInCookieDomain } from './signed-in-flag';

describe('signedInCookieDomain', () => {
  it('uses the landing host when the app is its subdomain', () => {
    expect(signedInCookieDomain('https://app.resigna.space', 'https://resigna.space')).toBe(
      'resigna.space',
    );
    expect(
      signedInCookieDomain('https://beta.app.resigna.space', 'https://beta.resigna.space'),
    ).toBe('resigna.space');
  });

  it('returns undefined without a shared parent host', () => {
    expect(signedInCookieDomain('http://localhost:3000', 'http://localhost:3000')).toBeUndefined();
    expect(signedInCookieDomain('https://a.example.com', 'https://b.other.com')).toBeUndefined();
    expect(signedInCookieDomain('not a url', 'https://resigna.space')).toBeUndefined();
  });
});

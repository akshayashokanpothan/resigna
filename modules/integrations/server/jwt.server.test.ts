import { createHmac, createPublicKey, generateKeyPairSync, verify } from 'node:crypto';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

const { hasApiSigningKey, mintUserJwt, resetApiSignerForTests } = await import('./jwt.server');

const USER = '7e000000-0000-0000-0000-000000000001';
const NOW = Date.parse('2026-12-01T12:00:00Z');

function parts(jwt: string) {
  const [h, p, s] = jwt.split('.');
  return {
    header: JSON.parse(Buffer.from(h!, 'base64url').toString()) as Record<string, unknown>,
    payload: JSON.parse(Buffer.from(p!, 'base64url').toString()) as Record<string, unknown>,
    signed: `${h}.${p}`,
    signature: Buffer.from(s!, 'base64url'),
  };
}

afterEach(() => {
  delete process.env.RESIGNA_API_JWT_KEY;
  resetApiSignerForTests();
});

describe('mintUserJwt', () => {
  it('is off without a key', () => {
    expect(hasApiSigningKey()).toBe(false);
    expect(() => mintUserJwt(USER)).toThrow(/not set/);
  });

  it('signs HS256 with a shared secret (local stack)', () => {
    const secret = 'super-secret-jwt-token-with-at-least-32-characters-long';
    process.env.RESIGNA_API_JWT_KEY = secret;
    const jwt = parts(mintUserJwt(USER, NOW));
    expect(jwt.header).toEqual({ alg: 'HS256', typ: 'JWT' });
    expect(jwt.payload).toMatchObject({
      sub: USER,
      role: 'authenticated',
      aud: 'authenticated',
      iat: NOW / 1000,
      exp: NOW / 1000 + 300,
    });
    const expected = createHmac('sha256', secret).update(jwt.signed).digest();
    expect(jwt.signature.equals(expected)).toBe(true);
  });

  it('signs ES256 with a private JWK and names its kid', () => {
    const { privateKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
    const jwk = { ...privateKey.export({ format: 'jwk' }), kid: 'resigna-api-1', alg: 'ES256' };
    process.env.RESIGNA_API_JWT_KEY = JSON.stringify(jwk);
    const jwt = parts(mintUserJwt(USER, NOW));
    expect(jwt.header).toEqual({ alg: 'ES256', typ: 'JWT', kid: 'resigna-api-1' });
    const ok = verify(
      'sha256',
      Buffer.from(jwt.signed),
      { key: createPublicKey(privateKey), dsaEncoding: 'ieee-p1363' },
      jwt.signature,
    );
    expect(ok).toBe(true);
  });

  it('refuses a short secret', () => {
    process.env.RESIGNA_API_JWT_KEY = 'short';
    expect(() => hasApiSigningKey()).toThrow(/32 characters/);
  });
});

import 'server-only';
import { createHmac, createPrivateKey, sign, type JsonWebKey, type KeyObject } from 'node:crypto';
import { API_JWT_TTL_SECONDS } from '../domain/api.domain';

/**
 * Short-lived database tokens for API calls.
 *
 * The API checks a Resigna token, then calls Supabase as that person with a
 * JWT that lives five minutes, so row-level security decides what the call can
 * see, exactly as in the app. Supabase must trust the key that signs it:
 *
 *   RESIGNA_API_JWT_KEY
 *     - a private JWK (JSON, ES256 or RS256, with "kid") that is also imported
 *       into Supabase → JWT signing keys as a standby key (production); or
 *     - a shared secret string (HS256), the local stack's JWT secret (tests).
 *
 * Server only. Never NEXT_PUBLIC_.
 */

interface Signer {
  alg: 'ES256' | 'RS256' | 'HS256';
  kid?: string;
  sign: (data: string) => string;
}

let _signer: Signer | null | undefined;

function loadSigner(): Signer | null {
  const raw = process.env.RESIGNA_API_JWT_KEY?.trim();
  if (!raw) return null;

  if (raw.startsWith('{')) {
    const jwk = JSON.parse(raw) as JsonWebKey & { kid?: string; alg?: string };
    const key: KeyObject = createPrivateKey({ key: jwk, format: 'jwk' });
    if (jwk.kty === 'EC') {
      return {
        alg: 'ES256',
        kid: jwk.kid,
        sign: (data) =>
          sign('sha256', Buffer.from(data), { key, dsaEncoding: 'ieee-p1363' }).toString(
            'base64url',
          ),
      };
    }
    if (jwk.kty === 'RSA') {
      return {
        alg: 'RS256',
        kid: jwk.kid,
        sign: (data) => sign('sha256', Buffer.from(data), key).toString('base64url'),
      };
    }
    throw new Error('RESIGNA_API_JWT_KEY must be an EC or RSA private JWK, or a shared secret');
  }

  if (raw.length < 32) throw new Error('RESIGNA_API_JWT_KEY secret must be at least 32 characters');
  return {
    alg: 'HS256',
    sign: (data) => createHmac('sha256', raw).update(data).digest('base64url'),
  };
}

function signer(): Signer | null {
  if (_signer === undefined) _signer = loadSigner();
  return _signer;
}

/** Whether the API can run here (the signing key is set). */
export function hasApiSigningKey(): boolean {
  return signer() !== null;
}

const b64 = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url');

/**
 * A JWT for `userId` with the authenticated role, good for five minutes. `actor: 'agent'` marks it
 * as R-Agent's own token: the database (migration 0059) refuses to let it accept, publish or share.
 */
export function mintUserJwt(
  userId: string,
  now: number = Date.now(),
  options: { actor?: 'agent' } = {},
): string {
  const s = signer();
  if (!s) throw new Error('RESIGNA_API_JWT_KEY is not set');
  const iat = Math.floor(now / 1000);
  const header = b64({ alg: s.alg, typ: 'JWT', ...(s.kid ? { kid: s.kid } : {}) });
  const payload = b64({
    sub: userId,
    role: 'authenticated',
    aud: 'authenticated',
    iat,
    exp: iat + API_JWT_TTL_SECONDS,
    ...(options.actor ? { resigna_actor: options.actor } : {}),
  });
  return `${header}.${payload}.${s.sign(`${header}.${payload}`)}`;
}

/** For tests: forget the cached key so a changed env var is read again. */
export function resetApiSignerForTests(): void {
  _signer = undefined;
}

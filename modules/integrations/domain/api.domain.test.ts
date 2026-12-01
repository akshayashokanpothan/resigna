import { describe, expect, it } from 'vitest';
import {
  bearerToken,
  canWrite,
  isLiveToken,
  isUuid,
  normalizeUserCode,
  pageParams,
  scopesFor,
} from './api.domain';

const TOKEN = `rsg_${'a1'.repeat(32)}`;

describe('bearerToken', () => {
  it('reads a well-formed token', () => {
    expect(bearerToken(`Bearer ${TOKEN}`)).toBe(TOKEN);
    expect(bearerToken(`bearer   ${TOKEN} `)).toBe(TOKEN);
  });

  it('ignores anything else', () => {
    expect(bearerToken(null)).toBeNull();
    expect(bearerToken(TOKEN)).toBeNull();
    expect(bearerToken('Bearer rsg_short')).toBeNull();
    expect(bearerToken('Bearer eyJhbGciOi.x.y')).toBeNull();
  });
});

describe('normalizeUserCode', () => {
  it('accepts any case, spaces and missing dash', () => {
    expect(normalizeUserCode('bcdf-ghjk')).toBe('BCDF-GHJK');
    expect(normalizeUserCode(' BCDF GHJK ')).toBe('BCDF-GHJK');
    expect(normalizeUserCode('bcdfghjk')).toBe('BCDF-GHJK');
  });

  it('rejects vowels, wrong lengths and empty input', () => {
    expect(normalizeUserCode('ABCD-EFGH')).toBeNull();
    expect(normalizeUserCode('BCD-GHJK')).toBeNull();
    expect(normalizeUserCode('')).toBeNull();
    expect(normalizeUserCode(undefined)).toBeNull();
  });
});

describe('scopes', () => {
  it('maps access choices to scopes', () => {
    expect(scopesFor('read')).toEqual(['read']);
    expect(scopesFor('read_write')).toEqual(['read', 'write']);
    expect(canWrite(['read'])).toBe(false);
    expect(canWrite(['read', 'write'])).toBe(true);
  });
});

describe('isLiveToken', () => {
  const now = Date.parse('2026-12-01T12:00:00Z');
  it('is live unless revoked or expired', () => {
    expect(isLiveToken({ revokedAt: null, expiresAt: null }, now)).toBe(true);
    expect(isLiveToken({ revokedAt: null, expiresAt: '2026-12-02T00:00:00Z' }, now)).toBe(true);
    expect(isLiveToken({ revokedAt: null, expiresAt: '2026-11-30T00:00:00Z' }, now)).toBe(false);
    expect(isLiveToken({ revokedAt: '2026-11-30T00:00:00Z', expiresAt: null }, now)).toBe(false);
  });
});

describe('pageParams', () => {
  it('defaults and clamps', () => {
    expect(pageParams(new URLSearchParams())).toEqual({ limit: 200, offset: 0 });
    expect(pageParams(new URLSearchParams('limit=9999&offset=-4'))).toEqual({
      limit: 500,
      offset: 0,
    });
    expect(pageParams(new URLSearchParams('limit=10&offset=20'))).toEqual({
      limit: 10,
      offset: 20,
    });
  });
});

describe('isUuid', () => {
  it('checks the shape', () => {
    expect(isUuid('7e000000-0000-0000-0000-000000000001')).toBe(true);
    expect(isUuid('nope')).toBe(false);
    expect(isUuid(42)).toBe(false);
  });
});

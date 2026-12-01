import type { ApiScope, ApiToken } from '../types/integrations.types';

/** Personal and plugin tokens: "rsg_" and 64 hex characters. */
export const API_TOKEN_PATTERN = /^rsg_[0-9a-f]{64}$/;

/** The plugin's secret device code: "rsd_" and 64 hex characters. */
export const DEVICE_CODE_PATTERN = /^rsd_[0-9a-f]{64}$/;

/** The short code a person types or sees: four letters, a dash, four letters. */
export const USER_CODE_PATTERN = /^[BCDFGHJKLMNPQRSTVWXZ]{4}-[BCDFGHJKLMNPQRSTVWXZ]{4}$/;

/** Seconds a plugin waits between polls while the person approves. */
export const DEVICE_POLL_INTERVAL_SECONDS = 3;

/** Lifetime of the short-lived database token minted for each API call. */
export const API_JWT_TTL_SECONDS = 300;

/** Most rows one list call returns; callers page with offset. */
export const API_MAX_PAGE = 500;
export const API_DEFAULT_PAGE = 200;

/** The token from an `Authorization: Bearer …` header, or null. */
export function bearerToken(header: string | null): string | null {
  if (!header) return null;
  const match = /^Bearer\s+(\S+)$/i.exec(header.trim());
  const token = match?.[1];
  return token && API_TOKEN_PATTERN.test(token) ? token : null;
}

/**
 * A user code as typed: any case, with or without the dash or spaces.
 * Returns the canonical "ABCD-EFGH" form, or null if it can't be one.
 */
export function normalizeUserCode(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const letters = raw.toUpperCase().replace(/[^A-Z]/g, '');
  if (letters.length !== 8) return null;
  const code = `${letters.slice(0, 4)}-${letters.slice(4)}`;
  return USER_CODE_PATTERN.test(code) ? code : null;
}

export function scopesFor(access: 'read' | 'read_write'): ApiScope[] {
  return access === 'read_write' ? ['read', 'write'] : ['read'];
}

export function canWrite(scopes: readonly string[]): boolean {
  return scopes.includes('write');
}

/** Whether a token can still be used at `now`. */
export function isLiveToken(
  token: Pick<ApiToken, 'revokedAt' | 'expiresAt'>,
  now: number,
): boolean {
  if (token.revokedAt) return false;
  return !token.expiresAt || new Date(token.expiresAt).getTime() > now;
}

/** limit and offset from a query string, clamped to the API's page size. */
export function pageParams(params: URLSearchParams): { limit: number; offset: number } {
  const limit = Number.parseInt(params.get('limit') ?? '', 10);
  const offset = Number.parseInt(params.get('offset') ?? '', 10);
  return {
    limit: Number.isFinite(limit) ? Math.min(Math.max(limit, 1), API_MAX_PAGE) : API_DEFAULT_PAGE,
    offset: Number.isFinite(offset) ? Math.max(offset, 0) : 0,
  };
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(value: unknown): value is string {
  return typeof value === 'string' && UUID_PATTERN.test(value);
}

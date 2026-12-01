import 'server-only';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { NextResponse } from 'next/server';
import { env } from '@/config/env';
import { logger } from '@/shared/logger';
import { bearerToken, canWrite } from '../domain/api.domain';
import { hasApiSigningKey, mintUserJwt } from './jwt.server';

/**
 * Plumbing shared by every /api/v1 route: CORS (the FigJam plugin runs in an
 * iframe with a null origin, and calls carry a bearer token, never cookies),
 * JSON errors in one shape, and token checks.
 */

const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Authorization, Content-Type',
  'Access-Control-Max-Age': '86400',
};

export type ApiErrorCode =
  | 'unauthorized'
  | 'forbidden'
  | 'not_found'
  | 'invalid_request'
  | 'rate_limited'
  | 'not_configured'
  | 'server_error';

const STATUS: Record<ApiErrorCode, number> = {
  unauthorized: 401,
  forbidden: 403,
  not_found: 404,
  invalid_request: 400,
  rate_limited: 429,
  not_configured: 503,
  server_error: 500,
};

export function apiJson(body: unknown, status = 200, headers: Record<string, string> = {}) {
  return NextResponse.json(body, {
    status,
    headers: { ...CORS_HEADERS, 'Cache-Control': 'no-store', ...headers },
  });
}

export function apiError(
  code: ApiErrorCode,
  message: string,
  headers: Record<string, string> = {},
) {
  return apiJson({ error: { code, message } }, STATUS[code], headers);
}

/** Answer to a CORS preflight. */
export function apiOptions() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

/** A Supabase client with the publishable key and, optionally, a user JWT. */
export function apiSupabase(jwt?: string): SupabaseClient {
  return createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: jwt ? { headers: { Authorization: `Bearer ${jwt}` } } : undefined,
  });
}

export interface ApiCaller {
  userId: string;
  tokenId: string;
  scopes: string[];
  /** Runs as the caller: every query goes through RLS. */
  supabase: SupabaseClient;
}

type Authed = { ok: true; caller: ApiCaller } | { ok: false; response: NextResponse };

/** Checks the bearer token; on success returns a client that acts as its owner. */
export async function authenticate(
  request: Request,
  need: 'read' | 'write' = 'read',
): Promise<Authed> {
  if (!hasApiSigningKey()) {
    return {
      ok: false,
      response: apiError('not_configured', 'The Resigna API is not switched on here yet.'),
    };
  }
  const token = bearerToken(request.headers.get('authorization'));
  if (!token) {
    return {
      ok: false,
      response: apiError('unauthorized', 'Send a Resigna token as "Authorization: Bearer rsg_…".'),
    };
  }

  const { data, error } = await apiSupabase().rpc('api_authenticate', { p_token: token });
  if (error) {
    logger.error('API token check failed', error);
    return { ok: false, response: apiError('server_error', 'Could not check the token.') };
  }
  const row = (
    data as { user_id: string; token_id: string; scopes: string[]; rate_limited: boolean }[] | null
  )?.[0];
  if (!row) {
    return {
      ok: false,
      response: apiError(
        'unauthorized',
        'This token is not valid. It may have been revoked or expired.',
      ),
    };
  }
  if (row.rate_limited) {
    return {
      ok: false,
      response: apiError('rate_limited', 'Too many requests. Try again in a minute.', {
        'Retry-After': '60',
      }),
    };
  }
  if (need === 'write' && !canWrite(row.scopes)) {
    return {
      ok: false,
      response: apiError('forbidden', 'This token can only read. Create one with write access.'),
    };
  }

  return {
    ok: true,
    caller: {
      userId: row.user_id,
      tokenId: row.token_id,
      scopes: row.scopes,
      supabase: apiSupabase(mintUserJwt(row.user_id)),
    },
  };
}

/** Reads a JSON body, or null when it isn't a JSON object. */
export async function readJson(request: Request): Promise<Record<string, unknown> | null> {
  try {
    const body: unknown = await request.json();
    return body && typeof body === 'object' && !Array.isArray(body)
      ? (body as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

/**
 * Runs a route body and turns thrown errors into JSON. ApiFailure carries a
 * code and message meant for the caller; anything else is logged and hidden.
 */
export class ApiFailure extends Error {
  constructor(
    readonly code: ApiErrorCode,
    message: string,
  ) {
    super(message);
    this.name = 'ApiFailure';
  }
}

export async function handle(label: string, run: () => Promise<Response>): Promise<Response> {
  try {
    return await run();
  } catch (error) {
    if (error instanceof ApiFailure) return apiError(error.code, error.message);
    logger.error(`API ${label} failed`, error);
    return apiError('server_error', 'Something went wrong. Please try again.');
  }
}

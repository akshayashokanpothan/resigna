import type { PostgrestError, SupabaseClient } from '@supabase/supabase-js';
import { AppError } from '@/shared/errors/AppError';
import { ErrorCode } from '@/shared/errors/error-codes';
import { scopesFor } from '../domain/api.domain';
import type {
  ApiScope,
  ApiToken,
  ApiTokenKind,
  CreateApiTokenInput,
  DeviceRequest,
  DeviceRequestStatus,
  NewApiToken,
} from '../types/integrations.types';

type Row = Record<string, unknown>;

function fail(code: ErrorCode, error: PostgrestError | Error): never {
  throw new AppError({ code, message: error.message, cause: error });
}

/**
 * The signed-in person's API tokens and plugin sign-ins (migration 0023).
 * Tokens are read through RLS (own rows only) and made or revoked through
 * database functions, so a hash or scope is never written from the browser.
 */
export class SupabaseApiTokensRepository {
  constructor(private readonly supabase: SupabaseClient) {}

  async list(): Promise<ApiToken[]> {
    const { data, error } = await this.supabase
      .from('api_tokens')
      .select(
        'id, name, kind, token_prefix, scopes, expires_at, last_used_at, revoked_at, created_at',
      )
      .order('created_at', { ascending: false });
    if (error) fail(ErrorCode.RESEARCH_LOAD_FAILED, error);
    return ((data ?? []) as Row[]).map((r) => ({
      id: r.id as string,
      name: r.name as string,
      kind: r.kind as ApiTokenKind,
      prefix: r.token_prefix as string,
      scopes: r.scopes as ApiScope[],
      expiresAt: (r.expires_at as string | null) ?? null,
      lastUsedAt: (r.last_used_at as string | null) ?? null,
      revokedAt: (r.revoked_at as string | null) ?? null,
      createdAt: r.created_at as string,
    }));
  }

  /** Makes a token and returns it once; only its hash is kept. */
  async create(input: CreateApiTokenInput): Promise<NewApiToken> {
    const { data, error } = await this.supabase.rpc('api_create_token', {
      p_name: input.name.trim(),
      p_scopes: scopesFor(input.access),
      p_expires_in_days: input.expiresInDays,
    });
    if (error) fail(ErrorCode.RESEARCH_SAVE_FAILED, error);
    const row = (data as Row[] | null)?.[0];
    if (!row) fail(ErrorCode.RESEARCH_SAVE_FAILED, new Error('No token was returned.'));
    return {
      id: row.id as string,
      token: row.token as string,
      prefix: row.token_prefix as string,
    };
  }

  async revoke(id: string): Promise<void> {
    const { error } = await this.supabase.rpc('api_revoke_token', { p_id: id });
    if (error) fail(ErrorCode.RESEARCH_SAVE_FAILED, error);
  }

  /** A plugin sign-in by its user code, or null when there is none. */
  async lookupDevice(userCode: string): Promise<DeviceRequest | null> {
    const { data, error } = await this.supabase.rpc('api_device_lookup', {
      p_user_code: userCode,
    });
    if (error) fail(ErrorCode.RESEARCH_LOAD_FAILED, error);
    const row = (data as Row[] | null)?.[0];
    if (!row) return null;
    return {
      clientName: row.client_name as string,
      scopes: row.scopes as ApiScope[],
      status: row.status as DeviceRequestStatus,
      expiresAt: row.expires_at as string,
    };
  }

  /** Approves or denies a pending sign-in. False when it was no longer pending. */
  async decideDevice(userCode: string, approve: boolean): Promise<boolean> {
    const { data, error } = await this.supabase.rpc('api_device_decide', {
      p_user_code: userCode,
      p_approve: approve,
    });
    if (error) fail(ErrorCode.RESEARCH_SAVE_FAILED, error);
    return data === true;
  }
}

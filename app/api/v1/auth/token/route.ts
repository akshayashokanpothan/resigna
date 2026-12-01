import { DEVICE_CODE_PATTERN } from '@/modules/integrations/domain/api.domain';
import { ApiRepository } from '@/modules/integrations/server/api.repository';
import {
  apiJson,
  apiOptions,
  apiSupabase,
  authenticate,
  handle,
  readJson,
} from '@/modules/integrations/server/http.server';

/**
 * POST /api/v1/auth/token { deviceCode } — the plugin polls until the person
 * approves. Answers follow the OAuth device flow (RFC 8628):
 *   200 { accessToken, tokenType: "bearer", scopes }
 *   400 { error: "authorization_pending" | "slow_down" | "access_denied" | "expired_token" }
 */
export async function POST(request: Request) {
  return handle('device exchange', async () => {
    const body = await readJson(request);
    const deviceCode = typeof body?.deviceCode === 'string' ? body.deviceCode : '';
    if (!DEVICE_CODE_PATTERN.test(deviceCode)) {
      return apiJson({ error: 'expired_token' }, 400);
    }
    const { data, error } = await apiSupabase().rpc('api_device_exchange', {
      p_device_code: deviceCode,
    });
    if (error) throw new Error(error.message);
    const row = (data as { status: string; token: string | null; scopes: string[] | null }[])[0];
    if (!row || row.status !== 'ok' || !row.token) {
      return apiJson({ error: row?.status ?? 'expired_token' }, 400);
    }
    return apiJson({ accessToken: row.token, tokenType: 'bearer', scopes: row.scopes ?? [] });
  });
}

/** DELETE /api/v1/auth/token — signs the caller's token out (revokes it). */
export async function DELETE(request: Request) {
  return handle('token revoke', async () => {
    const auth = await authenticate(request);
    if (!auth.ok) return auth.response;
    await new ApiRepository(auth.caller.supabase).revokeToken(auth.caller.tokenId);
    return apiJson({ revoked: true });
  });
}

export const OPTIONS = apiOptions;

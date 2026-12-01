import { env } from '@/config/env';
import { DEVICE_POLL_INTERVAL_SECONDS } from '@/modules/integrations/domain/api.domain';
import {
  apiError,
  apiJson,
  apiOptions,
  apiSupabase,
  handle,
  readJson,
} from '@/modules/integrations/server/http.server';
import { hasApiSigningKey } from '@/modules/integrations/server/jwt.server';
import { ROUTES } from '@/shared/constants/routes';

/**
 * POST /api/v1/auth/device { clientName? } — starts a plugin sign-in (P7-2).
 * The plugin keeps deviceCode secret, shows userCode, and opens
 * verificationUriComplete; then it polls POST /api/v1/auth/token.
 */
export async function POST(request: Request) {
  return handle('device start', async () => {
    if (!hasApiSigningKey()) {
      return apiError('not_configured', 'The Resigna API is not switched on here yet.');
    }
    const body = (await readJson(request)) ?? {};
    const raw = typeof body.clientName === 'string' ? body.clientName.trim() : '';
    const clientName = (raw || 'Resigna plugin').slice(0, 60);

    const { data, error } = await apiSupabase().rpc('api_device_start', {
      p_client_name: clientName,
    });
    if (error) throw new Error(error.message);
    const row = (data as { device_code: string; user_code: string; expires_at: string }[])[0];
    if (!row) throw new Error('no device code returned');

    const base = env.NEXT_PUBLIC_APP_URL.replace(/\/$/, '');
    return apiJson({
      deviceCode: row.device_code,
      userCode: row.user_code,
      verificationUri: `${base}${ROUTES.connect}`,
      verificationUriComplete: `${base}${ROUTES.connectCode(row.user_code)}`,
      expiresIn: Math.max(0, Math.round((Date.parse(row.expires_at) - Date.now()) / 1000)),
      interval: DEVICE_POLL_INTERVAL_SECONDS,
    });
  });
}

export const OPTIONS = apiOptions;

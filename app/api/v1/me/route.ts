import { ApiRepository } from '@/modules/integrations/server/api.repository';
import {
  apiJson,
  apiOptions,
  authenticate,
  handle,
} from '@/modules/integrations/server/http.server';

/** GET /api/v1/me — who the token acts as, what it may do, and their workspaces. */
export async function GET(request: Request) {
  return handle('me', async () => {
    const auth = await authenticate(request);
    if (!auth.ok) return auth.response;
    const repo = new ApiRepository(auth.caller.supabase);
    return apiJson({
      userId: auth.caller.userId,
      scopes: auth.caller.scopes,
      workspaces: await repo.workspaces(),
    });
  });
}

export const OPTIONS = apiOptions;

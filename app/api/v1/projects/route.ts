import { ApiRepository } from '@/modules/integrations/server/api.repository';
import {
  apiJson,
  apiOptions,
  authenticate,
  handle,
} from '@/modules/integrations/server/http.server';
import { pageParams } from '@/modules/integrations/server/v1.server';

/** GET /api/v1/projects — the caller's projects, most recently updated first. */
export async function GET(request: Request) {
  return handle('projects', async () => {
    const auth = await authenticate(request);
    if (!auth.ok) return auth.response;
    const repo = new ApiRepository(auth.caller.supabase);
    const page = pageParams(new URL(request.url).searchParams);
    return apiJson({ projects: await repo.listProjects(page) });
  });
}

export const OPTIONS = apiOptions;

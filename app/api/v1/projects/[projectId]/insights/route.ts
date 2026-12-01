import { apiOptions } from '@/modules/integrations/server/http.server';
import { optionalId, projectRoute } from '@/modules/integrations/server/v1.server';

/** GET /api/v1/projects/:projectId/insights[?studyId=] */
export const GET = projectRoute('insights', 'read', async ({ repo, projectId, search }) => ({
  insights: await repo.listInsights(projectId, optionalId(search, 'studyId')),
}));

export const OPTIONS = apiOptions;

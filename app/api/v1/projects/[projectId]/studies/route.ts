import { apiOptions } from '@/modules/integrations/server/http.server';
import { projectRoute } from '@/modules/integrations/server/v1.server';

/** GET /api/v1/projects/:projectId/studies */
export const GET = projectRoute('studies', 'read', async ({ repo, projectId }) => ({
  studies: await repo.listStudies(projectId),
}));

export const OPTIONS = apiOptions;

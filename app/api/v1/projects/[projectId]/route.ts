import { apiOptions } from '@/modules/integrations/server/http.server';
import { projectRoute } from '@/modules/integrations/server/v1.server';

/** GET /api/v1/projects/:projectId */
export const GET = projectRoute('project', 'read', async ({ repo, projectId }) => ({
  project: await repo.requireProject(projectId),
}));

export const OPTIONS = apiOptions;

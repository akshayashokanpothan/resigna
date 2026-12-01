import { apiOptions } from '@/modules/integrations/server/http.server';
import { projectRoute } from '@/modules/integrations/server/v1.server';

/** GET /api/v1/projects/:projectId/artifacts — personas, journey maps, reports… (not archived). */
export const GET = projectRoute('artifacts', 'read', async ({ repo, projectId }) => ({
  artifacts: await repo.listArtifacts(projectId),
}));

export const OPTIONS = apiOptions;

import { apiOptions } from '@/modules/integrations/server/http.server';
import { projectRoute } from '@/modules/integrations/server/v1.server';

/** GET /api/v1/projects/:projectId/artifacts/:artifactId — the current version and its citations. */
export const GET = projectRoute('artifact', 'read', async ({ repo, projectId, params }) => ({
  artifact: await repo.getArtifact(projectId, params.artifactId!),
}));

export const OPTIONS = apiOptions;

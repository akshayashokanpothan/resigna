import { ApiFailure, apiOptions, readJson } from '@/modules/integrations/server/http.server';
import { bodyText, projectRoute } from '@/modules/integrations/server/v1.server';

/** PATCH /api/v1/projects/:projectId/themes/:themeId { name } — renames a theme. */
export const PATCH = projectRoute(
  'rename theme',
  'write',
  async ({ repo, projectId, params }, request) => {
    const body = await readJson(request);
    if (!body) throw new ApiFailure('invalid_request', 'Send a JSON body.');
    return {
      theme: await repo.renameTheme(projectId, params.themeId!, bodyText(body, 'name', 200)),
    };
  },
);

export const OPTIONS = apiOptions;

import { apiOptions, readJson } from '@/modules/integrations/server/http.server';
import { ApiFailure } from '@/modules/integrations/server/http.server';
import {
  bodyId,
  bodyText,
  optionalId,
  projectRoute,
} from '@/modules/integrations/server/v1.server';

/** GET /api/v1/projects/:projectId/themes[?studyId=] — themes with their observation ids. */
export const GET = projectRoute('themes', 'read', async ({ repo, projectId, search }) => ({
  themes: await repo.listThemes(projectId, optionalId(search, 'studyId')),
}));

/**
 * POST /api/v1/projects/:projectId/themes { name, studyId? } — a new theme from an
 * outside tool (a new FigJam section). It starts as a draft to review in Resigna.
 */
export const POST = projectRoute(
  'create theme',
  'write',
  async ({ repo, projectId, caller }, request) => {
    const body = await readJson(request);
    if (!body) throw new ApiFailure('invalid_request', 'Send a JSON body.');
    return {
      theme: await repo.createDraftTheme(
        projectId,
        caller.userId,
        bodyText(body, 'name', 200),
        bodyId(body, 'studyId'),
      ),
    };
  },
  201,
);

export const OPTIONS = apiOptions;

import { ApiFailure, apiOptions, readJson } from '@/modules/integrations/server/http.server';
import {
  bodyId,
  bodyText,
  optionalId,
  pageParams,
  projectRoute,
} from '@/modules/integrations/server/v1.server';

/**
 * GET /api/v1/projects/:projectId/observations[?studyId=&themeId=&limit=&offset=]
 * Observations with the themes they sit in and the quotes they link to.
 */
export const GET = projectRoute('observations', 'read', async ({ repo, projectId, search }) => ({
  observations: await repo.listObservations(
    projectId,
    { studyId: optionalId(search, 'studyId'), themeId: optionalId(search, 'themeId') },
    pageParams(search),
  ),
}));

/**
 * POST /api/v1/projects/:projectId/observations { content, studyId?, themeId? }
 * A new observation from an outside tool (a new FigJam sticky). It is a draft
 * that the researcher reviews in Resigna, never accepted on its own (P7-7).
 */
export const POST = projectRoute(
  'create observation',
  'write',
  async ({ repo, projectId }, request) => {
    const body = await readJson(request);
    if (!body) throw new ApiFailure('invalid_request', 'Send a JSON body.');
    return {
      observation: await repo.createDraftObservation(projectId, {
        content: bodyText(body, 'content', 2000),
        studyId: bodyId(body, 'studyId'),
        themeId: bodyId(body, 'themeId'),
      }),
    };
  },
  201,
);

export const OPTIONS = apiOptions;

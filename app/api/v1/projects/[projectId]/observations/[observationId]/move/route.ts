import { ApiFailure, apiOptions, readJson } from '@/modules/integrations/server/http.server';
import { bodyId, projectRoute } from '@/modules/integrations/server/v1.server';

/**
 * POST /api/v1/projects/:projectId/observations/:observationId/move
 * { toThemeId, fromThemeId?, keepExisting? }
 * Moves an observation into a theme. With keepExisting it is added and stays
 * where it was (Alt-drag in FigJam, P7-5).
 */
export const POST = projectRoute(
  'move observation',
  'write',
  async ({ repo, projectId, params }, request) => {
    const body = await readJson(request);
    if (!body) throw new ApiFailure('invalid_request', 'Send a JSON body.');
    const toThemeId = bodyId(body, 'toThemeId');
    if (!toThemeId) throw new ApiFailure('invalid_request', 'toThemeId is required.');
    if (body.keepExisting !== undefined && typeof body.keepExisting !== 'boolean') {
      throw new ApiFailure('invalid_request', 'keepExisting must be true or false.');
    }
    return repo.moveObservation(projectId, params.observationId!, {
      toThemeId,
      fromThemeId: bodyId(body, 'fromThemeId'),
      keepExisting: body.keepExisting === true,
    });
  },
);

export const OPTIONS = apiOptions;

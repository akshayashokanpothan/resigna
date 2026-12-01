import { ApiFailure, apiOptions, readJson } from '@/modules/integrations/server/http.server';
import { bodyId, bodyText, projectRoute } from '@/modules/integrations/server/v1.server';

/**
 * POST /api/v1/projects/:projectId/canvases { fileKey, name, studyId?, tool? }
 * Links a FigJam board to the project (or one study). Linking the same file
 * again returns the same canvas.
 */
export const POST = projectRoute('link canvas', 'write', async ({ repo, projectId }, request) => {
  const body = await readJson(request);
  if (!body) throw new ApiFailure('invalid_request', 'Send a JSON body.');
  const tool = body.tool === undefined ? 'figjam' : body.tool;
  if (tool !== 'figjam' && tool !== 'figma') {
    throw new ApiFailure('invalid_request', 'tool must be figjam or figma.');
  }
  return {
    canvas: await repo.linkCanvas(projectId, {
      tool,
      fileKey: bodyText(body, 'fileKey', 200),
      name: bodyText(body, 'name', 200),
      studyId: bodyId(body, 'studyId'),
    }),
  };
});

export const OPTIONS = apiOptions;

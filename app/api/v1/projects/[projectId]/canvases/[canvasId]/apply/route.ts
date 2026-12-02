import { ApiFailure, apiOptions, readJson } from '@/modules/integrations/server/http.server';
import { projectRoute } from '@/modules/integrations/server/v1.server';

const OPS = new Set([
  'move',
  'rename_theme',
  'create_theme',
  'create_observation',
  'edit_observation',
]);

/**
 * POST /api/v1/projects/:projectId/canvases/:canvasId/apply
 * { ops: [{ op, nodeId, ... }] }  (see docs/api/v1.md)
 * What people did on the board, applied to Resigna: renames, moves and copies,
 * and new sections and stickies as suggestions to review. Each op is applied or
 * skipped on its own; the answer has one result per op.
 */
export const POST = projectRoute(
  'apply board changes',
  'write',
  async ({ repo, projectId, params }, request) => {
    const body = await readJson(request);
    if (!body || !Array.isArray(body.ops)) {
      throw new ApiFailure('invalid_request', 'Send { "ops": [...] }.');
    }
    if (body.ops.length > 500) {
      throw new ApiFailure('invalid_request', 'At most 500 changes at once.');
    }
    for (const op of body.ops) {
      if (!op || typeof op !== 'object' || !OPS.has((op as { op?: unknown }).op as string)) {
        throw new ApiFailure(
          'invalid_request',
          `Each change needs "op": one of ${[...OPS].join(', ')}.`,
        );
      }
    }
    return { results: await repo.applyCanvasOps(projectId, params.canvasId!, body.ops) };
  },
);

export const OPTIONS = apiOptions;

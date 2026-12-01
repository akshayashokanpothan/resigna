import { ApiFailure, apiOptions, readJson } from '@/modules/integrations/server/http.server';
import { projectRoute } from '@/modules/integrations/server/v1.server';

/**
 * PUT /api/v1/projects/:projectId/canvases/:canvasId/nodes
 * { nodes: [{ externalNodeId, type: "theme" | "observation" | "evidence", itemId, themeId?, x, y, width?, height? }] }
 * Replaces the board's layout with what the plugin sees. Taking a sticky off the
 * board only removes its card; nothing else in Resigna changes.
 */
export const PUT = projectRoute(
  'sync canvas',
  'write',
  async ({ repo, projectId, params }, request) => {
    const body = await readJson(request);
    if (!body || !Array.isArray(body.nodes)) {
      throw new ApiFailure('invalid_request', 'Send { "nodes": [...] }.');
    }
    if (body.nodes.length > 5000) {
      throw new ApiFailure('invalid_request', 'At most 5000 cards per board.');
    }
    return repo.syncCanvasNodes(projectId, params.canvasId!, body.nodes);
  },
);

export const OPTIONS = apiOptions;

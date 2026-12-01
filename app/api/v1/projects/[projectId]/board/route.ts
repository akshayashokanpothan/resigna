import { apiOptions } from '@/modules/integrations/server/http.server';
import { optionalId, projectRoute } from '@/modules/integrations/server/v1.server';

/**
 * GET /api/v1/projects/:projectId/board[?studyId=] — what the FigJam plugin places:
 * accepted themes, accepted observations with their themes and quotes, the
 * consent-safe quotes, and the change-feed cursor to refresh from.
 */
export const GET = projectRoute('board', 'read', async ({ repo, projectId, search }) => ({
  board: await repo.board(projectId, optionalId(search, 'studyId')),
}));

export const OPTIONS = apiOptions;

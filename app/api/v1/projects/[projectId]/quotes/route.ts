import { apiOptions } from '@/modules/integrations/server/http.server';
import { optionalId, pageParams, projectRoute } from '@/modules/integrations/server/v1.server';

/**
 * GET /api/v1/projects/:projectId/quotes[?studyId=&limit=&offset=]
 * Quotes that may leave Resigna: none whose participant withdrew consent, none
 * from a sensitive source, none dismissed. Participants appear by code.
 */
export const GET = projectRoute('quotes', 'read', async ({ repo, projectId, search }) => ({
  quotes: await repo.listQuotes(projectId, optionalId(search, 'studyId'), pageParams(search)),
}));

export const OPTIONS = apiOptions;

import { ApiFailure, apiOptions } from '@/modules/integrations/server/http.server';
import { projectRoute } from '@/modules/integrations/server/v1.server';

/**
 * GET /api/v1/projects/:projectId/changes?since=N[&limit=]
 * What changed after sequence number N, oldest first. Without `since`, returns
 * no changes and the latest cursor, so a client can start from now. Keep
 * calling with the returned cursor while hasMore is true.
 */
export const GET = projectRoute('changes', 'read', async ({ repo, projectId, search }) => {
  const raw = search.get('since');
  if (raw === null || raw === '') {
    return { changes: [], cursor: await repo.latestChange(projectId), hasMore: false };
  }
  const since = Number(raw);
  if (!Number.isSafeInteger(since) || since < 0) {
    throw new ApiFailure('invalid_request', 'since must be a whole number.');
  }
  const limit = Math.min(
    Math.max(Number.parseInt(search.get('limit') ?? '500', 10) || 500, 1),
    1000,
  );
  return repo.changes(projectId, since, limit);
});

export const OPTIONS = apiOptions;

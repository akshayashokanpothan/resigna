import type { Query, QueryClient } from '@tanstack/react-query';

/**
 * Query families that summarise data from many places (Home, Overview, the first-run checklist,
 * the Research start screen, "related" cards, search, usage). No single write knows about them,
 * so they were never refreshed and kept showing old numbers until the page was reloaded.
 */
function isSummaryQuery(query: Query): boolean {
  const [a, b] = query.queryKey as unknown[];
  return (
    a === 'research-search' ||
    a === 'research-library' ||
    a === 'usage' ||
    (a === 'research' && (b === 'overview' || b === 'outputs-count' || b === 'related'))
  );
}

/**
 * Runs after every successful write. Everything cached is marked out of date, so any page opened
 * next shows its saved copy at once and then quietly fetches the new data. The summary screens
 * that are open right now are refetched immediately.
 */
export function invalidateAfterWrite(client: QueryClient): void {
  void client.invalidateQueries({ refetchType: 'none' });
  void client.invalidateQueries({ predicate: isSummaryQuery, refetchType: 'active' });
}

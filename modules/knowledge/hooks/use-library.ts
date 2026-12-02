'use client';

import { useQuery } from '@tanstack/react-query';
import { queryKeys } from '@/shared/constants/query-keys';
import { libraryService } from '../services/knowledge.service';
import type { LibraryKind } from '../types/knowledge.types';

/** Latest insights, top themes, sources and recent quotes across the workspace. */
export function useLibraryOverview(workspaceId: string | undefined) {
  return useQuery({
    queryKey: queryKeys.research.library(workspaceId ?? ''),
    queryFn: () => libraryService().overview(workspaceId!),
    enabled: !!workspaceId,
    staleTime: 30_000,
  });
}

/** Every insight, theme, quote or source in the workspace (up to 100), for "See all". */
export function useLibraryBrowse(workspaceId: string | undefined, kind: LibraryKind | null) {
  return useQuery({
    queryKey: queryKeys.research.libraryBrowse(workspaceId ?? '', kind ?? ''),
    queryFn: () => libraryService().browse(workspaceId!, kind!),
    enabled: !!workspaceId && !!kind,
    staleTime: 30_000,
  });
}

/** Created dates of search results; only fetched once a Date filter is chosen. */
export function useCreatedDates(ids: Partial<Record<string, string[]>>, enabled: boolean) {
  const key = Object.entries(ids)
    .map(([kind, list]) => `${kind}:${(list ?? []).join(',')}`)
    .join('|');
  return useQuery({
    queryKey: queryKeys.research.createdDates(key),
    queryFn: () => libraryService().createdDates(ids),
    enabled,
    staleTime: 60_000,
  });
}

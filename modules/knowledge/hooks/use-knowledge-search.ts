'use client';

import { useQuery } from '@tanstack/react-query';
import { queryKeys } from '@/shared/constants/query-keys';
import { knowledgeService } from '../services/knowledge.service';

/** Searches must be at least this long (same rule as the source search). */
const MIN_LENGTH = 2;

/** Themes, insights and quotes across the workspace that contain the term (Phase 5d). */
export function useKnowledgeSearch(workspaceId: string | undefined, term: string) {
  return useQuery({
    queryKey: queryKeys.research.knowledgeSearch(workspaceId ?? '', term),
    queryFn: () => knowledgeService().search(workspaceId!, term),
    enabled: !!workspaceId && term.length >= MIN_LENGTH,
    staleTime: 30_000,
  });
}

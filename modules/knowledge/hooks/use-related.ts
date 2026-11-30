'use client';

import { useQuery } from '@tanstack/react-query';
import { queryKeys } from '@/shared/constants/query-keys';
import { knowledgeService } from '../services/knowledge.service';

/** Themes and insights elsewhere in the workspace that share words with this one. */
export function useRelated(kind: 'theme' | 'insight', id: string, enabled = true) {
  return useQuery({
    queryKey: queryKeys.research.related(kind, id),
    queryFn: () => knowledgeService().listRelated(kind, id),
    enabled,
  });
}

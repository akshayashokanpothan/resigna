'use client';

import { useQuery } from '@tanstack/react-query';
import { queryKeys } from '@/shared/constants/query-keys';
import { knowledgeService } from '../services/knowledge.service';

/** Counts per project and the newest open cards, for the Overview page. */
export function useWorkspaceOverview(workspaceId: string | undefined) {
  return useQuery({
    queryKey: queryKeys.research.overview(workspaceId ?? ''),
    queryFn: async () => {
      const [projects, signals] = await Promise.all([
        knowledgeService().workspaceOverview(workspaceId!),
        knowledgeService().listWorkspaceSignals(workspaceId!),
      ]);
      return { projects, signals };
    },
    enabled: !!workspaceId,
  });
}

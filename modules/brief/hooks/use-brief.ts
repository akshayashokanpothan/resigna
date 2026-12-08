'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCurrentUser } from '@/modules/auth';
import { queryKeys } from '@/shared/constants/query-keys';
import { toast } from '@/shared/utils/toast';
import { briefService } from '../services/brief.service';
import type { BriefDraft } from '../types/brief.types';

export function useBrief(projectId: string) {
  return useQuery({
    queryKey: queryKeys.research.brief(projectId),
    queryFn: () => briefService().get(projectId),
    enabled: !!projectId,
  });
}

/** Saves the brief. `quiet` skips the toast (used while a project is being created). */
export function useSaveBrief() {
  const queryClient = useQueryClient();
  const { user } = useCurrentUser();
  return useMutation({
    mutationFn: ({
      projectId,
      draft,
    }: {
      projectId: string;
      draft: BriefDraft;
      quiet?: boolean;
    }) => {
      if (!user) throw new Error('Not signed in');
      return briefService().save(projectId, user.id, draft);
    },
    onSuccess: (brief, vars) => {
      queryClient.setQueryData(queryKeys.research.brief(vars.projectId), brief);
      if (!vars.quiet) toast.success('Brief saved');
    },
    onError: (error) => {
      toast.error('Could not save the brief. Please try again.', error);
    },
  });
}

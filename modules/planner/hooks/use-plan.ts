'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { runAIStream } from '@/modules/ai/hooks/use-ai-run';
import { useCurrentUser } from '@/modules/auth';
import { queryKeys } from '@/shared/constants/query-keys';
import { toast } from '@/shared/utils/toast';
import { planService } from '../services/plan.service';
import type { PlanDraft, PlanMethod, StudyGuideResult } from '../types/planner.types';

/** Where a guide run shows its steps. */
export const guideRunKey = (studyId: string) => `study-guide:${studyId}`;

export function usePlan(projectId: string, studyId: string) {
  return useQuery({
    queryKey: queryKeys.research.plan(projectId, studyId),
    queryFn: () => planService().get(studyId),
    enabled: !!projectId && !!studyId,
  });
}

export function useSavePlan(projectId: string, studyId: string) {
  const queryClient = useQueryClient();
  const { user } = useCurrentUser();
  return useMutation({
    mutationFn: (draft: PlanDraft) => {
      if (!user) throw new Error('Not signed in');
      return planService().save(projectId, studyId, user.id, draft);
    },
    onSuccess: (plan) => {
      queryClient.setQueryData(queryKeys.research.plan(projectId, studyId), plan);
      toast.success('Plan saved');
    },
    onError: (error) => toast.error('Could not save the plan. Please try again.', error),
  });
}

/** Asks the engine for a guide; nothing is saved until the researcher applies the draft. */
export function useDraftGuide(studyId: string) {
  return useMutation({
    mutationFn: (args: {
      method: PlanMethod;
      participantGroups: string[];
      sessionMinutes: number;
    }) =>
      runAIStream<StudyGuideResult>({
        key: guideRunKey(studyId),
        title: 'Writing a guide',
        url: `/api/ai/studies/${studyId}/guide`,
        body: args,
      }),
  });
}

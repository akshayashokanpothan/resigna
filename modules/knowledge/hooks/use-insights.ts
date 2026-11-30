'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { runAIStream } from '@/modules/ai/hooks/use-ai-run';
import { queryKeys } from '@/shared/constants/query-keys';
import { toast } from '@/shared/utils/toast';
import { knowledgeService } from '../services/knowledge.service';
import type { InsightInput } from '../types/knowledge.types';

const keys = queryKeys.research;

/** Where the Insights tab's AI run shows its steps. */
export const insightsRunKey = (projectId: string) => `insights:${projectId}`;

export function useInsights(projectId: string) {
  return useQuery({
    queryKey: keys.insights(projectId),
    queryFn: () => knowledgeService().listInsights(projectId),
  });
}

export interface InsightRunResult {
  created: number;
  dropped: number;
  costUsd: number;
}

/** Asks the AI to draft insights from accepted themes; its steps stream in. */
export function useDraftInsights(projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () =>
      runAIStream<InsightRunResult>({
        key: insightsRunKey(projectId),
        title: 'Drafting insights',
        url: `/api/ai/projects/${projectId}/insights`,
      }),
    // The steps panel shows the outcome, including any failure.
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: keys.project(projectId) }),
  });
}

export function useInsightActions(projectId: string, userId: string | undefined) {
  const queryClient = useQueryClient();
  const repo = () => knowledgeService();
  const need = () => {
    if (!userId) throw new Error('Your session is still loading. Please try again in a moment.');
    return userId;
  };
  const settle = () => void queryClient.invalidateQueries({ queryKey: keys.project(projectId) });
  const onError = (error: Error) =>
    toast.error('Could not save the change to this insight. Please try again.', error);

  return {
    review: useMutation({
      mutationFn: (args: { id: string; accept: boolean; edits?: InsightInput }) =>
        repo().reviewInsight(args.id, need(), args.accept, args.edits),
      onSuccess: (_r, args) => {
        settle();
        toast.success(args.accept ? 'Insight accepted' : 'Insight dismissed');
      },
      onError,
    }),
    update: useMutation({
      mutationFn: (args: { id: string; input: InsightInput }) =>
        repo().updateInsight(args.id, args.input),
      onSuccess: () => {
        settle();
        toast.success('Insight updated');
      },
      onError,
    }),
    remove: useMutation({
      mutationFn: (id: string) => repo().deleteInsight(id),
      onSuccess: () => {
        settle();
        toast.success('Insight deleted');
      },
      onError,
    }),
    dismissQuote: useMutation({
      mutationFn: (linkId: string) => repo().dismissInsightQuote(linkId, need()),
      onSuccess: settle,
      onError,
    }),
  };
}

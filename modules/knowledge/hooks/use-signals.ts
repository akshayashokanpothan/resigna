'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '@/shared/constants/query-keys';
import { toast } from '@/shared/utils/toast';
import { runAIStream } from '@/modules/ai/hooks/use-ai-run';
import { knowledgeService } from '../services/knowledge.service';
import type { ResearchSignal } from '../types/knowledge.types';

const keys = queryKeys.research;

/** Open pattern cards for a project. */
export function useSignals(projectId: string) {
  return useQuery({
    queryKey: keys.signals(projectId),
    queryFn: () => knowledgeService().listSignals(projectId),
  });
}

/** Where the pattern run shows its steps. */
export const patternsRunKey = (projectId: string) => `patterns:${projectId}`;

export interface PatternRunResult {
  created: number;
  dropped: number;
  costUsd: number;
}

/** Looks for topics that come up across sources (server route). */
export function useFindPatterns(projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () =>
      runAIStream<PatternRunResult>({
        key: patternsRunKey(projectId),
        title: 'Looking for patterns',
        url: `/api/ai/projects/${projectId}/patterns`,
      }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: keys.signals(projectId) }),
  });
}

/** Where the gap check shows its steps. */
export const gapsRunKey = (projectId: string) => `gaps:${projectId}`;

export interface GapRunResult {
  gaps: number;
  contradictions: number;
  dropped: number;
  costUsd: number;
}

/** Looks for research gaps and contradictions (server route). */
export function useFindGaps(projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () =>
      runAIStream<GapRunResult>({
        key: gapsRunKey(projectId),
        title: 'Looking for gaps and contradictions',
        url: `/api/ai/projects/${projectId}/gaps`,
      }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: keys.signals(projectId) }),
  });
}

/** Dismiss a card, or make a theme of it. */
export function useSignalActions(projectId: string, userId: string | undefined) {
  const queryClient = useQueryClient();
  const need = () => {
    if (!userId) throw new Error('Your session is still loading. Please try again in a moment.');
    return userId;
  };
  const settle = () => void queryClient.invalidateQueries({ queryKey: keys.project(projectId) });
  const onError = (error: Error) =>
    toast.error('Could not save the change to this pattern. Please try again.', error);
  // The card leaves the list at once; a failure puts it back.
  const hide = async (id: string) => {
    await queryClient.cancelQueries({ queryKey: keys.signals(projectId) });
    const before = queryClient.getQueryData<ResearchSignal[]>(keys.signals(projectId));
    queryClient.setQueryData<ResearchSignal[]>(keys.signals(projectId), (list) =>
      list?.filter((s) => s.id !== id),
    );
    return { before };
  };
  const restore = (ctx: { before?: ResearchSignal[] } | undefined) => {
    if (ctx?.before) queryClient.setQueryData(keys.signals(projectId), ctx.before);
  };

  const dismiss = useMutation({
    mutationFn: (signal: ResearchSignal) => knowledgeService().dismissSignal(signal.id, need()),
    onMutate: (signal) => hide(signal.id),
    onError: (error, _s, ctx) => {
      restore(ctx);
      onError(error);
    },
    onSuccess: (_r, signal) =>
      toast.success(
        `${signal.kind === 'gap' ? 'Gap' : signal.kind === 'contradiction' ? 'Contradiction' : 'Pattern'} dismissed. It won’t be suggested again.`,
      ),
    onSettled: settle,
  });

  const makeTheme = useMutation({
    mutationFn: (signal: ResearchSignal) => knowledgeService().themeFromSignal(signal, need()),
    onMutate: (signal) => hide(signal.id),
    onError: (error, _s, ctx) => {
      restore(ctx);
      onError(error);
    },
    onSuccess: (theme) => toast.success(`Theme “${theme.name}” added to the board`),
    onSettled: settle,
  });

  return { dismiss, makeTheme };
}

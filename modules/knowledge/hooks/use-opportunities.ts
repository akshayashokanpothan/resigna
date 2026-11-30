'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { runAIStream } from '@/modules/ai/hooks/use-ai-run';
import { queryKeys } from '@/shared/constants/query-keys';
import { toast } from '@/shared/utils/toast';
import { knowledgeService } from '../services/knowledge.service';
import type {
  Decision,
  DecisionInput,
  OpportunityInput,
  OpportunityPriority,
} from '../types/knowledge.types';

const keys = queryKeys.research;

/** Where the Opportunities tab's AI run shows its steps. */
export const opportunitiesRunKey = (projectId: string) => `opportunities:${projectId}`;

export function useOpportunities(projectId: string) {
  return useQuery({
    queryKey: keys.opportunities(projectId),
    queryFn: () => knowledgeService().listOpportunities(projectId),
  });
}

export function useDecisions(projectId: string) {
  return useQuery({
    queryKey: keys.decisions(projectId),
    queryFn: () => knowledgeService().listDecisions(projectId),
  });
}

/** Insights that opportunities or decisions rest on and that lost their evidence. */
export function useInsightRisks(projectId: string) {
  return useQuery({
    queryKey: keys.insightRisks(projectId),
    queryFn: () => knowledgeService().listInsightRisks(projectId),
  });
}

export interface OpportunityRunResult {
  created: number;
  dropped: number;
  costUsd: number;
}

/** Asks the AI for "How might we" opportunities from accepted insights; its steps stream in. */
export function useSuggestOpportunities(projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () =>
      runAIStream<OpportunityRunResult>({
        key: opportunitiesRunKey(projectId),
        title: 'Suggesting opportunities',
        url: `/api/ai/projects/${projectId}/opportunities`,
      }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: keys.project(projectId) }),
  });
}

function useSession(projectId: string, userId: string | undefined) {
  const queryClient = useQueryClient();
  return {
    repo: () => knowledgeService(),
    need: () => {
      if (!userId) throw new Error('Your session is still loading. Please try again in a moment.');
      return userId;
    },
    settle: () => void queryClient.invalidateQueries({ queryKey: keys.project(projectId) }),
  };
}

export function useOpportunityActions(projectId: string, userId: string | undefined) {
  const { repo, need, settle } = useSession(projectId, userId);
  const onError = (error: Error) =>
    toast.error('Could not save the change to this opportunity. Please try again.', error);

  return {
    create: useMutation({
      mutationFn: (input: OpportunityInput) => repo().createOpportunity(projectId, need(), input),
      onSuccess: () => {
        settle();
        toast.success('Opportunity added');
      },
      onError,
    }),
    update: useMutation({
      mutationFn: (args: { id: string; input: OpportunityInput }) =>
        repo().updateOpportunity(args.id, projectId, need(), args.input),
      onSuccess: () => {
        settle();
        toast.success('Opportunity updated');
      },
      onError,
    }),
    review: useMutation({
      mutationFn: (args: { id: string; accept: boolean; edits?: OpportunityInput }) =>
        repo().reviewOpportunity(args.id, projectId, need(), args.accept, args.edits),
      onSuccess: (_r, args) => {
        settle();
        toast.success(args.accept ? 'Opportunity accepted' : 'Opportunity dismissed');
      },
      onError,
    }),
    prioritize: useMutation({
      mutationFn: (args: { id: string; priority: OpportunityPriority | null }) =>
        repo().setOpportunityPriority(args.id, args.priority),
      onSuccess: settle,
      onError,
    }),
    remove: useMutation({
      mutationFn: (id: string) => repo().deleteOpportunity(id),
      onSuccess: () => {
        settle();
        toast.success('Opportunity deleted');
      },
      onError,
    }),
  };
}

export function useDecisionActions(projectId: string, userId: string | undefined) {
  const { repo, need, settle } = useSession(projectId, userId);
  const onError = (error: Error) =>
    toast.error('Could not save the change to this decision. Please try again.', error);

  return {
    create: useMutation({
      mutationFn: (input: DecisionInput) => repo().createDecision(projectId, need(), input),
      onSuccess: () => {
        settle();
        toast.success('Decision recorded');
      },
      onError,
    }),
    update: useMutation({
      mutationFn: (args: { decision: Decision; input: DecisionInput }) =>
        repo().updateDecision(args.decision, need(), args.input),
      onSuccess: () => {
        settle();
        toast.success('Decision updated');
      },
      onError,
    }),
    setStatus: useMutation({
      mutationFn: (args: { id: string; status: DecisionInput['status'] }) =>
        repo().setDecisionStatus(args.id, need(), args.status),
      onSuccess: settle,
      onError,
    }),
    supersede: useMutation({
      mutationFn: (args: { id: string; byId: string }) =>
        repo().supersedeDecision(args.id, args.byId),
      onSuccess: () => {
        settle();
        toast.success('Marked as superseded');
      },
      onError,
    }),
    remove: useMutation({
      mutationFn: (id: string) => repo().deleteDecision(id),
      onSuccess: () => {
        settle();
        toast.success('Decision deleted');
      },
      onError,
    }),
  };
}

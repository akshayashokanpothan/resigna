'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '@/shared/constants/query-keys';
import { AppError } from '@/shared/errors/AppError';
import { ErrorCode } from '@/shared/errors/error-codes';
import { toast } from '@/shared/utils/toast';
import { runAIStream } from '@/modules/ai/hooks/use-ai-run';
import { historyService, knowledgeService } from '../services/knowledge.service';
import type {
  CreateEvidenceInput,
  ObservationInput,
  PiiFlag,
  TagCategory,
  TagSuggestion,
} from '../types/knowledge.types';

const keys = queryKeys.research;

export function useSegments(projectId: string, sourceId: string, enabled = true) {
  return useQuery({
    queryKey: keys.segments(projectId, sourceId),
    queryFn: () => knowledgeService().listSegments(sourceId),
    enabled,
  });
}

export function useSpeakers(projectId: string, sourceId: string, enabled = true) {
  return useQuery({
    queryKey: keys.speakers(projectId, sourceId),
    queryFn: () => knowledgeService().listSpeakers(sourceId),
    enabled,
  });
}

export function useSourceEvidence(projectId: string, sourceId: string) {
  return useQuery({
    queryKey: keys.sourceEvidence(projectId, sourceId),
    queryFn: () => knowledgeService().listEvidenceForSource(sourceId),
  });
}

export function useParticipantEvidence(projectId: string, participantId: string) {
  return useQuery({
    queryKey: keys.participantEvidence(projectId, participantId),
    queryFn: () => knowledgeService().listEvidenceForParticipant(projectId, participantId),
  });
}

export function useEvidenceUsage(projectId: string, evidenceId: string | null) {
  return useQuery({
    queryKey: keys.evidenceUsage(projectId, evidenceId ?? ''),
    queryFn: () => knowledgeService().evidenceUsage(evidenceId!),
    enabled: !!evidenceId,
  });
}

export function useObservations(projectId: string) {
  return useQuery({
    queryKey: keys.observations(projectId),
    queryFn: () => knowledgeService().listObservations(projectId),
  });
}

export function useTags(projectId: string) {
  return useQuery({
    queryKey: keys.tags(projectId),
    queryFn: () => knowledgeService().listTags(projectId),
  });
}

function useInvalidate(projectId: string) {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: keys.project(projectId) });
}

export function useCreateEvidence(projectId: string) {
  const invalidate = useInvalidate(projectId);
  return useMutation({
    mutationFn: (input: CreateEvidenceInput) => knowledgeService().createEvidence(input),
    onSuccess: () => {
      void invalidate();
      toast.success('Evidence saved');
    },
    onError: (error) =>
      toast.error(
        'Could not save the evidence. The selection may not match the source text.',
        error,
      ),
  });
}

export function useDeleteEvidence(projectId: string, sourceId: string) {
  const invalidate = useInvalidate(projectId);
  return useMutation({
    mutationFn: async (id: string) => {
      // A way back in case it was a mistake. Never blocks the delete.
      await historyService()
        .save(sourceId, 'auto', 'before_delete')
        .catch(() => null);
      return knowledgeService().deleteEvidence(id);
    },
    onSuccess: () => {
      void invalidate();
      toast.success('Evidence removed');
    },
    onError: (error) => toast.error('Could not remove the evidence. Please try again.', error),
  });
}

export function useUpdateSpeaker(projectId: string, sourceId: string) {
  const invalidate = useInvalidate(projectId);
  return useMutation({
    mutationFn: (args: {
      speaker: string;
      participantId: string | null;
      isResearcher: boolean;
      researcherUserId?: string | null;
      researcherName?: string | null;
    }) => knowledgeService().updateSpeaker(projectId, sourceId, args.speaker, args),
    onSuccess: () => void invalidate(),
    onError: (error) => toast.error('Could not update the speaker. Please try again.', error),
  });
}

export function useCreateObservation(projectId: string) {
  const invalidate = useInvalidate(projectId);
  return useMutation({
    mutationFn: (args: {
      studyId: string | null;
      createdBy: string;
      input: ObservationInput;
      evidenceIds: string[];
    }) => knowledgeService().createObservation({ projectId, ...args }),
    onSuccess: () => {
      void invalidate();
      toast.success('Observation added');
    },
    onError: (error) => toast.error('Could not save the observation. Please try again.', error),
  });
}

export function useUpdateObservation(projectId: string) {
  const invalidate = useInvalidate(projectId);
  return useMutation({
    mutationFn: (args: { id: string; input: ObservationInput }) =>
      knowledgeService().updateObservation(args.id, args.input),
    onSuccess: () => {
      void invalidate();
      toast.success('Observation updated');
    },
    onError: (error) => toast.error('Could not save the observation. Please try again.', error),
  });
}

export function useDeleteObservation(projectId: string) {
  const invalidate = useInvalidate(projectId);
  return useMutation({
    mutationFn: (id: string) => knowledgeService().deleteObservation(id),
    onSuccess: () => {
      void invalidate();
      toast.success('Observation deleted');
    },
    onError: (error) => toast.error('Could not delete the observation. Please try again.', error),
  });
}

export function useLinkEvidence(projectId: string) {
  const invalidate = useInvalidate(projectId);
  return useMutation({
    mutationFn: (args: { observationId: string; evidenceIds: string[]; createdBy: string }) =>
      knowledgeService().linkEvidence(
        projectId,
        args.observationId,
        args.evidenceIds,
        args.createdBy,
      ),
    onSuccess: () => {
      void invalidate();
      toast.success('Evidence linked');
    },
    onError: (error) => toast.error('Could not link the evidence. Please try again.', error),
  });
}

export function useUnlinkEvidence(projectId: string) {
  const invalidate = useInvalidate(projectId);
  return useMutation({
    mutationFn: (linkId: string) => knowledgeService().unlinkEvidence(linkId),
    onSuccess: () => void invalidate(),
    onError: (error) => toast.error('Could not unlink the evidence. Please try again.', error),
  });
}

export function useTagActions(projectId: string) {
  const invalidate = useInvalidate(projectId);
  const create = useMutation({
    mutationFn: (args: { createdBy: string; name: string; category: TagCategory }) =>
      knowledgeService().createTag(projectId, args.createdBy, args),
    onError: (error) =>
      toast.error(
        error instanceof AppError && error.code === ErrorCode.TAG_NAME_TAKEN
          ? 'A tag with that name already exists.'
          : 'Could not create the tag. Please try again.',
        error,
      ),
  });
  const assign = useMutation({
    mutationFn: (args: {
      tagId: string;
      createdBy: string;
      target: { evidenceId: string } | { observationId: string };
    }) => knowledgeService().assignTag({ projectId, ...args }),
    onSuccess: () => void invalidate(),
    onError: (error) => toast.error('Could not add the tag. Please try again.', error),
  });
  const unassign = useMutation({
    mutationFn: (args: {
      tagId: string;
      target: { evidenceId: string } | { observationId: string };
    }) => knowledgeService().unassignTag(args),
    onSuccess: () => void invalidate(),
    onError: (error) => toast.error('Could not remove the tag. Please try again.', error),
  });
  return { create, assign, unassign };
}

// AI suggestions (Phase 4a) ------------------------------------------------------

export function useSourceSuggestions(projectId: string, sourceId: string) {
  return useQuery({
    queryKey: keys.suggestions(projectId, sourceId),
    queryFn: () => knowledgeService().listSuggestions(sourceId),
  });
}

export function usePiiFlags(projectId: string, sourceId: string) {
  return useQuery({
    queryKey: keys.piiFlags(projectId, sourceId),
    queryFn: () => knowledgeService().listPiiFlags(sourceId),
  });
}

export type SuggestionKind = 'evidence' | 'observations' | 'tags';

export interface SuggestionRunResult {
  created: { evidence: number; personalData: number; observations: number; tags: number };
  dropped: number;
  costUsd: number;
}

const RUN_TITLES: Record<SuggestionKind, string> = {
  evidence: 'Finding evidence',
  observations: 'Suggesting observations',
  tags: 'Suggesting tags',
};

/** Where a source's AI run shows its steps (see AIRunSteps). */
export const sourceRunKey = (sourceId: string) => `source:${sourceId}`;

/** Asks the AI for one kind of suggestion on a source; its steps stream in (server route; every guard runs there). */
export function useRunSuggestions(projectId: string, sourceId: string) {
  const invalidate = useInvalidate(projectId);
  return useMutation({
    mutationFn: async (kind: SuggestionKind) => {
      // Saved first so a poor AI pass can be rolled back. Never blocks the run.
      if (kind === 'evidence') {
        await historyService()
          .save(sourceId, 'auto', 'before_ai')
          .catch(() => null);
      }
      return runAIStream<SuggestionRunResult>({
        key: sourceRunKey(sourceId),
        title: RUN_TITLES[kind],
        url: `/api/ai/sources/${sourceId}/suggestions`,
        body: { kind },
      });
    },
    // The steps panel shows the outcome, including any failure.
    onSuccess: () => void invalidate(),
  });
}

export function useReviewSuggestions(projectId: string, userId: string | undefined) {
  const invalidate = useInvalidate(projectId);
  const repo = () => knowledgeService();
  const need = () => {
    if (!userId) throw new Error('Your session is still loading. Please try again in a moment.');
    return userId;
  };
  const onError = (error: Error) =>
    toast.error('Could not save your review. Please try again.', error);
  return {
    evidence: useMutation({
      mutationFn: (args: { ids: string[]; accept: boolean }) =>
        repo().reviewEvidence(args.ids, need(), args.accept),
      onSuccess: () => void invalidate(),
      onError,
    }),
    observation: useMutation({
      mutationFn: (args: { id: string; accept: boolean; edits?: ObservationInput }) =>
        repo().reviewObservation(args.id, need(), args.accept, args.edits),
      onSuccess: () => void invalidate(),
      onError,
    }),
    tag: useMutation({
      mutationFn: (args: { suggestion: TagSuggestion; accept: boolean }) =>
        repo().reviewTag(args.suggestion, need(), args.accept),
      onSuccess: () => void invalidate(),
      onError,
    }),
    /** Every suggestion of one tag at once (the group's Accept all / Dismiss all). */
    tagGroup: useMutation({
      mutationFn: async (args: { suggestions: TagSuggestion[]; accept: boolean }) => {
        const userId = need();
        // One by one: dismissing the last use of a new tag also removes the tag.
        for (const s of args.suggestions) await repo().reviewTag(s, userId, args.accept);
      },
      onSuccess: () => void invalidate(),
      onError,
    }),
    pii: useMutation({
      mutationFn: (args: { id: string; accept: boolean }) =>
        repo().reviewPiiFlag(args.id, need(), args.accept),
      onSuccess: () => void invalidate(),
      onError,
    }),
    flag: useMutation({
      mutationFn: (args: {
        sourceId: string;
        content: string;
        startOffset: number;
        endOffset: number;
        category: PiiFlag['category'];
      }) => repo().flagPii({ projectId, userId: need(), ...args }),
      onSuccess: () => {
        void invalidate();
        toast.success('Marked as personal data');
      },
      onError,
    }),
  };
}

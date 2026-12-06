'use client';

import { useCallback } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '@/shared/constants/query-keys';
import { AppError } from '@/shared/errors/AppError';
import { ErrorCode } from '@/shared/errors/error-codes';
import { toast } from '@/shared/utils/toast';
import { SEARCH_MIN_LENGTH } from '../domain/research.domain';
import { researchService } from '../services/research.service';
import type {
  Study,
  CreateSourceInput,
  ParticipantInput,
  SourceMetadataInput,
  SourceNotesInput,
  StudyInput,
} from '../types/research.types';

const keys = queryKeys.research;

// Queries --------------------------------------------------------------------

export function useProjectResearchCounts(projectId: string) {
  return useQuery({
    queryKey: keys.counts(projectId),
    queryFn: () => researchService().countsForProject(projectId),
  });
}

export function useStudies(projectId: string) {
  return useQuery({
    queryKey: keys.studies(projectId),
    queryFn: () => researchService().listStudies(projectId),
  });
}

export function useStudy(projectId: string, studyId: string | undefined) {
  const queryClient = useQueryClient();
  return useQuery({
    queryKey: keys.study(projectId, studyId ?? ''),
    queryFn: () => researchService().getStudy(studyId!),
    enabled: !!studyId,
    // Show the row we already have from the project's study list straight away, while the
    // full record is fetched in the background.
    placeholderData: () =>
      queryClient
        .getQueryData<Study[]>(keys.studies(projectId))
        ?.find((study) => study.id === studyId),
  });
}

export function useParticipants(projectId: string) {
  return useQuery({
    queryKey: keys.participants(projectId),
    queryFn: () => researchService().listParticipants(projectId),
    enabled: Boolean(projectId),
  });
}

export function useSources(projectId: string, studyId?: string) {
  return useQuery({
    queryKey: keys.sources(projectId, studyId),
    queryFn: () => researchService().listSources({ projectId, studyId }),
  });
}

/** A source's researcher notes (their own evidence type, never participant quotes). */
export function useSourceNotes(projectId: string, sourceId: string | undefined) {
  return useQuery({
    queryKey: keys.sourceNotes(projectId, sourceId ?? ''),
    queryFn: () => researchService().listSourceNotes(sourceId!),
    enabled: !!sourceId,
  });
}

/** Statuses that mean the text is still being read on the server. */
const IN_PROGRESS = new Set(['pending', 'extracting', 'normalizing']);

export function useSource(projectId: string, sourceId: string | undefined) {
  return useQuery({
    queryKey: keys.source(projectId, sourceId ?? ''),
    queryFn: () => researchService().getSource(sourceId!),
    enabled: !!sourceId,
    // While the server reads the text, check back every few seconds.
    refetchInterval: (query) =>
      query.state.data && IN_PROGRESS.has(query.state.data.status) ? 1500 : false,
  });
}

export function useResearchSearch(workspaceId: string | undefined, term: string) {
  return useQuery({
    queryKey: keys.search(workspaceId ?? '', term),
    queryFn: () => researchService().search(workspaceId!, term),
    enabled: !!workspaceId && term.length >= SEARCH_MIN_LENGTH,
    staleTime: 30_000,
  });
}

// Prefetching ----------------------------------------------------------------
// Called on hover, focus or touch of a link (and when a project page mounts), so the data is
// usually in the cache by the time the click lands. prefetchQuery skips anything still fresh.

/** Studies, sources and participants for one project: everything the project page shows. */
export function usePrefetchProjectResearch() {
  const queryClient = useQueryClient();
  return useCallback(
    (projectId: string) => {
      void queryClient.prefetchQuery({
        queryKey: keys.studies(projectId),
        queryFn: () => researchService().listStudies(projectId),
      });
      void queryClient.prefetchQuery({
        queryKey: keys.sources(projectId, undefined),
        queryFn: () => researchService().listSources({ projectId, studyId: undefined }),
      });
      void queryClient.prefetchQuery({
        queryKey: keys.participants(projectId),
        queryFn: () => researchService().listParticipants(projectId),
      });
    },
    [queryClient],
  );
}

/** One study and its sources. */
export function usePrefetchStudy() {
  const queryClient = useQueryClient();
  return useCallback(
    (projectId: string, studyId: string) => {
      void queryClient.prefetchQuery({
        queryKey: keys.study(projectId, studyId),
        queryFn: () => researchService().getStudy(studyId),
      });
      void queryClient.prefetchQuery({
        queryKey: keys.sources(projectId, studyId),
        queryFn: () => researchService().listSources({ projectId, studyId }),
      });
    },
    [queryClient],
  );
}

/** One source with its transcript. */
export function usePrefetchSource() {
  const queryClient = useQueryClient();
  return useCallback(
    (projectId: string, sourceId: string) => {
      void queryClient.prefetchQuery({
        queryKey: keys.source(projectId, sourceId),
        queryFn: () => researchService().getSource(sourceId),
      });
    },
    [queryClient],
  );
}

// Mutations ------------------------------------------------------------------

/** After any write, refresh the project's research queries (and search). */
function useInvalidateProject(projectId: string) {
  const queryClient = useQueryClient();
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: keys.project(projectId) }),
      queryClient.invalidateQueries({ queryKey: ['research-search'] }),
    ]);
}

function errorMessage(error: unknown, fallback: string): string {
  if (error instanceof AppError && error.code === ErrorCode.PARTICIPANT_LABEL_TAKEN) {
    return error.message;
  }
  return fallback;
}

export function useSaveStudy(projectId: string) {
  const invalidate = useInvalidateProject(projectId);
  return useMutation({
    mutationFn: (args: { id?: string; createdBy: string; input: StudyInput }) =>
      args.id
        ? researchService().updateStudy(args.id, args.input)
        : researchService().createStudy(projectId, args.createdBy, args.input),
    onSuccess: (_study, args) => {
      void invalidate();
      toast.success(args.id ? 'Study updated' : 'Study created');
    },
    onError: (error) => toast.error('Could not save the study. Please try again.', error),
  });
}

export function useSaveSourceNotes(projectId: string, sourceId: string) {
  const invalidate = useInvalidateProject(projectId);
  return useMutation({
    mutationFn: (input: SourceNotesInput) => researchService().saveSourceNotes(sourceId, input),
    onSuccess: (_void, input) => {
      void invalidate();
      toast.success(input.notesText.trim() ? 'Researcher notes saved' : 'Researcher notes removed');
    },
    onError: (error) => toast.error('Could not save the notes. Please try again.', error),
  });
}

export function useDeleteStudy(projectId: string) {
  const invalidate = useInvalidateProject(projectId);
  return useMutation({
    mutationFn: (id: string) => researchService().deleteStudy(id),
    onSuccess: () => {
      void invalidate();
      toast.success('Study deleted');
    },
    onError: (error) => toast.error('Could not delete the study. Please try again.', error),
  });
}

export function useSaveParticipant(projectId: string) {
  const invalidate = useInvalidateProject(projectId);
  return useMutation({
    mutationFn: (args: { id?: string; createdBy: string; input: ParticipantInput }) =>
      args.id
        ? researchService().updateParticipant(args.id, args.input)
        : researchService().createParticipant(projectId, args.createdBy, args.input),
    onSuccess: (_p, args) => {
      void invalidate();
      toast.success(args.id ? 'Participant updated' : 'Participant added');
    },
    onError: (error) =>
      toast.error(errorMessage(error, 'Could not save the participant. Please try again.'), error),
  });
}

export function usePurgeParticipant(projectId: string) {
  const invalidate = useInvalidateProject(projectId);
  return useMutation({
    mutationFn: (id: string) => researchService().purgeParticipant(id),
    onSuccess: () => {
      void invalidate();
      toast.success('Participant and their data deleted');
    },
    onError: (error) =>
      toast.error('Could not delete the participant. Nothing was removed.', error),
  });
}

export function useCreateSource(projectId: string) {
  const invalidate = useInvalidateProject(projectId);
  return useMutation({
    mutationFn: (input: CreateSourceInput) => researchService().createSource(input),
    onSuccess: (source) => {
      void invalidate();
      toast.success('Source added');
      // Read the text and find its structure; the source page shows progress.
      void researchService()
        .extractSource(source.id)
        .catch(() => undefined)
        .finally(() => void invalidate());
    },
    onError: (error) => {
      const upload = error instanceof AppError && error.code === ErrorCode.SOURCE_UPLOAD_FAILED;
      toast.error(
        upload
          ? 'Could not upload the file. Check your connection and try again.'
          : 'Could not save the source. Please try again.',
        error,
      );
    },
  });
}

export function useUpdateSourceMetadata(projectId: string) {
  const invalidate = useInvalidateProject(projectId);
  return useMutation({
    mutationFn: (args: { id: string; input: SourceMetadataInput }) =>
      researchService().updateSourceMetadata(args.id, args.input),
    onSuccess: () => {
      void invalidate();
      toast.success('Source updated');
    },
    onError: (error) => toast.error('Could not save the source. Please try again.', error),
  });
}

export function useExtractSource(projectId: string) {
  const invalidate = useInvalidateProject(projectId);
  return useMutation({
    mutationFn: (id: string) => researchService().extractSource(id),
    onSuccess: (job) => {
      void invalidate();
      if (job.status === 'failed') toast.error(job.errorMessage ?? 'Could not read this source.');
      else if (job.status === 'succeeded') toast.success('Source text is ready');
    },
    onError: (error) =>
      toast.error('Could not start reading this source. Please try again.', error),
  });
}

export function useDeleteSource(projectId: string) {
  const invalidate = useInvalidateProject(projectId);
  return useMutation({
    mutationFn: (id: string) => researchService().deleteSource(id),
    onSuccess: () => {
      void invalidate();
      toast.success('Source deleted');
    },
    onError: (error) => toast.error('Could not delete the source. Please try again.', error),
  });
}

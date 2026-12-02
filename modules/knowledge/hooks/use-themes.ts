'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '@/shared/constants/query-keys';
import { toast } from '@/shared/utils/toast';
import { runAIStream } from '@/modules/ai/hooks/use-ai-run';
import { knowledgeService } from '../services/knowledge.service';
import type { Theme } from '../types/knowledge.types';

const keys = queryKeys.research;

export function useThemes(projectId: string) {
  return useQuery({
    queryKey: keys.themes(projectId),
    queryFn: () => knowledgeService().listThemes(projectId),
  });
}

/** Stickies added on a linked FigJam board, waiting for review (7c). */
export function useBoardSuggestions(projectId: string) {
  return useQuery({
    queryKey: keys.boardSuggestions(projectId),
    queryFn: () => knowledgeService().listBoardSuggestions(projectId),
  });
}

/** Where the Themes board's AI run shows its steps. */
export const themesRunKey = (projectId: string) => `themes:${projectId}`;

export interface ThemeRunResult {
  created: number;
  added: number;
  skipped: number;
  dropped: number;
  costUsd: number;
}

/** Asks the AI to group the project's unsorted observations into themes (server route). */
export function useSuggestThemes(projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    /** `sorting`: the board has themes, so new observations are sorted into them first. */
    mutationFn: (args?: { sorting?: boolean }) =>
      runAIStream<ThemeRunResult>({
        key: themesRunKey(projectId),
        title: args?.sorting ? 'Sorting new observations' : 'Suggesting themes',
        url: `/api/ai/projects/${projectId}/themes`,
      }),
    // The steps panel shows the outcome, including any failure.
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: keys.project(projectId) }),
  });
}

/**
 * Edits on the Themes board. Moves update the cached board first so a card
 * lands at once; the server write follows and the board refetches.
 */
export function useThemeActions(projectId: string, userId: string | undefined) {
  const queryClient = useQueryClient();
  const key = keys.themes(projectId);
  const repo = () => knowledgeService();
  const need = () => {
    if (!userId) throw new Error('Your session is still loading. Please try again in a moment.');
    return userId;
  };
  const settle = () => void queryClient.invalidateQueries({ queryKey: keys.project(projectId) });
  const onError = (error: Error) =>
    toast.error('Could not save the change to your themes. Please try again.', error);

  const create = useMutation({
    mutationFn: (args: { name: string; observationIds?: string[] }) =>
      repo().createTheme({ projectId, createdBy: need(), ...args }),
    onSuccess: () => {
      settle();
      toast.success('Theme added');
    },
    onError,
  });

  const rename = useMutation({
    mutationFn: (args: { id: string; name: string }) => repo().renameTheme(args.id, args.name),
    onSuccess: settle,
    onError,
  });

  const remove = useMutation({
    mutationFn: (id: string) => repo().deleteTheme(id),
    onSuccess: () => {
      settle();
      toast.success('Theme deleted. Its observations are back in Unsorted.');
    },
    onError,
  });

  const move = useMutation({
    mutationFn: (args: { observationId: string; from: string | null; to: string | null }) => {
      // The card was placed at the end of its new theme in the cache (onMutate runs first).
      const target = queryClient.getQueryData<Theme[]>(key)?.find((t) => t.id === args.to);
      const position = target?.members.findIndex((m) => m.observationId === args.observationId);
      return repo().moveObservation({
        projectId,
        createdBy: need(),
        ...args,
        position: position !== undefined && position >= 0 ? position : 0,
      });
    },
    onMutate: async (args) => {
      await queryClient.cancelQueries({ queryKey: key });
      const before = queryClient.getQueryData<Theme[]>(key);
      queryClient.setQueryData<Theme[]>(key, (themes) =>
        themes?.map((t) => {
          let members = t.members;
          if (t.id === args.from)
            members = members.filter((m) => m.observationId !== args.observationId);
          if (t.id === args.to && !members.some((m) => m.observationId === args.observationId)) {
            members = [
              ...members,
              {
                observationId: args.observationId,
                position: members.length,
                origin: 'human',
                validationStatus: 'accepted',
                aiRationale: null,
              },
            ];
          }
          return { ...t, members };
        }),
      );
      return { before };
    },
    onError: (error, _args, ctx) => {
      if (ctx?.before) queryClient.setQueryData(key, ctx.before);
      onError(error);
    },
    onSettled: settle,
  });

  const review = useMutation({
    mutationFn: (args: { id: string; accept: boolean; name?: string }) =>
      repo().reviewTheme(args.id, need(), args.accept, args.name),
    onSuccess: (_r, args) => {
      settle();
      toast.success(args.accept ? 'Theme accepted' : 'Theme dismissed');
    },
    onError,
  });

  /** Accepts or dismisses an observation AI suggested into an existing theme. */
  const reviewMember = useMutation({
    mutationFn: (args: { themeId: string; observationId: string; accept: boolean }) =>
      repo().reviewThemeMember(args.themeId, args.observationId, need(), args.accept),
    onSuccess: (_r, args) => {
      settle();
      toast.success(args.accept ? 'Added to the theme' : 'Dismissed. It’s back in Unsorted.');
    },
    onError,
  });

  /** Accepts or dismisses a sticky added on a FigJam board. */
  const reviewBoard = useMutation({
    mutationFn: (args: { id: string; accept: boolean; acceptedThemeIds: string[] }) =>
      repo().reviewBoardObservation(args.id, need(), args.accept, args.acceptedThemeIds),
    onSuccess: (_r, args) => {
      settle();
      toast.success(
        args.accept ? 'Observation accepted' : 'Dismissed. It leaves the FigJam board.',
      );
    },
    onError,
  });

  return { create, rename, remove, move, review, reviewMember, reviewBoard };
}

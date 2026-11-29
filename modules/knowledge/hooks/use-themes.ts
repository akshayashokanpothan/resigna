'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '@/shared/constants/query-keys';
import { toast } from '@/shared/utils/toast';
import { knowledgeService } from '../services/knowledge.service';
import type { Theme } from '../types/knowledge.types';

const keys = queryKeys.research;

export function useThemes(projectId: string) {
  return useQuery({
    queryKey: keys.themes(projectId),
    queryFn: () => knowledgeService().listThemes(projectId),
  });
}

export interface ThemeRunResult {
  created: number;
  skipped: number;
  dropped: number;
  costUsd: number;
}

/** Asks the AI to group the project's unsorted observations into themes (server route). */
export function useSuggestThemes(projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (): Promise<ThemeRunResult> => {
      const res = await fetch(`/api/ai/projects/${projectId}/themes`, { method: 'POST' });
      const body = (await res.json().catch(() => ({}))) as {
        result?: ThemeRunResult;
        error?: string;
      };
      if (!res.ok || !body.result) throw new Error(body.error ?? 'Could not suggest themes.');
      return body.result;
    },
    onSuccess: (r) => {
      void queryClient.invalidateQueries({ queryKey: keys.project(projectId) });
      toast.success(
        r.created === 0
          ? 'No new themes this time'
          : `${r.created} theme${r.created === 1 ? '' : 's'} suggested to review`,
      );
    },
    onError: (error) => toast.error(error.message),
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

  return { create, rename, remove, move, review };
}

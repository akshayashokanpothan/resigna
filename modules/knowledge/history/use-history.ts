'use client';

import { useEffect } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '@/shared/constants/query-keys';
import { toast } from '@/shared/utils/toast';
import { historyService } from '../services/knowledge.service';

const keys = queryKeys.research;

export function useCheckpoints(projectId: string, sourceId: string) {
  return useQuery({
    queryKey: keys.checkpoints(projectId, sourceId),
    queryFn: () => historyService().list(sourceId),
  });
}

/** Saves the day's first checkpoint when an editor opens a source (skipped if nothing changed). */
export function useDailyCheckpoint(projectId: string, sourceId: string, enabled: boolean) {
  const queryClient = useQueryClient();
  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    void historyService()
      .save(sourceId, 'auto', 'daily')
      .then((id) => {
        if (id && !cancelled) {
          void queryClient.invalidateQueries({ queryKey: keys.checkpoints(projectId, sourceId) });
        }
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [enabled, projectId, sourceId, queryClient]);
}

export function useSaveVersion(projectId: string, sourceId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (label: string) => historyService().save(sourceId, 'named', 'manual', label),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: keys.checkpoints(projectId, sourceId) });
      toast.success('Version saved');
    },
    onError: (error) => toast.error('Could not save the version. Please try again.', error),
  });
}

export function useRenameCheckpoint(projectId: string, sourceId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (args: { id: string; label: string }) =>
      historyService().rename(args.id, args.label),
    onSuccess: () =>
      void queryClient.invalidateQueries({ queryKey: keys.checkpoints(projectId, sourceId) }),
    onError: (error) => toast.error('Could not rename the version. Please try again.', error),
  });
}

export function useDeleteCheckpoint(projectId: string, sourceId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => historyService().remove(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: keys.checkpoints(projectId, sourceId) });
      toast.success('Version deleted');
    },
    onError: (error) => toast.error('Could not delete the version. Please try again.', error),
  });
}

export function useCheckpointDiff(projectId: string, checkpointId: string | null) {
  return useQuery({
    queryKey: keys.checkpointDiff(projectId, checkpointId ?? ''),
    queryFn: () => historyService().diff(checkpointId as string),
    enabled: !!checkpointId,
    // The answer depends on the evidence as it is now.
    gcTime: 0,
    staleTime: 0,
  });
}

export function useRestoreCheckpoint(projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => historyService().restore(id),
    onSuccess: () => {
      // Evidence, links, themes and insights all read from this project's research keys.
      void queryClient.invalidateQueries({ queryKey: ['research', projectId] });
      toast.success('Evidence restored. Today’s state was saved first, so you can undo this.');
    },
    onError: (error) => toast.error('Could not restore the evidence. Nothing was changed.', error),
  });
}

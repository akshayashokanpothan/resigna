'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '@/shared/constants/query-keys';
import { miroClient } from './client';

/** Boards one Miro sign-in can open. */
export function useMiroBoards(connectionId: string | null) {
  return useQuery({
    queryKey: queryKeys.integrations.miroBoards(connectionId ?? ''),
    queryFn: () => miroClient.boards(connectionId!),
    enabled: !!connectionId,
    retry: false,
    staleTime: 60 * 1000,
  });
}

/** Imports a board; the project's themes and suggestions then reload. */
export function useImportMiroBoard(projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { connectionId: string; studyId: string | null; boardId: string }) =>
      miroClient.importBoard(input.connectionId, {
        projectId,
        studyId: input.studyId,
        boardId: input.boardId,
      }),
    onSuccess: () =>
      void queryClient.invalidateQueries({ queryKey: queryKeys.research.project(projectId) }),
  });
}

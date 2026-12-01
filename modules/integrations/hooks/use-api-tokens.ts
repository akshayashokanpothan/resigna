'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '@/shared/constants/query-keys';
import { toast } from '@/shared/utils/toast';
import { apiTokensService } from '../services/integrations.service';
import type { CreateApiTokenInput } from '../types/integrations.types';

const keys = queryKeys.integrations;

/** The signed-in person's tokens: personal ones and connected plugins. */
export function useApiTokens() {
  return useQuery({ queryKey: keys.tokens(), queryFn: () => apiTokensService().list() });
}

export function useApiTokenActions() {
  const queryClient = useQueryClient();
  const settle = () => void queryClient.invalidateQueries({ queryKey: keys.tokens() });
  return {
    create: useMutation({
      mutationFn: (input: CreateApiTokenInput) => apiTokensService().create(input),
      onSuccess: settle,
      onError: (error: Error) =>
        toast.error('Could not create the token. Please try again.', error),
    }),
    revoke: useMutation({
      mutationFn: (id: string) => apiTokensService().revoke(id),
      onSuccess: () => {
        settle();
        toast.success('Access removed');
      },
      onError: (error: Error) => toast.error('Could not remove access. Please try again.', error),
    }),
  };
}

/** A plugin sign-in waiting for approval, by its user code. */
export function useDeviceRequest(userCode: string | null) {
  return useQuery({
    queryKey: keys.device(userCode ?? ''),
    queryFn: () => apiTokensService().lookupDevice(userCode!),
    enabled: !!userCode,
    retry: false,
  });
}

export function useDeviceDecision(userCode: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (approve: boolean) => apiTokensService().decideDevice(userCode, approve),
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: keys.device(userCode) });
      void queryClient.invalidateQueries({ queryKey: keys.tokens() });
    },
    onError: (error: Error) => toast.error('Could not save your answer. Please try again.', error),
  });
}

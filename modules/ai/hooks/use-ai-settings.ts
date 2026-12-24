'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { createBrowserSupabaseClient } from '@/lib/supabase/client';
import { toast } from '@/shared/utils/toast';
import { loadAISettings, saveAgentDefaults, spendThisMonth } from '../repositories/ai.repository';
import type { AgentDefaults, WorkspaceAISettings } from '../types';

const key = (workspaceId: string) => ['ai-settings', workspaceId] as const;

/** The workspace's AI settings, with what it has spent and used this month. */
export function useAISettings(workspaceId: string | undefined) {
  return useQuery({
    queryKey: key(workspaceId ?? ''),
    enabled: !!workspaceId,
    queryFn: async () => {
      const supabase = createBrowserSupabaseClient();
      const [s, spend] = await Promise.all([
        loadAISettings(supabase, workspaceId!),
        spendThisMonth(supabase, workspaceId!),
      ]);
      return { ...s, spend };
    },
  });
}

/** Reads the settings again after a change. */
export function useRefreshAISettings() {
  const client = useQueryClient();
  return (workspaceId: string) => client.invalidateQueries({ queryKey: key(workspaceId) });
}

/** Saves what R-Agent runs start with. */
export function useSaveAgentDefaults(settings: WorkspaceAISettings, userId: string | undefined) {
  const refresh = useRefreshAISettings();
  return useMutation({
    mutationFn: (change: Partial<AgentDefaults>) =>
      saveAgentDefaults(
        createBrowserSupabaseClient(),
        { ...settings, agent: { ...settings.agent, ...change } },
        userId!,
      ),
    onSuccess: () => toast.success('Saved'),
    onError: (e) => toast.error('Could not save. Only owners and admins can change this.', e),
    onSettled: () => refresh(settings.workspaceId),
  });
}

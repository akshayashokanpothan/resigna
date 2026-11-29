'use client';

import { useQuery } from '@tanstack/react-query';
import { createBrowserSupabaseClient } from '@/lib/supabase/client';
import { useFirstWorkspace } from '@/modules/workspace';
import { loadAISettings, spendThisMonth } from '../repositories/ai.repository';

export const aiSettingsKey = (workspaceId: string) => ['ai-settings', workspaceId] as const;

/** Whether AI is on for the workspace, its monthly cap and what has been spent (shared with Settings → AI). */
export function useAIStatus() {
  const { workspace } = useFirstWorkspace();
  const workspaceId = workspace?.id;
  return useQuery({
    queryKey: aiSettingsKey(workspaceId ?? ''),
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

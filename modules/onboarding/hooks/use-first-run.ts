'use client';

import { useQuery } from '@tanstack/react-query';
import { createBrowserSupabaseClient } from '@/lib/supabase/client';
import { queryKeys } from '@/shared/constants/query-keys';
import { useWorkspaceOverview } from '@/modules/knowledge';
import { buildFirstRunSteps, firstRunProgress, nextFirstRunStep } from '../domain/first-run.domain';

/**
 * Findings pages and design outputs in the workspace's active projects.
 * RLS limits both to what the person can see, so no extra scoping is needed.
 */
async function countOutputs(workspaceId: string): Promise<number> {
  const supabase = createBrowserSupabaseClient();
  const count = async (table: 'findings_pages' | 'artifacts') => {
    const { count: c, error } = await supabase
      .from(table)
      .select('id, projects!inner(workspace_id, status)', { count: 'exact', head: true })
      .eq('projects.workspace_id', workspaceId)
      .eq('projects.status', 'active');
    if (error) throw error;
    return c ?? 0;
  };
  const [pages, artifacts] = await Promise.all([count('findings_pages'), count('artifacts')]);
  return pages + artifacts;
}

/** Checklist steps for Home, derived from the overview counts plus outputs made. */
export function useFirstRun(workspaceId: string | undefined) {
  const overview = useWorkspaceOverview(workspaceId);
  const outputs = useQuery({
    queryKey: queryKeys.research.outputsCount(workspaceId ?? ''),
    queryFn: () => countOutputs(workspaceId!),
    enabled: !!workspaceId,
  });
  const ready = !!overview.data && outputs.data !== undefined;
  const steps = ready
    ? buildFirstRunSteps({ projects: overview.data!.projects, outputs: outputs.data! })
    : [];
  return {
    ready,
    steps,
    progress: firstRunProgress(steps),
    next: nextFirstRunStep(steps),
  };
}

'use client';

import { useWorkspaceOverview } from '@/modules/knowledge';
import { useOnboardingStore } from '@/stores/onboarding.store';

/**
 * True while the first-visit welcome still has to be shown (or we cannot tell
 * yet): the workspace has no projects and the welcome was not closed. Other
 * first-visit dialogs, like the Pro trial offer, wait for this so two dialogs
 * never stack.
 */
export function useWelcomePending(workspaceId: string | undefined): boolean {
  const overview = useWorkspaceOverview(workspaceId);
  const seen = useOnboardingStore((s) => (workspaceId ? !!s.welcomeSeen[workspaceId] : true));
  if (!workspaceId) return false;
  if (overview.isPending) return true;
  if (overview.isError) return false;
  return (overview.data?.projects.length ?? 0) === 0 && !seen;
}

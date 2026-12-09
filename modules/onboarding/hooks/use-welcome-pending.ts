'use client';

import { partitionProjectsByStatus, useProjects } from '@/modules/projects';
import { useOnboardingStore } from '@/stores/onboarding.store';

/**
 * True while the first-visit welcome still has to be shown (or we cannot tell
 * yet): the workspace has no active projects and the welcome was not closed.
 * Other first-visit dialogs, like the Pro trial offer, wait for this so two
 * dialogs never stack. It reads the projects list, not the Home overview, so
 * the shell does not cache Home's data before Home is opened.
 */
export function useWelcomePending(workspaceId: string | undefined): boolean {
  const projects = useProjects(workspaceId);
  const seen = useOnboardingStore((s) => (workspaceId ? !!s.welcomeSeen[workspaceId] : true));
  if (!workspaceId) return false;
  if (projects.isPending) return true;
  if (projects.isError) return false;
  return partitionProjectsByStatus(projects.data ?? []).active.length === 0 && !seen;
}

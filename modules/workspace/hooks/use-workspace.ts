'use client';

import { useQuery } from '@tanstack/react-query';
import { queryKeys } from '@/shared/constants/query-keys';
import { useWorkspaceChoiceStore } from '@/stores/workspace.store';
import { workspaceService } from '../services/workspace.service';
import { useCurrentUser } from '@/modules/auth';
import { canEditResearch, canManageTeam } from '../domain/roles';

/** Every workspace the person belongs to: their own first, then ones they were invited to. */
export function useWorkspaces() {
  const { user } = useCurrentUser();

  return useQuery({
    queryKey: queryKeys.workspaces.all(),
    queryFn: () => workspaceService.getMine(user!.id),
    enabled: !!user,
    // Workspaces almost never change, and every project list waits for this one.
    staleTime: 30 * 60 * 1000,
  });
}

/**
 * The workspace the person is working in: the one they chose in the workspace menu, or
 * their own. (Named "first" from the days of one workspace per person.)
 */
export function useFirstWorkspace() {
  const { data: workspaces, ...rest } = useWorkspaces();
  const chosen = useWorkspaceChoiceStore((s) => s.activeWorkspaceId);
  const workspace = workspaces?.find((w) => w.id === chosen) ?? workspaces?.[0] ?? null;
  return { workspace, ...rest };
}

/** What the signed-in person may do in the active workspace. Unknown while loading. */
export function useWorkspaceAccess() {
  const { workspace } = useFirstWorkspace();
  const role = workspace?.role ?? null;
  return {
    role,
    canEdit: canEditResearch(role),
    canManage: canManageTeam(role),
    isOwner: role === 'owner',
  };
}

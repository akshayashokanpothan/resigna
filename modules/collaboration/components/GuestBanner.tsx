'use client';

import { Badge } from '@/shared/components/Badge';
import { accessLabel } from '../domain/people';
import { useMyGuestProjects } from '../hooks/use-collaboration';

/** What a guest has in this project, and for how long. Nothing for workspace members. */
export function useGuestAccess(projectId: string) {
  const { data, isLoading } = useMyGuestProjects();
  const mine = data?.find((p) => p.projectId === projectId) ?? null;
  return {
    isLoading,
    isGuest: !!mine,
    role: mine?.role ?? null,
    expiresAt: mine?.expiresAt ?? null,
    workspaceName: mine?.workspaceName ?? null,
  };
}

export function GuestBanner({ projectId }: { projectId: string }) {
  const g = useGuestAccess(projectId);
  if (!g.isGuest) return null;
  const label = accessLabel(g.expiresAt);
  return (
    <div className="mx-4 mt-4 flex flex-wrap items-center gap-2 rounded-card border border-border bg-surface px-3 py-2 text-[13px] text-fg-secondary">
      <Badge tone="accent">Guest</Badge>
      <span>
        You have {g.role === 'editor' ? 'Editor' : 'Viewer'} access to this project from{' '}
        {g.workspaceName}. Other projects and the team are not shared with you.
      </span>
      <Badge tone={label.tone === 'ok' ? 'success' : label.tone === 'soon' ? 'warning' : 'neutral'}>
        {label.text}
      </Badge>
    </div>
  );
}

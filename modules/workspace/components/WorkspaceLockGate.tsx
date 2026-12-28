'use client';

import { useQuery } from '@tanstack/react-query';
import { Lock } from '@/shared/icons';
import { useSignOut } from '@/modules/auth';
import { createBrowserSupabaseClient } from '@/lib/supabase/client';
import { Button } from '@/shared/components/Button';
import { useFirstWorkspace } from '../hooks/use-workspace';

/**
 * Shown over the app when a platform admin has locked the active workspace (for example for an
 * unpaid account or abuse). Members can read why, contact support or sign out; nothing else.
 * The lock itself is a row in platform_workspace_locks, readable only by that workspace's members.
 */
export function WorkspaceLockGate() {
  const { workspace } = useFirstWorkspace();
  const signOut = useSignOut();
  const { data: lock } = useQuery({
    queryKey: ['workspace-lock', workspace?.id],
    enabled: !!workspace?.id,
    staleTime: 60_000,
    queryFn: async () => {
      const { data } = await createBrowserSupabaseClient()
        .from('platform_workspace_locks')
        .select('reason')
        .eq('workspace_id', workspace!.id)
        .maybeSingle();
      return (data as { reason: string } | null) ?? null;
    },
  });
  if (!lock) return null;
  return (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="workspace-locked-title"
      className="fixed inset-0 z-[100] flex items-center justify-center bg-canvas/95 p-6"
    >
      <div className="flex w-full max-w-md flex-col gap-3 rounded-card border border-border bg-surface p-6">
        <Lock size={20} aria-hidden="true" className="text-danger-text" />
        <h2 id="workspace-locked-title" className="text-lg font-semibold text-fg">
          This workspace is locked
        </h2>
        <p className="text-[13px] text-fg-secondary">
          {workspace?.name ?? 'This workspace'} has been paused by the Resigna team. Your work is
          safe and nothing was deleted.
        </p>
        <p className="rounded-control bg-layer-hover px-3 py-2 text-[13px] text-fg">
          {lock.reason}
        </p>
        <div className="flex gap-2">
          <a
            href="mailto:support@resigna.space?subject=My%20workspace%20is%20locked"
            className="inline-flex h-8 items-center rounded-control bg-accent px-3 text-sm font-medium text-on-accent hover:bg-accent-hover focus-ring"
          >
            Contact support
          </a>
          <Button
            variant="secondary"
            onClick={() => signOut.mutate()}
            isLoading={signOut.isPending}
          >
            Sign out
          </Button>
        </div>
      </div>
    </div>
  );
}

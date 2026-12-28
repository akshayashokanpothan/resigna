'use client';

import { ArchiveRestore, Trash2 } from '@/shared/icons';
import { Button } from '@/shared/components/Button';
import { EmptyState } from '@/shared/components/EmptyState';
import { NetworkError } from '@/shared/components/ErrorPage';
import { Tooltip } from '@/shared/components/Tooltip';
import { formatDate } from '@/shared/utils/format';
import { toast } from '@/shared/utils/toast';
import { cn } from '@/shared/utils/cn';
import { useTrashedProjects } from '../hooks/use-projects';
import { useRestoreProject } from '../mutations/projects.mutations';
import { daysUntilPurge } from '../domain/project-delete.domain';
import type { TrashedProject } from '../types/project.types';
import { ProjectListSkeleton } from './ProjectListSkeleton';

const TRASH_ROW_GRID =
  'grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 md:grid-cols-[minmax(0,1fr)_240px_130px_96px]';

/** Projects deleted in the last 30 days. Owners and admins can restore them. */
export function TrashList({ workspaceId }: { workspaceId: string }) {
  const { data: projects, isLoading, isError, refetch } = useTrashedProjects(workspaceId);

  if (isLoading) return <ProjectListSkeleton count={3} />;
  if (isError) return <NetworkError onRetry={() => refetch()} />;

  if (!projects || projects.length === 0) {
    return (
      <EmptyState
        icon={Trash2}
        title="Trash is empty"
        description="Deleted projects stay here for 30 days, so an owner or admin can restore them. Then they are removed for good."
      />
    );
  }

  return (
    <div>
      <p className="border-b border-border px-4 py-2 type-caption text-fg-secondary">
        Projects here are hidden from everyone. Each is removed for good, with its research and
        files, 30 days after it was deleted.
      </p>
      <div
        aria-hidden="true"
        className={cn(TRASH_ROW_GRID, 'h-8 border-b border-border px-4 text-xs text-fg-secondary')}
      >
        <span className="pl-7.5">Name</span>
        <span className="max-md:hidden">Deleted</span>
        <span className="max-md:hidden">Removed for good</span>
        <span />
      </div>
      <div role="list" aria-label="Deleted projects">
        {projects.map((project) => (
          <div key={project.id} role="listitem">
            <TrashRow project={project} />
          </div>
        ))}
      </div>
    </div>
  );
}

function TrashRow({ project }: { project: TrashedProject }) {
  const restore = useRestoreProject();
  const days = daysUntilPurge(project.purgeAfter);
  const deletedOn = formatDate(project.deletedAt, { month: 'short', day: 'numeric' });

  const onRestore = async () => {
    try {
      await restore.mutateAsync(project.id);
      toast.success(`${project.name} restored`, {
        description: 'It is back under Archived. Restore it from there to keep working on it.',
      });
    } catch {
      // The mutation shows the reason.
    }
  };

  const button = (
    <Button
      size="sm"
      variant="secondary"
      leadingIcon={ArchiveRestore}
      onClick={onRestore}
      disabled={!project.canRestore}
      isLoading={restore.isPending}
      loadingText="Restoring…"
    >
      Restore
    </Button>
  );

  return (
    <div className={cn(TRASH_ROW_GRID, 'min-h-11 border-b border-border px-4 py-1.5')}>
      <span className="flex min-w-0 items-center gap-2.5">
        <span
          aria-hidden="true"
          className="flex size-5 shrink-0 items-center justify-center rounded-xs bg-layer-hover font-mono text-[10px] font-semibold uppercase text-fg-secondary"
        >
          {project.name.slice(0, 1)}
        </span>
        <span className="min-w-0">
          <span className="block truncate text-[13px] font-medium text-fg">{project.name}</span>
          <span className="block truncate text-xs text-fg-secondary md:hidden">
            Removed for good in {days} {days === 1 ? 'day' : 'days'}
          </span>
        </span>
      </span>
      <span className="truncate text-xs text-fg-secondary max-md:hidden">
        {deletedOn}
        {project.deletedByEmail ? ` by ${project.deletedByEmail}` : ''}
      </span>
      <span
        className={cn(
          'text-xs max-md:hidden',
          days <= 3 ? 'text-danger-text' : 'text-fg-secondary',
        )}
      >
        {days === 0 ? 'Today' : `In ${days} ${days === 1 ? 'day' : 'days'}`}
      </span>
      <span className="flex justify-end">
        {project.canRestore ? (
          button
        ) : (
          <Tooltip content="Only workspace owners and admins can restore projects">
            <span tabIndex={0}>{button}</span>
          </Tooltip>
        )}
      </span>
    </div>
  );
}

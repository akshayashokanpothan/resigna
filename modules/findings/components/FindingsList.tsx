'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { FileText, Plus } from '@/shared/icons';
import { useCurrentUser } from '@/modules/auth';
import { useWorkspaceAccess } from '@/modules/workspace';
import { Badge } from '@/shared/components/Badge';
import { Button } from '@/shared/components/Button';
import { EmptyState } from '@/shared/components/EmptyState';
import { NetworkError } from '@/shared/components/ErrorPage';
import { Skeleton } from '@/shared/components/Skeleton';
import { ROUTES } from '@/shared/constants/routes';
import { formatRelativeDate } from '@/shared/utils/format';
import { useFindingsActions, useFindingsPages } from '../hooks/use-findings';

interface FindingsListProps {
  projectId: string;
  readOnly?: boolean;
}

/**
 * The Findings tab: clean pages for people who do not work in the research.
 * Researchers write them; viewers see the published ones.
 */
export function FindingsList({ projectId, readOnly }: FindingsListProps) {
  const router = useRouter();
  const { user } = useCurrentUser();
  const { canEdit } = useWorkspaceAccess();
  const pages = useFindingsPages(projectId);
  const actions = useFindingsActions(projectId, user?.id);
  const mayWrite = canEdit && !readOnly;
  // Viewers see only what is published.
  const list = (pages.data ?? []).filter((p) => mayWrite || p.status === 'published');

  const create = () =>
    actions.create.mutate('Untitled findings page', {
      onSuccess: (id) => router.push(ROUTES.findingsPage(projectId, id)),
    });

  const newButton = mayWrite && (
    <Button
      size="sm"
      leadingIcon={Plus}
      isLoading={actions.create.isPending}
      loadingText="Creating…"
      onClick={create}
    >
      New findings page
    </Button>
  );

  if (pages.isLoading) {
    return (
      <div role="status" aria-live="polite" className="flex flex-col">
        <span className="sr-only">Loading</span>
        {[0, 1, 2].map((i) => (
          <div key={i} className="flex h-11 items-center gap-3 border-b border-border px-4">
            <Skeleton className="size-4 rounded-xs" />
            <Skeleton className="h-3.5 w-1/3" />
          </div>
        ))}
      </div>
    );
  }
  if (pages.isError) return <NetworkError onRetry={() => pages.refetch()} />;

  if (list.length === 0) {
    return (
      <EmptyState
        illustration="no-research"
        title={mayWrite ? 'Share what you found' : 'Nothing published yet'}
        description={
          mayWrite
            ? 'A Findings page is a clean, read-only page of your accepted insights, opportunities and decisions, with the quotes behind them. Share it with product and leadership by link, no seat needed.'
            : 'When a researcher publishes a Findings page, it appears here.'
        }
        action={newButton || undefined}
      />
    );
  }

  return (
    <div className="flex flex-col">
      {mayWrite && (
        <div className="flex justify-end border-b border-border px-4 py-2">{newButton}</div>
      )}
      <ul role="list" aria-label="Findings pages">
        {list.map((p) => (
          <li key={p.id} className="border-b border-border">
            <Link
              href={ROUTES.findingsPage(projectId, p.id)}
              className="flex min-h-12 items-center gap-3 px-4 py-2 hover:bg-layer-hover focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-focus"
            >
              <FileText size={16} className="shrink-0 text-fg-secondary" aria-hidden="true" />
              <span className="min-w-0 flex-1">
                <span className="block truncate type-body-sm text-fg">{p.title}</span>
                <span className="block type-caption text-fg-secondary">
                  {p.blocks.length} {p.blocks.length === 1 ? 'block' : 'blocks'} · edited{' '}
                  {formatRelativeDate(p.updatedAt)}
                </span>
              </span>
              {mayWrite && p.status === 'published' && p.hasUnpublishedChanges && (
                <Badge tone="warning">Unpublished changes</Badge>
              )}
              <Badge tone={p.status === 'published' ? 'success' : 'neutral'} dot>
                {p.status === 'published' ? 'Published' : 'Draft'}
              </Badge>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

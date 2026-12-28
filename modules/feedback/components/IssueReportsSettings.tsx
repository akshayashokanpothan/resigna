'use client';

import { LifeBuoy } from '@/shared/icons';
import { Badge } from '@/shared/components/Badge';
import { Button } from '@/shared/components/Button';
import { EmptyState } from '@/shared/components/EmptyState';
import { Skeleton } from '@/shared/components/Skeleton';
import { useFeedbackStore } from '@/stores/feedback.store';
import {
  CATEGORY_LABELS,
  formatIssueRef,
  PRIORITY_LABELS,
  STATUS_LABELS,
} from '../domain/feedback.domain';
import { useIssueReports } from '../hooks/use-feedback';

/** Settings → Reported issues: the reports this person sent (and their workspace's, for admins). */
export function IssueReportsSettings() {
  const reports = useIssueReports();
  const openDialog = useFeedbackStore((s) => s.openDialog);
  const list = reports.data ?? [];

  return (
    <div className="flex flex-col gap-4">
      <div>
        <Button leadingIcon={LifeBuoy} onClick={openDialog}>
          Report an issue
        </Button>
      </div>
      <div className="overflow-hidden rounded-card border border-border bg-surface">
        {reports.isLoading ? (
          <div className="flex flex-col gap-2 p-4" role="status">
            <span className="sr-only">Loading reports</span>
            <Skeleton className="h-9 w-full" />
            <Skeleton className="h-9 w-full" />
          </div>
        ) : list.length === 0 ? (
          <EmptyState
            size="compact"
            icon={LifeBuoy}
            title="No reports yet"
            description="When you report an issue, it shows here with its reference number and status."
          />
        ) : (
          <ul
            role="list"
            aria-label="Reported issues"
            className="flex flex-col divide-y divide-border"
          >
            {list.map((r) => (
              <li key={r.id} className="flex items-center gap-3 px-4 py-2.5">
                <span className="w-24 shrink-0 font-mono text-xs text-fg-secondary">
                  {formatIssueRef(r.refNumber)}
                </span>
                <span className="min-w-0 flex-1 truncate text-[13px] text-fg">{r.title}</span>
                <span className="shrink-0 text-xs text-fg-secondary max-md:hidden">
                  {CATEGORY_LABELS[r.category]} · {PRIORITY_LABELS[r.priority]}
                </span>
                <Badge tone={r.status === 'fixed' ? 'success' : 'neutral'} className="shrink-0">
                  {STATUS_LABELS[r.status]}
                </Badge>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

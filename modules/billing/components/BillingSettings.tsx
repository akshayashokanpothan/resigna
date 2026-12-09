'use client';

import { useState } from 'react';
import { Button } from '@/shared/components/Button';
import { EmptyState } from '@/shared/components/EmptyState';
import { Skeleton } from '@/shared/components/Skeleton';
import { useFirstWorkspace } from '@/modules/workspace';
import { useBillingActions, useBillingSummary, useInvoices } from '../hooks/use-billing';
import { BillingView } from './BillingView';
import { TrialDialog } from './TrialDialog';

/** Settings → Billing: the plan, usage, the plans to choose from, and invoices. */
export function BillingSettings() {
  const { workspace } = useFirstWorkspace();
  const summary = useBillingSummary(workspace?.id);
  const isOwner = workspace?.role === 'owner';
  const canSeeInvoices = isOwner || workspace?.role === 'admin';
  const invoices = useInvoices(workspace?.id, canSeeInvoices && summary.data?.status === 'active');
  const actions = useBillingActions(workspace?.id, workspace?.name ?? 'Resigna');
  const [trialOpen, setTrialOpen] = useState(false);

  if (!workspace || summary.isLoading) {
    return (
      <div className="flex flex-col gap-3" role="status">
        <span className="sr-only">Loading your plan</span>
        <Skeleton className="h-32 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }
  if (summary.isError || !summary.data) {
    return (
      <EmptyState
        size="compact"
        title="Could not load your plan"
        description="Check your connection and try again."
        action={
          <Button variant="secondary" onClick={() => void summary.refetch()}>
            Try again
          </Button>
        }
      />
    );
  }
  const busy = actions.subscribe.isPending || actions.change.isPending || actions.cancel.isPending;
  return (
    <>
      <BillingView
        summary={summary.data}
        isOwner={isOwner}
        canSeeInvoices={canSeeInvoices}
        invoices={invoices.data}
        invoicesError={invoices.isError}
        busy={busy}
        onStartTrial={() => setTrialOpen(true)}
        onSubscribe={(choice) => actions.subscribe.mutate(choice)}
        onChange={(choice) => actions.change.mutate(choice)}
        onCancel={() => actions.cancel.mutate()}
      />
      <TrialDialog
        open={trialOpen}
        onClose={() => setTrialOpen(false)}
        workspaceId={workspace.id}
        workspaceName={workspace.name}
      />
    </>
  );
}

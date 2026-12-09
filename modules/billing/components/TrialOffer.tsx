'use client';

import { useState } from 'react';
import { useFirstWorkspace } from '@/modules/workspace';
import { useBillingSummary, useTrialAvailable } from '../hooks/use-billing';
import { TrialDialog } from './TrialDialog';

const key = (workspaceId: string) => `resigna.trial-offer.${workspaceId}`;

/**
 * Once, when a new owner arrives on a Free workspace: offer the 7-day Pro trial.
 * "Not now" is remembered per workspace; the trial stays available in Settings → Billing.
 */
export function TrialOffer() {
  const { workspace } = useFirstWorkspace();
  const isOwner = workspace?.role === 'owner';
  const summary = useBillingSummary(isOwner ? workspace?.id : undefined);
  const available = useTrialAvailable(isOwner);
  // Bumped when the person answers, so the saved "not now" is read again.
  const [, setAnswered] = useState(0);

  const id = workspace?.id;
  const seen =
    !id || (typeof window !== 'undefined' && window.localStorage.getItem(key(id)) === '1');

  const open =
    isOwner &&
    !seen &&
    available.data === true &&
    summary.data?.effectivePlan === 'free' &&
    summary.data.status === 'none' &&
    !summary.data.trialUsed;

  if (!id) return null;
  return (
    <TrialDialog
      open={open}
      onClose={() => {
        window.localStorage.setItem(key(id), '1');
        setAnswered((n) => n + 1);
      }}
      workspaceId={id}
      workspaceName={workspace.name}
    />
  );
}

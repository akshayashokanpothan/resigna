'use client';

import { useState } from 'react';
import { useFirstWorkspace } from '@/modules/workspace';
import { useWelcomePending } from '@/modules/onboarding';
import { useProjectDialogStore } from '@/stores/project-dialog.store';
import { useBillingSummary, useTrialAvailable } from '../hooks/use-billing';
import { TrialDialog } from './TrialDialog';

/** Exported so end-to-end tests can mark the offer as answered. */
export const TRIAL_OFFER_SEEN_KEY = 'resigna.trial-offer.seen';

/**
 * Once, when a new owner arrives on a Free workspace: offer the 7-day Pro trial.
 * It waits for the first-visit welcome (and the create-project dialog) to close.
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
  // A new user sees the welcome first, and never two dialogs at once.
  const welcomePending = useWelcomePending(id);
  const creatingProject = useProjectDialogStore((st) => st.isCreateOpen);
  const seen =
    !id ||
    (typeof window !== 'undefined' && window.localStorage.getItem(TRIAL_OFFER_SEEN_KEY) === '1');

  const open =
    isOwner &&
    !seen &&
    !welcomePending &&
    !creatingProject &&
    available.data === true &&
    summary.data?.effectivePlan === 'free' &&
    summary.data.status === 'none' &&
    !summary.data.trialUsed;

  if (!id) return null;
  return (
    <TrialDialog
      open={open}
      onClose={() => {
        window.localStorage.setItem(TRIAL_OFFER_SEEN_KEY, '1');
        setAnswered((n) => n + 1);
      }}
      workspaceId={id}
      workspaceName={workspace.name}
    />
  );
}

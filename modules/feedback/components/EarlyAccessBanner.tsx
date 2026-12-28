'use client';

import { X } from '@/shared/icons';
import { BANNER_VERSION, useFeedbackStore } from '@/stores/feedback.store';

/**
 * A slim line under the browser bar on BA and GA: Resigna is in early access, and
 * where to report problems. Closing it hides it in this browser.
 */
export function EarlyAccessBanner() {
  const closedVersion = useFeedbackStore((s) => s.bannerClosedVersion);
  const closeBanner = useFeedbackStore((s) => s.closeBanner);
  const openDialog = useFeedbackStore((s) => s.openDialog);
  if (closedVersion >= BANNER_VERSION) return null;

  return (
    <div
      role="note"
      aria-label="Early access notice"
      className="flex shrink-0 items-center gap-2 border-b border-border bg-surface px-3 py-1.5 type-caption text-fg-secondary print:hidden"
    >
      <p className="flex-1 text-center">
        Resigna is in <span className="font-medium text-fg">early access</span>, so you may meet
        rough edges. Found an issue?{' '}
        <button
          type="button"
          onClick={openDialog}
          className="rounded-xs font-medium text-accent-text underline underline-offset-2 hover:text-fg focus-ring"
        >
          Report it
        </button>
      </p>
      <button
        type="button"
        onClick={closeBanner}
        aria-label="Close early access notice"
        className="inline-flex size-6 shrink-0 items-center justify-center rounded-control text-fg-secondary hover:bg-layer-hover hover:text-fg focus-ring"
      >
        <X size={14} aria-hidden="true" />
      </button>
    </div>
  );
}

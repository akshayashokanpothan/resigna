'use client';

import { useLayoutEffect } from 'react';
import { usePathname } from 'next/navigation';
import { Sidebar, Topbar, CommandPalette } from '@/modules/shell';
import { CreateProjectDialog } from '@/modules/projects';
import { AnnouncementBanner, useFirstWorkspace, WorkspaceLockGate } from '@/modules/workspace';
import { TrialOffer } from '@/modules/billing';
import { TourLayer } from '@/modules/onboarding';
import { useTourStore } from '@/stores/tour.store';
import { DeepChoiceHost } from '@/modules/ai';
import { ErrorBoundary } from '@/shared/components/ErrorBoundary';
import { AppSplash } from '@/shared/components/AppSplash';
import { EarlyAccessBanner, ReportIssueDialog } from '@/modules/feedback';
import { useFeedbackStore } from '@/stores/feedback.store';
import { useOnboardingStore } from '@/stores/onboarding.store';
import { useAppearanceStore } from '@/stores/appearance.store';
import { useSuggestionViewStore } from '@/stores/suggestion-view.store';
import { ThemeSync } from '@/shared/theme/ThemeSync';
import { cn } from '@/shared/utils/cn';
import { ROUTES } from '@/shared/constants/routes';

export default function ShellLayout({ children }: { children: React.ReactNode }) {
  const { workspace } = useFirstWorkspace();
  const layout = useAppearanceStore((s) => s.layout);
  const compact = layout === 'compact';
  // Settings has its own sidebar and a large page title, so no header bar (Linear pattern).
  const pathname = usePathname();
  const inSettings = pathname.startsWith(ROUTES.settings);

  // Restore the saved layout before the first paint after hydration.
  useLayoutEffect(() => {
    void useAppearanceStore.persist.rehydrate();
    void useSuggestionViewStore.persist.rehydrate();
    void useFeedbackStore.persist.rehydrate();
    void useOnboardingStore.persist.rehydrate();
    void useTourStore.persist.rehydrate();
  }, []);

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-canvas" data-layout={layout}>
      <ThemeSync />
      <EarlyAccessBanner />
      <AnnouncementBanner />
      <WorkspaceLockGate />
      <div className="flex min-h-0 flex-1">
        <Sidebar />

        {/*
         * Full: the content floats beside the sidebar in one panel, edge to edge inside
         * (Linear pattern). Compact: the earlier layout, a flush content area with each page
         * in a centred, narrower column.
         */}
        <div className={cn('flex min-w-0 flex-1', !compact && 'py-2 pr-2 max-md:pl-2')}>
          <div
            className={cn(
              'flex min-w-0 flex-1 flex-col overflow-hidden',
              compact
                ? 'border-l border-border bg-canvas'
                : 'rounded-card border border-border bg-surface',
            )}
          >
            {!inSettings && <Topbar />}
            <main
              id="main-content"
              className="flex min-h-0 flex-1 flex-col overflow-y-auto"
              tabIndex={-1}
            >
              {compact ? (
                <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col px-8 py-6 max-sm:px-4">
                  <div className="flex flex-col overflow-hidden rounded-card border border-border bg-surface">
                    <ErrorBoundary resetKey={pathname}>{children}</ErrorBoundary>
                  </div>
                </div>
              ) : (
                <ErrorBoundary resetKey={pathname}>{children}</ErrorBoundary>
              )}
            </main>
          </div>
        </div>
      </div>

      {/* Global: new-project dialog (sidebar, ⌘K and pages open it) and the command palette */}
      <CreateProjectDialog workspaceId={workspace?.id} />
      <CommandPalette />
      <TourLayer />
      <ReportIssueDialog />
      <TrialOffer />
      <DeepChoiceHost />

      {/* Full-page splash on a hard load or reload (not on in-app navigation) */}
      <AppSplash />
    </div>
  );
}

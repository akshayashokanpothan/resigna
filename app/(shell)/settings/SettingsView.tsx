'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Construction } from 'lucide-react';
import { settingsNavGroups, settingsSection } from '@/config/settings-nav';
import { ROUTES } from '@/shared/constants/routes';
import { cn } from '@/shared/utils/cn';
import { useSidebarStore } from '@/stores/sidebar.store';
import { AISettingsPanel } from '@/modules/ai';
import { IntegrationsSettings } from '@/modules/integrations';
import { BillingSettings, UsageSettings } from '@/modules/billing';
import { IssueReportsSettings } from '@/modules/feedback';
import { TeamSettings } from '@/modules/workspace';
import { HowToUse } from '@/modules/onboarding';
import { EmptyState } from '@/shared/components/EmptyState';
import { AgentSettings } from './AgentSettings';
import { AppearanceSettings } from './AppearanceSettings';
import { ProfileSettings } from './ProfileSettings';
import { AboutSettings } from './AboutSettings';

/**
 * Settings content (Linear pattern): one section at a time, chosen in the settings sidebar,
 * in a centred column with a large title and rows grouped into cards.
 */
export function SettingsView() {
  const section = settingsSection(useSearchParams().get('tab'));

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-8 px-6 py-10 max-sm:px-4">
      <SettingsSectionTabs current={section.id} />
      <header>
        <h1 className="text-2xl font-semibold tracking-tight text-fg">{section.label}</h1>
        <p className="mt-1 type-body-sm text-fg-secondary">{section.description}</p>
        {/* TEST ONLY (Lens DQA check): this note carries deliberate design-system slips. Do not merge. */}
        <div
          data-testid="lens-dqa-test-note"
          className="mt-3 flex items-center gap-[7px] rounded-[5px] border border-[#8a5cf6] bg-[#1c1830] px-[13px] py-[9px] text-[15px] text-[#d6ccff]"
          style={{ marginBottom: 11, fontWeight: 650 }}
        >
          Lens design QA test: this note is intentionally off-system (re-run after PR 50).
        </div>
      </header>

      {section.id === 'preferences' ? (
        <AppearanceSettings />
      ) : section.id === 'profile' ? (
        <ProfileSettings />
      ) : section.id === 'howto' ? (
        <HowToUse />
      ) : section.id === 'about' ? (
        <AboutSettings />
      ) : section.id === 'integrations' ? (
        <IntegrationsSettings />
      ) : section.id === 'members' ? (
        <TeamSettings />
      ) : section.id === 'issues' ? (
        <IssueReportsSettings />
      ) : section.id === 'billing' ? (
        <BillingSettings />
      ) : section.id === 'usage' ? (
        <UsageSettings />
      ) : section.id === 'agent' ? (
        <AgentSettings />
      ) : section.id === 'ai' ? (
        <div className="rounded-card border border-border bg-surface">
          <AISettingsPanel />
        </div>
      ) : (
        <div className="rounded-card border border-border bg-surface">
          <EmptyState
            size="compact"
            icon={Construction}
            title={`${section.label} is coming soon`}
            description={section.description}
          />
        </div>
      )}
    </div>
  );
}

/**
 * Named section tabs above the page. The collapsed sidebar shows icons only, and on a
 * touch screen their tooltips never appear, so sections like AI were hard to find.
 * Shown on small screens, and on any screen while the sidebar is collapsed.
 */
function SettingsSectionTabs({ current }: { current: string }) {
  const { isCollapsed } = useSidebarStore();
  const items = settingsNavGroups.flatMap((group) => group.items);

  return (
    <nav
      aria-label="Jump to a section"
      className={cn('-mx-1 -mb-4 overflow-x-auto pb-1', !isCollapsed && 'sm:hidden')}
    >
      <ul role="list" className="flex w-max gap-1 px-1">
        {items.map((item) => {
          const active = item.id === current;
          return (
            <li key={item.id}>
              <Link
                href={ROUTES.settingsSection(item.id)}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'flex h-8 items-center gap-1.5 rounded-control border px-3 text-[13px] focus-ring',
                  'transition-colors duration-fast ease-standard',
                  active
                    ? 'border-border-strong bg-layer-selected font-medium text-fg'
                    : 'border-border text-fg-secondary hover:bg-layer-hover hover:text-fg',
                )}
              >
                <item.icon size={14} className="shrink-0" aria-hidden="true" />
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

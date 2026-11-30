'use client';

import { useSearchParams } from 'next/navigation';
import { Construction } from 'lucide-react';
import { settingsSection } from '@/config/settings-nav';
import { AISettingsPanel } from '@/modules/ai';
import { EmptyState } from '@/shared/components/EmptyState';
import { AppearanceSettings } from './AppearanceSettings';
import { ProfileSettings } from './ProfileSettings';

/**
 * Settings content (Linear pattern): one section at a time, chosen in the settings sidebar,
 * in a centred column with a large title and rows grouped into cards.
 */
export function SettingsView() {
  const section = settingsSection(useSearchParams().get('tab'));

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-8 px-6 py-10 max-sm:px-4">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight text-fg">{section.label}</h1>
        <p className="mt-1 type-body-sm text-fg-secondary">{section.description}</p>
      </header>

      {section.id === 'preferences' ? (
        <AppearanceSettings />
      ) : section.id === 'profile' ? (
        <ProfileSettings />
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

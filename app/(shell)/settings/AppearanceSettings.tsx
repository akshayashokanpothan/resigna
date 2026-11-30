'use client';

import { latestRelease } from '@/config/whats-new';
import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import { Radio, RadioGroup, Switch } from '@/shared/components/Choice';
import { ROUTES } from '@/shared/constants/routes';
import { cn } from '@/shared/utils/cn';
import { Kbd } from '@/shared/components/Kbd';
import { useAppearanceStore, type LayoutDensity } from '@/stores/appearance.store';
import { useSidebarStore } from '@/stores/sidebar.store';
import { useWhatsNewStore } from '@/stores/whats-new.store';
import { SettingsGroup, SettingsRow } from './SettingsRows';

const LAYOUTS: { value: LayoutDensity; label: string; description: string }[] = [
  {
    value: 'full',
    label: 'Default',
    description: 'Pages use the whole window, with dense lists and a side panel for details.',
  },
  {
    value: 'compact',
    label: 'Compact',
    description: 'The earlier layout: each page sits in a narrower, centred column.',
  },
];

const SHORTCUTS: { label: string; keys: string[] }[] = [
  { label: 'Search and jump anywhere', keys: ['⌘', 'K'] },
  { label: 'Open Settings', keys: ['G', 'then', 'S'] },
  { label: 'Log out', keys: ['Alt', '⇧', 'Q'] },
];

/** A small sketch of each layout, so the choice is visible before it is made. */
function LayoutPreview({ value }: { value: LayoutDensity }) {
  return (
    <span
      aria-hidden="true"
      className="flex h-24 w-full gap-1.5 overflow-hidden rounded-sm border border-border bg-canvas p-1.5"
    >
      <span className="flex w-8 flex-col gap-1 pt-1">
        <span className="h-1 w-6 rounded-xs bg-layer-selected" />
        <span className="h-1 w-5 rounded-xs bg-layer-hover" />
        <span className="h-1 w-6 rounded-xs bg-layer-hover" />
      </span>
      {value === 'full' ? (
        <span className="flex flex-1 flex-col gap-1 rounded-xs border border-border bg-surface p-1.5">
          <span className="h-1.5 w-1/3 rounded-xs bg-layer-selected" />
          <span className="h-1 w-full rounded-xs bg-layer-hover" />
          <span className="h-1 w-full rounded-xs bg-layer-hover" />
          <span className="h-1 w-full rounded-xs bg-layer-hover" />
          <span className="h-1 w-full rounded-xs bg-layer-hover" />
        </span>
      ) : (
        <span className="flex flex-1 justify-center py-1.5">
          <span className="flex w-3/5 flex-col gap-1 rounded-xs border border-border bg-surface p-1.5">
            <span className="h-1.5 w-1/2 rounded-xs bg-layer-selected" />
            <span className="h-1 w-full rounded-xs bg-layer-hover" />
            <span className="h-1 w-full rounded-xs bg-layer-hover" />
          </span>
        </span>
      )}
    </span>
  );
}

/**
 * Settings → Preferences: layout (Default or Compact, side by side), sidebar, what's new and
 * keyboard shortcuts. Saved in this browser.
 */
export function AppearanceSettings() {
  const { layout, setLayout } = useAppearanceStore();
  const { isCollapsed, collapse, expand } = useSidebarStore();
  const { seenId, markSeen } = useWhatsNewStore();
  const showWhatsNew = !!latestRelease && seenId !== latestRelease.id;

  return (
    <div className="flex flex-col gap-10">
      <SettingsGroup title="Appearance">
        <div className="flex flex-col gap-3 px-4 py-4">
          <RadioGroup
            legend="Layout"
            className="[&>legend]:text-[13px] [&>legend]:font-medium [&>legend]:text-fg"
          >
            <div className="grid w-full grid-cols-2 gap-3 max-sm:grid-cols-1">
              {LAYOUTS.map((option) => (
                // A div, not a label: the Radio renders its own label. Clicking the card also picks it.
                <div
                  key={option.value}
                  onClick={() => setLayout(option.value)}
                  className={cn(
                    'flex cursor-pointer flex-col gap-3 rounded-control border p-3',
                    'transition-colors duration-fast ease-standard hover:bg-layer-hover',
                    layout === option.value
                      ? 'border-accent-border bg-accent-subtle'
                      : 'border-border',
                  )}
                >
                  <LayoutPreview value={option.value} />
                  <Radio
                    name="layout"
                    value={option.value}
                    label={option.label}
                    description={option.description}
                    checked={layout === option.value}
                    onChange={() => setLayout(option.value)}
                  />
                </div>
              ))}
            </div>
          </RadioGroup>
          <Link
            href={ROUTES.designSystem}
            className="inline-flex w-fit items-center gap-1 rounded-xs text-[13px] text-accent-text hover:underline focus-ring"
          >
            Explore how we built Resigna
            <ArrowUpRight size={14} aria-hidden="true" />
          </Link>
        </div>
        <SettingsRow
          label="Collapse the sidebar"
          description="Show only icons in the sidebar, to give pages more room."
        >
          <Switch
            label="Collapse the sidebar"
            hideLabel
            checked={isCollapsed}
            onCheckedChange={(on) => (on ? collapse() : expand())}
          />
        </SettingsRow>
        <SettingsRow
          label="What's new"
          description="Show the latest release at the bottom of the sidebar."
        >
          <Switch
            label="Show what's new in the sidebar"
            hideLabel
            checked={showWhatsNew}
            onCheckedChange={(on) => markSeen(on ? null : (latestRelease?.id ?? null))}
          />
        </SettingsRow>
      </SettingsGroup>

      <SettingsGroup title="Keyboard shortcuts">
        {SHORTCUTS.map((s) => (
          <SettingsRow key={s.label} label={s.label}>
            <span className="flex items-center gap-1">
              {s.keys.map((k, i) =>
                k === 'then' ? (
                  <span key={i} className="text-xs text-fg-secondary">
                    then
                  </span>
                ) : (
                  <Kbd key={i}>{k}</Kbd>
                ),
              )}
            </span>
          </SettingsRow>
        ))}
      </SettingsGroup>
    </div>
  );
}

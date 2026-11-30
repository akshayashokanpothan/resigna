'use client';

import { Monitor } from 'lucide-react';
import { Radio, RadioGroup } from '@/shared/components/Choice';
import { useAppearanceStore, type LayoutDensity } from '@/stores/appearance.store';
import { cn } from '@/shared/utils/cn';

const OPTIONS: { value: LayoutDensity; label: string; description: string }[] = [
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

/** A small sketch of each layout, so the choice is visible before it is made. */
function LayoutPreview({ value }: { value: LayoutDensity }) {
  return (
    <span
      aria-hidden="true"
      className="flex h-20 w-32 shrink-0 gap-1 overflow-hidden rounded-sm border border-border bg-canvas p-1"
    >
      <span className="w-6 rounded-xs bg-surface-raised" />
      {value === 'full' ? (
        <span className="flex flex-1 flex-col gap-1 rounded-xs border border-border bg-surface p-1">
          <span className="h-1.5 w-full rounded-xs bg-layer-selected" />
          <span className="h-1 w-full rounded-xs bg-layer-hover" />
          <span className="h-1 w-full rounded-xs bg-layer-hover" />
          <span className="h-1 w-full rounded-xs bg-layer-hover" />
        </span>
      ) : (
        <span className="flex flex-1 flex-col items-center gap-1 p-1.5">
          <span className="flex w-3/4 flex-1 flex-col gap-1 rounded-xs border border-border bg-surface p-1">
            <span className="h-1.5 w-full rounded-xs bg-layer-selected" />
            <span className="h-1 w-full rounded-xs bg-layer-hover" />
            <span className="h-1 w-full rounded-xs bg-layer-hover" />
          </span>
        </span>
      )}
    </span>
  );
}

export function AppearanceSettings() {
  const { layout, setLayout } = useAppearanceStore();
  return (
    <section aria-labelledby="appearance-heading" className="flex max-w-xl flex-col gap-5 p-6">
      <div className="flex items-start gap-3">
        <Monitor size={18} className="mt-0.5 text-accent-text" aria-hidden="true" />
        <div>
          <h2 id="appearance-heading" className="type-heading-sm text-fg">
            Appearance
          </h2>
          <p className="type-body-sm text-fg-secondary">
            Choose how pages are laid out. This applies straight away and is saved in this browser.
          </p>
        </div>
      </div>

      <RadioGroup legend="Layout">
        {OPTIONS.map((option) => (
          // A div, not a label: the Radio renders its own label. Clicking the preview also picks it.
          <div
            key={option.value}
            onClick={() => setLayout(option.value)}
            className={cn(
              'flex cursor-pointer items-center gap-4 rounded-control border p-3',
              'transition-colors duration-fast ease-standard hover:bg-layer-hover',
              layout === option.value ? 'border-accent-border bg-accent-subtle' : 'border-border',
            )}
          >
            <Radio
              name="layout"
              value={option.value}
              label={option.label}
              description={option.description}
              checked={layout === option.value}
              onChange={() => setLayout(option.value)}
              className="flex-1"
            />
            <LayoutPreview value={option.value} />
          </div>
        ))}
      </RadioGroup>
    </section>
  );
}

'use client';

import { useId, useRef } from 'react';
import { cn } from '@/shared/utils/cn';

export interface TabItem {
  id: string;
  label: string;
  /** Optional count shown after the label, e.g. number of sources. */
  count?: number;
  disabled?: boolean;
}

interface TabsProps {
  /** Accessible name of the tab list. */
  label: string;
  items: TabItem[];
  value: string;
  onValueChange: (id: string) => void;
  /** Render the panel for the selected tab. */
  children: (selectedId: string) => React.ReactNode;
  className?: string;
  /**
   * underline: classic tabs with an accent rule (settings, dialogs).
   * pill: compact view switcher, as in Linear's page headers.
   */
  variant?: 'underline' | 'pill';
  /** Classes for the row that holds the tabs, e.g. padding and a trailing toolbar. */
  listClassName?: string;
  /** Content shown at the end of the tab row (filters, display options, an action). */
  toolbar?: React.ReactNode;
  panelClassName?: string;
}

/**
 * Tabs — WAI-ARIA tabs pattern with automatic activation.
 * Keyboard: ←/→ move between tabs, Home/End jump to the first/last, Tab moves into the panel.
 */
export function Tabs({
  label,
  items,
  value,
  onValueChange,
  children,
  className,
  variant = 'underline',
  listClassName,
  toolbar,
  panelClassName,
}: TabsProps) {
  const isPill = variant === 'pill';
  const baseId = useId();
  const listRef = useRef<HTMLDivElement>(null);
  const enabled = items.filter((t) => !t.disabled);

  const focusTab = (id: string) => {
    onValueChange(id);
    listRef.current?.querySelector<HTMLButtonElement>(`[data-tab-id="${id}"]`)?.focus();
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    const index = enabled.findIndex((t) => t.id === value);
    let next: TabItem | undefined;
    if (e.key === 'ArrowRight') next = enabled[(index + 1) % enabled.length];
    else if (e.key === 'ArrowLeft') next = enabled[(index - 1 + enabled.length) % enabled.length];
    else if (e.key === 'Home') next = enabled[0];
    else if (e.key === 'End') next = enabled[enabled.length - 1];
    if (next) {
      e.preventDefault();
      focusTab(next.id);
    }
  };

  return (
    <div className={className}>
      <div className={cn('flex items-center gap-2 border-b border-border', listClassName)}>
        <div
          ref={listRef}
          role="tablist"
          aria-label={label}
          onKeyDown={onKeyDown}
          className={cn('flex min-w-0 flex-1 gap-1 overflow-x-auto', isPill && 'py-2')}
        >
          {items.map((tab) => {
            const selected = tab.id === value;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                id={`${baseId}-tab-${tab.id}`}
                data-tab-id={tab.id}
                aria-selected={selected}
                aria-controls={`${baseId}-panel-${tab.id}`}
                tabIndex={selected ? 0 : -1}
                disabled={tab.disabled}
                onClick={() => onValueChange(tab.id)}
                className={cn(
                  isPill
                    ? [
                        'inline-flex h-7 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-pill border px-2.5 text-[13px]',
                        'transition-colors duration-fast ease-standard focus-ring',
                        selected
                          ? 'border-border bg-layer-selected font-medium text-fg'
                          : 'border-transparent text-fg-secondary hover:bg-layer-hover hover:text-fg',
                      ]
                    : [
                        'relative -mb-px inline-flex h-9 shrink-0 items-center gap-2 whitespace-nowrap rounded-t-sm border-b-2 px-3 text-sm',
                        'transition-colors duration-fast ease-standard focus-ring-inset',
                        selected
                          ? 'border-accent font-medium text-fg'
                          : 'border-transparent text-fg-secondary hover:border-border-strong hover:text-fg',
                      ],
                  'disabled:cursor-not-allowed disabled:border-transparent disabled:text-fg-muted',
                )}
              >
                {tab.label}
                {tab.count !== undefined && (
                  <span
                    className={cn(
                      'font-mono text-2xs text-fg-secondary',
                      !isPill && 'rounded-pill bg-layer-selected px-1.5',
                    )}
                  >
                    {tab.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>
        {toolbar && <div className="flex shrink-0 items-center gap-1">{toolbar}</div>}
      </div>
      <div
        role="tabpanel"
        id={`${baseId}-panel-${value}`}
        aria-labelledby={`${baseId}-tab-${value}`}
        tabIndex={0}
        className={cn(isPill ? '' : 'pt-4', 'focus-visible:outline-none', panelClassName)}
      >
        {children(value)}
      </div>
    </div>
  );
}

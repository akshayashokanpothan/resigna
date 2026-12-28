'use client';

import { useId, useState } from 'react';
import { ChevronDown } from '@/shared/icons';
import { cn } from '@/shared/utils/cn';

interface SidebarSectionProps {
  title: string;
  defaultOpen?: boolean;
  children: React.ReactNode;
}

/** A collapsible group of sidebar links with a small heading (Linear's "Workspace", "Your teams"). */
export function SidebarSection({ title, defaultOpen = true, children }: SidebarSectionProps) {
  const [open, setOpen] = useState(defaultOpen);
  const id = useId();
  return (
    <div className="mt-4">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((o) => !o)}
        className={cn(
          'group flex h-6 items-center gap-1 rounded-xs px-2 text-xs font-medium text-fg-secondary focus-ring',
          'transition-colors duration-fast ease-standard hover:text-fg',
        )}
      >
        {title}
        <ChevronDown
          size={12}
          aria-hidden="true"
          className={cn('transition-transform duration-fast', !open && '-rotate-90')}
        />
      </button>
      <div id={id} hidden={!open} className="mt-0.5">
        {children}
      </div>
    </div>
  );
}

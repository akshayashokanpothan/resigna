'use client';

import { useId, useState, type ReactNode } from 'react';
import { ChevronDown } from '@/shared/icons';
import { Checkbox } from '@/shared/components/Choice';
import { cn } from '@/shared/utils/cn';

/** Something to tick, with its evidence one click away. */
export function ReviewItem({
  text,
  checked,
  onToggle,
  disabled,
  meta,
  evidenceLabel,
  children,
  startOpen = false,
}: {
  text: string;
  checked: boolean;
  onToggle: () => void;
  disabled?: boolean;
  meta?: ReactNode;
  /** e.g. "3 quotes". */
  evidenceLabel: string;
  children: ReactNode;
  startOpen?: boolean;
}) {
  const [open, setOpen] = useState(startOpen);
  const id = useId();
  return (
    <div className="px-4 py-3">
      <Checkbox
        label={text}
        checked={checked}
        onChange={onToggle}
        disabled={disabled}
        className="flex"
      />
      <div className="mt-1.5 flex flex-wrap items-center gap-2 pl-[26px] text-xs text-fg-secondary">
        {meta}
        <button
          type="button"
          aria-expanded={open}
          aria-controls={id}
          onClick={() => setOpen(!open)}
          className="inline-flex min-h-6 items-center gap-1 rounded-xs text-accent-text hover:underline focus-ring"
        >
          {evidenceLabel}
          <ChevronDown
            size={12}
            aria-hidden="true"
            className={cn('transition-transform duration-fast', open && 'rotate-180')}
          />
        </button>
      </div>
      {open && (
        <div
          id={id}
          className="mt-2 ml-[26px] flex flex-col gap-3 rounded-control bg-layer-hover p-3"
        >
          {children}
        </div>
      )}
    </div>
  );
}

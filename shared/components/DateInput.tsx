'use client';

import { forwardRef, useCallback, useEffect, useRef, useState } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react';
import { cn } from '@/shared/utils/cn';
import { Input, type InputProps } from './Input';

const WEEKDAYS = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];
const pad = (n: number) => String(n).padStart(2, '0');
/** yyyy-mm-dd in local time, the value a date input holds. */
const iso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parse = (v: string) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v);
  return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : null;
};
const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);

/** Six weeks starting on the Monday on or before the 1st, so the grid never jumps in height. */
function monthGrid(month: Date) {
  const first = new Date(month.getFullYear(), month.getMonth(), 1);
  const start = addDays(first, -((first.getDay() + 6) % 7));
  return Array.from({ length: 42 }, (_, i) => addDays(start, i));
}

/** Set a native input's value so React (and react-hook-form) see a real change. */
function setNativeValue(el: HTMLInputElement, value: string) {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(el, value);
  el.dispatchEvent(new Event('input', { bubbles: true }));
  el.dispatchEvent(new Event('change', { bubbles: true }));
}

export type DateInputProps = Omit<InputProps, 'type' | 'leadingIcon'>;

/**
 * A date field: type the date, or open Resigna's calendar with the button
 * (the browser's own picker is hidden, it ignores the app's theme). The value
 * stays a native yyyy-mm-dd input, so forms and register() work unchanged.
 * Calendar keys: arrows move a day or week, PageUp/PageDown a month, Enter picks, Escape closes.
 */
export const DateInput = forwardRef<HTMLInputElement, DateInputProps>(function DateInput(
  { className, disabled, ...props },
  ref,
) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const gridRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [above, setAbove] = useState(false);
  const [selected, setSelected] = useState<Date | null>(null);
  const [focus, setFocus] = useState(() => new Date());
  const month = new Date(focus.getFullYear(), focus.getMonth(), 1);
  const today = iso(new Date());

  const setRefs = useCallback(
    (el: HTMLInputElement | null) => {
      inputRef.current = el;
      if (typeof ref === 'function') ref(el);
      else if (ref) ref.current = el;
    },
    [ref],
  );

  const openCalendar = () => {
    const current = parse(inputRef.current?.value ?? '');
    setSelected(current);
    setFocus(current ?? new Date());
    // Open upwards when there is no room below (e.g. low in a dialog).
    const rect = wrapRef.current?.getBoundingClientRect();
    setAbove(!!rect && window.innerHeight - rect.bottom < 340 && rect.top > 340);
    setOpen(true);
  };

  const close = (refocus = true) => {
    setOpen(false);
    if (refocus) inputRef.current?.focus();
  };

  const pick = (value: string) => {
    if (inputRef.current) setNativeValue(inputRef.current, value);
    close();
  };

  // Close on a click outside.
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) close(false);
    };
    document.addEventListener('pointerdown', onDown);
    return () => document.removeEventListener('pointerdown', onDown);
  }, [open]);

  // Keep keyboard focus on the focused day.
  useEffect(() => {
    if (open) gridRef.current?.querySelector<HTMLButtonElement>('[tabindex="0"]')?.focus();
  }, [open, focus]);

  const onGridKey = (e: React.KeyboardEvent) => {
    const step: Record<string, () => Date> = {
      ArrowLeft: () => addDays(focus, -1),
      ArrowRight: () => addDays(focus, 1),
      ArrowUp: () => addDays(focus, -7),
      ArrowDown: () => addDays(focus, 7),
      PageUp: () => new Date(focus.getFullYear(), focus.getMonth() - 1, focus.getDate()),
      PageDown: () => new Date(focus.getFullYear(), focus.getMonth() + 1, focus.getDate()),
      Home: () => addDays(focus, -((focus.getDay() + 6) % 7)),
      End: () => addDays(focus, 6 - ((focus.getDay() + 6) % 7)),
    };
    const next = step[e.key];
    if (next) {
      e.preventDefault();
      setFocus(next());
    }
  };

  const shiftMonth = (n: number) =>
    setFocus(new Date(focus.getFullYear(), focus.getMonth() + n, 1));

  return (
    <div ref={wrapRef} className="relative">
      <Input
        ref={setRefs}
        type="date"
        disabled={disabled}
        {...props}
        className={cn('pr-9 [&::-webkit-datetime-edit]:text-fg', className)}
      />
      <button
        type="button"
        disabled={disabled}
        aria-label="Open calendar"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => (open ? close() : openCalendar())}
        className="absolute right-1 top-1/2 inline-flex size-6 -translate-y-1/2 items-center justify-center rounded-sm text-fg-secondary transition-colors hover:bg-layer-hover hover:text-fg focus-ring disabled:text-fg-muted"
      >
        <CalendarDays size={15} aria-hidden="true" />
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Choose a date"
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              e.stopPropagation();
              close();
            }
          }}
          className={cn(
            'absolute left-0 z-50 w-[264px] rounded-control border border-border bg-surface-raised p-2 text-fg shadow-overlay',
            above ? 'bottom-full mb-1' : 'top-full mt-1',
          )}
        >
          <div className="mb-1 flex items-center justify-between pl-2">
            <p aria-live="polite" className="text-[13px] font-medium">
              {month.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}
            </p>
            <div className="flex">
              <button
                type="button"
                aria-label="Previous month"
                onClick={() => shiftMonth(-1)}
                className="inline-flex size-7 items-center justify-center rounded-sm text-fg-secondary hover:bg-layer-hover hover:text-fg focus-ring"
              >
                <ChevronLeft size={15} aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label="Next month"
                onClick={() => shiftMonth(1)}
                className="inline-flex size-7 items-center justify-center rounded-sm text-fg-secondary hover:bg-layer-hover hover:text-fg focus-ring"
              >
                <ChevronRight size={15} aria-hidden="true" />
              </button>
            </div>
          </div>
          <div ref={gridRef} role="grid" onKeyDown={onGridKey} className="grid grid-cols-7 gap-0.5">
            {WEEKDAYS.map((d) => (
              <span
                key={d}
                role="columnheader"
                className="flex h-7 items-center justify-center text-2xs text-fg-secondary"
              >
                {d}
              </span>
            ))}
            {monthGrid(month).map((day) => {
              const value = iso(day);
              const isSelected = selected && value === iso(selected);
              const isFocus = value === iso(focus);
              const outside = day.getMonth() !== month.getMonth();
              return (
                <button
                  key={value}
                  type="button"
                  role="gridcell"
                  tabIndex={isFocus ? 0 : -1}
                  aria-selected={!!isSelected}
                  aria-current={value === today ? 'date' : undefined}
                  aria-label={day.toLocaleDateString(undefined, { dateStyle: 'full' })}
                  onClick={() => pick(value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      pick(value);
                    }
                  }}
                  className={cn(
                    'flex h-8 items-center justify-center rounded-sm text-xs tabular-nums transition-colors focus-ring',
                    outside ? 'text-fg-muted' : 'text-fg',
                    isSelected
                      ? 'bg-accent font-medium text-on-accent hover:bg-accent-hover'
                      : 'hover:bg-layer-hover',
                    value === today && !isSelected && 'ring-1 ring-inset ring-border-strong',
                  )}
                >
                  {day.getDate()}
                </button>
              );
            })}
          </div>
          <div className="mt-1.5 flex items-center justify-between border-t border-border px-1 pt-1.5">
            <button
              type="button"
              onClick={() => pick('')}
              className="h-7 rounded-sm px-2 text-xs text-fg-secondary hover:bg-layer-hover hover:text-fg focus-ring"
            >
              Clear
            </button>
            <button
              type="button"
              onClick={() => pick(today)}
              className="h-7 rounded-sm px-2 text-xs text-accent-text hover:bg-layer-hover focus-ring"
            >
              Today
            </button>
          </div>
        </div>
      )}
    </div>
  );
});

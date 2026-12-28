'use client';

import { useCallback, useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { ChevronLeft, ChevronRight } from '@/shared/icons';
import { cn } from '@/shared/utils/cn';
import { FieldControlReset } from './Field';
import { Select } from './Input';

/**
 * Building blocks for Resigna's date and time fields (DateInput, TimeInput, DateTimeInput).
 * The browser's own pickers ignore the app's theme, so each field keeps a native input for
 * typing and form values, hides the browser picker, and opens these panels instead.
 */

const WEEKDAYS = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];
const pad = (n: number) => String(n).padStart(2, '0');
/** yyyy-mm-dd in local time, the value a date input holds. */
export const isoDate = (d: Date) =>
  `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const parseDate = (v: string) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(v);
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
export function setNativeValue(el: HTMLInputElement, value: string) {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(el, value);
  el.dispatchEvent(new Event('input', { bubbles: true }));
  el.dispatchEvent(new Event('change', { bubbles: true }));
}

/** Open/close state for a picker panel: closes on an outside click, opens upwards when low. */
export function usePickerPopover(inputRef: RefObject<HTMLInputElement | null>, panelHeight = 340) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [above, setAbove] = useState(false);

  const openPanel = () => {
    const rect = wrapRef.current?.getBoundingClientRect();
    setAbove(!!rect && window.innerHeight - rect.bottom < panelHeight && rect.top > panelHeight);
    setOpen(true);
  };
  const close = useCallback(
    (refocus = true) => {
      setOpen(false);
      if (refocus) inputRef.current?.focus();
    },
    [inputRef],
  );

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) close(false);
    };
    document.addEventListener('pointerdown', onDown);
    return () => document.removeEventListener('pointerdown', onDown);
  }, [open, close]);

  return { wrapRef, open, above, openPanel, close };
}

/** The floating card every picker opens in. Escape closes it without closing a dialog. */
export function PickerPanel({
  label,
  above,
  onClose,
  className,
  children,
}: {
  label: string;
  above: boolean;
  onClose: () => void;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div
      role="dialog"
      aria-label={label}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.stopPropagation();
          onClose();
        }
      }}
      className={cn(
        'absolute left-0 z-50 w-[264px] rounded-control border border-border bg-surface-raised p-2 text-fg shadow-overlay',
        above ? 'bottom-full mb-1' : 'top-full mt-1',
        className,
      )}
    >
      <FieldControlReset>{children}</FieldControlReset>
    </div>
  );
}

/** Footer row with text buttons (Clear, Today, Done). */
export function PickerFooter({ children }: { children: ReactNode }) {
  return (
    <div className="mt-1.5 flex items-center justify-between border-t border-border px-1 pt-1.5">
      {children}
    </div>
  );
}

export function PickerLink({
  accent,
  className,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { accent?: boolean }) {
  return (
    <button
      type="button"
      {...props}
      className={cn(
        'h-7 rounded-sm px-2 text-xs hover:bg-layer-hover focus-ring',
        accent ? 'text-accent-text' : 'text-fg-secondary hover:text-fg',
        className,
      )}
    />
  );
}

/**
 * A month grid. `value` is yyyy-mm-dd (or empty); `onPick` gets a yyyy-mm-dd string.
 * Keys: arrows move a day or week, PageUp/PageDown a month, Home/End the week, Enter picks.
 */
export function CalendarPanel({
  value,
  onPick,
}: {
  value: string;
  onPick: (value: string) => void;
}) {
  const selected = parseDate(value);
  const [focus, setFocus] = useState(() => selected ?? new Date());
  const gridRef = useRef<HTMLDivElement>(null);
  const month = new Date(focus.getFullYear(), focus.getMonth(), 1);
  const today = isoDate(new Date());

  // Keep keyboard focus on the focused day.
  useEffect(() => {
    gridRef.current?.querySelector<HTMLButtonElement>('[tabindex="0"]')?.focus();
  }, [focus]);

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
    <>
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
          const v = isoDate(day);
          const isSelected = selected && v === isoDate(selected);
          const isFocus = v === isoDate(focus);
          const outside = day.getMonth() !== month.getMonth();
          return (
            <button
              key={v}
              type="button"
              role="gridcell"
              tabIndex={isFocus ? 0 : -1}
              aria-selected={!!isSelected}
              aria-current={v === today ? 'date' : undefined}
              aria-label={day.toLocaleDateString(undefined, { dateStyle: 'full' })}
              onClick={() => onPick(v)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onPick(v);
                }
              }}
              className={cn(
                'flex h-8 items-center justify-center rounded-sm text-xs tabular-nums transition-colors focus-ring',
                outside ? 'text-fg-muted' : 'text-fg',
                isSelected
                  ? 'bg-accent font-medium text-on-accent hover:bg-accent-hover'
                  : 'hover:bg-layer-hover',
                v === today && !isSelected && 'ring-1 ring-inset ring-border-strong',
              )}
            >
              {day.getDate()}
            </button>
          );
        })}
      </div>
    </>
  );
}

/** Whether this browser's locale shows a 12-hour clock (AM/PM). */
export function uses12Hour(): boolean {
  return !!new Intl.DateTimeFormat(undefined, { hour: 'numeric' }).resolvedOptions().hour12;
}

/** A time as the native input holds it: HH:mm, or empty. */
const parseTime = (v: string) => {
  const m = /^(\d{2}):(\d{2})/.exec(v);
  return m ? { h: Number(m[1]), m: Number(m[2]) } : null;
};

/**
 * Hour, minute (5-minute steps, plus the current one) and AM/PM as Resigna's own selects.
 * `value` and `onChange` use HH:mm in 24-hour form whatever the display.
 */
export function TimePanel({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: string) => void;
}) {
  const twelve = uses12Hour();
  const t = parseTime(value);
  const hour24 = t?.h ?? null;
  const minute = t?.m ?? null;
  const period = hour24 === null ? '' : hour24 >= 12 ? 'PM' : 'AM';
  const hour12 = hour24 === null ? null : hour24 % 12 === 0 ? 12 : hour24 % 12;

  const minutes = Array.from({ length: 12 }, (_, i) => i * 5);
  if (minute !== null && !minutes.includes(minute)) minutes.push(minute);
  minutes.sort((a, b) => a - b);

  /** Rebuild HH:mm, filling anything still empty with a sensible default (9:00 AM). */
  const emit = (next: { h?: number; m?: number; p?: string }) => {
    const h12 = next.h ?? hour12 ?? 9;
    const m = next.m ?? minute ?? 0;
    const p = next.p ?? (period || 'AM');
    const h24 = twelve ? (h12 % 12) + (p === 'PM' ? 12 : 0) : h12;
    onChange(`${pad(h24)}:${pad(m)}`);
  };

  return (
    <div className="flex items-center gap-1.5">
      <div className="min-w-0 flex-1">
        <Select
          size="sm"
          aria-label="Hour"
          value={twelve ? (hour12 ?? '') : (hour24 ?? '')}
          onChange={(e) => emit({ h: Number(e.target.value) })}
        >
          {hour24 === null && <option value="">--</option>}
          {(twelve
            ? Array.from({ length: 12 }, (_, i) => i + 1)
            : Array.from({ length: 24 }, (_, i) => i)
          ).map((h) => (
            <option key={h} value={h}>
              {pad(h)}
            </option>
          ))}
        </Select>
      </div>
      <span aria-hidden="true" className="text-fg-secondary">
        :
      </span>
      <div className="min-w-0 flex-1">
        <Select
          size="sm"
          aria-label="Minute"
          value={minute ?? ''}
          onChange={(e) => emit({ m: Number(e.target.value) })}
        >
          {minute === null && <option value="">--</option>}
          {minutes.map((m) => (
            <option key={m} value={m}>
              {pad(m)}
            </option>
          ))}
        </Select>
      </div>
      {twelve && (
        <div className="min-w-0 flex-1">
          <Select
            size="sm"
            aria-label="AM or PM"
            value={period}
            onChange={(e) => emit({ p: e.target.value })}
          >
            {period === '' && <option value="">--</option>}
            <option value="AM">AM</option>
            <option value="PM">PM</option>
          </Select>
        </div>
      )}
    </div>
  );
}

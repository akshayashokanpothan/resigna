'use client';

import { forwardRef, useCallback, useRef, useState } from 'react';
import { CalendarClock } from '@/shared/icons';
import { cn } from '@/shared/utils/cn';
import { Input, type InputProps } from './Input';
import {
  CalendarPanel,
  PickerFooter,
  PickerLink,
  PickerPanel,
  TimePanel,
  isoDate,
  setNativeValue,
  usePickerPopover,
} from './picker-parts';

export type DateTimeInputProps = Omit<InputProps, 'type' | 'leadingIcon'>;

const DEFAULT_TIME = '09:00';

/**
 * A date-and-time field: type it, or open Resigna's calendar with a time row underneath.
 * The value stays a native yyyy-mm-ddThh:mm input, so forms, register() and controlled
 * state work unchanged. Picking a day keeps the time (9:00 AM if none yet).
 */
export const DateTimeInput = forwardRef<HTMLInputElement, DateTimeInputProps>(
  function DateTimeInput({ className, disabled, ...props }, ref) {
    const inputRef = useRef<HTMLInputElement | null>(null);
    const { wrapRef, open, above, openPanel, close } = usePickerPopover(inputRef, 430);
    const [value, setValue] = useState('');

    const setRefs = useCallback(
      (el: HTMLInputElement | null) => {
        inputRef.current = el;
        if (typeof ref === 'function') ref(el);
        else if (ref) ref.current = el;
      },
      [ref],
    );

    const [datePart = '', timePart = ''] = value.split('T');

    const change = (next: string) => {
      setValue(next);
      if (inputRef.current) setNativeValue(inputRef.current, next);
    };

    return (
      <div ref={wrapRef} className="relative">
        <Input
          ref={setRefs}
          type="datetime-local"
          disabled={disabled}
          {...props}
          className={cn('pr-9 [&::-webkit-datetime-edit]:text-fg', className)}
        />
        <button
          type="button"
          disabled={disabled}
          aria-label="Open date and time picker"
          aria-haspopup="dialog"
          aria-expanded={open}
          onClick={() => {
            if (open) return close();
            setValue(inputRef.current?.value ?? '');
            openPanel();
          }}
          className="absolute right-1 top-1/2 inline-flex size-6 -translate-y-1/2 items-center justify-center rounded-sm text-fg-secondary transition-colors hover:bg-layer-hover hover:text-fg focus-ring disabled:text-fg-muted"
        >
          <CalendarClock size={15} aria-hidden="true" />
        </button>

        {open && (
          <PickerPanel label="Choose a date and time" above={above} onClose={close}>
            <CalendarPanel
              value={datePart}
              onPick={(day) => change(`${day}T${timePart || DEFAULT_TIME}`)}
            />
            <div className="mt-1.5 flex flex-col gap-1.5 border-t border-border px-1 pt-2">
              <span className="text-2xs font-medium uppercase tracking-wide text-fg-secondary">
                Time
              </span>
              <TimePanel
                value={timePart}
                onChange={(t) => change(`${datePart || isoDate(new Date())}T${t}`)}
              />
            </div>
            <PickerFooter>
              <PickerLink
                onClick={() => {
                  change('');
                  close();
                }}
              >
                Clear
              </PickerLink>
              <PickerLink accent onClick={() => close()}>
                Done
              </PickerLink>
            </PickerFooter>
          </PickerPanel>
        )}
      </div>
    );
  },
);

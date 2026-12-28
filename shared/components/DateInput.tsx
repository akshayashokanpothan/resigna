'use client';

import { forwardRef, useCallback, useRef, useState } from 'react';
import { CalendarDays } from '@/shared/icons';
import { cn } from '@/shared/utils/cn';
import { Input, type InputProps } from './Input';
import {
  CalendarPanel,
  PickerFooter,
  PickerLink,
  PickerPanel,
  isoDate,
  setNativeValue,
  usePickerPopover,
} from './picker-parts';

export type DateInputProps = Omit<InputProps, 'type' | 'leadingIcon'>;

/**
 * A date field: type the date, or open Resigna's calendar with the button
 * (the browser's own picker is hidden, it ignores the app's theme). The value
 * stays a native yyyy-mm-dd input, so forms and register() work unchanged.
 * Calendar keys: arrows move a day or week, PageUp/PageDown a month, Enter picks, Escape closes.
 * For a date with a time use DateTimeInput; for a time alone, TimeInput.
 */
export const DateInput = forwardRef<HTMLInputElement, DateInputProps>(function DateInput(
  { className, disabled, ...props },
  ref,
) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const { wrapRef, open, above, openPanel, close } = usePickerPopover(inputRef);
  const [value, setValue] = useState('');

  const setRefs = useCallback(
    (el: HTMLInputElement | null) => {
      inputRef.current = el;
      if (typeof ref === 'function') ref(el);
      else if (ref) ref.current = el;
    },
    [ref],
  );

  const pick = (next: string) => {
    if (inputRef.current) setNativeValue(inputRef.current, next);
    close();
  };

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
        onClick={() => {
          if (open) return close();
          setValue(inputRef.current?.value ?? '');
          openPanel();
        }}
        className="absolute right-1 top-1/2 inline-flex size-6 -translate-y-1/2 items-center justify-center rounded-sm text-fg-secondary transition-colors hover:bg-layer-hover hover:text-fg focus-ring disabled:text-fg-muted"
      >
        <CalendarDays size={15} aria-hidden="true" />
      </button>

      {open && (
        <PickerPanel label="Choose a date" above={above} onClose={close}>
          <CalendarPanel value={value} onPick={pick} />
          <PickerFooter>
            <PickerLink onClick={() => pick('')}>Clear</PickerLink>
            <PickerLink accent onClick={() => pick(isoDate(new Date()))}>
              Today
            </PickerLink>
          </PickerFooter>
        </PickerPanel>
      )}
    </div>
  );
});

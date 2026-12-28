'use client';

import { forwardRef, useCallback, useRef, useState } from 'react';
import { Clock } from '@/shared/icons';
import { cn } from '@/shared/utils/cn';
import { Input, type InputProps } from './Input';
import {
  PickerFooter,
  PickerLink,
  PickerPanel,
  TimePanel,
  setNativeValue,
  usePickerPopover,
} from './picker-parts';

export type TimeInputProps = Omit<InputProps, 'type' | 'leadingIcon'>;

/**
 * A time field: type the time, or open Resigna's time picker (hour, minute, AM/PM) with the
 * button. The value stays a native HH:mm input, so forms and register() work unchanged.
 */
export const TimeInput = forwardRef<HTMLInputElement, TimeInputProps>(function TimeInput(
  { className, disabled, ...props },
  ref,
) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const { wrapRef, open, above, openPanel, close } = usePickerPopover(inputRef, 150);
  const [value, setValue] = useState('');

  const setRefs = useCallback(
    (el: HTMLInputElement | null) => {
      inputRef.current = el;
      if (typeof ref === 'function') ref(el);
      else if (ref) ref.current = el;
    },
    [ref],
  );

  const change = (next: string) => {
    setValue(next);
    if (inputRef.current) setNativeValue(inputRef.current, next);
  };

  return (
    <div ref={wrapRef} className="relative">
      <Input
        ref={setRefs}
        type="time"
        disabled={disabled}
        {...props}
        className={cn('pr-9 [&::-webkit-datetime-edit]:text-fg', className)}
      />
      <button
        type="button"
        disabled={disabled}
        aria-label="Open time picker"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => {
          if (open) return close();
          setValue(inputRef.current?.value ?? '');
          openPanel();
        }}
        className="absolute right-1 top-1/2 inline-flex size-6 -translate-y-1/2 items-center justify-center rounded-sm text-fg-secondary transition-colors hover:bg-layer-hover hover:text-fg focus-ring disabled:text-fg-muted"
      >
        <Clock size={15} aria-hidden="true" />
      </button>

      {open && (
        <PickerPanel label="Choose a time" above={above} onClose={close}>
          <TimePanel value={value} onChange={change} />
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
});

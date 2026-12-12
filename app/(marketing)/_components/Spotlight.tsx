'use client';

import type { HTMLAttributes, PointerEvent } from 'react';
import { cn } from '@/shared/utils/cn';

/** A card whose soft highlight follows the pointer. Falls back to a plain card on touch. */
export function Spotlight({ className, children, ...rest }: HTMLAttributes<HTMLDivElement>) {
  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    e.currentTarget.style.setProperty('--mx', `${e.clientX - r.left}px`);
    e.currentTarget.style.setProperty('--my', `${e.clientY - r.top}px`);
  };
  return (
    <div {...rest} onPointerMove={onMove} className={cn('mk-spot', className)}>
      {children}
    </div>
  );
}

'use client';

import type { ReactNode, PointerEvent } from 'react';

/** Gives the hero product shot a gentle 3D tilt toward the pointer. */
export function HeroShot({ children }: { children: ReactNode }) {
  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== 'mouse') return;
    const r = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width - 0.5;
    const y = (e.clientY - r.top) / r.height - 0.5;
    e.currentTarget.style.setProperty('--ry', `${(x * 3).toFixed(2)}deg`);
    e.currentTarget.style.setProperty('--rx', `${(-y * 3).toFixed(2)}deg`);
  };
  const reset = (e: PointerEvent<HTMLDivElement>) => {
    e.currentTarget.style.setProperty('--ry', '0deg');
    e.currentTarget.style.setProperty('--rx', '0deg');
  };
  return (
    <div onPointerMove={onMove} onPointerLeave={reset} className="mk-tilt">
      {children}
    </div>
  );
}

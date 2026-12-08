'use client';

import { useRef } from 'react';
import { cn } from '@/shared/utils/cn';

interface PanelResizerProps {
  /** Current width of the panel on the right, in px. */
  width: () => number;
  /** Called while dragging (save false) and when it ends (save true). */
  onResize: (width: number, save: boolean) => void;
  onReset: () => void;
  min: number;
  max: number;
  className?: string;
}

const STEP = 24;

/**
 * A thin drag handle between the source text and the side panel. Drag, or focus it and use the
 * arrow keys; double-click puts the panel back to its usual width.
 */
export function PanelResizer({ width, onResize, onReset, min, max, className }: PanelResizerProps) {
  const drag = useRef<{ x: number; w: number } | null>(null);
  const clamp = (n: number) => Math.min(max, Math.max(min, n));

  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label="Resize the source text and side panel"
      aria-valuemin={min}
      aria-valuemax={max}
      aria-valuenow={Math.round(width())}
      tabIndex={0}
      title="Drag to resize. Double-click to reset."
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        drag.current = { x: e.clientX, w: width() };
      }}
      onPointerMove={(e) => {
        if (!drag.current) return;
        // Dragging left makes the panel wider.
        onResize(clamp(drag.current.w - (e.clientX - drag.current.x)), false);
      }}
      onPointerUp={(e) => {
        if (!drag.current) return;
        onResize(clamp(drag.current.w - (e.clientX - drag.current.x)), true);
        drag.current = null;
        e.currentTarget.releasePointerCapture(e.pointerId);
      }}
      onDoubleClick={onReset}
      onKeyDown={(e) => {
        if (e.key === 'ArrowLeft') {
          e.preventDefault();
          onResize(clamp(width() + STEP), true);
        } else if (e.key === 'ArrowRight') {
          e.preventDefault();
          onResize(clamp(width() - STEP), true);
        } else if (e.key === 'Home') {
          e.preventDefault();
          onReset();
        }
      }}
      className={cn(
        'group absolute inset-y-0 right-0 z-20 hidden w-3 translate-x-1/2 cursor-col-resize touch-none justify-center focus-visible:outline-none lg:flex',
        className,
      )}
    >
      <span className="h-full w-px bg-transparent transition-colors duration-fast group-hover:bg-accent-border group-focus-visible:w-0.5 group-focus-visible:bg-accent-text group-active:bg-accent-text" />
    </div>
  );
}

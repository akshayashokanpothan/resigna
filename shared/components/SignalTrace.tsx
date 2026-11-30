import type { CSSProperties } from 'react';
import { cn } from '@/shared/utils/cn';
import { LOGO_EDGES, LOGO_NODES } from './Logo';
import styles from './SignalTrace.module.css';

/*
 * Signal trace: Resigna's monochrome loader for reloads, pending buttons and app loading.
 * A faint mark with a signal travelling its R; single colour (currentColor), any surface.
 * For research work (AI synthesis, imports) use <SignalLoader>; for start-up, <NameStory>.
 */

/** The R, as one stroke: up the stem, over the bowl, down the leg. */
const TRACE_PATH = 'M20 80 V20 H80 V50 H50 L80 80';

/** How far along TRACE_PATH (0–1) each node sits, so it flares as the signal passes. */
const PATH_FRACTION: Record<string, number> = {
  '20-80': 0,
  '20-50': 0.135,
  '20-20': 0.27,
  '80-20': 0.54,
  '80-50': 0.674,
  '50-50': 0.809,
  '80-80': 1,
};

const SIZE_PX = { sm: 16, md: 24, lg: 48 } as const;

interface SignalTraceProps {
  /** sm 16, md 24, lg 48 px, or `inherit` to follow the parent's icon sizing (e.g. in a Button). */
  size?: keyof typeof SIZE_PX | 'inherit';
  /** Visible message beside the mark, e.g. "Reloading…". */
  label?: string;
  /** Announced to screen readers when there is no visible label. */
  srLabel?: string;
  /** Mark only, hidden from assistive technology (the parent announces the state). */
  decorative?: boolean;
  className?: string;
}

export function SignalTrace({
  size = 'sm',
  label,
  srLabel = 'Loading',
  decorative = false,
  className,
}: SignalTraceProps) {
  const px = size === 'inherit' ? undefined : SIZE_PX[size];
  const mark = (
    <svg
      viewBox="-6 -6 112 112"
      width={px}
      height={px}
      aria-hidden="true"
      focusable="false"
      className={cn(styles.root, 'shrink-0', decorative && className)}
      data-loader="signal-trace"
    >
      {LOGO_EDGES.map(([x1, y1, x2, y2]) => (
        <line
          key={`${x1}-${y1}-${x2}-${y2}`}
          className={styles.edge}
          x1={x1}
          y1={y1}
          x2={x2}
          y2={y2}
          strokeWidth={5.2}
          strokeLinecap="round"
        />
      ))}
      <path
        className={styles.trace}
        d={TRACE_PATH}
        pathLength={1}
        fill="none"
        strokeWidth={5.2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {LOGO_NODES.map(([cx, cy]) => (
        <circle
          key={`${cx}-${cy}`}
          className={styles.node}
          cx={cx}
          cy={cy}
          r={7.8}
          style={{ '--f': PATH_FRACTION[`${cx}-${cy}`] ?? 0 } as CSSProperties}
        />
      ))}
    </svg>
  );

  if (decorative) return mark;

  return (
    <span
      role="status"
      aria-live="polite"
      className={cn('inline-flex items-center gap-2', className)}
    >
      {mark}
      {label ? <span>{label}</span> : <span className="sr-only">{srLabel}</span>}
    </span>
  );
}

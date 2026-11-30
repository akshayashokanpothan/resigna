import type { CSSProperties } from 'react';
import { cn } from '@/shared/utils/cn';
import { LOGO_EDGES, LOGO_NODES } from './Logo';
import styles from './SignalLoader.module.css';

/*
 * Resigna's loading animation, "From Fragments to Signal".
 *
 * Research arrives as fragments; Resigna gathers them, connects them, finds the signal and
 * resolves into clarity: the approved "Connected Insights" mark, drawn from the same geometry
 * as <LogoSymbol> (it is never altered, only arrived at). Reduced motion shows the static mark.
 *
 * Use it for moments when Resigna is making sense of research (analysis, AI synthesis,
 * imports, reading a document). Page and list loading stays a Skeleton shaped like the content.
 */

type Vec = readonly [number, number];

/** Where each logo node starts, as an offset from its place in the mark. Loose, not chaotic. */
const SCATTER: Record<string, Vec> = {
  '20-20': [-11, -9],
  '20-50': [-15, 4],
  '20-80': [-7, 13],
  '50-50': [9, -15],
  '80-20': [13, -8],
  '80-50': [15, 9],
  '80-80': [5, 13],
};

/**
 * Fragments that carry no signal: text-like strokes and stray dots that drift inwards and
 * dissolve while the real nodes gather. [x1, y1, x2, y2, driftX, driftY]
 */
const NOISE: ReadonlyArray<readonly [number, number, number, number, number, number]> = [
  [-2, 36, 6, 36, 12, 4],
  [93, 31, 101, 31, -12, 6],
  [40, -2, 47, -2, 3, 12],
  [58, 101, 66, 101, -3, -12],
  [36, 67, 36, 67, 6, -6],
  [64, 33, 64, 33, -6, 6],
];

/** The path a signal pulse travels through the mark: up the stem, over the bowl, down the leg. */
const PULSE_PATH = 'M20 80 V20 H80 V50 H50 L80 80';

const SIZE_PX = { inline: 20, standard: 48, large: 96 } as const;

export type SignalLoaderSize = keyof typeof SIZE_PX;
export type SignalLoaderVariant = 'story' | 'short';

interface SignalLoaderProps {
  /**
   * `story` plays the full Fragments → Signal narrative (3.2 s) for research analysis, AI
   * synthesis, imports and document processing. `short` (1 s) is for general app loading.
   * Defaults to `story`, or `short` at the inline size where the story is too small to read.
   */
  variant?: SignalLoaderVariant;
  /** inline 20 px (beside text), standard 48 px, large 96 px (focused, full-area loading). */
  size?: SignalLoaderSize;
  /**
   * Visible message, specific to the context, e.g. "Finding the signal…" for synthesis or
   * "Reading the text…" for a document. The animation works without it.
   */
  label?: string;
  /** Announced to screen readers when there is no visible label. */
  srLabel?: string;
  /**
   * Set when a parent already announces the loading status (e.g. it has role="status"):
   * renders the mark only, hidden from assistive technology.
   */
  decorative?: boolean;
  /** false shows the resolved, static mark (e.g. once the work is done). */
  animated?: boolean;
  /** `mono` follows currentColor, for use on coloured or light surfaces. */
  tone?: 'full-color' | 'mono';
  className?: string;
}

export function SignalLoader({
  variant,
  size = 'standard',
  label,
  srLabel = 'Loading',
  decorative = false,
  animated = true,
  tone = 'full-color',
  className,
}: SignalLoaderProps) {
  const resolvedVariant = variant ?? (size === 'inline' ? 'short' : 'story');
  const px = SIZE_PX[size];
  const isStory = resolvedVariant === 'story';

  const mark = (
    <svg
      viewBox="-6 -6 112 112"
      width={px}
      height={px}
      aria-hidden="true"
      focusable="false"
      className={cn(
        styles.root,
        styles[resolvedVariant],
        animated && styles.animated,
        tone === 'mono' && styles.mono,
        'shrink-0 overflow-visible',
      )}
      data-variant={resolvedVariant}
      data-animated={animated}
    >
      {isStory &&
        NOISE.map(([x1, y1, x2, y2, nx, ny], i) => (
          <line
            key={`noise-${i}`}
            className={styles.noiseFragment}
            x1={x1}
            y1={y1}
            x2={x2}
            y2={y2}
            strokeWidth={3.2}
            strokeLinecap="round"
            style={vars({ '--nx': `${nx}px`, '--ny': `${ny}px`, '--stagger': `${i * 40}ms` })}
          />
        ))}

      {LOGO_EDGES.map(([x1, y1, x2, y2], i) => (
        <line
          key={`edge-${x1}-${y1}-${x2}-${y2}`}
          className={styles.edge}
          x1={x1}
          y1={y1}
          x2={x2}
          y2={y2}
          pathLength={1}
          strokeWidth={5.2}
          strokeLinecap="round"
          style={vars({ '--i': i })}
        />
      ))}

      <path
        className={styles.pulse}
        d={PULSE_PATH}
        pathLength={1}
        fill="none"
        strokeWidth={5.2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {LOGO_NODES.filter(([, , isSignal]) => isSignal).map(([cx, cy], i) => (
        <circle
          key={`halo-${cx}-${cy}`}
          className={styles.halo}
          cx={cx}
          cy={cy}
          r={7.8}
          style={vars({ '--halo-step': i === 0 ? '-60ms' : '70ms' })}
        />
      ))}

      {LOGO_NODES.map(([cx, cy, isSignal], i) => {
        const [dx, dy] = SCATTER[`${cx}-${cy}`] ?? [0, 0];
        return (
          <circle
            key={`node-${cx}-${cy}`}
            className={isSignal ? styles.signalNode : styles.node}
            cx={cx}
            cy={cy}
            r={7.8}
            style={vars({
              '--dx': `${dx}px`,
              '--dy': `${dy}px`,
              '--stagger': `${i * 20}ms`,
              '--signal-step': cy === 50 ? '90ms' : '0ms',
            })}
          />
        );
      })}
    </svg>
  );

  if (decorative) {
    return <span className={cn('inline-flex shrink-0', className)}>{mark}</span>;
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className={cn(
        'flex items-center',
        size === 'inline' ? 'gap-2' : 'flex-col justify-center gap-3 text-center',
        className,
      )}
    >
      {mark}
      {label ? (
        <span className={cn('text-fg-secondary', size === 'large' ? 'type-body' : 'type-body-sm')}>
          {label}
        </span>
      ) : (
        <span className="sr-only">{srLabel}</span>
      )}
    </div>
  );
}

/** Custom properties aren't in React's CSSProperties type. */
function vars(values: Record<string, string | number>): CSSProperties {
  return values as CSSProperties;
}

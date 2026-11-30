'use client';

import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { cn } from '@/shared/utils/cn';
import { APP_NAME } from '@/shared/constants/app.constants';
import { SignalLoader } from './SignalLoader';
import styles from './NameStory.module.css';

/*
 * The story behind the name: Research, Signal and Design merge into Resigna.
 *
 *   RE│SEARCH     1 Fragments  letters drift in from scattered, blurred pieces
 *     │SIGNAL     2 Signal     a scan line passes; SIGN lights up in Signal and Design,
 *   DE│SIGN                    and threads of light connect the two
 *                 3 Merge      RE drops, Design's SIGN rises into Signal's, the rest dissolves
 *                 4 Clarity    a glint runs across RESIGNA, which blooms into the lockup;
 *                              its mark plays the short signal loader as a ring pulses out
 *
 * For start-up moments (app/loading.tsx); everyday loading uses <SignalLoader>.
 */

/** When the words have become RESIGNA and the lockup takes over (matches the CSS). */
const RESOLVE_AT_MS = 3150;

const SYMBOL_SIZE = { standard: 'inline', large: 'standard' } as const;

type Role = 'fall' | 'drop' | 'sign' | 'keep' | 'rise';

/** Deterministic scatter for each letter: where its fragment starts. */
function scatter(i: number): CSSProperties {
  return {
    '--fx': `${(((i * 37) % 11) - 5) * 0.32}em`,
    '--fy': `${(((i * 53) % 9) - 4) * 0.42}em`,
    '--fr': `${(((i * 29) % 7) - 3) * 7}deg`,
    '--li': i,
  } as CSSProperties;
}

function Part({
  text,
  role,
  start,
  glintFrom,
  partRef,
}: {
  text: string;
  role: Role;
  /** Index of this part's first letter across all three words, for scatter and stagger. */
  start: number;
  /** Position of this part's first letter in RESIGNA, for the glint that runs across it. */
  glintFrom?: number;
  partRef?: React.Ref<HTMLSpanElement>;
}) {
  return (
    <span ref={partRef} className={cn(styles.part, styles[role])}>
      {Array.from(text).map((ch, i) => {
        const style = scatter(start + i);
        if (glintFrom !== undefined) (style as Record<string, unknown>)['--k'] = glintFrom + i;
        return (
          <span
            key={i}
            className={cn(styles.letter, glintFrom !== undefined && styles.glint)}
            style={style}
          >
            {ch}
          </span>
        );
      })}
    </span>
  );
}

interface NameStoryProps {
  size?: 'standard' | 'large';
  /** Announced to screen readers; the animation itself is hidden from them. */
  srLabel?: string;
  /**
   * Server-rendered on a full page load, the CSS starts at first paint, before React hydrates.
   * Set this to time the lockup from the page load (performance.now()) instead of from mount.
   */
  timedFromPageLoad?: boolean;
  className?: string;
}

export function NameStory({
  size = 'large',
  srLabel = 'Loading Resigna',
  timedFromPageLoad = false,
  className,
}: NameStoryProps) {
  const [resolved, setResolved] = useState(false);
  const wordsRef = useRef<HTMLDivElement>(null);
  const reRef = useRef<HTMLSpanElement>(null);
  const aRef = useRef<HTMLSpanElement>(null);

  // RESIGNA forms off-centre (the words hang from a shared guide line), so measure how far
  // to glide the words while they merge for the name to land centred, where the lockup appears.
  useLayoutEffect(() => {
    const words = wordsRef.current;
    const re = reRef.current?.getBoundingClientRect();
    const a = aRef.current?.getBoundingClientRect();
    if (!words || !re || !a) return;
    const box = words.getBoundingClientRect();
    const shift = box.left + box.width / 2 - (re.left + a.right) / 2;
    words.style.setProperty('--shift', `${shift}px`);
  }, [size]);

  useEffect(() => {
    // Reduced motion skips straight to the lockup (the CSS hides the words).
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const elapsed = timedFromPageLoad ? performance.now() : 0;
    const wait = reduce ? 0 : Math.max(0, RESOLVE_AT_MS - elapsed);
    const t = window.setTimeout(() => setResolved(true), wait);
    return () => window.clearTimeout(t);
  }, [timedFromPageLoad]);

  return (
    <div role="status" aria-live="polite" className={className}>
      <span className="sr-only">{srLabel}</span>
      <div className={cn(styles.root, styles[size])} aria-hidden="true">
        <div className={cn(styles.layer, styles.ambient)} />
        <div className={cn(styles.layer, styles.ring)} />

        <div className={cn(styles.layer, styles.wordsOut)}>
          <div ref={wordsRef} className={styles.words}>
            <span className={styles.scan} />
            {/* Research */}
            <span className={styles.left}>
              <Part text="RE" start={0} role="fall" glintFrom={0} partRef={reRef} />
            </span>
            <span className={styles.right}>
              <Part text="SEARCH" start={2} role="drop" />
            </span>
            {/* Signal */}
            <span className={styles.left} />
            <span className={styles.right}>
              <Part text="SIGN" role="sign" start={8} glintFrom={2} />
              <Part text="A" start={12} role="keep" glintFrom={6} partRef={aRef} />
              <Part text="L" start={13} role="drop" />
            </span>
            {/* Design */}
            <span className={styles.left}>
              <Part text="DE" start={14} role="drop" />
            </span>
            <span className={styles.right}>
              <Part text="SIGN" role="rise" start={16} />
            </span>
          </div>
        </div>

        <div className={cn(styles.layer, styles.lockup)} data-resolved={resolved}>
          <span className={styles.symbol}>
            {resolved ? (
              <SignalLoader decorative variant="short" size={SYMBOL_SIZE[size]} />
            ) : (
              <span style={{ display: 'block', width: '1.9em' }} />
            )}
          </span>
          <span className={styles.wordmark}>{APP_NAME}</span>
        </div>
      </div>
    </div>
  );
}

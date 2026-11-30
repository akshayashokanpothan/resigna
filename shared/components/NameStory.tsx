'use client';

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { cn } from '@/shared/utils/cn';
import { APP_NAME } from '@/shared/constants/app.constants';
import { SignalLoader } from './SignalLoader';
import styles from './NameStory.module.css';

/*
 * The story behind the name: Research, Signal and Design merge into Resigna.
 *
 *   RE│SEARCH
 *     │SIGNAL     SIGN is the signal hidden in both Signal and Design.
 *   DE│SIGN
 *
 * RE drops from Research, Design's SIGN rises into Signal's, the rest dissolves, and
 * RESIGNA resolves into the lockup, whose mark then plays the short signal loader.
 * For start-up moments; everyday loading uses <SignalLoader>.
 */

/** When the words have become RESIGNA and the lockup takes over (matches the CSS). */
const RESOLVE_AT_MS = 2400;

const SYMBOL_SIZE = { standard: 'inline', large: 'standard' } as const;

interface NameStoryProps {
  size?: 'standard' | 'large';
  /** Announced to screen readers; the animation itself is hidden from them. */
  srLabel?: string;
  className?: string;
}

export function NameStory({
  size = 'large',
  srLabel = 'Loading Resigna',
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
    const t = window.setTimeout(() => setResolved(true), reduce ? 0 : RESOLVE_AT_MS);
    return () => window.clearTimeout(t);
  }, []);

  return (
    <div role="status" aria-live="polite" className={className}>
      <span className="sr-only">{srLabel}</span>
      <div className={cn(styles.root, styles[size])} aria-hidden="true">
        <div ref={wordsRef} className={cn(styles.layer, styles.words)}>
          {/* Research */}
          <span className={cn(styles.left, styles.row1)}>
            <span ref={reRef} className={cn(styles.part, styles.fall)}>
              RE
            </span>
          </span>
          <span className={cn(styles.right, styles.row1)}>
            <span className={cn(styles.part, styles.drop)}>SEARCH</span>
          </span>
          {/* Signal */}
          <span className={cn(styles.left, styles.row2)} />
          <span className={cn(styles.right, styles.row2)}>
            <span className={cn(styles.part, styles.sign)}>SIGN</span>
            <span ref={aRef} className={styles.part}>
              A
            </span>
            <span className={cn(styles.part, styles.drop)}>L</span>
          </span>
          {/* Design */}
          <span className={cn(styles.left, styles.row3)}>
            <span className={cn(styles.part, styles.drop)}>DE</span>
          </span>
          <span className={cn(styles.right, styles.row3)}>
            <span className={cn(styles.part, styles.rise)}>SIGN</span>
          </span>
        </div>

        <div className={cn(styles.layer, styles.lockup)} data-resolved={resolved}>
          {resolved ? (
            <SignalLoader decorative variant="short" size={SYMBOL_SIZE[size]} />
          ) : (
            <span style={{ width: size === 'large' ? 48 : 20 }} />
          )}
          <span className={styles.wordmark}>{APP_NAME}</span>
        </div>
      </div>
    </div>
  );
}

'use client';

import { useEffect, useState } from 'react';
import { cn } from '@/shared/utils/cn';
import { NameStory } from './NameStory';
import { SignalTrace } from './SignalTrace';
import styles from './AppSplash.module.css';

/*
 * The splash a person sees when the app (not the landing page) loads from scratch: first visit
 * or a browser reload. Mounted in the (auth) and (shell) layouts.
 * First load in a browser session plays the name story (Research, Signal & Design → Resigna);
 * later reloads show the monochrome Signal trace only until the app is ready. Client-side
 * navigation never shows it. Click or tap skips it. Automated browsers (tests) never see it.
 */

const SESSION_KEY = 'resigna-splash-seen';
/** The name story's lockup has landed and settled by then (ms after the page load starts). */
const FULL_UNTIL_MS = 5000;
/** Long enough to read as intentional rather than a flash. */
const SHORT_MIN_MS = 450;
const FADE_MS = 320;

/** Set once per document: client-side navigations between layouts must not show it again. */
let shownThisDocument = false;

/**
 * Runs before first paint, so the right variant shows immediately (sessionStorage isn't
 * readable on the server). Kept tiny and dependency-free.
 */
const PICK_VARIANT = `try{var d=document.documentElement;d.dataset.splash=navigator.webdriver?'off':(sessionStorage.getItem('${SESSION_KEY}')?'short':'full')}catch(e){}`;

export function AppSplash() {
  const [phase, setPhase] = useState<'visible' | 'leaving' | 'gone'>(() =>
    shownThisDocument ? 'gone' : 'visible',
  );

  useEffect(() => {
    if (phase !== 'visible') return;
    shownThisDocument = true;
    const variant = document.documentElement.dataset.splash;
    if (variant !== 'off') {
      try {
        sessionStorage.setItem(SESSION_KEY, '1');
      } catch {
        /* private mode: the full story simply plays again next time */
      }
    }
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    // 'off' (automated browsers) is already hidden by CSS; just unmount it.
    const until =
      variant === 'off' ? 0 : variant === 'full' && !reduce ? FULL_UNTIL_MS : SHORT_MIN_MS;
    const t = window.setTimeout(() => setPhase('leaving'), Math.max(0, until - performance.now()));
    return () => window.clearTimeout(t);
  }, [phase]);

  useEffect(() => {
    if (phase !== 'leaving') return;
    const t = window.setTimeout(() => setPhase('gone'), FADE_MS);
    return () => window.clearTimeout(t);
  }, [phase]);

  if (phase === 'gone') return null;

  return (
    <>
      <script dangerouslySetInnerHTML={{ __html: PICK_VARIANT }} />
      <div
        className={cn(styles.splash, phase === 'leaving' && styles.leaving)}
        onClick={() => setPhase('leaving')}
        data-testid="app-splash"
      >
        <div className={styles.full}>
          <NameStory size="large" srLabel="Loading Resigna" timedFromPageLoad />
        </div>
        <div className={styles.short}>
          <SignalTrace size="lg" srLabel="Loading Resigna" />
        </div>
      </div>
    </>
  );
}

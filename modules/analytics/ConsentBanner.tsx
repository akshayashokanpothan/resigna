'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { env } from '@/config/env';
import { Button } from '@/shared/components/Button';
import { ROUTES } from '@/shared/constants/routes';
import { IS_BETA } from '@/shared/constants/release';
import { doNotTrack, readConsent, surfaceForHost, writeConsent } from './consent';

/**
 * Analytics consent banner for the public website. Shown on the GA landing host only, until the
 * visitor chooses. Nothing is recorded before they press Accept.
 */
export function ConsentBanner() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (IS_BETA || doNotTrack()) return;
    const onWebsite =
      surfaceForHost(window.location.host, env.NEXT_PUBLIC_LANDING_URL) === 'website';
    if (!onWebsite || readConsent() !== null) return;
    const t = window.setTimeout(() => setOpen(true), 0);
    return () => window.clearTimeout(t);
  }, []);

  if (!open) return null;
  const choose = (v: 'granted' | 'denied') => {
    writeConsent(v);
    setOpen(false);
  };

  return (
    <div
      role="dialog"
      aria-label="Analytics consent"
      data-analytics-ignore
      className="fixed bottom-4 right-4 z-50 w-[min(380px,calc(100vw-2rem))] rounded-card border border-border bg-surface p-4 shadow-overlay"
    >
      <p className="type-label text-fg">We use analytics to improve Resigna</p>
      <p className="mt-1 type-body-sm text-fg-secondary">
        Anonymous usage data on this website: pages viewed and where people click. We never record
        research content. See our{' '}
        <Link className="underline" href={ROUTES.privacy}>
          privacy policy
        </Link>
        .
      </p>
      <div className="mt-3 flex gap-2">
        <Button size="sm" onClick={() => choose('granted')}>
          Accept
        </Button>
        <Button size="sm" variant="secondary" onClick={() => choose('denied')}>
          Decline
        </Button>
      </div>
    </div>
  );
}

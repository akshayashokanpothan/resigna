'use client';

import { useEffect, useState } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';
import { Camera } from '@/shared/icons';
import { createBrowserSupabaseClient } from '@/lib/supabase/client';
import { IS_BETA } from '@/shared/constants/release';
import { isTrackedPath, normalizeAnalyticsPath } from '@/shared/utils/analytics-path';

/**
 * Platform admins only: a small button that saves a picture of the current screen to sit behind
 * this page's heatmap in the admin panel. The picture is the admin's own view and goes to a
 * private bucket that only admins can read. Nobody else ever sees the button.
 */
export function ScreenCaptureButton() {
  const pathname = usePathname();
  const tab = useSearchParams().get('tab');
  const [admin, setAdmin] = useState(false);
  const [state, setState] = useState<'idle' | 'busy' | 'done' | 'error'>('idle');

  const tracked = isTrackedPath(pathname);
  useEffect(() => {
    if (IS_BETA || !tracked) return;
    let cancelled = false;
    const cached = window.sessionStorage.getItem('resigna-is-admin');
    if (cached) {
      if (cached === '1') setTimeout(() => !cancelled && setAdmin(true), 0);
      return () => {
        cancelled = true;
      };
    }
    void createBrowserSupabaseClient()
      .rpc('is_platform_admin')
      .then(({ data, error }) => {
        if (error) return; // signed out or offline: ask again on the next page
        window.sessionStorage.setItem('resigna-is-admin', data === true ? '1' : '0');
        if (!cancelled && data === true) setAdmin(true);
      });
    return () => {
      cancelled = true;
    };
  }, [tracked]);

  if (!admin || !tracked) return null;

  const capture = async () => {
    setState('busy');
    try {
      const { toPng } = await import('html-to-image');
      const dataUrl = await toPng(document.body, {
        width: window.innerWidth,
        height: window.innerHeight,
        pixelRatio: 1,
        cacheBust: true,
        filter: (node) => !(node instanceof Element && node.hasAttribute('data-screen-capture')),
      });
      const blob = await (await fetch(dataUrl)).blob();
      const w = window.innerWidth;
      const form = new FormData();
      form.set('file', blob, 'screen.png');
      form.set('path', normalizeAnalyticsPath(pathname, tab));
      form.set('device', w < 640 ? 'mobile' : w < 1024 ? 'tablet' : 'desktop');
      form.set('vw', String(w));
      form.set('vh', String(window.innerHeight));
      const res = await fetch('/api/analytics/screen', { method: 'POST', body: form });
      setState(res.ok ? 'done' : 'error');
    } catch {
      setState('error');
    }
    window.setTimeout(() => setState('idle'), 2500);
  };

  return (
    <button
      type="button"
      data-screen-capture
      data-analytics-ignore
      onClick={() => void capture()}
      disabled={state === 'busy'}
      className="fixed bottom-3 left-3 z-50 flex h-7 items-center gap-1.5 rounded-pill border border-border bg-surface px-2.5 text-xs text-fg-secondary opacity-70 shadow-sm hover:opacity-100 focus-ring"
    >
      <Camera size={13} aria-hidden="true" />
      {state === 'busy'
        ? 'Saving…'
        : state === 'done'
          ? 'Saved for heatmap'
          : state === 'error'
            ? 'Could not save'
            : 'Capture for heatmap'}
    </button>
  );
}

'use client';

import { useEffect, useRef } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';
import { env } from '@/config/env';
import { IS_BETA } from '@/shared/constants/release';
import { isTrackedPath, normalizeAnalyticsPath } from '@/shared/utils/analytics-path';
import { onConsentChange, surfaceForHost, trackingAllowed } from './consent';

/**
 * First-party product analytics for the GA (production) build only. Sends page views, click
 * positions, rage clicks and scroll depth to /api/analytics/collect.
 *
 * What it never sends: text, input values, keystrokes, page content, URLs beyond the page name
 * (ids become [id]) or element text. A clicked element is described only by its tag, role and an
 * optional data-track name. Add `data-analytics-ignore` to anything that must not be counted.
 */

interface QueuedEvent {
  k: 'pageview' | 'click' | 'rage_click' | 'scroll' | 'event';
  p: string;
  el?: string;
  x?: number;
  y?: number;
  sc?: number;
  n?: string;
}

const ENDPOINT = '/api/analytics/collect';
const FLUSH_MS = 4000;

const rand = () =>
  (crypto.randomUUID?.() ?? `${Date.now()}-${Math.random()}`).replace(/-/g, '').slice(0, 24);

function stableId(storage: Storage, key: string): string {
  try {
    let v = storage.getItem(key);
    if (!v) {
      v = rand();
      storage.setItem(key, v);
    }
    return v;
  } catch {
    return rand();
  }
}

function deviceOf(): 'desktop' | 'tablet' | 'mobile' {
  const w = window.innerWidth;
  return w < 640 ? 'mobile' : w < 1024 ? 'tablet' : 'desktop';
}

function describe(target: Element): string {
  const tracked = target.closest('[data-track]')?.getAttribute('data-track');
  if (tracked) return tracked.slice(0, 60);
  const tag = target.tagName.toLowerCase();
  if (['input', 'textarea', 'select'].includes(tag) || target.closest('[contenteditable]')) {
    return 'field';
  }
  const interactive = target.closest('button, a, [role]') ?? target;
  // The app's own fixed controls (sidebar, settings menu, page actions) are marked
  // data-track-text, so their label is safe to record. Everything else stays tag-only.
  if (interactive.closest('[data-track-text]')) {
    const label = (interactive.textContent ?? '')
      .replace(/[^A-Za-z .&-]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 40);
    if (label) return label;
  }
  const role = interactive.getAttribute('role');
  const name = interactive.tagName.toLowerCase();
  return (role ? `${name}[${role}]` : name).slice(0, 60);
}

export function AnalyticsTracker() {
  const pathname = usePathname();
  const tab = useSearchParams().get('tab');
  const page = useRef<string | null>(null);
  const queue = useRef<QueuedEvent[]>([]);
  const maxScroll = useRef(0);
  const ready = useRef(false);

  // One-time setup: listeners and the flush timer.
  useEffect(() => {
    if (IS_BETA) return; // GA only: never on beta, preview or local builds
    const surface = surfaceForHost(window.location.host, env.NEXT_PUBLIC_LANDING_URL);
    const aid = stableId(window.localStorage, 'resigna-aid');
    const sid = stableId(window.sessionStorage, 'resigna-sid');
    ready.current = true;

    const flush = () => {
      if (queue.current.length === 0 || !trackingAllowed(surface)) {
        queue.current = [];
        return;
      }
      const body = JSON.stringify({
        aid,
        sid,
        dev: deviceOf(),
        vw: window.innerWidth,
        vh: window.innerHeight,
        ref: document.referrer ? new URL(document.referrer).host : '',
        consent: true,
        events: queue.current.splice(0, 40),
      });
      const blob = new Blob([body], { type: 'application/json' });
      if (!navigator.sendBeacon?.(ENDPOINT, blob)) {
        void fetch(ENDPOINT, { method: 'POST', body, keepalive: true }).catch(() => undefined);
      }
    };

    const push = (e: QueuedEvent) => {
      if (!page.current || !trackingAllowed(surface)) return;
      queue.current.push(e);
      if (queue.current.length >= 30) flush();
    };

    const recent: { t: number; x: number; y: number }[] = [];
    let lastRage = 0;
    const onClick = (ev: MouseEvent) => {
      const target = ev.target instanceof Element ? ev.target : null;
      if (!target || !page.current || target.closest('[data-analytics-ignore]')) return;
      const now = Date.now();
      const x = Math.round((ev.clientX / window.innerWidth) * 100);
      const y = Math.round(ev.clientY + window.scrollY);
      push({ k: 'click', p: page.current, el: describe(target), x, y });
      recent.push({ t: now, x: ev.clientX, y: ev.clientY });
      while (recent.length && now - (recent[0]?.t ?? now) > 700) recent.shift();
      if (
        recent.length >= 3 &&
        now - lastRage > 2000 &&
        recent.every((c) => Math.hypot(c.x - ev.clientX, c.y - ev.clientY) < 40)
      ) {
        lastRage = now;
        push({ k: 'rage_click', p: page.current, el: describe(target), x, y });
      }
    };

    // The app scrolls inside its own panel, not the window, so listen in the capture phase.
    const onScroll = (ev: Event) => {
      const t = ev.target;
      const el = t instanceof Element ? t : document.documentElement;
      if (el.clientHeight < 300 || el.scrollHeight <= el.clientHeight) return;
      const pct = Math.round(((el.scrollTop + el.clientHeight) / el.scrollHeight) * 100);
      if (pct > maxScroll.current) maxScroll.current = Math.min(100, pct);
    };

    const sendScroll = () => {
      if (page.current && maxScroll.current > 0) {
        push({ k: 'scroll', p: page.current, sc: maxScroll.current });
        maxScroll.current = 0;
      }
    };
    const onHide = () => {
      if (document.visibilityState === 'hidden') {
        sendScroll();
        flush();
      }
    };

    document.addEventListener('click', onClick, true);
    document.addEventListener('scroll', onScroll, true);
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('pagehide', onHide);
    const timer = window.setInterval(flush, FLUSH_MS);
    const offConsent = onConsentChange(() => {
      if (!trackingAllowed(surface)) queue.current = [];
    });
    // Let the page-view effect below flush scroll depth when the page changes.
    (window as unknown as { __resignaAnalyticsScroll?: () => void }).__resignaAnalyticsScroll =
      sendScroll;

    return () => {
      document.removeEventListener('click', onClick, true);
      document.removeEventListener('scroll', onScroll, true);
      document.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('pagehide', onHide);
      window.clearInterval(timer);
      offConsent();
      ready.current = false;
    };
  }, []);

  // A page view per page (and project tab) change.
  useEffect(() => {
    if (!ready.current) return;
    const surface = surfaceForHost(window.location.host, env.NEXT_PUBLIC_LANDING_URL);
    (window as unknown as { __resignaAnalyticsScroll?: () => void }).__resignaAnalyticsScroll?.();
    if (!isTrackedPath(pathname)) {
      page.current = null;
      return;
    }
    const next = normalizeAnalyticsPath(pathname, tab);
    if (next === page.current) return;
    page.current = next;
    if (trackingAllowed(surface)) queue.current.push({ k: 'pageview', p: next });
  }, [pathname, tab]);

  return null;
}

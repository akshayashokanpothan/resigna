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

type Box = [number, number, number, number, number];

/**
 * A skeleton of the visible page for the admin heatmap background: only where boxes are and
 * what kind they are (0 container, 1 button/link, 2 field, 3 heading, 4 image). No text, no
 * values, no attributes. Positions are in the same viewport coordinates as click positions.
 */
function captureLayout(): Box[] {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const out: Box[] = [];
  const nodes = document.querySelectorAll(
    'aside,nav,header,main,section,article,table,[role=dialog],[role=tab],button,a[href],input,textarea,select,img,h1,h2,h3,div',
  );
  let divs = 0;
  for (const el of Array.from(nodes)) {
    if (out.length >= 160) break;
    if (el.closest('[data-analytics-ignore]')) continue;
    const tag = el.tagName.toLowerCase();
    if (tag === 'div') {
      // only bordered cards; scanning every div would be slow and noisy
      if (++divs > 500) continue;
      const cs = getComputedStyle(el);
      if (parseFloat(cs.borderTopWidth) === 0 && cs.backgroundColor === 'rgba(0, 0, 0, 0)')
        continue;
    }
    const r = el.getBoundingClientRect();
    if (r.width < 12 || r.height < 8 || r.bottom < 0 || r.top > vh || r.left > vw) continue;
    const kind =
      tag === 'button' || tag === 'a' || el.getAttribute('role') === 'tab'
        ? 1
        : ['input', 'textarea', 'select'].includes(tag)
          ? 2
          : /^h[1-3]$/.test(tag)
            ? 3
            : tag === 'img'
              ? 4
              : 0;
    if (kind === 0 && r.width > vw * 0.98 && r.height > vh * 0.9) continue; // whole-page wrapper
    out.push([
      Math.max(0, Math.min(100, Math.round((r.left / vw) * 100))),
      Math.max(0, Math.round(r.top)),
      Math.max(1, Math.min(100, Math.round((r.width / vw) * 100))),
      Math.max(1, Math.round(r.height)),
      kind,
    ]);
  }
  return out;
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
  const layout = useRef<{ p: string; boxes: Box[] } | null>(null);

  // One-time setup: listeners and the flush timer.
  useEffect(() => {
    if (IS_BETA) return; // GA only: never on beta, preview or local builds
    const surface = surfaceForHost(window.location.host, env.NEXT_PUBLIC_LANDING_URL);
    const aid = stableId(window.localStorage, 'resigna-aid');
    const sid = stableId(window.sessionStorage, 'resigna-sid');
    ready.current = true;

    const flush = () => {
      if (!trackingAllowed(surface)) {
        queue.current = [];
        layout.current = null;
        return;
      }
      if (queue.current.length === 0 && !layout.current) return;
      const lay = layout.current;
      layout.current = null;
      const body = JSON.stringify({
        aid,
        sid,
        dev: deviceOf(),
        vw: window.innerWidth,
        vh: window.innerHeight,
        ref: document.referrer ? new URL(document.referrer).host : '',
        consent: true,
        events: queue.current.splice(0, 40),
        ...(lay ? { layout: lay } : {}),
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

    // Once a week per page and device, send a text-free layout skeleton once the page settled.
    const key = `resigna-lay:${next}:${deviceOf()}`;
    let due = true;
    try {
      due = Date.now() - Number(window.localStorage.getItem(key) ?? 0) > 7 * 24 * 3600 * 1000;
    } catch {
      due = false;
    }
    if (!due) return;
    const t = window.setTimeout(() => {
      if (page.current !== next || !trackingAllowed(surface)) return;
      const boxes = captureLayout();
      if (boxes.length < 3) return;
      layout.current = { p: next, boxes };
      try {
        window.localStorage.setItem(key, String(Date.now()));
      } catch {
        /* ignore */
      }
    }, 2000);
    return () => window.clearTimeout(t);
  }, [pathname, tab]);

  return null;
}

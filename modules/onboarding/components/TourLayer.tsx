'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Check, CircleHelp, X } from 'lucide-react';
import { useFirstWorkspace } from '@/modules/workspace';
import { ROUTES } from '@/shared/constants/routes';
import { IS_BETA } from '@/shared/constants/release';
import { cn } from '@/shared/utils/cn';
import { useTourStore } from '@/stores/tour.store';
import { stopsForScreen, tourScreen, type TourStop } from '../domain/tour.domain';
import { useOnboardingStore } from '@/stores/onboarding.store';

interface Box {
  top: number;
  left: number;
  width: number;
  height: number;
}

type Boxes = Record<string, Box>;

interface Placed {
  stop: TourStop;
  box: Box;
}

const same = (a: Boxes, b: Boxes) => {
  const ka = Object.keys(a);
  if (ka.length !== Object.keys(b).length) return false;
  return ka.every((k) => {
    const x = a[k];
    const y = b[k];
    return (
      !!x &&
      !!y &&
      Math.round(x.top) === Math.round(y.top) &&
      Math.round(x.left) === Math.round(y.left) &&
      Math.round(x.width) === Math.round(y.width) &&
      Math.round(x.height) === Math.round(y.height)
    );
  });
};

/** Small anchors get the pill beside them; large ones get it on their top edge, near the right. */
function place(b: Box, vw: number): { top: number; left?: number; right?: number } {
  if (b.height < 48) {
    const top = Math.max(8, b.top + b.height / 2 - 14);
    return b.left + b.width + 8 + 240 <= vw
      ? { top, left: b.left + b.width + 8 }
      : { top, right: Math.max(8, vw - b.left + 8) };
  }
  return { top: Math.max(8, b.top - 14), right: Math.max(8, vw - (b.left + b.width) + 16) };
}

const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(n, max));

/**
 * Guided tour touchpoints for the current screen, in the shell. Two looks while Akshay
 * compares them on BA: numbered pills pinned to each control, or a one-at-a-time spotlight.
 * Starts by itself on Home once the welcome dialog was closed; anyone can replay it from the
 * help button. Small screens always use the spotlight card.
 */
export function TourLayer() {
  const pathname = usePathname();
  const { workspace } = useFirstWorkspace();
  // Not the first-run queries: the shell must not call the overview query (it made Home stale).
  const welcomed = useOnboardingStore((s) => !!workspace && !!s.welcomeSeen[workspace.id]);
  const screen = tourScreen(pathname);
  const key = workspace && screen ? `${workspace.id}:${screen}` : null;
  const style = useTourStore((s) => s.style);
  const seen = useTourStore((s) => (key ? !!s.seen[key] : true));
  const replay = useTourStore((s) => s.replay);
  const requestReplay = useTourStore((s) => s.requestReplay);

  const [active, setActive] = useState(false);
  const [boxes, setBoxes] = useState<Boxes>({});
  const [blocked, setBlocked] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const [visited, setVisited] = useState<Set<string>>(new Set());
  const [index, setIndex] = useState(0);
  const [narrow, setNarrow] = useState(false);
  const [menu, setMenu] = useState(false);
  const handled = useRef(0);
  const lastKey = useRef<string | null>(null);

  const stops = stopsForScreen(screen);
  const present = useMemo(() => {
    const out: Placed[] = [];
    for (const stop of stopsForScreen(screen)) {
      const box = boxes[stop.id];
      if (box) out.push({ stop, box });
    }
    return out;
  }, [screen, boxes]);
  const auto = !seen && welcomed && screen === 'home';

  const reset = useCallback(() => {
    setVisited(new Set());
    setOpenId(null);
    setIndex(0);
  }, [setVisited, setOpenId, setIndex]);

  useEffect(() => {
    if (!key) {
      lastKey.current = null;
      return;
    }
    if (replay > handled.current) {
      handled.current = replay;
      reset();
      setActive(true);
      lastKey.current = key;
      return;
    }
    if (lastKey.current !== key) {
      lastKey.current = key;
      reset();
      setActive(auto);
    }
  }, [key, replay, auto, reset]);

  // Follow the anchors: they move with scrolling, resizing and data loading.
  useEffect(() => {
    if (!active) return;
    const measure = () => {
      const next: Boxes = {};
      for (const stop of stops) {
        const el = document.querySelector<HTMLElement>(`[data-tour="${stop.anchor}"]`);
        if (!el) continue;
        const r = el.getBoundingClientRect();
        if (r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < window.innerHeight)
          next[stop.id] = { top: r.top, left: r.left, width: r.width, height: r.height };
      }
      setBoxes((prev) => (same(prev, next) ? prev : next));
      setBlocked(!!document.querySelector('[role="dialog"]'));
      setNarrow(window.innerWidth < 640);
    };
    measure();
    const timer = window.setInterval(measure, 300);
    window.addEventListener('resize', measure);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('resize', measure);
    };
    // `stops` is derived from `screen`.
  }, [active, screen]); // eslint-disable-line react-hooks/exhaustive-deps

  const finish = useCallback(() => {
    if (key) useTourStore.getState().markSeen(key);
    setActive(false);
    setOpenId(null);
  }, [key, setActive, setOpenId]);

  useEffect(() => {
    if (!active) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') finish();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [active, finish]);

  // Pills: done once every present stop was opened.
  useEffect(() => {
    if (!active || style !== 'pills' || narrow || present.length === 0) return;
    if (present.every((p) => visited.has(p.stop.id))) {
      const t = window.setTimeout(finish, 900);
      return () => window.clearTimeout(t);
    }
  }, [active, style, narrow, present, visited, finish]);

  const spot = present[Math.min(index, Math.max(present.length - 1, 0))];
  const spotAnchor = spot?.stop.anchor;
  useEffect(() => {
    if (!active || !spotAnchor || (style !== 'spotlight' && !narrow)) return;
    document
      .querySelector(`[data-tour="${spotAnchor}"]`)
      ?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }, [active, spotAnchor, style, narrow]);

  const showTour = active && !blocked && present.length > 0;
  const useSpotlight = style === 'spotlight' || narrow;

  const launcher = (
    <div className="fixed right-4 bottom-4 z-30 flex flex-col items-end gap-2 max-sm:bottom-20">
      {menu && (
        <div
          role="menu"
          aria-label="Help"
          className="w-56 rounded-card border border-border bg-surface p-1 shadow-lg"
        >
          {stops.length > 0 && (
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setMenu(false);
                requestReplay(key ? [key] : []);
              }}
              className="flex h-9 w-full items-center rounded-control px-3 text-left text-[13px] text-fg hover:bg-layer-hover focus-ring"
            >
              Replay the tour
            </button>
          )}
          <Link
            href={ROUTES.settingsSection('howto')}
            role="menuitem"
            onClick={() => setMenu(false)}
            className="flex h-9 w-full items-center rounded-control px-3 text-[13px] text-fg hover:bg-layer-hover focus-ring"
          >
            How to use Resigna
          </Link>
          {IS_BETA && (
            <p className="border-t border-border px-3 py-2 text-xs text-fg-secondary">
              BA compare:{' '}
              <button
                type="button"
                className="font-medium text-accent-text hover:underline focus-ring"
                onClick={() =>
                  useTourStore.getState().setStyle(style === 'pills' ? 'spotlight' : 'pills')
                }
              >
                {style === 'pills' ? 'Pills' : 'Spotlight'} (switch)
              </button>
            </p>
          )}
        </div>
      )}
      <button
        type="button"
        aria-label="Help and tour"
        aria-expanded={menu}
        onClick={() => setMenu((m) => !m)}
        className="inline-flex size-9 items-center justify-center rounded-full border border-border-strong bg-surface text-fg-secondary shadow-sm hover:bg-layer-hover hover:text-fg focus-ring"
      >
        <CircleHelp size={18} aria-hidden="true" />
      </button>
    </div>
  );

  if (!screen && !pathname.startsWith(ROUTES.settings)) return launcher;
  if (pathname.startsWith(ROUTES.settings)) return null;

  return (
    <>
      {launcher}
      {showTour && !useSpotlight && (
        <PillsView
          placed={present}
          openId={openId}
          visited={visited}
          onToggle={(id) => {
            setOpenId((cur) => (cur === id ? null : id));
            setVisited((v) => new Set(v).add(id));
          }}
          onHide={finish}
        />
      )}
      {showTour && useSpotlight && spot && (
        <SpotlightView
          stop={spot.stop}
          box={spot.box}
          index={Math.min(index, present.length - 1)}
          total={present.length}
          narrow={narrow}
          onBack={() => setIndex((i) => Math.max(0, i - 1))}
          onNext={() => (index >= present.length - 1 ? finish() : setIndex((i) => i + 1))}
          onSkip={finish}
        />
      )}
    </>
  );
}

export function PillsView({
  placed,
  openId,
  visited,
  onToggle,
  onHide,
}: {
  placed: Placed[];
  openId: string | null;
  visited: Set<string>;
  onToggle: (id: string) => void;
  onHide: () => void;
}) {
  const vw = typeof window === 'undefined' ? 1280 : window.innerWidth;
  return (
    <div className="pointer-events-none fixed inset-0 z-40" data-testid="tour-pills">
      {placed.map(({ stop, box: b }, i) => {
        const done = visited.has(stop.id);
        const open = openId === stop.id;
        const at = place(b, vw);
        return (
          <div
            key={stop.id}
            className={cn('absolute', at.right !== undefined && 'flex flex-col items-end')}
            style={at}
          >
            <button
              type="button"
              aria-expanded={open}
              onClick={() => onToggle(stop.id)}
              className={cn(
                'pointer-events-auto inline-flex h-7 items-center gap-1.5 rounded-full py-0 pr-3 pl-1 text-xs font-semibold whitespace-nowrap shadow-md focus-ring',
                'ring-4 transition-colors',
                done
                  ? 'border border-border-strong bg-surface text-fg ring-transparent'
                  : 'bg-accent text-on-accent ring-accent-subtle motion-safe:animate-pulse',
              )}
            >
              <span
                aria-hidden="true"
                className={cn(
                  'flex size-5 items-center justify-center rounded-full text-[11px]',
                  done ? 'bg-accent text-on-accent' : 'bg-on-accent text-accent',
                )}
              >
                {done ? <Check size={12} strokeWidth={3} /> : i + 1}
              </span>
              {stop.label}
            </button>
            {open && (
              <div
                role="note"
                className="pointer-events-auto mt-2 w-[280px] rounded-card border border-accent-border bg-surface-raised p-3 shadow-lg"
              >
                <p className="type-label text-fg">{stop.title}</p>
                <p className="mt-1 text-xs text-fg-secondary">{stop.body}</p>
              </div>
            )}
          </div>
        );
      })}
      <div className="pointer-events-auto absolute bottom-4 left-1/2 flex -translate-x-1/2 items-center gap-3 rounded-full border border-border bg-surface px-4 py-1.5 text-xs text-fg-secondary shadow-md">
        <span>
          Tips · {visited.size} of {placed.length} seen
        </span>
        <button
          type="button"
          onClick={onHide}
          className="font-medium text-accent-text hover:underline focus-ring"
        >
          Hide tips
        </button>
      </div>
    </div>
  );
}

export function SpotlightView({
  stop,
  box,
  index,
  total,
  narrow,
  onBack,
  onNext,
  onSkip,
}: {
  stop: TourStop;
  box: Box;
  index: number;
  total: number;
  narrow: boolean;
  onBack: () => void;
  onNext: () => void;
  onSkip: () => void;
}) {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const below = box.top + box.height + 12 + 190 < vh;
  const cardStyle = narrow
    ? undefined
    : {
        top: below ? box.top + box.height + 12 : Math.max(8, box.top - 12 - 170),
        left: clamp(box.left, 8, vw - 330),
      };
  return (
    <div className="pointer-events-none fixed inset-0 z-40" data-testid="tour-spotlight">
      <div
        aria-hidden="true"
        className="absolute rounded-card outline-2 outline-accent"
        style={{
          top: box.top - 4,
          left: box.left - 4,
          width: box.width + 8,
          height: box.height + 8,
          boxShadow: '0 0 0 9999px var(--resigna-overlay)',
        }}
      />
      <div
        role="group"
        aria-label="Tour step"
        className={cn(
          'pointer-events-auto absolute w-[320px] rounded-card border border-accent-border bg-surface-raised p-4 shadow-lg',
          narrow && 'right-3 bottom-3 left-3 w-auto',
        )}
        style={cardStyle}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex rounded-full border border-accent-border bg-accent-subtle px-2 text-[11px] text-accent-text">
            Step {index + 1} of {total}
          </span>
          <button
            type="button"
            aria-label="Skip tour"
            onClick={onSkip}
            className="inline-flex size-6 items-center justify-center rounded-control text-fg-muted hover:bg-layer-hover hover:text-fg focus-ring"
          >
            <X size={14} aria-hidden="true" />
          </button>
        </div>
        <p className="mt-2 type-label text-fg">{stop.title}</p>
        <p className="mt-1 text-xs text-fg-secondary">{stop.body}</p>
        <div className="mt-3 flex items-center justify-between">
          <button
            type="button"
            onClick={onSkip}
            className="text-xs text-fg-secondary hover:text-fg hover:underline focus-ring"
          >
            Skip tour
          </button>
          <div className="flex gap-2">
            {index > 0 && (
              <button
                type="button"
                onClick={onBack}
                className="h-8 rounded-control border border-border-strong px-3 text-[13px] text-fg hover:bg-layer-hover focus-ring"
              >
                Back
              </button>
            )}
            <button
              type="button"
              onClick={onNext}
              className="h-8 rounded-control bg-accent px-3 text-[13px] font-medium text-on-accent hover:bg-accent-hover focus-ring"
            >
              {index >= total - 1 ? 'Done' : 'Next'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

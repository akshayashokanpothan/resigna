'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { CircleHelp, X } from '@/shared/icons';
import { useFirstWorkspace } from '@/modules/workspace';
import { ROUTES } from '@/shared/constants/routes';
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

const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(n, max));

/**
 * Guided tour for the current screen, in the shell: a one-at-a-time spotlight that dims the
 * page and highlights a real control (Akshay picked it over numbered pills, 20 Dec 2026).
 * Starts by itself on Home once the welcome dialog was closed; anyone can replay it from the
 * help button. On small screens the card sits at the bottom.
 */
export function TourLayer() {
  const pathname = usePathname();
  const { workspace } = useFirstWorkspace();
  // Not the first-run queries: the shell must not call the overview query (it made Home stale).
  const welcomed = useOnboardingStore((s) => !!workspace && !!s.welcomeSeen[workspace.id]);
  const screen = tourScreen(pathname);
  const key = workspace && screen ? `${workspace.id}:${screen}` : null;
  const seen = useTourStore((s) => (key ? !!s.seen[key] : true));
  const replay = useTourStore((s) => s.replay);
  const requestReplay = useTourStore((s) => s.requestReplay);

  const [active, setActive] = useState(false);
  const [boxes, setBoxes] = useState<Boxes>({});
  const [blocked, setBlocked] = useState(false);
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
    setIndex(0);
  }, [setIndex]);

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
  }, [key, setActive]);

  useEffect(() => {
    if (!active) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') finish();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [active, finish]);

  const spot = present[Math.min(index, Math.max(present.length - 1, 0))];
  const spotAnchor = spot?.stop.anchor;
  useEffect(() => {
    if (!active || !spotAnchor) return;
    document
      .querySelector(`[data-tour="${spotAnchor}"]`)
      ?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }, [active, spotAnchor]);

  const showTour = active && !blocked && present.length > 0;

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
      {showTour && spot && (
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

function SpotlightView({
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

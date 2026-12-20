'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ChevronDown, Play, Search } from 'lucide-react';
import { useFirstWorkspace } from '@/modules/workspace';
import { buttonVariants } from '@/shared/components/Button';
import { EmptyState } from '@/shared/components/EmptyState';
import { IS_BETA } from '@/shared/constants/release';
import { cn } from '@/shared/utils/cn';
import { useOnboardingStore } from '@/stores/onboarding.store';
import { useTourStore } from '@/stores/tour.store';
import { GUIDE_STAGES, searchGuides, type GuideStage } from '../domain/guides.domain';

/**
 * Settings → How to use: search the guides, filter by stage, replay the tour, bring back
 * the Getting started checklist. Open any time to recap.
 */
export function HowToUse() {
  const router = useRouter();
  const { workspace } = useFirstWorkspace();
  const [query, setQuery] = useState('');
  const [stage, setStage] = useState<GuideStage | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const style = useTourStore((s) => s.style);
  const setStyle = useTourStore((s) => s.setStyle);
  const requestReplay = useTourStore((s) => s.requestReplay);
  const setHidden = useOnboardingStore((s) => s.setHidden);
  const hidden = useOnboardingStore((s) => !!workspace && !!s.hiddenByWorkspace[workspace.id]);
  const guides = useMemo(() => searchGuides(query, stage), [query, stage]);

  const showOnPage = (route: string, tour: 'home' | 'project') => {
    requestReplay(workspace ? [`${workspace.id}:${tour}`] : []);
    router.push(route);
  };

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative min-w-0 flex-1 basis-64">
          <Search
            size={14}
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-fg-muted"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search guides: themes, share, transcribe…"
            aria-label="Search guides"
            className="h-9 w-full rounded-control border border-border-strong bg-transparent pr-3 pl-9 text-[13px] text-fg placeholder:text-fg-muted focus-ring"
          />
        </div>
        <button
          type="button"
          onClick={() => showOnPage('/overview', 'home')}
          className={buttonVariants({ variant: 'primary', size: 'md' })}
        >
          <Play aria-hidden="true" size={14} />
          Replay the tour
        </button>
      </div>

      <div role="group" aria-label="Filter by stage" className="flex flex-wrap gap-2">
        {[null, ...GUIDE_STAGES].map((s) => (
          <button
            key={s ?? 'all'}
            type="button"
            aria-pressed={stage === s}
            onClick={() => setStage(s)}
            className={cn(
              'h-7 rounded-full border px-3 text-xs focus-ring',
              stage === s
                ? 'border-accent-border bg-accent-subtle text-accent-text'
                : 'border-border text-fg-secondary hover:bg-layer-hover hover:text-fg',
            )}
          >
            {s ?? 'All'}
          </button>
        ))}
      </div>

      {guides.length === 0 ? (
        <div className="rounded-card border border-border bg-surface">
          <EmptyState
            size="compact"
            icon={Search}
            title="No guide matches that"
            description="Try a shorter word, like themes or share."
          />
        </div>
      ) : (
        <ul role="list" className="flex flex-col gap-2">
          {guides.map((g) => {
            const open = openId === g.id;
            return (
              <li key={g.id} className="rounded-card border border-border bg-surface">
                <button
                  type="button"
                  aria-expanded={open}
                  onClick={() => setOpenId(open ? null : g.id)}
                  className="flex w-full items-center gap-3 px-4 py-3 text-left focus-ring-inset"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block type-label text-fg">{g.title}</span>
                    <span className="block text-xs text-fg-secondary">
                      {g.stage} · {g.minutes} min · {g.summary}
                    </span>
                  </span>
                  <ChevronDown
                    size={16}
                    aria-hidden="true"
                    className={cn(
                      'shrink-0 text-fg-muted transition-transform',
                      open && 'rotate-180',
                    )}
                  />
                </button>
                {open && (
                  <div className="border-t border-border px-4 py-4">
                    <ol className="flex flex-col gap-3">
                      {g.steps.map((step, i) => (
                        <li key={step} className="flex gap-3 text-[13px] text-fg">
                          <span
                            aria-hidden="true"
                            className="flex size-5 shrink-0 items-center justify-center rounded-full bg-accent-subtle text-[11px] font-medium text-accent-text"
                          >
                            {i + 1}
                          </span>
                          <span>{step}</span>
                        </li>
                      ))}
                    </ol>
                    <div className="mt-4 flex flex-wrap gap-2">
                      <Link
                        href={g.route}
                        className={buttonVariants({ variant: 'primary', size: 'sm' })}
                      >
                        Take me there
                      </Link>
                      {g.tour && (
                        <button
                          type="button"
                          onClick={() =>
                            showOnPage(g.route === '/projects' ? '/projects' : g.route, g.tour!)
                          }
                          className={buttonVariants({ variant: 'secondary', size: 'sm' })}
                        >
                          Show me on the page
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-card border border-border bg-surface px-4 py-3 text-[13px] text-fg-secondary">
        <span>The Getting started checklist on Home is {hidden ? 'hidden' : 'showing'}.</span>
        {workspace && (
          <button
            type="button"
            onClick={() => setHidden(workspace.id, !hidden)}
            className={buttonVariants({ variant: 'secondary', size: 'sm' })}
          >
            {hidden ? 'Show checklist on Home' : 'Hide checklist on Home'}
          </button>
        )}
      </div>

      {IS_BETA && (
        <div className="rounded-card border border-dashed border-accent-border px-4 py-3 text-[13px] text-fg-secondary">
          <p className="font-medium text-fg">Beta only: compare the two tour styles</p>
          <div className="mt-2 flex gap-2" role="group" aria-label="Tour style">
            {(['pills', 'spotlight'] as const).map((s) => (
              <button
                key={s}
                type="button"
                aria-pressed={style === s}
                onClick={() => setStyle(s)}
                className={cn(
                  'h-8 rounded-control border px-3 text-[13px] focus-ring',
                  style === s
                    ? 'border-accent-border bg-accent-subtle text-accent-text'
                    : 'border-border text-fg-secondary hover:bg-layer-hover',
                )}
              >
                {s === 'pills' ? 'Version 1: pills' : 'Version 2: spotlight'}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

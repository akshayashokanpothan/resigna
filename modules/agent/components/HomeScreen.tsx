'use client';

import { useSyncExternalStore } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowRight, Sparkles } from 'lucide-react';
import { useCurrentUser } from '@/modules/auth';
import { useFirstWorkspace } from '@/modules/workspace';
import { nextSteps, overviewTotals, useWorkspaceOverview } from '@/modules/knowledge';
import type { WorkspaceSignal } from '@/modules/knowledge';
import { Badge } from '@/shared/components/Badge';
import { EmptyState } from '@/shared/components/EmptyState';
import { NetworkError } from '@/shared/components/ErrorPage';
import { SkeletonCard } from '@/shared/components/Skeleton';
import { ROUTES } from '@/shared/constants/routes';
import { FirstRunChecklist, NextStepChip, WelcomeDialog, useFirstRun } from '@/modules/onboarding';
import { useProjectDialogStore } from '@/stores/project-dialog.store';
import { useOnboardingStore } from '@/stores/onboarding.store';
import { useAskAgent } from '../hooks/use-agent';
import { AskBox } from './AskBox';
import { examplesFor } from './examples';

const KIND: Record<WorkspaceSignal['kind'], { label: string; tone: 'accent' | 'warning' }> = {
  pattern: { label: 'Pattern', tone: 'accent' },
  gap: { label: 'Research gap', tone: 'warning' },
  contradiction: { label: 'Contradiction', tone: 'warning' },
};

const n = (count: number, one: string, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;

const noSubscribe = () => () => {};

function greeting(hour: number) {
  if (hour < 5) return 'Working late';
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

/**
 * Home ("Ask first", Akshay's pick, 2 Dec 2026): a greeting, what is waiting,
 * the R-Agent ask box, then where to pick up and the newest signals. Totals
 * sit in one quiet line instead of stat tiles.
 */
export function HomeScreen() {
  const { workspace, isLoading: loadingWorkspace } = useFirstWorkspace();
  const overview = useWorkspaceOverview(workspace?.id);
  const { user } = useCurrentUser();
  const ask = useAskAgent(workspace?.id);
  const router = useRouter();
  const firstRun = useFirstRun(workspace?.id);
  const hidden = useOnboardingStore((st) => !!workspace && !!st.hiddenByWorkspace[workspace.id]);
  const setHiddenFor = useOnboardingStore((st) => st.setHidden);
  const setHidden = (value: boolean) => {
    if (workspace) setHiddenFor(workspace.id, value);
  };
  const welcomeSeen = useOnboardingStore((st) => !workspace || !!st.welcomeSeen[workspace.id]);
  const markWelcomeSeen = useOnboardingStore((st) => st.markWelcomeSeen);
  const openCreate = useProjectDialogStore((st) => st.openCreate);
  const showGuide = firstRun.ready && !firstRun.progress.complete;
  const guide = showGuide && !hidden;
  // The local hour is only known in the browser; the server render says "Welcome back".
  const hour = useSyncExternalStore(
    noSubscribe,
    () => new Date().getHours(),
    () => null,
  );
  const hello = hour === null ? 'Welcome back' : greeting(hour);

  if (loadingWorkspace || (workspace && overview.isPending))
    return (
      <div className="mx-auto grid w-full max-w-[760px] gap-4 p-4 pt-[12vh]">
        <SkeletonCard />
        <SkeletonCard />
      </div>
    );
  if (overview.isError) return <NetworkError onRetry={() => void overview.refetch()} />;

  const projects = overview.data?.projects ?? [];
  const signals = overview.data?.signals ?? [];
  const firstName = user?.name?.trim().split(/\s+/)[0];
  const title = firstName ? `${hello}, ${firstName}` : hello;

  // No projects yet: still show the ask box (Akshay, 2 Dec 2026; E2E issue #1),
  // with the way to start right under it.
  if (!projects.length) {
    const askFirst = (q: string) => {
      void ask(q, null);
      router.push(ROUTES.agent());
    };
    const closeWelcome = () => {
      if (workspace) markWelcomeSeen(workspace.id);
    };
    return (
      <div className="flex flex-1 flex-col items-center overflow-y-auto px-4 pt-[10vh] pb-12">
        <WelcomeDialog
          open={!welcomeSeen}
          firstName={firstName}
          onClose={closeWelcome}
          onStart={() => {
            closeWelcome();
            openCreate();
          }}
        />
        <div className="flex w-full max-w-[760px] flex-col gap-8">
          <div className="flex flex-col gap-5">
            <div className="flex flex-col gap-1">
              <h2 className="type-heading-lg text-fg">{title}</h2>
              <p className="text-sm text-fg-secondary">
                Ask R-Agent anything, or start your first project below.
              </p>
            </div>
            <AskBox projects={[]} onAsk={askFirst} />
            {guide && firstRun.next && <NextStepChip step={firstRun.next} />}
          </div>
          {guide ? (
            <FirstRunChecklist
              steps={firstRun.steps}
              done={firstRun.progress.done}
              total={firstRun.progress.total}
              onHide={() => setHidden(true)}
            />
          ) : (
            <EmptyState
              illustration="no-projects"
              title="No research yet"
              description="Create a project, add a study and a first interview. R-Agent answers from your research, and next steps show up here as it grows."
              action={
                <Link
                  href={ROUTES.projects}
                  className="inline-flex h-9 items-center rounded-control bg-accent px-4 type-label text-on-accent focus-ring"
                >
                  Go to projects
                </Link>
              }
            />
          )}
          {showGuide && hidden && (
            <button
              type="button"
              onClick={() => setHidden(false)}
              className="self-start text-xs text-fg-secondary hover:text-fg hover:underline focus-ring"
            >
              Show getting started
            </button>
          )}
        </div>
      </div>
    );
  }

  const totals = overviewTotals(projects);
  const steps = nextSteps(projects);
  const waiting = projects.filter((p) => p.openPatterns + p.openGaps + p.openContradictions > 0);
  const status = totals.cards
    ? `${n(totals.cards, 'card')} ${totals.cards === 1 ? 'waits' : 'wait'} for review across ${n(waiting.length, 'project')}.`
    : steps.length
      ? `${n(steps.length, 'next step')} across your projects.`
      : 'Nothing waiting. Add another interview when you have one.';

  const askAndOpen = (q: string, scope: string | null = null) => {
    void ask(q, scope);
    router.push(ROUTES.agent());
  };

  const sectionTitle = 'mb-2 flex items-center gap-2 type-caption font-medium text-fg-secondary';
  const row =
    'flex items-center gap-3 rounded-control px-2.5 text-[13px] text-fg transition-colors hover:bg-layer-hover focus-ring';

  return (
    <div className="flex flex-1 flex-col items-center overflow-y-auto px-4 pt-[10vh] pb-12">
      <div className="flex w-full max-w-[760px] flex-col gap-10">
        <div className="flex flex-col gap-5">
          <div className="flex flex-col gap-1">
            <h2 className="type-heading-lg text-fg">{title}</h2>
            <p className="text-sm text-fg-secondary">{status}</p>
          </div>
          <AskBox projects={projects} onAsk={askAndOpen} />
          <ul aria-label="Try asking" className="-mt-1 flex flex-wrap gap-1.5">
            {examplesFor(projects, signals)
              .slice(0, 3)
              .map((e) => (
                <li key={e.text}>
                  <button
                    type="button"
                    onClick={() => askAndOpen(e.text)}
                    className="inline-flex h-7 items-center rounded-full border border-border px-3 text-xs text-fg-secondary transition-colors hover:bg-layer-hover hover:text-fg focus-ring"
                  >
                    {e.text}
                  </button>
                </li>
              ))}
          </ul>
          {guide && firstRun.next && <NextStepChip step={firstRun.next} />}
        </div>

        {guide && (
          <FirstRunChecklist
            steps={firstRun.steps}
            done={firstRun.progress.done}
            total={firstRun.progress.total}
            onHide={() => setHidden(true)}
          />
        )}

        <div className="grid gap-8 md:grid-cols-2">
          <section aria-label="Suggested next steps">
            <h3 className={sectionTitle}>Pick up where you left off</h3>
            {steps.length === 0 ? (
              <p className="px-2.5 text-[13px] text-fg-secondary">
                Nothing waiting. Add another interview when you have one.
              </p>
            ) : (
              <ul role="list" className="-mx-0.5 flex flex-col">
                {steps.map((s) => (
                  <li key={s.id}>
                    <Link href={s.href} className={`${row} h-9 justify-between`}>
                      <span className="truncate">{s.text}</span>
                      <ArrowRight size={14} className="shrink-0 text-fg-muted" aria-hidden="true" />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section aria-label="Research signals">
            <h3 className={sectionTitle}>
              <Sparkles size={13} className="text-accent-text" aria-hidden="true" />
              New signals
              <span className="font-mono font-normal">{signals.length}</span>
            </h3>
            {signals.length === 0 ? (
              <p className="px-2.5 text-[13px] text-fg-secondary">
                No open cards. Use Find patterns and Find gaps on a project’s Themes tab.
              </p>
            ) : (
              <ul role="list" className="-mx-0.5 flex flex-col">
                {signals.slice(0, 6).map((s) => (
                  <li key={s.id} aria-label={`${KIND[s.kind].label}: ${s.topic}`}>
                    <Link
                      href={ROUTES.project(s.projectId, 'themes')}
                      className={`${row} h-9`}
                      title={s.rationale}
                    >
                      <Badge tone={KIND[s.kind].tone}>{KIND[s.kind].label}</Badge>
                      <span className="min-w-0 flex-1 truncate">{s.topic}</span>
                      <span className="max-w-[35%] shrink-0 truncate text-xs text-fg-secondary">
                        {s.projectName}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        <dl
          aria-label="Totals"
          className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-border pt-4 text-xs text-fg-secondary"
        >
          {(
            [
              [totals.projects, 'project', ROUTES.projects],
              [totals.sources, 'source', null],
              [totals.quotes, 'quote', null],
              [totals.themes, 'theme', null],
              [totals.insights, 'insight', null],
            ] as const
          ).map(([value, one, href], k) => (
            <div key={one} className="flex items-center gap-1">
              {k > 0 && (
                <span aria-hidden="true" className="mr-2 text-fg-muted">
                  ·
                </span>
              )}
              <dt className="order-2">
                {href ? (
                  <Link href={href} className="hover:text-fg hover:underline focus-ring">
                    {value === 1 ? one : `${one}s`}
                  </Link>
                ) : value === 1 ? (
                  one
                ) : (
                  `${one}s`
                )}
              </dt>
              <dd className="order-1 font-mono text-fg tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>
        {showGuide && hidden && (
          <button
            type="button"
            onClick={() => setHidden(false)}
            className="-mt-6 self-start text-xs text-fg-secondary hover:text-fg hover:underline focus-ring"
          >
            Show getting started
          </button>
        )}
      </div>
    </div>
  );
}

'use client';

import Link from 'next/link';
import { ArrowRight, FolderKanban, Sparkles } from '@/shared/icons';
import { useFirstWorkspace } from '@/modules/workspace';
import { Badge } from '@/shared/components/Badge';
import { EmptyState } from '@/shared/components/EmptyState';
import { NetworkError } from '@/shared/components/ErrorPage';
import { SkeletonCard } from '@/shared/components/Skeleton';
import { ROUTES } from '@/shared/constants/routes';
import { nextSteps, overviewTotals } from '../domain/overview.domain';
import { useWorkspaceOverview } from '../hooks/use-overview';
import type { WorkspaceSignal } from '../types/knowledge.types';

const KIND: Record<WorkspaceSignal['kind'], { label: string; tone: 'accent' | 'warning' }> = {
  pattern: { label: 'Pattern', tone: 'accent' },
  gap: { label: 'Research gap', tone: 'warning' },
  contradiction: { label: 'Contradiction', tone: 'warning' },
};

/**
 * The Overview page (Phase 5c): totals across the workspace, the newest open
 * research signals (patterns, gaps, contradictions), suggested next steps
 * worked out from each project's counts, and every project at a glance.
 */
export function WorkspaceOverview() {
  const { workspace, isLoading: loadingWorkspace } = useFirstWorkspace();
  const overview = useWorkspaceOverview(workspace?.id);

  if (loadingWorkspace || (workspace && overview.isPending))
    return (
      <div className="grid gap-4 p-4 md:grid-cols-2">
        <SkeletonCard />
        <SkeletonCard />
      </div>
    );
  if (overview.isError) return <NetworkError onRetry={() => void overview.refetch()} />;
  const projects = overview.data?.projects ?? [];
  if (!projects.length)
    return (
      <div className="flex flex-1 items-center justify-center">
        <EmptyState
          illustration="no-projects"
          title="No research yet"
          description="Create a project, add a study and a first interview. Signals and next steps show up here as your research grows."
          action={
            <Link
              href={ROUTES.projects}
              className="inline-flex h-9 items-center rounded-control bg-accent px-4 type-label text-on-accent focus-ring"
            >
              Go to projects
            </Link>
          }
        />
      </div>
    );

  const totals = overviewTotals(projects);
  const steps = nextSteps(projects);
  const signals = overview.data?.signals ?? [];

  const sectionTitle =
    'flex h-10 items-center gap-2 border-b border-border px-4 text-[13px] font-medium text-fg';

  return (
    <div className="flex flex-col">
      <dl
        aria-label="Totals"
        className="grid grid-cols-2 border-b border-border sm:grid-cols-3 lg:grid-cols-6"
      >
        {(
          [
            ['Projects', totals.projects],
            ['Sources', totals.sources],
            ['Quotes', totals.quotes],
            ['Themes', totals.themes],
            ['Insights', totals.insights],
            ['Open cards', totals.cards],
          ] as const
        ).map(([label, value]) => (
          <div
            key={label}
            className="flex flex-col gap-0.5 border-r border-b border-border px-4 py-3 last:border-r-0 lg:border-b-0"
          >
            <dt className="text-xs text-fg-secondary">{label}</dt>
            <dd className="font-mono text-lg text-fg tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>

      <div className="grid border-b border-border lg:grid-cols-2">
        <section aria-label="Research signals" className="border-border lg:border-r">
          <h2 className={sectionTitle}>
            <Sparkles size={14} className="text-accent-text" aria-hidden="true" />
            Research signals
            <span className="font-mono text-xs font-normal text-fg-secondary">
              {signals.length}
            </span>
          </h2>
          {signals.length === 0 ? (
            <p className="px-4 py-4 text-[13px] text-fg-secondary">
              No open cards. Use Find patterns and Find gaps on a project’s Themes tab.
            </p>
          ) : (
            <ul role="list">
              {signals.map((s) => (
                <li
                  key={s.id}
                  aria-label={`${KIND[s.kind].label}: ${s.topic}`}
                  className="border-b border-border last:border-b-0"
                >
                  <Link
                    href={ROUTES.project(s.projectId, 'themes')}
                    className="flex flex-col gap-1 px-4 py-2.5 transition-colors hover:bg-layer-hover focus-ring-inset"
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <Badge tone={KIND[s.kind].tone}>{KIND[s.kind].label}</Badge>
                      <span className="truncate text-[13px] text-fg">“{s.topic}”</span>
                      <span className="ml-auto shrink-0 text-xs text-fg-secondary">
                        {s.projectName}
                      </span>
                    </span>
                    <span className="line-clamp-1 text-xs text-fg-secondary">{s.rationale}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section aria-label="Suggested next steps" className="max-lg:border-t max-lg:border-border">
          <h2 className={sectionTitle}>Suggested next steps</h2>
          {steps.length === 0 ? (
            <p className="px-4 py-4 text-[13px] text-fg-secondary">
              Nothing waiting. Add another interview when you have one.
            </p>
          ) : (
            <ul role="list">
              {steps.map((s) => (
                <li key={s.id} className="border-b border-border last:border-b-0">
                  <Link
                    href={s.href}
                    className="flex h-10 items-center justify-between gap-3 px-4 text-[13px] text-fg transition-colors hover:bg-layer-hover focus-ring-inset"
                  >
                    {s.text}
                    <ArrowRight
                      size={14}
                      className="shrink-0 text-fg-secondary"
                      aria-hidden="true"
                    />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <section aria-label="Projects">
        <h2 className={sectionTitle}>
          <FolderKanban size={14} aria-hidden="true" className="text-fg-secondary" />
          Projects
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full text-[13px]">
            <thead>
              <tr className="h-8 text-left text-xs text-fg-secondary">
                <th scope="col" className="px-4 font-normal">
                  Project
                </th>
                {['Sources', 'Quotes', 'Themes', 'Insights', 'Open cards'].map((h) => (
                  <th
                    key={h}
                    scope="col"
                    className="w-24 whitespace-nowrap px-4 text-right font-normal"
                  >
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {projects.map((p) => (
                <tr
                  key={p.projectId}
                  className="h-10 border-t border-border transition-colors hover:bg-layer-hover"
                >
                  <th scope="row" className="px-4 text-left font-medium">
                    <Link
                      href={ROUTES.project(p.projectId)}
                      className="rounded-xs text-fg focus-ring hover:underline"
                    >
                      {p.projectName}
                    </Link>
                  </th>
                  {[
                    p.sources,
                    p.quotes,
                    p.themes,
                    p.insights,
                    p.openPatterns + p.openGaps + p.openContradictions,
                  ].map((v, k) => (
                    <td
                      key={k}
                      className="px-4 text-right font-mono text-xs tabular-nums text-fg-secondary"
                    >
                      {v}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

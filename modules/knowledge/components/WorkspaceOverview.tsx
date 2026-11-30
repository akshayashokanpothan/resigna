'use client';

import Link from 'next/link';
import { ArrowRight, FolderKanban, Sparkles } from 'lucide-react';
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
      <div className="grid gap-4 md:grid-cols-2">
        <SkeletonCard />
        <SkeletonCard />
      </div>
    );
  if (overview.isError) return <NetworkError onRetry={() => void overview.refetch()} />;
  const projects = overview.data?.projects ?? [];
  if (!projects.length)
    return (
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
    );

  const totals = overviewTotals(projects);
  const steps = nextSteps(projects);
  const signals = overview.data?.signals ?? [];

  return (
    <div className="flex flex-col gap-6">
      <dl aria-label="Totals" className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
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
          <div key={label} className="rounded-card border border-border bg-surface px-4 py-3">
            <dt className="type-caption text-fg-secondary">{label}</dt>
            <dd className="type-heading-md text-fg tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>

      <div className="grid gap-4 lg:grid-cols-2">
        <section
          aria-label="Research signals"
          className="flex flex-col gap-3 rounded-card border border-border bg-surface p-4"
        >
          <h2 className="flex items-center gap-2 type-heading-sm text-fg">
            <Sparkles size={16} className="text-accent-text" aria-hidden="true" />
            Research signals
          </h2>
          {signals.length === 0 ? (
            <p className="type-body-sm text-fg-secondary">
              No open cards. Use Find patterns and Find gaps on a project’s Themes tab.
            </p>
          ) : (
            <ul className="flex flex-col gap-2">
              {signals.map((s) => (
                <li key={s.id} aria-label={`${KIND[s.kind].label}: ${s.topic}`}>
                  <Link
                    href={ROUTES.project(s.projectId, 'themes')}
                    className="flex flex-col gap-1 rounded-control border border-border px-3 py-2 hover:border-border-strong focus-ring"
                  >
                    <span className="flex flex-wrap items-center gap-2">
                      <Badge tone={KIND[s.kind].tone}>{KIND[s.kind].label}</Badge>
                      <span className="type-caption text-fg-muted">{s.projectName}</span>
                    </span>
                    <span className="type-body-sm text-fg">“{s.topic}”</span>
                    <span className="type-caption text-fg-secondary line-clamp-2">
                      {s.rationale}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section
          aria-label="Suggested next steps"
          className="flex flex-col gap-3 rounded-card border border-border bg-surface p-4"
        >
          <h2 className="type-heading-sm text-fg">Suggested next steps</h2>
          {steps.length === 0 ? (
            <p className="type-body-sm text-fg-secondary">
              Nothing waiting. Add another interview when you have one.
            </p>
          ) : (
            <ul className="flex flex-col gap-1">
              {steps.map((s) => (
                <li key={s.id}>
                  <Link
                    href={s.href}
                    className="flex items-center justify-between gap-3 rounded-control px-3 py-2 type-body-sm text-fg hover:bg-layer-hover focus-ring"
                  >
                    {s.text}
                    <ArrowRight size={14} className="shrink-0 text-fg-muted" aria-hidden="true" />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <section aria-label="Projects" className="rounded-card border border-border bg-surface">
        <h2 className="flex items-center gap-2 border-b border-border px-4 py-3 type-heading-sm text-fg">
          <FolderKanban size={16} aria-hidden="true" />
          Projects
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full type-body-sm">
            <thead>
              <tr className="text-left type-caption text-fg-secondary">
                <th scope="col" className="px-4 py-2 font-normal">
                  Project
                </th>
                {['Sources', 'Quotes', 'Themes', 'Insights', 'Open cards'].map((h) => (
                  <th key={h} scope="col" className="px-4 py-2 text-right font-normal">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {projects.map((p) => (
                <tr key={p.projectId} className="border-t border-border">
                  <th scope="row" className="px-4 py-2 text-left font-normal">
                    <Link
                      href={ROUTES.project(p.projectId)}
                      className="rounded-xs text-fg hover:underline focus-ring"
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
                    <td key={k} className="px-4 py-2 text-right tabular-nums text-fg-secondary">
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

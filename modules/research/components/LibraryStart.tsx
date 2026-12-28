'use client';

import Link from 'next/link';
import { ArrowRight, Clock, FileText, Layers, Lightbulb, Quote, X } from '@/shared/icons';
import type { LibraryOverview } from '@/modules/knowledge';
import { EmptyState } from '@/shared/components/EmptyState';
import { NetworkError } from '@/shared/components/ErrorPage';
import { Skeleton } from '@/shared/components/Skeleton';
import { ROUTES } from '@/shared/constants/routes';
import { cn } from '@/shared/utils/cn';
import { itemsFromBrowse, type ResultItem } from '../domain/library.domain';

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

function seeAllHref(kind: 'insight' | 'theme' | 'quote' | 'source') {
  return `${ROUTES.research()}?type=${kind}`;
}

function LibraryCard({
  title,
  icon: Icon,
  seeAll,
  count,
  className,
  children,
  empty,
}: {
  title: string;
  icon: typeof FileText;
  seeAll: string;
  count?: number;
  className?: string;
  children: React.ReactNode;
  empty: string | null;
}) {
  const id = `library-${title.toLowerCase().replace(/\s+/g, '-')}`;
  return (
    <section
      aria-labelledby={id}
      className={cn(
        'flex min-w-0 flex-col rounded-control border border-border bg-surface',
        className,
      )}
    >
      <header className="flex h-10 items-center gap-2 border-b border-border px-4">
        <Icon size={14} className="shrink-0 text-fg-secondary" aria-hidden="true" />
        <h2 id={id} className="text-xs font-medium text-fg-secondary">
          {title}
        </h2>
        {!empty && (
          <Link
            href={seeAll}
            className="ml-auto inline-flex items-center gap-1 rounded-xs text-xs font-medium text-accent-text hover:underline focus-ring"
          >
            See all{count !== undefined ? ` ${count}` : ''}
            <span className="sr-only"> {title.toLowerCase()}</span>
            <ArrowRight size={12} aria-hidden="true" />
          </Link>
        )}
      </header>
      {empty ? (
        <p className="px-4 py-6 text-[13px] text-fg-secondary">{empty}</p>
      ) : (
        <ul role="list" className="flex flex-col">
          {children}
        </ul>
      )}
    </section>
  );
}

function Row({
  item,
  meta,
  quote = false,
  bar,
}: {
  item: ResultItem;
  meta: string;
  quote?: boolean;
  /** 0–1: share of the busiest theme, drawn as a thin bar. */
  bar?: number;
}) {
  return (
    <li className="border-b border-border last:border-b-0">
      <Link
        href={item.href}
        className="flex flex-col gap-0.5 px-4 py-2.5 transition-colors duration-fast ease-standard hover:bg-layer-hover focus-ring-inset"
      >
        <span
          className={cn('text-[13px] font-medium text-fg', quote ? 'line-clamp-2' : 'truncate')}
        >
          {quote ? `“${item.title}”` : item.title}
        </span>
        <span className="truncate text-xs text-fg-secondary">{meta}</span>
        {bar !== undefined && (
          <span aria-hidden="true" className="mt-1 h-1 w-full rounded-pill bg-layer-hover">
            <span
              className="block h-1 rounded-pill bg-accent"
              style={{ width: `${Math.max(6, Math.round(bar * 100))}%` }}
            />
          </span>
        )}
      </Link>
    </li>
  );
}

/**
 * What the Research page shows before you type (option B, 2 Dec 2026):
 * search ideas and your recent searches, then the latest insights, the most-used
 * themes, the newest sources and quotes, each with "See all".
 */
export function LibraryStart({
  data,
  isLoading,
  isError,
  onRetry,
  projectName,
  recent,
  onSearch,
  onClearRecent,
}: {
  data: LibraryOverview | undefined;
  isLoading: boolean;
  isError: boolean;
  onRetry: () => void;
  projectName: (id: string) => string;
  recent: string[];
  onSearch: (term: string) => void;
  onClearRecent: () => void;
}) {
  if (isError) return <NetworkError onRetry={onRetry} />;
  if (isLoading || !data)
    return (
      <div className="grid gap-3 p-4 lg:grid-cols-3" role="status">
        <span className="sr-only">Loading your research</span>
        <Skeleton className="h-56 w-full" />
        <Skeleton className="h-56 w-full" />
        <Skeleton className="h-56 w-full" />
        <Skeleton className="h-40 w-full lg:col-span-3" />
      </div>
    );

  const empty =
    !data.insights.length && !data.themes.length && !data.sources.length && !data.quotes.length;
  if (empty)
    return (
      <div className="flex flex-1 items-center justify-center">
        <EmptyState
          illustration="search-empty"
          title="Nothing collected yet"
          description="Add a source to a study and highlight quotes. Insights, themes, sources and quotes from every project show up here, and you can search all of them."
          action={
            <Link
              href={ROUTES.projects}
              className="text-sm font-medium text-accent-text hover:underline focus-ring"
            >
              Go to projects
            </Link>
          }
        />
      </div>
    );

  const insights = itemsFromBrowse({ kind: 'insight', items: data.insights }, projectName);
  const themes = itemsFromBrowse({ kind: 'theme', items: data.themes }, projectName);
  const sources = itemsFromBrowse({ kind: 'source', items: data.sources }, projectName);
  const quotes = itemsFromBrowse({ kind: 'quote', items: data.quotes }, projectName);
  const busiest = Math.max(1, ...data.themes.map((t) => t.observationCount));

  return (
    <div className="flex flex-col gap-3 p-4">
      {(data.suggestions.length > 0 || recent.length > 0) && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          {data.suggestions.length > 0 && (
            <div
              className="flex flex-wrap items-center gap-1.5"
              role="group"
              aria-label="Try a search"
            >
              <span className="text-xs text-fg-secondary">Try</span>
              {data.suggestions.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => onSearch(s)}
                  className="inline-flex h-7 items-center rounded-pill border border-border bg-surface px-3 text-xs font-medium text-fg-secondary transition-colors duration-fast hover:bg-layer-hover hover:text-fg focus-ring"
                >
                  {s}
                </button>
              ))}
            </div>
          )}
          {recent.length > 0 && (
            <div
              className="flex min-w-0 flex-wrap items-center gap-1.5 lg:ml-auto"
              role="group"
              aria-label="Recent searches"
            >
              <Clock size={12} className="text-fg-secondary" aria-hidden="true" />
              <span className="text-xs text-fg-secondary">Recent</span>
              {recent.map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => onSearch(r)}
                  className="max-w-40 truncate rounded-xs px-1 text-xs font-medium text-accent-text hover:underline focus-ring"
                >
                  {r}
                </button>
              ))}
              <button
                type="button"
                onClick={onClearRecent}
                aria-label="Clear recent searches"
                className="inline-flex size-5 items-center justify-center rounded-xs text-fg-secondary hover:bg-layer-hover hover:text-fg focus-ring"
              >
                <X size={12} aria-hidden="true" />
              </button>
            </div>
          )}
        </div>
      )}

      <div className="grid gap-3 lg:grid-cols-3">
        <LibraryCard
          title="Latest insights"
          icon={Lightbulb}
          seeAll={seeAllHref('insight')}
          count={data.insightCount}
          empty={
            insights.length ? null : 'No insights yet. Write them on a project’s Insights tab.'
          }
        >
          {insights.map((item, i) => (
            <Row
              key={item.id}
              item={item}
              meta={[
                item.projectName,
                plural(data.insights[i]!.quoteCount, 'quote'),
                data.insights[i]!.status === 'draft' ? 'draft' : null,
              ]
                .filter(Boolean)
                .join(' · ')}
            />
          ))}
        </LibraryCard>
        <LibraryCard
          title="Top themes"
          icon={Layers}
          seeAll={seeAllHref('theme')}
          count={data.themeCount}
          empty={
            themes.length ? null : 'No themes yet. Group observations on a project’s Themes tab.'
          }
        >
          {themes.map((item, i) => (
            <Row
              key={item.id}
              item={item}
              meta={`${item.projectName} · ${plural(data.themes[i]!.observationCount, 'observation')}`}
              bar={data.themes[i]!.observationCount / busiest}
            />
          ))}
        </LibraryCard>
        <LibraryCard
          title="Sources"
          icon={FileText}
          seeAll={seeAllHref('source')}
          count={data.sourceCount}
          empty={sources.length ? null : 'No sources yet. Add an interview or notes to a study.'}
        >
          {sources.map((item, i) => (
            <Row
              key={item.id}
              item={item}
              meta={[item.meta, data.sources[i]!.participantLabel, item.projectName]
                .filter(Boolean)
                .join(' · ')}
            />
          ))}
        </LibraryCard>
        <LibraryCard
          title="Recent quotes"
          icon={Quote}
          seeAll={seeAllHref('quote')}
          className="lg:col-span-3"
          empty={
            quotes.length ? null : 'No quotes yet. Highlight text in a source to save a quote.'
          }
        >
          {quotes.map((item, i) => (
            <Row
              key={item.id}
              item={item}
              quote
              meta={[data.quotes[i]!.speaker, data.quotes[i]!.sourceTitle, item.projectName]
                .filter(Boolean)
                .join(' · ')}
            />
          ))}
        </LibraryCard>
      </div>
    </div>
  );
}

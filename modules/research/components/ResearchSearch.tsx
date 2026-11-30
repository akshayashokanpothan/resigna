'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import {
  FileText,
  FlaskConical,
  FolderKanban,
  Layers,
  Lightbulb,
  Quote,
  Search,
} from 'lucide-react';
import { useKnowledgeSearch } from '@/modules/knowledge';
import { useProjects } from '@/modules/projects';
import { useFirstWorkspace } from '@/modules/workspace';
import { EmptyState } from '@/shared/components/EmptyState';
import { NetworkError } from '@/shared/components/ErrorPage';
import { Skeleton } from '@/shared/components/Skeleton';
import { ROUTES } from '@/shared/constants/routes';
import { cn } from '@/shared/utils/cn';
import {
  normalizeSearchTerm,
  SEARCH_MIN_LENGTH,
  SOURCE_TYPE_LABELS,
  splitByMatch,
} from '../domain/research.domain';
import { useResearchSearch } from '../hooks/use-research';

const CONFIDENCE_LABELS = { low: 'Low', medium: 'Medium', high: 'High' } as const;

function Highlight({ text, term }: { text: string; term: string }) {
  return (
    <>
      {splitByMatch(text, term).map((part, i) =>
        part.match ? (
          <mark key={i} className="rounded-xs bg-accent-subtle px-0.5 text-fg">
            {part.text}
          </mark>
        ) : (
          <span key={i}>{part.text}</span>
        ),
      )}
    </>
  );
}

function ResultGroup({
  title,
  count,
  children,
}: {
  title: string;
  count: number;
  children: React.ReactNode;
}) {
  if (count === 0) return null;
  const id = `results-${title.toLowerCase()}`;
  return (
    <section aria-labelledby={id}>
      <h2
        id={id}
        className="flex h-8 items-center gap-2 border-b border-border bg-canvas/40 px-4 text-xs font-medium text-fg-secondary"
      >
        {title}
        <span className="font-mono text-xs">{count}</span>
      </h2>
      <ul role="list">{children}</ul>
    </section>
  );
}

function ResultRow({
  href,
  icon: Icon,
  title,
  meta,
  snippet,
  term,
  wrapTitle = false,
}: {
  href: string;
  icon: typeof FileText;
  title: string;
  meta?: string;
  snippet?: string | null;
  term: string;
  /** Show long titles (quotes, insight statements) over a few lines instead of cutting them. */
  wrapTitle?: boolean;
}) {
  return (
    <li className="border-b border-border">
      <Link
        href={href}
        className={cn(
          'flex items-start gap-3 px-4 py-2.5 transition-colors duration-fast ease-standard',
          'hover:bg-layer-hover focus-ring-inset',
        )}
      >
        <Icon size={15} className="mt-0.5 shrink-0 text-fg-secondary" aria-hidden="true" />
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="flex min-w-0 items-baseline gap-3">
            <span
              className={cn(
                'text-[13px] font-medium text-fg',
                wrapTitle ? 'line-clamp-3' : 'truncate',
              )}
            >
              <Highlight text={title} term={term} />
            </span>
            {meta && <span className="ml-auto shrink-0 text-xs text-fg-secondary">{meta}</span>}
          </span>
          {snippet && (
            <span className="line-clamp-1 text-[13px] text-fg-secondary">
              <Highlight text={snippet} term={term} />
            </span>
          )}
        </span>
      </Link>
    </li>
  );
}

/**
 * Search across the workspace: insights, themes and quotes first (what was learned),
 * then sources, studies and projects (where it came from).
 */
export function ResearchSearch() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const initial = searchParams.get('q') ?? '';
  const [input, setInput] = useState(initial);
  const [term, setTerm] = useState(normalizeSearchTerm(initial));

  // Search as the user types, without a request per keystroke.
  useEffect(() => {
    const timer = setTimeout(() => {
      const next = normalizeSearchTerm(input);
      setTerm(next);
      const url = next ? `${pathname}?q=${encodeURIComponent(next)}` : pathname;
      // Native History API: keeps ?q= shareable without a server round trip per search.
      if (url !== `${window.location.pathname}${window.location.search}`) {
        window.history.replaceState(null, '', url);
      }
    }, 250);
    return () => clearTimeout(timer);
  }, [input, pathname]);

  const { workspace } = useFirstWorkspace();
  const { data: projects } = useProjects(workspace?.id);
  const results = useResearchSearch(workspace?.id, term);
  const knowledge = useKnowledgeSearch(workspace?.id, term);
  const projectName = (id: string) => projects?.find((p) => p.id === id)?.name ?? 'Project';

  const tooShort = term.length < SEARCH_MIN_LENGTH;
  const k = knowledge.data;
  const total =
    (results.data
      ? results.data.projects.length + results.data.studies.length + results.data.sources.length
      : 0) + (k ? k.insights.length + k.themes.length + k.quotes.length : 0);
  const isLoading = results.isLoading || knowledge.isLoading;
  const isError = results.isError || knowledge.isError;

  return (
    <div className="flex flex-1 flex-col">
      <form
        role="search"
        onSubmit={(e) => e.preventDefault()}
        className="flex h-12 items-center gap-2.5 border-b border-border px-4"
      >
        <Search size={16} className="shrink-0 text-fg-secondary" aria-hidden="true" />
        <label htmlFor="research-search" className="sr-only">
          Search research
        </label>
        <input
          id="research-search"
          type="search"
          autoFocus
          autoComplete="off"
          placeholder="Search insights, themes, quotes and sources"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          className="h-full min-w-0 flex-1 bg-transparent text-sm text-fg outline-none placeholder:text-fg-muted"
        />
        {!tooShort && !isLoading && !isError && (
          <span className="shrink-0 font-mono text-xs text-fg-secondary">
            {total} {total === 1 ? 'result' : 'results'}
          </span>
        )}
      </form>

      <div aria-live="polite" className="sr-only">
        {!tooShort && results.data && k ? `${total} results for ${term}` : ''}
      </div>

      {tooShort ? (
        <div className="flex flex-1 items-center justify-center">
          <EmptyState
            illustration="search-empty"
            title="Find anything you've collected"
            description="Search insights, themes and quotes, project names, study titles and goals, and the full text of every transcript and note."
          />
        </div>
      ) : isLoading ? (
        <div className="flex flex-col gap-2 p-4" role="status">
          <span className="sr-only">Searching</span>
          <Skeleton className="h-9 w-full" />
          <Skeleton className="h-9 w-full" />
          <Skeleton className="h-9 w-full" />
        </div>
      ) : isError ? (
        <NetworkError
          onRetry={() => {
            if (results.isError) results.refetch();
            if (knowledge.isError) knowledge.refetch();
          }}
        />
      ) : total === 0 ? (
        <div className="flex flex-1 items-center justify-center">
          <EmptyState
            illustration="no-results"
            title={`No results for “${term}”`}
            description="Try a different word, or check the spelling. Text inside PDF and Word files becomes searchable once it's extracted."
          />
        </div>
      ) : (
        results.data &&
        k && (
          <>
            <ResultGroup title="Insights" count={k.insights.length}>
              {k.insights.map((i) => (
                <ResultRow
                  key={i.id}
                  href={`${ROUTES.project(i.projectId, 'insights')}#insight-${i.id}`}
                  icon={Lightbulb}
                  title={i.statement}
                  meta={[
                    i.status === 'draft' ? 'Draft insight' : 'Insight',
                    i.confidence ? `${CONFIDENCE_LABELS[i.confidence]} confidence` : null,
                    projectName(i.projectId),
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                  snippet={i.description}
                  term={term}
                />
              ))}
            </ResultGroup>
            <ResultGroup title="Themes" count={k.themes.length}>
              {k.themes.map((t) => (
                <ResultRow
                  key={t.id}
                  href={`${ROUTES.project(t.projectId, 'themes')}#theme-${t.id}`}
                  icon={Layers}
                  title={t.name}
                  meta={`${t.observationCount} ${t.observationCount === 1 ? 'observation' : 'observations'} · ${projectName(t.projectId)}`}
                  snippet={t.description}
                  term={term}
                />
              ))}
            </ResultGroup>
            <ResultGroup title="Quotes" count={k.quotes.length}>
              {k.quotes.map((q) => (
                <ResultRow
                  key={q.id}
                  href={ROUTES.source(q.projectId, q.sourceId, q.id)}
                  icon={Quote}
                  title={`“${q.text}”`}
                  meta={[q.speaker, q.sourceTitle, projectName(q.projectId)]
                    .filter(Boolean)
                    .join(' · ')}
                  term={term}
                  wrapTitle
                />
              ))}
            </ResultGroup>
            <ResultGroup title="Sources" count={results.data.sources.length}>
              {results.data.sources.map((s) => (
                <ResultRow
                  key={s.id}
                  href={ROUTES.source(s.projectId, s.id)}
                  icon={FileText}
                  title={s.title}
                  meta={`${SOURCE_TYPE_LABELS[s.sourceType]} · ${projectName(s.projectId)}`}
                  snippet={s.snippet}
                  term={term}
                />
              ))}
            </ResultGroup>
            <ResultGroup title="Studies" count={results.data.studies.length}>
              {results.data.studies.map((s) => (
                <ResultRow
                  key={s.id}
                  href={ROUTES.study(s.projectId, s.id)}
                  icon={FlaskConical}
                  title={s.title}
                  meta={projectName(s.projectId)}
                  snippet={s.goal}
                  term={term}
                />
              ))}
            </ResultGroup>
            <ResultGroup title="Projects" count={results.data.projects.length}>
              {results.data.projects.map((p) => (
                <ResultRow
                  key={p.id}
                  href={ROUTES.project(p.id)}
                  icon={FolderKanban}
                  title={p.name}
                  snippet={p.description}
                  term={term}
                />
              ))}
            </ResultGroup>
          </>
        )
      )}
    </div>
  );
}

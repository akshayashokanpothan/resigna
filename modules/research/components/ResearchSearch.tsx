'use client';

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';
import { Search, X } from '@/shared/icons';
import { useKnowledgeSearch, useLibraryBrowse, useLibraryOverview } from '@/modules/knowledge';
import { useProjects } from '@/modules/projects';
import { useFirstWorkspace } from '@/modules/workspace';
import { EmptyState } from '@/shared/components/EmptyState';
import { NetworkError } from '@/shared/components/ErrorPage';
import { Kbd } from '@/shared/components/Kbd';
import { Skeleton } from '@/shared/components/Skeleton';
import {
  addRecentSearch,
  itemsFromBrowse,
  itemsFromSearch,
  KIND_LABELS,
  NO_FILTERS,
  parseLibraryKind,
  parseRecentSearches,
  RECENT_SEARCHES_KEY,
  type ResultFilters,
} from '../domain/library.domain';
import { normalizeSearchTerm, SEARCH_MIN_LENGTH } from '../domain/research.domain';
import { useResearchSearch } from '../hooks/use-research';
import { LibraryStart } from './LibraryStart';
import { ResultsView } from './ResultsView';

// Recent searches live in this browser only (localStorage), shared across tabs.
const recentListeners = new Set<() => void>();
let recentCache: { raw: string | null; list: string[] } = { raw: null, list: [] };

function readRecent(): string[] {
  let raw: string | null = null;
  try {
    raw = window.localStorage.getItem(RECENT_SEARCHES_KEY);
  } catch {
    // Private mode: nothing kept.
  }
  if (raw !== recentCache.raw) recentCache = { raw, list: parseRecentSearches(raw) };
  return recentCache.list;
}

function saveRecent(list: string[]) {
  try {
    window.localStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(list));
  } catch {
    // Private mode: recent searches just aren't kept.
  }
  recentListeners.forEach((l) => l());
}

const NO_RECENT: string[] = [];

function useRecentSearches(): string[] {
  return useSyncExternalStore(
    (onChange) => {
      recentListeners.add(onChange);
      window.addEventListener('storage', onChange);
      return () => {
        recentListeners.delete(onChange);
        window.removeEventListener('storage', onChange);
      };
    },
    readRecent,
    () => NO_RECENT,
  );
}

function Loading({ label }: { label: string }) {
  return (
    <div className="flex flex-col gap-2 p-4" role="status">
      <span className="sr-only">{label}</span>
      <Skeleton className="h-12 w-full" />
      <Skeleton className="h-12 w-full" />
      <Skeleton className="h-12 w-full" />
    </div>
  );
}

/**
 * The Research page (redesign of 2 Dec 2026, Akshay's pick of options B + C).
 *   • Nothing typed: the library start screen (search ideas, recent searches,
 *     latest insights, top themes, sources, recent quotes).
 *   • Typing: filters, results and a preview of the selected result.
 *   • `?type=insight|theme|quote|source`: a "See all" list in the same layout.
 * `?q=` keeps a search shareable.
 */
export function ResearchSearch() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const initial = searchParams.get('q') ?? '';
  const browseKind = parseLibraryKind(searchParams.get('type'));
  const [input, setInput] = useState(initial);
  const [term, setTerm] = useState(normalizeSearchTerm(initial));
  const [filters, setFilters] = useState<ResultFilters>(NO_FILTERS);
  const recent = useRecentSearches();
  const inputRef = useRef<HTMLInputElement>(null);

  // Search as the user types, without a request per keystroke.
  useEffect(() => {
    const timer = setTimeout(() => {
      const next = normalizeSearchTerm(input);
      setTerm(next);
      const params = new URLSearchParams();
      if (next) params.set('q', next);
      else if (browseKind) params.set('type', browseKind);
      const url = params.size ? `${pathname}?${params}` : pathname;
      // Native History API: keeps ?q= shareable without a server round trip per search.
      if (url !== `${window.location.pathname}${window.location.search}`) {
        window.history.replaceState(null, '', url);
      }
    }, 250);
    return () => clearTimeout(timer);
  }, [input, pathname, browseKind]);

  // A finished search (kept for a moment) goes into Recent.
  useEffect(() => {
    if (term.length < SEARCH_MIN_LENGTH) return;
    const timer = setTimeout(() => saveRecent(addRecentSearch(readRecent(), term)), 1500);
    return () => clearTimeout(timer);
  }, [term]);

  // "/" focuses the search box from anywhere on the page.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== '/' || e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
      e.preventDefault();
      inputRef.current?.focus();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // New search or list: start from no filters, except the list's own type.
  const mode = term.length >= SEARCH_MIN_LENGTH ? 'search' : browseKind ? 'browse' : 'start';
  const modeKey = `${mode}:${mode === 'search' ? term : (browseKind ?? '')}`;
  const [lastModeKey, setLastModeKey] = useState(modeKey);
  if (modeKey !== lastModeKey) {
    setLastModeKey(modeKey);
    setFilters(NO_FILTERS);
  }

  const { workspace } = useFirstWorkspace();
  const { data: projects } = useProjects(workspace?.id);
  const projectName = useMemo(() => {
    const names = new Map((projects ?? []).map((p) => [p.id, p.name]));
    return (id: string) => names.get(id) ?? 'Project';
  }, [projects]);

  const results = useResearchSearch(workspace?.id, term);
  const knowledge = useKnowledgeSearch(workspace?.id, term);
  const overview = useLibraryOverview(mode === 'start' ? workspace?.id : undefined);
  const browse = useLibraryBrowse(workspace?.id, mode === 'browse' ? browseKind : null);

  const searchItems = useMemo(
    () =>
      results.data && knowledge.data
        ? itemsFromSearch(knowledge.data, results.data, projectName)
        : [],
    [results.data, knowledge.data, projectName],
  );
  const browseItems = useMemo(
    () => (browse.data ? itemsFromBrowse(browse.data, projectName) : []),
    [browse.data, projectName],
  );

  const searchLoading = results.isLoading || knowledge.isLoading;
  const searchError = results.isError || knowledge.isError;
  const total = searchItems.length;

  const runSearch = (value: string) => {
    setInput(value);
    setTerm(normalizeSearchTerm(value));
    inputRef.current?.focus();
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <form
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          if (term.length >= SEARCH_MIN_LENGTH) saveRecent(addRecentSearch(readRecent(), term));
        }}
        className="flex h-12 shrink-0 items-center gap-2.5 border-b border-border px-4"
      >
        <Search size={16} className="shrink-0 text-fg-secondary" aria-hidden="true" />
        <label htmlFor="research-search" className="sr-only">
          Search research
        </label>
        <input
          ref={inputRef}
          id="research-search"
          type="search"
          autoFocus
          autoComplete="off"
          placeholder="Search quotes, insights, themes, sources and projects"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Escape' && input) {
              e.preventDefault();
              setInput('');
            }
          }}
          className="h-full min-w-0 flex-1 bg-transparent text-sm text-fg outline-none placeholder:text-fg-muted [&::-webkit-search-cancel-button]:hidden"
        />
        {mode === 'search' && !searchLoading && !searchError && (
          <span className="shrink-0 font-mono text-xs text-fg-secondary">
            {total} {total === 1 ? 'result' : 'results'}
          </span>
        )}
        {input ? (
          <button
            type="button"
            onClick={() => runSearch('')}
            aria-label="Clear search"
            className="inline-flex size-6 items-center justify-center rounded-xs text-fg-secondary hover:bg-layer-hover hover:text-fg focus-ring"
          >
            <X size={14} aria-hidden="true" />
          </button>
        ) : (
          <Kbd className="hidden sm:inline-flex">/</Kbd>
        )}
      </form>

      <div aria-live="polite" className="sr-only">
        {mode === 'search' && !searchLoading ? `${total} results for ${term}` : ''}
      </div>

      {mode === 'start' ? (
        <div className="min-h-0 flex-1 overflow-y-auto">
          <LibraryStart
            data={overview.data}
            isLoading={!workspace || overview.isLoading}
            isError={overview.isError}
            onRetry={() => void overview.refetch()}
            projectName={projectName}
            recent={recent}
            onSearch={runSearch}
            onClearRecent={() => saveRecent([])}
          />
        </div>
      ) : mode === 'browse' ? (
        browse.isError ? (
          <NetworkError onRetry={() => void browse.refetch()} />
        ) : !browse.data ? (
          <Loading label="Loading" />
        ) : (
          <ResultsView
            items={browseItems}
            term=""
            browseTitle={`All ${KIND_LABELS[browseKind!].many.toLowerCase()}`}
            filters={filters}
            onFiltersChange={setFilters}
          />
        )
      ) : searchLoading ? (
        <Loading label="Searching" />
      ) : searchError ? (
        <NetworkError
          onRetry={() => {
            if (results.isError) void results.refetch();
            if (knowledge.isError) void knowledge.refetch();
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
        <ResultsView
          items={searchItems}
          term={term}
          filters={filters}
          onFiltersChange={setFilters}
          onPick={() => saveRecent(addRecentSearch(readRecent(), term))}
        />
      )}
    </div>
  );
}

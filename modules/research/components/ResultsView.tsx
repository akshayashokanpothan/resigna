'use client';

import { useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft,
  Check,
  FileText,
  FlaskConical,
  FolderKanban,
  Layers,
  Lightbulb,
  Quote,
  SlidersHorizontal,
} from 'lucide-react';
import { useCreatedDates } from '@/modules/knowledge';
import { Button } from '@/shared/components/Button';
import { useMediaQuery } from '@/shared/hooks/use-media-query';
import { ROUTES } from '@/shared/constants/routes';
import { cn } from '@/shared/utils/cn';
import {
  activeFilterCount,
  applyFilters,
  DATE_RANGES,
  facetsOf,
  NO_FILTERS,
  toggle,
  type DateRange,
  type Facet,
  type ResultFilters,
  type ResultItem,
  type ResultKind,
  KIND_LABELS,
  RESULT_KINDS,
} from '../domain/library.domain';
import { Highlight } from './Highlight';
import { ResultPreview } from './ResultPreview';

const KIND_ICON: Record<ResultKind, typeof FileText> = {
  insight: Lightbulb,
  theme: Layers,
  quote: Quote,
  source: FileText,
  study: FlaskConical,
  project: FolderKanban,
};

function FilterGroup<T extends string>({
  title,
  facets,
  selected,
  onToggle,
}: {
  title: string;
  facets: Facet<T>[];
  selected: T[];
  onToggle: (value: T) => void;
}) {
  if (facets.length === 0) return null;
  return (
    <fieldset className="flex flex-col gap-0.5">
      <legend className="mb-1.5 text-2xs font-medium uppercase tracking-wide text-fg-secondary">
        {title}
      </legend>
      {facets.map((f) => {
        const checked = selected.includes(f.value);
        return (
          <label
            key={f.value}
            className="group flex h-7 cursor-pointer items-center gap-2 rounded-xs px-1.5 text-[13px] text-fg hover:bg-layer-hover"
          >
            <span className="relative inline-flex size-3.5 shrink-0">
              <input
                type="checkbox"
                checked={checked}
                onChange={() => onToggle(f.value)}
                className="peer size-3.5 cursor-pointer appearance-none rounded-xs border border-border-strong bg-canvas checked:border-accent checked:bg-accent focus-ring"
              />
              <Check
                size={10}
                strokeWidth={3}
                aria-hidden="true"
                className="pointer-events-none absolute left-0.5 top-0.5 text-on-accent opacity-0 peer-checked:opacity-100"
              />
            </span>
            <span className="min-w-0 flex-1 truncate">{f.label}</span>
            <span className="font-mono text-xs text-fg-secondary">{f.count}</span>
          </label>
        );
      })}
    </fieldset>
  );
}

function Filters({
  items,
  filters,
  onChange,
}: {
  items: ResultItem[];
  filters: ResultFilters;
  onChange: (next: ResultFilters) => void;
}) {
  const facets = useMemo(() => facetsOf(items), [items]);
  const active = activeFilterCount(filters);
  return (
    <div className="flex flex-col gap-5 p-4">
      <div className="flex h-5 items-center justify-between">
        <h2 className="text-xs font-medium text-fg-secondary">Filters</h2>
        {active > 0 && (
          <button
            type="button"
            onClick={() => onChange(NO_FILTERS)}
            className="rounded-xs text-xs font-medium text-accent-text hover:underline focus-ring"
          >
            Clear {active}
          </button>
        )}
      </div>
      <FilterGroup
        title="Type"
        facets={facets.kinds}
        selected={filters.kinds}
        onToggle={(v) => onChange({ ...filters, kinds: toggle(filters.kinds, v) })}
      />
      <FilterGroup
        title="Project"
        facets={facets.projects}
        selected={filters.projects}
        onToggle={(v) => onChange({ ...filters, projects: toggle(filters.projects, v) })}
      />
      <FilterGroup
        title="Participant"
        facets={facets.participants}
        selected={filters.participants}
        onToggle={(v) => onChange({ ...filters, participants: toggle(filters.participants, v) })}
      />
      <FilterGroup
        title="Status"
        facets={facets.statuses}
        selected={filters.statuses}
        onToggle={(v) => onChange({ ...filters, statuses: toggle(filters.statuses, v) })}
      />
      <label className="flex flex-col gap-1.5">
        <span className="text-2xs font-medium uppercase tracking-wide text-fg-secondary">Date</span>
        <select
          value={filters.date}
          onChange={(e) => onChange({ ...filters, date: e.target.value as DateRange })}
          className="h-8 rounded-control border border-border bg-canvas px-2 text-[13px] text-fg focus-ring"
        >
          {DATE_RANGES.map((r) => (
            <option key={r.value} value={r.value}>
              {r.label}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}

function ResultRow({
  item,
  term,
  selected,
  previewing,
  onSelect,
  onOpen,
}: {
  item: ResultItem;
  term: string;
  selected: boolean;
  /** Wide screens: clicks select into the preview pane instead of navigating. */
  previewing: boolean;
  onSelect: () => void;
  onOpen: () => void;
}) {
  const Icon = KIND_ICON[item.kind];
  const body = (
    <>
      <span
        className={cn(
          'mt-0.5 inline-flex size-6 shrink-0 items-center justify-center rounded-xs border border-border bg-canvas',
          item.kind === 'insight' || item.kind === 'quote'
            ? 'text-accent-text'
            : 'text-fg-secondary',
        )}
        aria-hidden="true"
      >
        <Icon size={13} />
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5 text-left">
        <span
          className={cn(
            'text-[13px] font-medium text-fg',
            item.kind === 'quote' || item.kind === 'insight' ? 'line-clamp-3' : 'truncate',
          )}
        >
          {item.kind === 'quote' ? (
            <>
              “<Highlight text={item.title} term={term} />”
            </>
          ) : (
            <Highlight text={item.title} term={term} />
          )}
        </span>
        {item.snippet && item.kind !== 'quote' && (
          <span className="line-clamp-1 text-[13px] text-fg-secondary">
            <Highlight text={item.snippet} term={term} />
          </span>
        )}
        <span className="truncate text-xs text-fg-secondary">
          {[item.meta, item.kind !== 'project' && item.projectName].filter(Boolean).join(' · ')}
        </span>
      </span>
    </>
  );
  return (
    <li className="relative border-b border-border">
      {selected && (
        <span aria-hidden="true" className="absolute inset-y-0 left-0 w-0.5 bg-accent" />
      )}
      <Link
        href={item.href}
        data-result-id={item.id}
        aria-current={selected ? 'true' : undefined}
        onClick={(e) => {
          // Wide screens: a click shows the result in the preview pane; a double
          // click (or the pane's Open button) opens it. Cmd/Ctrl-click still opens a tab.
          if (!previewing || e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
          e.preventDefault();
          onSelect();
        }}
        onDoubleClick={previewing ? onOpen : undefined}
        className={cn(
          'flex w-full items-start gap-3 px-4 py-2.5 transition-colors duration-fast ease-standard focus-ring-inset',
          selected ? 'bg-layer-selected' : 'hover:bg-layer-hover',
        )}
      >
        {body}
      </Link>
    </li>
  );
}

function ResultGroup({
  kind,
  count,
  children,
}: {
  kind: ResultKind;
  count: number;
  children: React.ReactNode;
}) {
  const id = `results-${kind}`;
  return (
    <section aria-labelledby={id}>
      <h3
        id={id}
        className="sticky top-0 z-[1] flex h-8 items-center gap-2 border-b border-border bg-canvas px-4 text-xs font-medium text-fg-secondary"
      >
        {KIND_LABELS[kind].many}
        <span className="font-mono text-xs">{count}</span>
      </h3>
      <ul role="list">{children}</ul>
    </section>
  );
}

/**
 * The results view (option C): filters on the left, results in the middle,
 * the selected result in context on the right. Also shows "See all" lists
 * (`browseTitle`), which have no search term.
 */
export function ResultsView({
  items,
  term,
  browseTitle,
  filters,
  onFiltersChange,
  onPick,
}: {
  items: ResultItem[];
  term: string;
  /** Set for a "See all" list, e.g. "All insights". */
  browseTitle?: string;
  filters: ResultFilters;
  onFiltersChange: (next: ResultFilters) => void;
  /** A result was picked (shown or opened): the search was useful, keep it in Recent. */
  onPick?: () => void;
}) {
  const router = useRouter();
  const wide = useMediaQuery('(min-width: 1280px)');
  const [showFilters, setShowFilters] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const listRef = useRef<HTMLDivElement>(null);

  // Dates only for search hits that didn't bring one, and only once a date filter is set.
  const missing = useMemo(() => {
    const ids: Partial<Record<ResultKind, string[]>> = {};
    for (const i of items) if (!i.createdAt) (ids[i.kind] ??= []).push(i.id);
    return ids;
  }, [items]);
  const needDates = filters.date !== 'any' && Object.keys(missing).length > 0;
  const dates = useCreatedDates(missing, needDates);

  const shown = useMemo(
    () => applyFilters(items, filters, dates.data ?? {}),
    [items, filters, dates.data],
  );
  const selected = shown.find((i) => i.id === selectedId) ?? shown[0] ?? null;
  const active = activeFilterCount(filters);

  const row = (item: ResultItem) => (
    <ResultRow
      key={`${item.kind}-${item.id}`}
      item={item}
      term={term}
      selected={wide && item.id === selected?.id}
      previewing={wide}
      onSelect={() => {
        onPick?.();
        setSelectedId(item.id);
      }}
      onOpen={() => {
        onPick?.();
        router.push(item.href);
      }}
    />
  );

  const move = (delta: number) => {
    if (!selected) return;
    const next = shown[shown.indexOf(selected) + delta];
    if (!next) return;
    setSelectedId(next.id);
    listRef.current?.querySelector<HTMLElement>(`[data-result-id="${next.id}"]`)?.focus();
  };

  return (
    <div className="flex min-h-0 flex-1">
      <aside
        aria-label="Filters"
        className={cn(
          'w-56 shrink-0 overflow-y-auto border-r border-border',
          showFilters ? 'block' : 'hidden lg:block',
        )}
      >
        <Filters items={items} filters={filters} onChange={onFiltersChange} />
      </aside>

      <section aria-label="Results" className="flex min-w-0 flex-1 flex-col border-r border-border">
        <div className="flex h-9 shrink-0 items-center gap-2 border-b border-border px-4">
          {browseTitle && (
            <Link
              href={ROUTES.research()}
              className="inline-flex items-center gap-1 rounded-xs text-xs text-fg-secondary hover:text-fg focus-ring"
            >
              <ArrowLeft size={12} aria-hidden="true" />
              Research
            </Link>
          )}
          <h2 className="text-xs font-medium text-fg">
            {browseTitle ?? 'Results'}
            <span className="ml-2 font-mono text-fg-secondary">
              {shown.length}
              {shown.length !== items.length && ` of ${items.length}`}
            </span>
          </h2>
          <Button
            variant="ghost"
            size="sm"
            leadingIcon={SlidersHorizontal}
            onClick={() => setShowFilters((v) => !v)}
            aria-expanded={showFilters}
            className="ml-auto lg:hidden"
          >
            Filters{active ? ` (${active})` : ''}
          </Button>
        </div>
        {shown.length === 0 ? (
          <div className="flex flex-col items-start gap-2 p-4 text-[13px] text-fg-secondary">
            {needDates && dates.isLoading ? (
              <p role="status">Checking dates…</p>
            ) : (
              <>
                <p>No results match these filters.</p>
                <Button variant="secondary" size="sm" onClick={() => onFiltersChange(NO_FILTERS)}>
                  Clear filters
                </Button>
              </>
            )}
          </div>
        ) : (
          <div
            ref={listRef}
            className="min-h-0 flex-1 overflow-y-auto"
            onKeyDown={(e) => {
              if (!wide) return;
              if (e.key === 'ArrowDown' || e.key === 'j') {
                e.preventDefault();
                move(1);
              } else if (e.key === 'ArrowUp' || e.key === 'k') {
                e.preventDefault();
                move(-1);
              }
            }}
          >
            {browseTitle ? (
              <ul role="list">{shown.map(row)}</ul>
            ) : (
              RESULT_KINDS.map((kind) => {
                const group = shown.filter((i) => i.kind === kind);
                return group.length ? (
                  <ResultGroup key={kind} kind={kind} count={group.length}>
                    {group.map(row)}
                  </ResultGroup>
                ) : null;
              })
            )}
          </div>
        )}
      </section>

      {wide && (
        <aside aria-label="Preview" className="w-[400px] shrink-0 overflow-y-auto">
          <ResultPreview key={selected?.id ?? 'none'} item={selected} term={term} />
        </aside>
      )}
    </div>
  );
}

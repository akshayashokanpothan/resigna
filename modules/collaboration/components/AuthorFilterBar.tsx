'use client';

import { cn } from '@/shared/utils/cn';
import { useAuthorFilterStore } from '@/stores/author-filter.store';
import { colorForUser, countByAuthor } from '../domain/people';
import { useProjectPeople } from '../hooks/use-collaboration';
import type { AuthorFilter } from '../types/collaboration.types';

interface Authored {
  createdBy?: string | null;
  origin?: string | null;
}

/** The current author filter for a project (Everyone by default). */
export function useAuthorFilter(projectId: string): [AuthorFilter, (f: AuthorFilter) => void] {
  const value = useAuthorFilterStore((s) => s.byProject[projectId]) ?? 'everyone';
  const set = useAuthorFilterStore((s) => s.set);
  return [value, (f) => set(projectId, f)];
}

/**
 * Chips that narrow a list to one person's work. Nothing is hidden for good: "Everyone" is the
 * shared, mixed view. Only shows when more than one person works in the project.
 */
export function AuthorFilterBar({
  projectId,
  items,
  className,
}: {
  projectId: string;
  items: Authored[];
  className?: string;
}) {
  const { people, me } = useProjectPeople(projectId);
  const [filter, setFilter] = useAuthorFilter(projectId);
  if (people.length < 2) return null;
  const counts = countByAuthor(items);
  const aiCount = items.filter((i) => i.origin === 'ai').length;
  const others = people.filter((p) => p.userId !== me);

  const chip = (id: AuthorFilter, label: string, color: string | null, count?: number) => (
    <button
      key={id}
      type="button"
      aria-pressed={filter === id}
      onClick={() => setFilter(id)}
      className={cn(
        'inline-flex h-7 items-center gap-1.5 rounded-pill border px-3 type-caption focus-ring',
        filter === id
          ? 'border-accent bg-accent-subtle text-fg'
          : 'border-border text-fg-secondary hover:bg-layer-hover',
      )}
    >
      {color && (
        <span
          aria-hidden="true"
          className="size-2 rounded-full"
          style={{ backgroundColor: color }}
        />
      )}
      {label}
      {count !== undefined && <span className="text-fg-muted">{count}</span>}
    </button>
  );

  return (
    <div
      role="group"
      aria-label="Show work by"
      className={cn('flex flex-wrap items-center gap-2', className)}
    >
      {chip('everyone', 'Everyone', null, items.length)}
      {me && chip('me', 'Just me', colorForUser(me, people), counts.get(me) ?? 0)}
      {others.map((p) =>
        chip(p.userId, p.name, colorForUser(p.userId, people), counts.get(p.userId) ?? 0),
      )}
      {aiCount > 0 && chip('ai', 'AI suggestions', colorForUser(null, people), aiCount)}
    </div>
  );
}

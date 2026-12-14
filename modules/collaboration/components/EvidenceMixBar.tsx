'use client';

import { colorForUser, countByAuthor, personName } from '../domain/people';
import { useProjectPeople } from '../hooks/use-collaboration';

interface Authored {
  createdBy?: string | null;
  origin?: string | null;
}

/** How much of a set of quotes (or a theme) each person contributed. Hidden for one-person work. */
export function EvidenceMixBar({ projectId, items }: { projectId: string; items: Authored[] }) {
  const { people, me } = useProjectPeople(projectId);
  const counts = countByAuthor(items);
  const entries = [...counts.entries()].filter(([, n]) => n > 0);
  if (items.length === 0 || entries.length < 2) return null;
  return (
    <div className="flex flex-col gap-1.5" role="group" aria-label="Who contributed this evidence">
      <div className="flex h-2 overflow-hidden rounded-pill bg-layer-hover">
        {entries.map(([id, n]) => (
          <span
            key={id ?? 'nobody'}
            title={`${id ? personName(id, people) : 'Imported'}: ${n}`}
            style={{
              width: `${(n / items.length) * 100}%`,
              backgroundColor: colorForUser(id, people),
            }}
          />
        ))}
      </div>
      <ul className="flex flex-wrap gap-x-3 gap-y-1 type-caption text-fg-secondary" role="list">
        {entries.map(([id, n]) => (
          <li key={id ?? 'nobody'} className="inline-flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className="size-2 rounded-full"
              style={{ backgroundColor: colorForUser(id, people) }}
            />
            {id ? (id === me ? 'You' : personName(id, people)) : 'Imported'} {n}
          </li>
        ))}
      </ul>
    </div>
  );
}

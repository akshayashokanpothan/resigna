'use client';

import Link from 'next/link';
import { Badge } from '@/shared/components/Badge';
import { ROUTES } from '@/shared/constants/routes';
import { accessLabel } from '../domain/people';
import { useMyGuestProjects } from '../hooks/use-collaboration';

const TONE = { ok: 'success', soon: 'warning', ended: 'danger', none: 'neutral' } as const;

/** Projects other workspaces shared with this person as a guest. Renders nothing when there are none. */
export function SharedWithYou() {
  const { data } = useMyGuestProjects();
  if (!data || data.length === 0) return null;
  return (
    <section aria-labelledby="shared-with-you" className="px-4 pt-4">
      <h2 id="shared-with-you" className="mb-2 type-label uppercase text-fg-secondary">
        Shared with you
      </h2>
      <ul role="list" className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {data.map((p) => {
          const label = accessLabel(p.expiresAt);
          return (
            <li key={p.projectId}>
              <Link
                href={ROUTES.project(p.projectId)}
                className="flex flex-col gap-1.5 rounded-card border border-border bg-surface p-3 hover:bg-layer-hover focus-ring"
              >
                <span className="text-[13px] font-medium text-fg">{p.projectName}</span>
                <span className="type-caption text-fg-secondary">from {p.workspaceName}</span>
                <span className="flex flex-wrap gap-1.5">
                  <Badge>{p.role === 'editor' ? 'Editor' : 'Viewer'}</Badge>
                  <Badge tone={TONE[label.tone]}>{label.text}</Badge>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

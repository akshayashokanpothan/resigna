'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ChevronDown, ChevronRight } from '@/shared/icons';
import { Badge } from '@/shared/components/Badge';
import { Dialog } from '@/shared/components/Dialog';
import { SignalTrace } from '@/shared/components/SignalTrace';
import { ROUTES } from '@/shared/constants/routes';
import { useRelated } from '../hooks/use-related';
import type { RelatedItem } from '../types/knowledge.types';

interface RelatedListProps {
  kind: 'theme' | 'insight';
  id: string;
  /** The project the item is in, so the list can say "This project". */
  projectId: string;
  enabled?: boolean;
}

/**
 * Themes and insights elsewhere in the workspace that talk about the same
 * things: in this project's other studies and in other projects. Each says
 * where it is and which words it shares, and links there.
 */
export function RelatedList({ kind, id, projectId, enabled = true }: RelatedListProps) {
  const related = useRelated(kind, id, enabled);
  if (related.isPending)
    return (
      <p className="flex items-center gap-2 type-body-sm text-fg-secondary">
        <SignalTrace size="sm" decorative />
        Looking across your studies and projects…
      </p>
    );
  if (related.isError)
    return <p className="type-body-sm text-danger-text">Couldn’t look for related research.</p>;
  if (!related.data.length)
    return (
      <p className="type-body-sm text-fg-secondary">
        Nothing related yet in your other studies and projects.
      </p>
    );
  return (
    <ul aria-label="Related research" className="flex flex-col gap-2">
      {related.data.map((r) => (
        <RelatedRow key={`${r.kind}:${r.id}`} item={r} projectId={projectId} />
      ))}
    </ul>
  );
}

function RelatedRow({ item: r, projectId }: { item: RelatedItem; projectId: string }) {
  const where = [r.projectId === projectId ? 'This project' : r.projectName, r.studyTitle]
    .filter(Boolean)
    .join(' · ');
  return (
    <li aria-label={`Related ${r.kind}: ${r.label}`}>
      <Link
        href={`${ROUTES.project(r.projectId, r.kind === 'theme' ? 'themes' : 'insights')}#${r.kind}-${r.id}`}
        className="flex flex-col gap-1 rounded-control border border-border bg-surface px-3 py-2 hover:border-border-strong focus-ring"
      >
        <span className="flex items-center gap-2">
          <Badge tone="neutral">{r.kind === 'theme' ? 'Theme' : 'Insight'}</Badge>
          <span className="type-caption text-fg-muted">{where}</span>
        </span>
        <span className="type-body-sm text-fg line-clamp-2">{r.label}</span>
        {r.sharedWords.length > 0 && (
          <span className="type-caption text-fg-secondary">
            Both mention{' '}
            {r.sharedWords
              .slice(0, 5)
              .map((w) => `“${w}”`)
              .join(', ')}
          </span>
        )}
      </Link>
    </li>
  );
}

/** A "Related elsewhere" disclosure that looks only once it's opened. */
export function RelatedDisclosure(props: Omit<RelatedListProps, 'enabled'>) {
  const [open, setOpen] = useState(false);
  return (
    <div className="flex flex-col gap-1.5">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="flex items-center gap-1 self-start rounded-xs type-label text-accent-text hover:underline focus-ring"
      >
        {open ? (
          <ChevronDown size={14} aria-hidden="true" />
        ) : (
          <ChevronRight size={14} aria-hidden="true" />
        )}
        Related elsewhere
      </button>
      {open && (
        <div className="border-l-2 border-border pl-3">
          <RelatedList {...props} />
        </div>
      )}
    </div>
  );
}

/** The same list in a dialog, for a theme column. */
export function RelatedDialog({
  open,
  onClose,
  name,
  ...props
}: Omit<RelatedListProps, 'enabled'> & { open: boolean; onClose: () => void; name: string }) {
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={`Related to “${name}”`}
      description="Themes and insights in your other studies and projects that share words with this one."
    >
      <RelatedList {...props} enabled={open} />
    </Dialog>
  );
}

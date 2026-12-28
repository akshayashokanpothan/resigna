'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ClipboardPaste, FileText, Lock, Pencil, Trash2 } from '@/shared/icons';
import { Badge } from '@/shared/components/Badge';
import { ConfirmDeleteDialog } from '@/shared/components/ConfirmDeleteDialog';
import { IconButton } from '@/shared/components/IconButton';
import { ROUTES } from '@/shared/constants/routes';
import { cn } from '@/shared/utils/cn';
import {
  formatBytes,
  formatDay,
  SOURCE_STATUS_META,
  SOURCE_TYPE_LABELS,
} from '../domain/research.domain';
import { useDeleteSource, usePrefetchSource } from '../hooks/use-research';
import { EditSourceDialog } from './EditSourceDialog';
import type { Participant, ResearchSourceSummary, Study } from '../types/research.types';

interface SourceListProps {
  sources: ResearchSourceSummary[];
  participants: Participant[];
  /** When given, each row names its study (used on the project-wide list). */
  studies?: Study[];
  /** Archived projects can't be changed, so no row actions. */
  readOnly?: boolean;
}

export function SourceList({ sources, participants, studies, readOnly = false }: SourceListProps) {
  const participantLabel = (id: string | null) =>
    id ? participants.find((p) => p.id === id)?.label : undefined;
  const studyTitle = (id: string) => studies?.find((s) => s.id === id)?.title;
  const prefetchSource = usePrefetchSource();
  const [editing, setEditing] = useState<ResearchSourceSummary | null>(null);
  const [deleting, setDeleting] = useState<ResearchSourceSummary | null>(null);
  const deleteSource = useDeleteSource(sources[0]?.projectId ?? '');

  return (
    <>
      <ul role="list" aria-label="Sources" className="flex flex-col">
        {sources.map((source) => {
          const status = SOURCE_STATUS_META[source.status];
          const Icon = source.inputMethod === 'paste' ? ClipboardPaste : FileText;
          const participant = participantLabel(source.participantId);
          const study = studyTitle(source.studyId);
          return (
            <li key={source.id} className="group relative border-b border-border">
              <Link
                href={ROUTES.source(source.projectId, source.id)}
                onPointerEnter={() => prefetchSource(source.projectId, source.id)}
                onFocus={() => prefetchSource(source.projectId, source.id)}
                className={cn(
                  'flex h-11 items-center gap-3 px-4 transition-[background-color,padding] duration-fast ease-standard',
                  // Leave room for the hover actions so they never sit on top of the text.
                  !readOnly && 'group-focus-within:pr-24 group-hover:pr-24',
                  'hover:bg-layer-hover focus-ring-inset',
                )}
              >
                <Icon size={15} aria-hidden="true" className="shrink-0 text-fg-secondary" />
                <span className="min-w-32 shrink truncate text-[13px] font-medium text-fg">
                  {source.title}
                </span>
                {source.isSensitive && (
                  <Badge tone="warning" className="shrink-0">
                    <Lock size={10} aria-hidden="true" />
                    Sensitive
                  </Badge>
                )}
                <span className="ml-auto flex min-w-0 items-center justify-end gap-3 overflow-hidden whitespace-nowrap text-xs text-fg-secondary">
                  <span className="max-md:hidden">{SOURCE_TYPE_LABELS[source.sourceType]}</span>
                  {participant && <span className="font-mono">{participant}</span>}
                  {study && <span className="max-w-40 truncate max-lg:hidden">{study}</span>}
                  {source.originalFilename && (
                    <span className="max-w-48 truncate max-xl:hidden">
                      {source.originalFilename} · {formatBytes(source.sizeBytes)}
                    </span>
                  )}
                  {source.conductedAt && (
                    <span className="w-20 text-right max-sm:hidden">
                      {formatDay(source.conductedAt)}
                    </span>
                  )}
                </span>
                <Badge tone={status.tone} dot className="shrink-0">
                  {status.label}
                </Badge>
              </Link>
              {!readOnly && (
                <div className="absolute inset-y-0 right-2 flex items-center gap-0.5 rounded-control bg-layer-hover px-1 opacity-0 transition-opacity duration-fast group-focus-within:opacity-100 group-hover:opacity-100">
                  <IconButton
                    icon={Pencil}
                    label={`Edit details of ${source.title}`}
                    size="sm"
                    onClick={() => setEditing(source)}
                  />
                  <IconButton
                    icon={Trash2}
                    label={`Delete ${source.title}`}
                    size="sm"
                    onClick={() => setDeleting(source)}
                  />
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {editing && (
        <EditSourceDialog
          source={editing}
          participants={participants}
          open
          onClose={() => setEditing(null)}
        />
      )}
      <ConfirmDeleteDialog
        open={!!deleting}
        title={`Delete “${deleting?.title ?? ''}”?`}
        description={`This deletes the source${deleting?.originalFilename ? ', its uploaded file' : ''} and any evidence taken from it. You can't undo this.`}
        confirmLabel="Delete source"
        isPending={deleteSource.isPending}
        onClose={() => setDeleting(null)}
        onConfirm={async () => {
          if (!deleting) return;
          try {
            await deleteSource.mutateAsync(deleting.id);
            setDeleting(null);
          } catch {
            // The mutation shows the error.
          }
        }}
      />
    </>
  );
}

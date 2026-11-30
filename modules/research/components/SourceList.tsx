'use client';

import Link from 'next/link';
import { ClipboardPaste, FileText, Lock } from 'lucide-react';
import { Badge } from '@/shared/components/Badge';
import { ROUTES } from '@/shared/constants/routes';
import { cn } from '@/shared/utils/cn';
import {
  formatBytes,
  formatDay,
  SOURCE_STATUS_META,
  SOURCE_TYPE_LABELS,
} from '../domain/research.domain';
import { usePrefetchSource } from '../hooks/use-research';
import type { Participant, ResearchSourceSummary, Study } from '../types/research.types';

interface SourceListProps {
  sources: ResearchSourceSummary[];
  participants: Participant[];
  /** When given, each row names its study (used on the project-wide list). */
  studies?: Study[];
}

export function SourceList({ sources, participants, studies }: SourceListProps) {
  const participantLabel = (id: string | null) =>
    id ? participants.find((p) => p.id === id)?.label : undefined;
  const studyTitle = (id: string) => studies?.find((s) => s.id === id)?.title;
  const prefetchSource = usePrefetchSource();

  return (
    <ul role="list" aria-label="Sources" className="flex flex-col">
      {sources.map((source) => {
        const status = SOURCE_STATUS_META[source.status];
        const Icon = source.inputMethod === 'paste' ? ClipboardPaste : FileText;
        const participant = participantLabel(source.participantId);
        const study = studyTitle(source.studyId);
        return (
          <li key={source.id} className="border-b border-border">
            <Link
              href={ROUTES.source(source.projectId, source.id)}
              onPointerEnter={() => prefetchSource(source.projectId, source.id)}
              onFocus={() => prefetchSource(source.projectId, source.id)}
              className={cn(
                'flex h-11 items-center gap-3 px-4 transition-colors duration-fast ease-standard',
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
          </li>
        );
      })}
    </ul>
  );
}

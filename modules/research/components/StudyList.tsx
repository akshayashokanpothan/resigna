'use client';

import Link from 'next/link';
import { CalendarRange, FlaskConical } from '@/shared/icons';
import { Badge } from '@/shared/components/Badge';
import { ROUTES } from '@/shared/constants/routes';
import { cn } from '@/shared/utils/cn';
import { formatRelativeDate } from '@/shared/utils/format';
import { formatDay, STUDY_METHOD_LABELS, STUDY_STATUS_META } from '../domain/research.domain';
import { usePrefetchStudy } from '../hooks/use-research';
import type { ResearchSourceSummary, Study } from '../types/research.types';

export function studyDateRange(study: Pick<Study, 'startsOn' | 'endsOn'>): string | null {
  if (study.startsOn && study.endsOn)
    return `${formatDay(study.startsOn)} – ${formatDay(study.endsOn)}`;
  if (study.startsOn) return `From ${formatDay(study.startsOn)}`;
  if (study.endsOn) return `Until ${formatDay(study.endsOn)}`;
  return null;
}

interface StudyListProps {
  studies: Study[];
  sources: ResearchSourceSummary[];
}

export function StudyList({ studies, sources }: StudyListProps) {
  const sourceCount = (studyId: string) => sources.filter((s) => s.studyId === studyId).length;
  const prefetchStudy = usePrefetchStudy();

  return (
    <ul role="list" aria-label="Studies" className="flex flex-col">
      {studies.map((study) => {
        const status = STUDY_STATUS_META[study.status];
        const range = studyDateRange(study);
        const count = sourceCount(study.id);
        return (
          <li key={study.id} className="border-b border-border">
            <Link
              href={ROUTES.study(study.projectId, study.id)}
              onPointerEnter={() => prefetchStudy(study.projectId, study.id)}
              onFocus={() => prefetchStudy(study.projectId, study.id)}
              className={cn(
                'flex h-11 items-center gap-3 px-4 transition-colors duration-fast ease-standard',
                'hover:bg-layer-hover focus-ring-inset',
              )}
            >
              <FlaskConical size={15} aria-hidden="true" className="shrink-0 text-fg-secondary" />
              <span className="min-w-32 shrink-0 truncate text-[13px] font-medium text-fg">
                {study.title}
              </span>
              {study.goal && (
                <span className="hidden min-w-0 truncate text-[13px] text-fg-secondary lg:block">
                  {study.goal}
                </span>
              )}
              <span className="ml-auto flex shrink-0 items-center gap-3 text-xs text-fg-secondary">
                {study.methods.length > 0 && (
                  <span className="max-md:hidden">
                    {study.methods.map((m) => STUDY_METHOD_LABELS[m]).join(', ')}
                  </span>
                )}
                {range && (
                  <span className="inline-flex items-center gap-1 max-lg:hidden">
                    <CalendarRange size={12} aria-hidden="true" />
                    {range}
                  </span>
                )}
                <span className="w-16 text-right tabular-nums">
                  {count} {count === 1 ? 'source' : 'sources'}
                </span>
                <Badge tone={status.tone} dot>
                  {status.label}
                </Badge>
                <span className="w-20 text-right max-sm:hidden">
                  {formatRelativeDate(study.updatedAt)}
                </span>
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

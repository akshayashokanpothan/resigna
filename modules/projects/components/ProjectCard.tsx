import Link from 'next/link';
import { formatDate, formatRelativeDate } from '@/shared/utils/format';
import { ROUTES } from '@/shared/constants/routes';
import { cn } from '@/shared/utils/cn';
import { Badge } from '@/shared/components/Badge';
import type { Project } from '../types/project.types';

/** Shared by the column header and each row so they always line up. */
export const PROJECT_ROW_GRID =
  'grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 md:grid-cols-[minmax(0,1fr)_96px_112px_96px]';

interface ProjectCardProps {
  project: Project;
  /** Called on hover, focus or touch, so the page's data can load before the click. */
  onIntent?: (project: Project) => void;
}

/** One project as a dense list row: name and description, then status, created and updated. */
export function ProjectCard({ project, onIntent }: ProjectCardProps) {
  const intent = onIntent ? () => onIntent(project) : undefined;
  const isArchived = project.status === 'archived';
  return (
    <Link
      href={ROUTES.project(project.id)}
      onPointerEnter={intent}
      onFocus={intent}
      className={cn(
        PROJECT_ROW_GRID,
        'h-11 border-b border-border px-4 transition-colors duration-fast ease-standard',
        'hover:bg-layer-hover focus-ring-inset',
      )}
    >
      <span className="flex min-w-0 items-center gap-2.5">
        <span
          aria-hidden="true"
          className="flex size-5 shrink-0 items-center justify-center rounded-xs bg-accent-subtle font-mono text-[10px] font-semibold uppercase text-accent-text"
        >
          {project.name.slice(0, 1)}
        </span>
        <span className="shrink-0 truncate text-[13px] font-medium text-fg">{project.name}</span>
        {project.description && (
          <span className="hidden min-w-0 truncate text-[13px] text-fg-secondary sm:block">
            {project.description}
          </span>
        )}
      </span>
      <span className="max-md:hidden">
        {isArchived ? (
          <Badge>Archived</Badge>
        ) : (
          <Badge tone="success" dot>
            Active
          </Badge>
        )}
      </span>
      <span className="text-xs text-fg-secondary max-md:hidden">
        {formatDate(project.createdAt, { month: 'short', day: 'numeric', year: 'numeric' })}
      </span>
      <span className="text-right text-xs text-fg-secondary md:text-left">
        {formatRelativeDate(project.updatedAt)}
      </span>
    </Link>
  );
}

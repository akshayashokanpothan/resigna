'use client';

import { useState } from 'react';
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import {
  ChevronRight,
  Compass,
  FileText,
  FlaskConical,
  Gavel,
  Layers,
  LayoutGrid,
  Lightbulb,
  MessageSquareQuote,
  Newspaper,
  Users,
} from 'lucide-react';
import { useSidebarStore } from '@/stores/sidebar.store';
import { partitionProjectsByStatus, usePrefetchProject, useProjects } from '@/modules/projects';
import type { Project } from '@/modules/projects';
import { usePrefetchProjectResearch } from '@/modules/research';
import { useFirstWorkspace } from '@/modules/workspace';
import { cn } from '@/shared/utils/cn';
import { ROUTES } from '@/shared/constants/routes';
import { SidebarSection } from './SidebarSection';

const PROJECT_VIEWS = [
  { tab: 'studies', label: 'Studies', icon: FlaskConical },
  { tab: 'sources', label: 'Sources', icon: FileText },
  { tab: 'participants', label: 'Participants', icon: Users },
  // Every step of the research flow, in the project tabs' order (E2E issue #5).
  { tab: 'observations', label: 'Observations', icon: MessageSquareQuote },
  { tab: 'themes', label: 'Themes', icon: LayoutGrid },
  { tab: 'insights', label: 'Insights', icon: Lightbulb },
  { tab: 'opportunities', label: 'Opportunities', icon: Compass },
  { tab: 'decisions', label: 'Decisions', icon: Gavel },
  { tab: 'artifacts', label: 'Artifacts', icon: Layers },
  { tab: 'findings', label: 'Findings', icon: Newspaper },
] as const;

const rowClass = cn(
  'flex h-7 w-full items-center gap-2 rounded-sm px-2 text-[13px] focus-ring',
  'transition-colors duration-fast ease-standard',
);

/** "Your projects": recent projects that expand to their views, like Linear's teams. */
export function SidebarRecentProjects() {
  const { isCollapsed } = useSidebarStore();
  const { workspace } = useFirstWorkspace();
  const { data: projects } = useProjects(workspace?.id);

  const recentProjects = partitionProjectsByStatus(projects ?? []).active.slice(0, 5);

  if (isCollapsed || recentProjects.length === 0) {
    return null;
  }

  return (
    <SidebarSection title="Your projects">
      <nav aria-label="Your projects">
        <ul className="flex flex-col gap-px" role="list">
          {recentProjects.map((project, i) => (
            <ProjectItem key={project.id} project={project} defaultOpen={i === 0} />
          ))}
        </ul>
      </nav>
    </SidebarSection>
  );
}

function ProjectItem({ project, defaultOpen }: { project: Project; defaultOpen: boolean }) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const prefetchProject = usePrefetchProject();
  const prefetchResearch = usePrefetchProjectResearch();
  const href = ROUTES.project(project.id);
  const inProject = pathname === href || pathname.startsWith(`${href}/`);
  const [open, setOpen] = useState(defaultOpen || inProject);
  const prefetch = () => {
    prefetchProject(project.id);
    prefetchResearch(project.id);
  };
  const currentTab = pathname === href ? (searchParams.get('tab') ?? 'overview') : null;

  return (
    <li>
      <div className="group flex items-center">
        <Link
          href={href}
          onPointerEnter={prefetch}
          onFocus={prefetch}
          aria-current={currentTab === 'overview' ? 'page' : undefined}
          className={cn(
            rowClass,
            'min-w-0 flex-1',
            currentTab === 'overview'
              ? 'bg-layer-selected font-medium text-fg'
              : 'text-fg-secondary hover:bg-layer-hover hover:text-fg',
          )}
        >
          <span
            aria-hidden="true"
            className="flex size-4 shrink-0 items-center justify-center rounded-xs bg-accent-subtle font-mono text-[9px] font-semibold uppercase text-accent-text"
          >
            {project.name.slice(0, 1)}
          </span>
          <span className="truncate">{project.name}</span>
        </Link>
        <button
          type="button"
          aria-expanded={open}
          aria-label={`${open ? 'Hide' : 'Show'} ${project.name} views`}
          onClick={() => setOpen((o) => !o)}
          className="flex size-6 shrink-0 items-center justify-center rounded-xs text-fg-secondary focus-ring hover:bg-layer-hover hover:text-fg"
        >
          <ChevronRight
            size={12}
            aria-hidden="true"
            className={cn('transition-transform duration-fast', open && 'rotate-90')}
          />
        </button>
      </div>
      {open && (
        <ul role="list" className="flex flex-col gap-px py-px pl-4">
          {PROJECT_VIEWS.map((view) => {
            const active = currentTab === view.tab;
            return (
              <li key={view.tab}>
                <Link
                  href={ROUTES.project(project.id, view.tab)}
                  onPointerEnter={prefetch}
                  aria-current={active ? 'page' : undefined}
                  className={cn(
                    rowClass,
                    active
                      ? 'bg-layer-selected font-medium text-fg'
                      : 'text-fg-secondary hover:bg-layer-hover hover:text-fg',
                  )}
                >
                  <view.icon size={14} aria-hidden="true" className="shrink-0" />
                  {view.label}
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </li>
  );
}

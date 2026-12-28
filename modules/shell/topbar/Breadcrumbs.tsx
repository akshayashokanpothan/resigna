'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ChevronRight } from '@/shared/icons';
import { useProject } from '@/modules/projects';
import { useArtifact } from '@/modules/artifacts';
import { useFindingsPage } from '@/modules/findings';
import { useAgentRun } from '@/modules/agent';
import { useParticipants, useSource, useStudy } from '@/modules/research';
import { ROUTES } from '@/shared/constants/routes';

const routeLabels: Record<string, string> = {
  projects: 'Projects',
  settings: 'Settings',
  research: 'Research',
  overview: 'Home',
  agent: 'R-Agent',
  knowledge: 'Knowledge',
  artifacts: 'Artifacts',
  'design-system': 'Design system',
};

export function Breadcrumbs() {
  const pathname = usePathname();
  const segments = pathname.split('/').filter(Boolean);
  // On /projects/[id]/…, show the project's name instead of its id.
  const projectId = segments[0] === 'projects' ? segments[1] : undefined;
  const { data: project } = useProject(projectId);
  // /projects/[id]/studies/[studyId] and /projects/[id]/sources/[sourceId]
  const child = projectId ? segments[2] : undefined;
  const childId = segments[3];
  const { data: study } = useStudy(projectId ?? '', child === 'studies' ? childId : undefined);
  const { data: source } = useSource(projectId ?? '', child === 'sources' ? childId : undefined);
  const { data: sourceStudy } = useStudy(projectId ?? '', source?.studyId);
  const { data: participants } = useParticipants(
    child === 'participants' && projectId ? projectId : '',
  );
  const participant = participants?.find((p) => p.id === childId);
  const { data: artifact } = useArtifact(
    projectId ?? '',
    child === 'artifacts' ? childId : undefined,
  );

  const { data: findingsPage } = useFindingsPage(
    projectId ?? '',
    child === 'findings' ? (childId ?? '') : '',
  );

  // /agent/runs/new and /agent/runs/[runId]
  const runId = segments[0] === 'agent' && segments[1] === 'runs' ? segments[2] : undefined;
  const isPlan = runId === 'new';
  const { data: run } = useAgentRun(runId && !isPlan ? runId : undefined);

  if (pathname === ROUTES.home) {
    return null;
  }

  const crumbs: { href: string; label: string }[] = [];
  if (runId) {
    crumbs.push({ href: ROUTES.agent(), label: 'R-Agent' });
    crumbs.push({ href: pathname, label: isPlan ? 'New run' : (run?.studyTitle ?? 'Run') });
  } else if (projectId && child === 'participants' && childId) {
    crumbs.push({ href: ROUTES.projects, label: 'Projects' });
    crumbs.push({ href: ROUTES.project(projectId), label: project?.name ?? 'Project' });
    crumbs.push({ href: ROUTES.project(projectId, 'participants'), label: 'Participants' });
    crumbs.push({ href: pathname, label: participant?.label ?? 'Participant' });
  } else if (projectId && child === 'artifacts' && childId) {
    crumbs.push({ href: ROUTES.projects, label: 'Projects' });
    crumbs.push({ href: ROUTES.project(projectId), label: project?.name ?? 'Project' });
    crumbs.push({ href: ROUTES.project(projectId, 'artifacts'), label: 'Artifacts' });
    crumbs.push({ href: pathname, label: artifact?.title ?? 'Artifact' });
  } else if (projectId && child === 'findings' && childId) {
    crumbs.push({ href: ROUTES.projects, label: 'Projects' });
    crumbs.push({ href: ROUTES.project(projectId), label: project?.name ?? 'Project' });
    crumbs.push({ href: ROUTES.project(projectId, 'findings'), label: 'Findings' });
    crumbs.push({ href: pathname, label: findingsPage?.title ?? 'Findings page' });
  } else if (projectId && (child === 'studies' || child === 'sources') && childId) {
    crumbs.push({ href: ROUTES.projects, label: 'Projects' });
    crumbs.push({ href: ROUTES.project(projectId), label: project?.name ?? 'Project' });
    if (child === 'studies') {
      crumbs.push({ href: pathname, label: study?.title ?? 'Study' });
    } else {
      if (sourceStudy) {
        crumbs.push({ href: ROUTES.study(projectId, sourceStudy.id), label: sourceStudy.title });
      }
      crumbs.push({ href: pathname, label: source?.title ?? 'Source' });
    }
  } else {
    segments.forEach((segment, index) => {
      crumbs.push({
        href: `/${segments.slice(0, index + 1).join('/')}`,
        label:
          index === 1 && segment === projectId
            ? (project?.name ?? 'Project')
            : (routeLabels[segment] ?? segment),
      });
    });
  }

  return (
    <nav aria-label="Breadcrumb">
      <ol className="flex min-w-0 items-center gap-1" role="list">
        {crumbs.map((crumb, index) => {
          const isLast = index === crumbs.length - 1;
          return (
            <li key={`${crumb.href}-${index}`} className="flex min-w-0 items-center gap-1">
              {index > 0 && (
                <ChevronRight size={12} className="shrink-0 text-fg-secondary" aria-hidden="true" />
              )}
              {isLast ? (
                <span aria-current="page" className="truncate text-[13px] font-medium text-fg">
                  {crumb.label}
                </span>
              ) : (
                <Link
                  href={crumb.href}
                  className="truncate rounded-xs text-[13px] text-fg-secondary transition-colors hover:text-fg focus-ring"
                >
                  {crumb.label}
                </Link>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

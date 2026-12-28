import {
  FileText,
  FolderKanban,
  House,
  BotMessageSquare,
  Layers,
  Settings,
  type LucideIcon,
} from '@/shared/icons';
import { ROUTES } from '@/shared/constants/routes';

export interface NavItem {
  id: string;
  label: string;
  href: string;
  icon: LucideIcon;
  /** What lives here. */
  description?: string;
}

/**
 * Navigation — the product vision's information architecture (§12):
 * Home (was Overview), R-Agent, Projects, Research, Participants, Insights, Knowledge, Artifacts.
 * Grouped Linear-style: personal items on top, the workspace's items in a section, and
 * Participants, Insights and Knowledge live inside projects and Research, not as top-level pages.
 */
const allNavItems: NavItem[] = [
  {
    id: 'overview',
    label: 'Home',
    href: ROUTES.overview,
    icon: House,
    description: 'Ask R-Agent, pick up where you left off and see new research signals',
  },
  {
    id: 'agent',
    label: 'R-Agent',
    href: ROUTES.agent(),
    icon: BotMessageSquare,
    description: 'Ask about your research; answers cite their quotes',
  },
  {
    id: 'projects',
    label: 'Projects',
    href: ROUTES.projects,
    icon: FolderKanban,
  },
  {
    id: 'research',
    label: 'Research',
    href: ROUTES.research(),
    icon: FileText,
    description: 'Search interviews, transcripts, notes and source material',
  },
  {
    id: 'artifacts',
    label: 'Artifacts',
    href: ROUTES.artifacts,
    icon: Layers,
    description: 'Personas, journey maps, reports and research summaries',
  },
];

const byId = (ids: string[]) => allNavItems.filter((item) => ids.includes(item.id));

export const primaryNavItems = byId(['overview', 'agent', 'research']);
export const workspaceNavItems = byId(['projects', 'artifacts']);

export const bottomNavItems: NavItem[] = [
  {
    id: 'settings',
    label: 'Settings',
    href: ROUTES.settings,
    icon: Settings,
  },
];

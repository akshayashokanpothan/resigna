import { ROUTES } from '@/shared/constants/routes';
import {
  BotMessageSquare,
  FileText,
  FolderKanban,
  House,
  Palette,
  Plus,
  Settings,
} from '@/shared/icons';

export interface CommandItem {
  id: string;
  label: string;
  group: 'navigation' | 'actions' | 'account';
  shortcut?: string;
  href?: string;
  action?: string;
  icon?: React.ComponentType<{ size?: number; className?: string }>;
}

export const commandItems: CommandItem[] = [
  // Navigation
  {
    id: 'go-home',
    label: 'Go to Home',
    group: 'navigation',
    href: ROUTES.overview,
    icon: House,
  },
  {
    id: 'ask-agent',
    label: 'Ask R-Agent',
    group: 'navigation',
    href: ROUTES.agent(),
    icon: BotMessageSquare,
    shortcut: '⌘J',
  },
  {
    id: 'go-projects',
    label: 'Go to Projects',
    group: 'navigation',
    href: ROUTES.projects,
    icon: FolderKanban,
  },
  {
    id: 'go-research',
    label: 'Search research',
    group: 'navigation',
    href: ROUTES.research(),
    icon: FileText,
  },
  {
    id: 'go-settings',
    label: 'Go to Settings',
    group: 'navigation',
    href: ROUTES.settings,
    icon: Settings,
  },
  {
    id: 'go-design-system',
    label: 'Open design system reference',
    group: 'navigation',
    href: ROUTES.designSystem,
    icon: Palette,
  },

  // Actions
  {
    id: 'new-project',
    label: 'New project',
    group: 'actions',
    action: 'new-project',
    icon: Plus,
  },

  // Account
  {
    id: 'sign-out',
    label: 'Sign out',
    group: 'account',
    action: 'sign-out',
  },
];

export const commandGroups: { id: CommandItem['group']; label: string }[] = [
  { id: 'navigation', label: 'Navigation' },
  { id: 'actions', label: 'Actions' },
  { id: 'account', label: 'Account' },
];

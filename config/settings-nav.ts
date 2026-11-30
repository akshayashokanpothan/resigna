import {
  Bell,
  Blocks,
  Building2,
  CreditCard,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  UserRound,
  Users,
  type LucideIcon,
} from 'lucide-react';

export type SettingsSectionId =
  | 'preferences'
  | 'profile'
  | 'notifications'
  | 'security'
  | 'workspace'
  | 'members'
  | 'billing'
  | 'ai'
  | 'integrations';

export interface SettingsNavItem {
  id: SettingsSectionId;
  label: string;
  icon: LucideIcon;
  /** Shown under the page title. */
  description: string;
  /** Not built yet: the page says so instead of showing controls. */
  comingSoon?: boolean;
}

export interface SettingsNavGroup {
  id: string;
  label: string;
  items: SettingsNavItem[];
}

/**
 * Settings navigation (Linear pattern): its own sidebar, grouped by who a setting affects.
 * Each section is `/settings?tab=<id>`; `/settings` opens Preferences.
 */
export const settingsNavGroups: SettingsNavGroup[] = [
  {
    id: 'personal',
    label: 'Personal',
    items: [
      {
        id: 'preferences',
        label: 'Preferences',
        icon: SlidersHorizontal,
        description: 'How Resigna looks and behaves for you, in this browser.',
      },
      {
        id: 'profile',
        label: 'Profile',
        icon: UserRound,
        description: 'Your name and the email you sign in with.',
      },
      {
        id: 'notifications',
        label: 'Notifications',
        icon: Bell,
        description: 'Emails and alerts about your research.',
        comingSoon: true,
      },
      {
        id: 'security',
        label: 'Security & access',
        icon: ShieldCheck,
        description: 'Sign-in methods, sessions and devices.',
        comingSoon: true,
      },
    ],
  },
  {
    id: 'workspace',
    label: 'Workspace',
    items: [
      {
        id: 'workspace',
        label: 'General',
        icon: Building2,
        description: 'Workspace name, URL and defaults.',
        comingSoon: true,
      },
      {
        id: 'members',
        label: 'Team',
        icon: Users,
        description: 'Invite teammates and manage who can see your research.',
        comingSoon: true,
      },
      {
        id: 'billing',
        label: 'Billing',
        icon: CreditCard,
        description: 'Your plan, usage and invoices.',
        comingSoon: true,
      },
    ],
  },
  {
    id: 'features',
    label: 'Features',
    items: [
      {
        id: 'ai',
        label: 'AI',
        icon: Sparkles,
        description: 'Whether AI may help in this workspace, what it may see, and its monthly cap.',
      },
      {
        id: 'integrations',
        label: 'Integrations',
        icon: Blocks,
        description: 'FigJam, Figma and the tools your research comes from.',
        comingSoon: true,
      },
    ],
  },
];

export const settingsNavItems = settingsNavGroups.flatMap((g) => g.items);

export const DEFAULT_SETTINGS_SECTION: SettingsSectionId = 'preferences';

/** The section for a `?tab=` value, falling back to Preferences. */
export function settingsSection(tab: string | null | undefined): SettingsNavItem {
  return (
    settingsNavItems.find((item) => item.id === tab) ??
    settingsNavItems.find((item) => item.id === DEFAULT_SETTINGS_SECTION)!
  );
}

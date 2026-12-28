import {
  Bell,
  Info,
  BookOpen,
  Blocks,
  BotMessageSquare,
  Building2,
  LifeBuoy,
  BarChart3,
  CreditCard,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  UserRound,
  Users,
  type LucideIcon,
} from '@/shared/icons';

export type SettingsSectionId =
  | 'preferences'
  | 'profile'
  | 'howto'
  | 'notifications'
  | 'security'
  | 'about'
  | 'workspace'
  | 'members'
  | 'billing'
  | 'usage'
  | 'ai'
  | 'agent'
  | 'integrations'
  | 'issues';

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
        description: 'How Resigna looks and behaves for you. Your theme follows your account.',
      },
      {
        id: 'profile',
        label: 'Profile',
        icon: UserRound,
        description: 'Your name and the email you sign in with.',
      },
      {
        id: 'howto',
        label: 'How to use',
        icon: BookOpen,
        description: 'Replay the tour or read a short guide on any feature.',
      },
      {
        id: 'issues',
        label: 'Reported issues',
        icon: LifeBuoy,
        description: 'Problems you reported in early access, with their reference numbers.',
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
      {
        id: 'about',
        label: 'About',
        icon: Info,
        description: 'Who makes Resigna, and where to read more.',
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
        description: 'Invite teammates and choose what each person can do.',
      },
      {
        id: 'billing',
        label: 'Billing',
        icon: CreditCard,
        description: 'Your plan, usage and invoices.',
      },
      {
        id: 'usage',
        label: 'Usage',
        icon: BarChart3,
        description: 'What this workspace used this month, against what its plan allows.',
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
        id: 'agent',
        label: 'R-Agent',
        icon: BotMessageSquare,
        description:
          'What it may do on its own in this workspace. Owners and admins can change this.',
      },
      {
        id: 'integrations',
        label: 'Integrations',
        icon: Blocks,
        description: 'Connect the apps you already use, and create tokens for the Resigna API.',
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

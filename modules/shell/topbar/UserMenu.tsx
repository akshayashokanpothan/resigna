'use client';

import { ArrowLeftRight, ChevronDown, LogOut, Settings, UserPlus } from '@/shared/icons';
import { useQueryClient } from '@tanstack/react-query';
import { useCurrentUser, useSignOut } from '@/modules/auth';
import { ROLE_INFO, useFirstWorkspace, useWorkspaces } from '@/modules/workspace';
import { useWorkspaceChoiceStore } from '@/stores/workspace.store';
import { ROUTES } from '@/shared/constants/routes';
import { APP_NAME } from '@/shared/constants/app.constants';
import { cn } from '@/shared/utils/cn';
import { LogoSymbol } from '@/shared/components/Logo';
import { Menu } from '@/shared/components/Menu';
import { useKeyboardShortcut } from '@/shared/hooks/use-keyboard-shortcut';

/**
 * Workspace menu at the top of the sidebar (Linear pattern): who is signed in, settings,
 * the team (a placeholder for now) and log out, with their keyboard shortcuts.
 */
export function UserMenu({ collapsed = false }: { collapsed?: boolean }) {
  const { user } = useCurrentUser();
  const { workspace } = useFirstWorkspace();
  const { data: workspaces } = useWorkspaces();
  const setActiveWorkspace = useWorkspaceChoiceStore((s) => s.setActiveWorkspaceId);
  const queryClient = useQueryClient();
  const signOut = useSignOut();
  const workspaceName = workspace?.name ?? APP_NAME;

  // Alt+Shift+Q logs out (Linear's shortcut), shown in the menu.
  useKeyboardShortcut({ key: 'q', alt: true, shift: true }, () => {
    if (user && !signOut.isPending) signOut.mutate();
  });

  return (
    <Menu
      label="Workspace and account"
      align="start"
      className="min-w-0"
      menuClassName="min-w-64"
      header={
        user && (
          <>
            <p className="truncate text-sm font-medium text-fg">{user.name ?? 'Account'}</p>
            <p className="truncate type-caption text-fg-secondary">{user.email}</p>
            {workspace && (
              <p className="mt-1 truncate type-caption text-fg-secondary">
                {workspace.name} · {ROLE_INFO[workspace.role].label}
              </p>
            )}
          </>
        )
      }
      items={[
        {
          id: 'settings',
          label: 'Settings',
          icon: Settings,
          href: ROUTES.settings,
          shortcut: 'G then S',
        },
        ...(workspaces ?? [])
          .filter((w) => w.id !== workspace?.id)
          .map((w, index) => ({
            id: `switch-${w.id}`,
            label: `Switch to ${w.name}`,
            icon: ArrowLeftRight,
            separatorBefore: index === 0,
            onSelect: () => {
              setActiveWorkspace(w.id);
              // Projects, research and settings are per workspace: reload them for the new one.
              void queryClient.invalidateQueries();
            },
          })),
        {
          id: 'members',
          label: 'Team and invitations',
          icon: UserPlus,
          href: ROUTES.settingsSection('members'),
        },
        {
          id: 'sign-out',
          label: signOut.isPending ? 'Logging out…' : 'Log out',
          icon: LogOut,
          disabled: signOut.isPending || !user,
          onSelect: () => signOut.mutate(),
          shortcut: 'Alt ⇧ Q',
          separatorBefore: true,
        },
      ]}
      trigger={(props) => (
        <button
          {...props}
          type="button"
          aria-label={`${workspaceName} workspace menu`}
          className={cn(
            'flex h-8 min-w-0 max-w-full items-center gap-2 rounded-sm px-1.5 text-[13px] font-medium text-fg focus-ring',
            'transition-colors duration-fast ease-standard hover:bg-layer-hover',
            'aria-expanded:bg-layer-selected',
          )}
        >
          <span className="flex size-5 shrink-0 items-center justify-center rounded-xs bg-surface-raised">
            <LogoSymbol size={14} title="" />
          </span>
          {!collapsed && (
            <>
              <span className="min-w-0 truncate">{workspaceName}</span>
              <ChevronDown size={12} className="shrink-0 text-fg-secondary" aria-hidden="true" />
            </>
          )}
        </button>
      )}
    />
  );
}

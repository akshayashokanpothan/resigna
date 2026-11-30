'use client';

import { BookOpen, ChevronDown, LogOut, Settings } from 'lucide-react';
import { useCurrentUser, useSignOut } from '@/modules/auth';
import { useFirstWorkspace } from '@/modules/workspace';
import { ROUTES } from '@/shared/constants/routes';
import { APP_NAME } from '@/shared/constants/app.constants';
import { cn } from '@/shared/utils/cn';
import { LogoSymbol } from '@/shared/components/Logo';
import { Menu } from '@/shared/components/Menu';

/**
 * Workspace switcher at the top of the sidebar (Linear pattern). Holds the account:
 * who is signed in, settings, the design system and sign out.
 */
export function UserMenu({ collapsed = false }: { collapsed?: boolean }) {
  const { user } = useCurrentUser();
  const { workspace } = useFirstWorkspace();
  const signOut = useSignOut();
  const workspaceName = workspace?.name ?? APP_NAME;

  return (
    <Menu
      label="Workspace and account"
      align="start"
      className="min-w-0"
      header={
        user && (
          <>
            <p className="truncate text-sm font-medium text-fg">{user.name ?? 'Account'}</p>
            <p className="truncate type-caption text-fg-secondary">{user.email}</p>
          </>
        )
      }
      items={[
        { id: 'settings', label: 'Settings', icon: Settings, href: ROUTES.settings },
        {
          id: 'design-system',
          label: 'Design system',
          icon: BookOpen,
          href: ROUTES.designSystem,
        },
        {
          id: 'sign-out',
          label: signOut.isPending ? 'Signing out…' : 'Sign out',
          icon: LogOut,
          disabled: signOut.isPending || !user,
          onSelect: () => signOut.mutate(),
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

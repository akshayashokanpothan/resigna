'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { ArrowLeftRight, ChevronLeft, LogOut, Search, type LucideIcon } from '@/shared/icons';
import { useCurrentUser, useSignOut } from '@/modules/auth';
import { toast } from '@/shared/utils/toast';
import { settingsNavGroups, settingsSection } from '@/config/settings-nav';
import { ROUTES } from '@/shared/constants/routes';
import { Tooltip } from '@/shared/components/Tooltip';
import { useSidebarCollapsed } from './sidebar-peek';
import { cn } from '@/shared/utils/cn';

const rowClass = cn(
  'group flex h-7 w-full items-center gap-2 rounded-sm px-2 text-[13px] focus-ring',
  'transition-colors duration-fast ease-standard',
);

/** One account action in the Account group: an icon and a label, icon only when collapsed. */
function AccountAction({
  icon: Icon,
  label,
  onClick,
  disabled,
  collapsed,
}: {
  icon: LucideIcon;
  label: string;
  onClick: () => void;
  disabled?: boolean;
  collapsed: boolean;
}) {
  return (
    <li>
      <Tooltip
        content={label}
        side="right"
        disabled={!collapsed}
        describesTrigger={false}
        triggerClassName="flex w-full"
      >
        <button
          type="button"
          onClick={onClick}
          disabled={disabled}
          aria-label={collapsed ? label : undefined}
          className={cn(
            rowClass,
            'text-fg-secondary hover:bg-layer-hover hover:text-fg disabled:opacity-60',
            collapsed && 'justify-center px-0',
          )}
        >
          <Icon size={15} className="shrink-0" aria-hidden="true" />
          {!collapsed && <span className="truncate">{label}</span>}
        </button>
      </Tooltip>
    </li>
  );
}

/**
 * The sidebar while Settings is open (Linear pattern): "Back to app", a filter, and the
 * settings sections grouped by who they affect. It replaces the app navigation.
 */
export function SettingsSidebarNav() {
  const isCollapsed = useSidebarCollapsed();
  const current = settingsSection(useSearchParams().get('tab')).id;
  const [filter, setFilter] = useState('');
  const term = filter.trim().toLowerCase();
  const { user } = useCurrentUser();
  const signOut = useSignOut();
  const showAccount = !term || 'account switch account log out sign out'.includes(term);

  const groups = settingsNavGroups
    .map((group) => ({
      ...group,
      items: group.items.filter(
        (item) =>
          !term ||
          item.label.toLowerCase().includes(term) ||
          item.description.toLowerCase().includes(term),
      ),
    }))
    .filter((group) => group.items.length > 0);

  return (
    <div className={cn('flex flex-col', isCollapsed ? 'items-center' : '')}>
      <Tooltip
        content="Back to app"
        side="right"
        disabled={!isCollapsed}
        describesTrigger={false}
        triggerClassName="flex w-full"
      >
        <Link
          href={ROUTES.overview}
          aria-label={isCollapsed ? 'Back to app' : undefined}
          className={cn(
            rowClass,
            'text-fg-secondary hover:bg-layer-hover hover:text-fg',
            isCollapsed && 'justify-center px-0',
          )}
        >
          <ChevronLeft size={15} className="shrink-0" aria-hidden="true" />
          {!isCollapsed && <span>Back to app</span>}
        </Link>
      </Tooltip>

      {!isCollapsed && (
        <div className="relative mt-2">
          <Search
            size={14}
            aria-hidden="true"
            className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-fg-secondary"
          />
          <label htmlFor="settings-filter" className="sr-only">
            Search settings
          </label>
          <input
            id="settings-filter"
            type="search"
            autoComplete="off"
            placeholder="Search…"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            className={cn(
              'h-8 w-full rounded-control border border-border bg-surface pl-8 pr-2 text-[13px] text-fg',
              'placeholder:text-fg-muted focus-ring',
            )}
          />
        </div>
      )}

      <nav aria-label="Settings" data-track-text className="mt-3 flex w-full flex-col gap-4">
        {groups.map((group) => (
          <div key={group.id}>
            {!isCollapsed && (
              <p className="flex h-6 items-center px-2 text-xs font-medium text-fg-secondary">
                {group.label}
              </p>
            )}
            <ul role="list" className="mt-0.5 flex flex-col gap-px">
              {group.items.map((item) => {
                const active = item.id === current;
                return (
                  <li key={item.id}>
                    <Tooltip
                      content={item.label}
                      side="right"
                      disabled={!isCollapsed}
                      describesTrigger={false}
                      triggerClassName="flex w-full"
                    >
                      <Link
                        href={ROUTES.settingsSection(item.id)}
                        aria-current={active ? 'page' : undefined}
                        aria-label={isCollapsed ? item.label : undefined}
                        className={cn(
                          rowClass,
                          isCollapsed && 'justify-center px-0',
                          active
                            ? 'bg-layer-selected font-medium text-fg'
                            : 'text-fg-secondary hover:bg-layer-hover hover:text-fg',
                        )}
                      >
                        <item.icon size={15} className="shrink-0" aria-hidden="true" />
                        {!isCollapsed && <span className="truncate">{item.label}</span>}
                      </Link>
                    </Tooltip>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
        {showAccount && (
          <div>
            {!isCollapsed && (
              <p className="flex h-6 items-center px-2 text-xs font-medium text-fg-secondary">
                Account
              </p>
            )}
            <ul role="list" className="mt-0.5 flex flex-col gap-px">
              <AccountAction
                icon={ArrowLeftRight}
                label="Switch account"
                collapsed={isCollapsed}
                onClick={() => toast.info('Switching accounts is coming soon.')}
              />
              <AccountAction
                icon={LogOut}
                label={signOut.isPending ? 'Logging out…' : 'Log out'}
                collapsed={isCollapsed}
                disabled={signOut.isPending || !user}
                onClick={() => signOut.mutate()}
              />
            </ul>
          </div>
        )}
        {groups.length === 0 && !showAccount && (
          <p className="px-2 type-body-sm text-fg-secondary">No settings match “{filter}”.</p>
        )}
      </nav>
    </div>
  );
}

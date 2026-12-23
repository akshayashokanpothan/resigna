'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { NavItem } from '@/config/navigation';
import { cn } from '@/shared/utils/cn';
import { useSidebarCollapsed } from './sidebar-peek';
import { Tooltip } from '@/shared/components/Tooltip';

interface SidebarNavItemProps {
  item: NavItem;
  /** Things there that wait for this person. */
  count?: number;
}

const rowClass = cn(
  'group relative flex h-7 w-full items-center gap-2 rounded-sm px-2 text-[13px]',
  'transition-colors duration-fast ease-standard',
);

export function SidebarNavItem({ item, count = 0 }: SidebarNavItemProps) {
  const pathname = usePathname();
  const isCollapsed = useSidebarCollapsed();
  const isActive = item.href === '/' ? pathname === item.href : pathname.startsWith(item.href);

  return (
    <Tooltip
      content={item.label}
      side="right"
      disabled={!isCollapsed}
      describesTrigger={false}
      triggerClassName="flex w-full"
    >
      <Link
        href={item.href}
        aria-current={isActive ? 'page' : undefined}
        aria-label={
          isCollapsed ? (count ? `${item.label}, ${count} waiting for you` : item.label) : undefined
        }
        className={cn(
          rowClass,
          'focus-ring',
          isCollapsed && 'justify-center px-0',
          isActive
            ? 'bg-layer-selected font-medium text-fg'
            : 'text-fg-secondary hover:bg-layer-hover hover:text-fg',
        )}
      >
        <item.icon
          size={15}
          className={cn('shrink-0', isActive ? 'text-fg' : 'text-current')}
          aria-hidden="true"
        />
        {!isCollapsed && <span className="truncate">{item.label}</span>}
        {count > 0 &&
          (isCollapsed ? (
            <span
              aria-hidden="true"
              className="absolute top-1 right-1 size-1.5 rounded-full bg-accent"
            />
          ) : (
            <span className="ml-auto inline-flex h-4 min-w-4 items-center justify-center rounded-pill bg-accent-subtle px-1 text-2xs text-accent-text">
              {count}
              <span className="sr-only"> waiting for you</span>
            </span>
          ))}
      </Link>
    </Tooltip>
  );
}

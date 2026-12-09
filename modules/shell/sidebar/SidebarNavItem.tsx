'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { NavItem } from '@/config/navigation';
import { cn } from '@/shared/utils/cn';
import { useSidebarStore } from '@/stores/sidebar.store';
import { Tooltip } from '@/shared/components/Tooltip';

interface SidebarNavItemProps {
  item: NavItem;
}

const rowClass = cn(
  'group relative flex h-7 w-full items-center gap-2 rounded-sm px-2 text-[13px]',
  'transition-colors duration-fast ease-standard',
);

export function SidebarNavItem({ item }: SidebarNavItemProps) {
  const pathname = usePathname();
  const { isCollapsed } = useSidebarStore();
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
        aria-label={isCollapsed ? item.label : undefined}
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
      </Link>
    </Tooltip>
  );
}

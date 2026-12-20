'use client';

import { primaryNavItems, workspaceNavItems } from '@/config/navigation';
import { useSidebarCollapsed } from './sidebar-peek';
import { SidebarNavItem } from './SidebarNavItem';
import { SidebarSection } from './SidebarSection';

function NavList({ items }: { items: typeof primaryNavItems }) {
  return (
    <ul role="list" className="flex flex-col gap-px">
      {items.map((item) => (
        <li key={item.id}>
          <SidebarNavItem item={item} />
        </li>
      ))}
    </ul>
  );
}

export function SidebarNav() {
  const isCollapsed = useSidebarCollapsed();
  if (isCollapsed) {
    return (
      <nav aria-label="Primary navigation" data-track-text>
        <NavList items={[...primaryNavItems, ...workspaceNavItems]} />
      </nav>
    );
  }
  return (
    <nav aria-label="Primary navigation" data-track-text>
      <NavList items={primaryNavItems} />
      <SidebarSection title="Workspace">
        <NavList items={workspaceNavItems} />
      </SidebarSection>
    </nav>
  );
}

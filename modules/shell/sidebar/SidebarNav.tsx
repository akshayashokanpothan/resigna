'use client';

import { comingSoonNavItems, primaryNavItems, workspaceNavItems } from '@/config/navigation';
import { useSidebarStore } from '@/stores/sidebar.store';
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
  const { isCollapsed } = useSidebarStore();
  if (isCollapsed) {
    return (
      <nav aria-label="Primary navigation">
        <NavList items={[...primaryNavItems, ...workspaceNavItems, ...comingSoonNavItems]} />
      </nav>
    );
  }
  return (
    <nav aria-label="Primary navigation">
      <NavList items={primaryNavItems} />
      <SidebarSection title="Workspace">
        <NavList items={workspaceNavItems} />
      </SidebarSection>
      <SidebarSection title="Coming soon" defaultOpen={false}>
        <NavList items={comingSoonNavItems} />
      </SidebarSection>
    </nav>
  );
}

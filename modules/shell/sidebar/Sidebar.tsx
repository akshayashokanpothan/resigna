'use client';

import { Suspense, useEffect, useLayoutEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { PanelLeftClose, PanelLeftOpen, Search, SquarePen } from 'lucide-react';
import { sidebarWidth, useSidebarStore } from '@/stores/sidebar.store';
import { useCommandPaletteStore } from '@/stores/command-palette.store';
import { useProjectDialogStore } from '@/stores/project-dialog.store';
import { useKeyboardShortcut } from '@/shared/hooks/use-keyboard-shortcut';
import { SidebarNav } from './SidebarNav';
import { SidebarRecentProjects } from './SidebarRecentProjects';
import { SidebarFooter } from './SidebarFooter';
import { UserMenu } from '../topbar/UserMenu';
import { cn } from '@/shared/utils/cn';
import { transition } from '@/shared/theme/motion';
import { IconButton } from '@/shared/components/IconButton';
import { useMediaQuery } from '@/shared/hooks/use-media-query';

/**
 * App sidebar, Linear-style: it sits on the canvas with no border, and the page content
 * floats beside it in a raised panel. Workspace menu, search and "new" live at the top.
 */
export function Sidebar() {
  const { isCollapsed, toggle, collapse } = useSidebarStore();
  const openPalette = useCommandPaletteStore((s) => s.open);
  const openCreateProject = useProjectDialogStore((s) => s.openCreate);
  const isNarrow = useMediaQuery('(max-width: 767px)');
  // Width only animates on a toggle, never when the saved state is restored.
  const [restored, setRestored] = useState(false);

  useKeyboardShortcut({ key: 'k', meta: true }, openPalette);

  // Restore the saved state before the first paint after hydration.
  useLayoutEffect(() => {
    void Promise.resolve(useSidebarStore.persist.rehydrate()).then(() => setRestored(true));
  }, []);

  // On small screens the full sidebar would take most of the width, so start collapsed.
  useEffect(() => {
    if (isNarrow) collapse();
  }, [isNarrow, collapse]);

  return (
    <motion.aside
      animate={{ width: sidebarWidth(isCollapsed) }}
      initial={false}
      transition={restored ? transition.default : { duration: 0 }}
      className="relative flex h-full shrink-0 flex-col overflow-hidden bg-canvas"
      aria-label="Application sidebar"
    >
      {/* Workspace + quick actions */}
      <div
        className={cn(
          'flex shrink-0 items-center gap-0.5 pt-2',
          isCollapsed ? 'flex-col px-1.5' : 'pl-2 pr-1.5',
        )}
      >
        <div className={cn('min-w-0', !isCollapsed && 'flex-1')}>
          <UserMenu collapsed={isCollapsed} />
        </div>
        <IconButton
          icon={Search}
          label="Search"
          shortcut="⌘K"
          size="sm"
          tooltipSide={isCollapsed ? 'right' : 'bottom'}
          onClick={openPalette}
          aria-keyshortcuts="Meta+K"
        />
        <IconButton
          icon={SquarePen}
          label="New project"
          size="sm"
          variant="secondary"
          tooltipSide={isCollapsed ? 'right' : 'bottom'}
          onClick={openCreateProject}
          className="border-border"
        />
      </div>

      {/* Nav content */}
      <div className="flex flex-1 flex-col overflow-y-auto overflow-x-hidden px-2 py-3">
        <SidebarNav />
        <Suspense>
          <SidebarRecentProjects />
        </Suspense>
      </div>

      {/* Footer */}
      <div className={cn('flex items-center gap-1 px-2 pb-2', isCollapsed && 'flex-col')}>
        <div className="min-w-0 flex-1">
          <SidebarFooter />
        </div>
        <IconButton
          icon={isCollapsed ? PanelLeftOpen : PanelLeftClose}
          label={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          tooltipSide="right"
          size="sm"
          onClick={toggle}
          aria-expanded={!isCollapsed}
        />
      </div>
    </motion.aside>
  );
}

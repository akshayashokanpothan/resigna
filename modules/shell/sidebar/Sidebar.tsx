'use client';

import { Suspense, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import { PanelLeftClose, PanelLeftOpen, Search, SquarePen } from '@/shared/icons';
import { sidebarWidth, useSidebarStore } from '@/stores/sidebar.store';
import { SIDEBAR_COLLAPSED_WIDTH, SIDEBAR_WIDTH } from '@/shared/constants/app.constants';
import { useCommandPaletteStore } from '@/stores/command-palette.store';
import { useProjectDialogStore } from '@/stores/project-dialog.store';
import { useKeyboardShortcut } from '@/shared/hooks/use-keyboard-shortcut';
import { SidebarPeekContext } from './sidebar-peek';
import { SidebarNav } from './SidebarNav';
import { SidebarRecentProjects } from './SidebarRecentProjects';
import { SidebarFooter } from './SidebarFooter';
import { SettingsSidebarNav } from './SettingsSidebarNav';
import { WhatsNewCard } from './WhatsNew';
import { UserMenu } from '../topbar/UserMenu';
import { useWorkspaceAccess } from '@/modules/workspace';
import { cn } from '@/shared/utils/cn';
import { transition } from '@/shared/theme/motion';
import { IconButton } from '@/shared/components/IconButton';
import { useMediaQuery } from '@/shared/hooks/use-media-query';
import { useKeySequence } from '@/shared/hooks/use-key-sequence';
import { ROUTES } from '@/shared/constants/routes';

/** Slower than a click toggle, so a hover reads as a gentle slide. */
const hoverTransition = {
  duration: 0.32,
  ease: [0.2, 0, 0.2, 1] as [number, number, number, number],
};

/**
 * App sidebar, Linear-style: it sits on the canvas with no border, and the page content
 * floats beside it in a raised panel. Workspace menu, search and "new" live at the top.
 */
export function Sidebar() {
  const { isCollapsed: pinnedCollapsed, toggle, collapse } = useSidebarStore();
  // Hovering a collapsed sidebar opens it over the page (no layout shift); leaving closes it.
  // `hovered` is the target; `shown` keeps the open layout until the closing animation ends.
  const [hovered, setHovered] = useState(false);
  const [shown, setShown] = useState(false);
  const [moving, setMoving] = useState(false);
  const hoverTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const peek = pinnedCollapsed && shown;
  const isCollapsed = pinnedCollapsed && !shown;
  const setHover = (on: boolean) => {
    clearTimeout(hoverTimer.current);
    hoverTimer.current = setTimeout(
      () => {
        setHovered(on);
        if (on) setShown(true);
      },
      on ? 150 : 250,
    );
  };
  useEffect(() => () => clearTimeout(hoverTimer.current), []);
  const openPalette = useCommandPaletteStore((s) => s.open);
  const openCreateProject = useProjectDialogStore((s) => s.openCreate);
  // Viewers (migration 0029) read research but cannot create projects.
  const { role: workspaceRole, canEdit } = useWorkspaceAccess();
  const isNarrow = useMediaQuery('(max-width: 767px)');
  // Width only animates on a toggle, never when the saved state is restored.
  const [restored, setRestored] = useState(false);

  const router = useRouter();
  const inSettings = usePathname().startsWith(ROUTES.settings);

  useKeyboardShortcut({ key: 'k', meta: true }, openPalette);
  // ⌘B / Ctrl+B pins the sidebar open or closed.
  useKeyboardShortcut({ key: 'b', meta: true }, toggle);
  // ⌘J opens R-Agent from anywhere.
  useKeyboardShortcut({ key: 'j', meta: true }, () => router.push(ROUTES.agent()));
  // G then S opens Settings (Linear's shortcut), shown in the workspace menu.
  useKeySequence(['g', 's'], () => router.push(ROUTES.settings));

  // Restore the saved state before the first paint after hydration.
  useLayoutEffect(() => {
    void Promise.resolve(useSidebarStore.persist.rehydrate()).then(() => setRestored(true));
  }, []);

  // On small screens the full sidebar would take most of the width, so start collapsed.
  useEffect(() => {
    if (isNarrow) collapse();
  }, [isNarrow, collapse]);

  return (
    <SidebarPeekContext.Provider value={peek}>
      <motion.aside
        animate={{ width: sidebarWidth(pinnedCollapsed) }}
        initial={false}
        transition={restored ? transition.default : { duration: 0 }}
        // Overflow stays visible so the workspace menu can open wider than the sidebar.
        className="relative z-20 flex h-full shrink-0 flex-col bg-canvas"
        aria-label="Application sidebar"
        onMouseEnter={() => setHover(true)}
        onMouseLeave={() => setHover(false)}
      >
        <motion.div
          className={cn(
            'flex h-full min-h-0 flex-col',
            peek && 'absolute left-0 top-0 z-30 bg-canvas shadow-xl ring-1 ring-border',
            // Labels are clipped while the panel grows or shrinks, so they reveal smoothly.
            moving && 'overflow-hidden',
          )}
          initial={false}
          animate={{
            width: peek ? (hovered ? SIDEBAR_WIDTH : SIDEBAR_COLLAPSED_WIDTH) : '100%',
          }}
          transition={peek ? hoverTransition : { duration: 0 }}
          onAnimationStart={() => setMoving(true)}
          onAnimationComplete={() => {
            setMoving(false);
            if (!hovered) setShown(false);
          }}
          data-peek={peek || undefined}
        >
          {inSettings ? (
            <div className="flex flex-1 flex-col overflow-y-auto overflow-x-hidden px-2 pt-2 pb-3">
              <Suspense>
                <SettingsSidebarNav />
              </Suspense>
            </div>
          ) : (
            <>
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
                {(canEdit || workspaceRole === null) && (
                  <IconButton
                    icon={SquarePen}
                    label="New project"
                    size="sm"
                    variant="secondary"
                    tooltipSide={isCollapsed ? 'right' : 'bottom'}
                    onClick={openCreateProject}
                    className="border-border"
                  />
                )}
              </div>

              {/* Nav content */}
              <div className="flex flex-1 flex-col overflow-y-auto overflow-x-hidden px-2 py-3">
                <SidebarNav />
                <Suspense>
                  <SidebarRecentProjects />
                </Suspense>
              </div>
            </>
          )}

          {/* Latest release, Linear's "What's new" */}
          {!isCollapsed && (
            <div className="px-2">
              <WhatsNewCard />
            </div>
          )}

          {/* Footer */}
          <div className={cn('flex items-center gap-1 px-2 pb-2', isCollapsed && 'flex-col')}>
            <div className="min-w-0 flex-1">{!inSettings && <SidebarFooter />}</div>
            <IconButton
              icon={pinnedCollapsed ? PanelLeftOpen : PanelLeftClose}
              label={pinnedCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              tooltipSide="right"
              size="sm"
              onClick={toggle}
              aria-expanded={!pinnedCollapsed}
            />
          </div>
        </motion.div>
      </motion.aside>
    </SidebarPeekContext.Provider>
  );
}

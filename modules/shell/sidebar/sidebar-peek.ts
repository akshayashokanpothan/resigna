'use client';

import { createContext, useContext } from 'react';
import { useSidebarStore } from '@/stores/sidebar.store';

/** True while a collapsed sidebar is temporarily open because the pointer is over it. */
export const SidebarPeekContext = createContext(false);

/** Whether the sidebar currently shows its icon-only form (pinned collapsed and not peeking). */
export function useSidebarCollapsed(): boolean {
  const pinned = useSidebarStore((s) => s.isCollapsed);
  const peek = useContext(SidebarPeekContext);
  return pinned && !peek;
}

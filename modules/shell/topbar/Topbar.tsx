'use client';

import { useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { Breadcrumbs } from './Breadcrumbs';

const ACTIONS_SLOT_ID = 'page-header-actions';

/**
 * Page header bar inside the content panel (Linear pattern): breadcrumbs on the left, the
 * page's own actions on the right. Pages put actions here with <PageActions>.
 */
export function Topbar() {
  return (
    <header className="flex h-11 shrink-0 items-center justify-between gap-3 border-b border-border px-4">
      <div className="flex min-w-0 items-center">
        <Breadcrumbs />
      </div>
      <div id={ACTIONS_SLOT_ID} data-track-text className="flex shrink-0 items-center gap-1" />
    </header>
  );
}

const noopSubscribe = () => () => {};

/** Renders its children into the page header bar, right-aligned. */
export function PageActions({ children }: { children: React.ReactNode }) {
  const slot = useSyncExternalStore(
    noopSubscribe,
    () => document.getElementById(ACTIONS_SLOT_ID),
    () => null,
  );
  return slot ? createPortal(children, slot) : null;
}

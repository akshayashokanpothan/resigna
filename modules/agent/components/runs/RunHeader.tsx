import type { ReactNode } from 'react';

/** The top of a run and of its plan: state, what it is about, and the actions. */
export function RunHeader({
  state,
  about,
  title,
  children,
}: {
  state: ReactNode;
  about: string;
  title: string;
  children?: ReactNode;
}) {
  return (
    <header className="flex shrink-0 flex-wrap items-start justify-between gap-x-6 gap-y-3 border-b border-border px-4 py-4 sm:px-6">
      <div className="min-w-0">
        <div className="mb-1 flex flex-wrap items-center gap-2">
          {state}
          <span className="text-xs text-fg-secondary">{about}</span>
        </div>
        <h1 className="type-heading-md text-fg">{title}</h1>
      </div>
      {children && <div className="flex flex-wrap gap-2 pt-1">{children}</div>}
    </header>
  );
}

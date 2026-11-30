import { cn } from '@/shared/utils/cn';

/**
 * Right-hand properties panel on detail pages (Linear pattern): a quiet column of labelled
 * values beside the main content. Hidden below the xl breakpoint, where the page shows
 * the key properties inline instead.
 */
export function PropertyPanel({
  label,
  children,
  className,
}: {
  /** Accessible name of the panel, e.g. "Project properties". */
  label: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <aside
      aria-label={label}
      className={cn(
        'hidden w-80 shrink-0 flex-col gap-3 overflow-y-auto border-l border-border p-3 xl:flex',
        className,
      )}
    >
      {children}
    </aside>
  );
}

export function PropertyGroup({
  title,
  children,
  action,
}: {
  title: string;
  children: React.ReactNode;
  action?: React.ReactNode;
}) {
  return (
    <section className="rounded-control border border-border bg-canvas/40 p-3">
      <div className="mb-1.5 flex items-center justify-between">
        <h2 className="text-xs font-medium text-fg-secondary">{title}</h2>
        {action}
      </div>
      <dl className="flex flex-col">{children}</dl>
    </section>
  );
}

export function PropertyRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid min-h-8 grid-cols-[96px_minmax(0,1fr)] items-center gap-2 text-[13px]">
      <dt className="text-fg-secondary">{label}</dt>
      <dd className="flex min-w-0 flex-wrap items-center gap-1.5 text-fg">{children}</dd>
    </div>
  );
}

/** A big number with a label, for progress summaries (studies, sources, insights…). */
export function PropertyStat({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5 py-1">
      <dt className="text-xs text-fg-secondary">{label}</dt>
      <dd className="font-mono text-sm text-fg tabular-nums">{value}</dd>
    </div>
  );
}

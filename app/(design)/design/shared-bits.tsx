import type { ReactNode } from 'react';
import { cn } from '@/shared/utils/cn';

/** A titled block on a Trace page. */
export function Block({
  id,
  title,
  text,
  children,
}: {
  id: string;
  title: string;
  text?: string;
  children: ReactNode;
}) {
  return (
    <section
      id={id}
      aria-labelledby={`${id}-t`}
      className="scroll-mt-20 border-t border-border pt-10"
    >
      <h2 id={`${id}-t`} className="type-heading-md">
        {title}
      </h2>
      {text && <p className="mt-1 max-w-3xl type-body text-fg-secondary">{text}</p>}
      <div className="mt-6 flex flex-col gap-6">{children}</div>
    </section>
  );
}

/** A labelled specimen frame. */
export function Frame({
  title,
  note,
  children,
  className,
}: {
  title: string;
  note?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div>
      <div className="mb-3 flex flex-wrap items-baseline gap-x-3">
        <h3 className="type-label text-fg">{title}</h3>
        {note && <p className="type-caption text-fg-secondary">{note}</p>}
      </div>
      <div className={cn('rounded-card border border-border bg-surface p-5', className)}>
        {children}
      </div>
    </div>
  );
}

/** A small caption for one state of a specimen. */
export function State({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col items-start gap-2">
      <span className="type-code text-fg-secondary">{label}</span>
      {children}
    </div>
  );
}

export function StateRow({ children }: { children: ReactNode }) {
  return <div className="flex flex-wrap items-start gap-x-8 gap-y-5">{children}</div>;
}

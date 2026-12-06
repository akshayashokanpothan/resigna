import { cn } from '@/shared/utils/cn';

/** A titled group of settings rows in one card (Linear's settings pattern). */
export function SettingsGroup({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: React.ReactNode;
}) {
  const id = `settings-${title.toLowerCase().replace(/[^a-z]+/g, '-')}`;
  return (
    <section aria-labelledby={id} className="flex flex-col gap-3">
      <div>
        <h2 id={id} className="text-[15px] font-semibold text-fg">
          {title}
        </h2>
        {description && <p className="mt-0.5 type-body-sm text-fg-secondary">{description}</p>}
      </div>
      <div className="flex flex-col divide-y divide-border rounded-card border border-border bg-surface">
        {children}
      </div>
    </section>
  );
}

/** One setting: its name and what it does on the left, the control on the right. */
export function SettingsRow({
  label,
  description,
  htmlFor,
  children,
  className,
}: {
  label: string;
  description?: React.ReactNode;
  /** The control's id, so the name labels it. */
  htmlFor?: string;
  children?: React.ReactNode;
  className?: string;
}) {
  const Label = htmlFor ? 'label' : 'p';
  return (
    <div
      className={cn(
        'flex min-h-14 items-center justify-between gap-6 px-4 py-3 max-sm:flex-col max-sm:items-start max-sm:gap-2',
        className,
      )}
    >
      <div className="min-w-0 max-sm:max-w-full">
        <Label htmlFor={htmlFor} className="block text-[13px] font-medium text-fg">
          {label}
        </Label>
        {description && <p className="mt-0.5 text-xs text-fg-secondary">{description}</p>}
      </div>
      {children && (
        <div className="flex shrink-0 items-center gap-2 max-sm:max-w-full max-sm:flex-wrap">
          {children}
        </div>
      )}
    </div>
  );
}

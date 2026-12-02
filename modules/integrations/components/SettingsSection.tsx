/** A titled group of rows in Settings → Integrations. */
export function Section({
  title,
  description,
  action,
  children,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  const id = `integrations-${title.toLowerCase().replace(/[^a-z]+/g, '-')}`;
  return (
    <section aria-labelledby={id} className="flex flex-col gap-3">
      <div className="flex items-end justify-between gap-4">
        <div>
          <h2 id={id} className="text-[15px] font-semibold text-fg">
            {title}
          </h2>
          <p className="mt-0.5 type-body-sm text-fg-secondary">{description}</p>
        </div>
        {action}
      </div>
      <div className="rounded-card border border-border bg-surface">{children}</div>
    </section>
  );
}

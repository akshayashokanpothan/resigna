import type { ReactNode } from 'react';

export function DocHeader({
  eyebrow,
  title,
  children,
}: {
  eyebrow: string;
  title: string;
  children?: ReactNode;
}) {
  return (
    <div className="mb-10 max-w-3xl">
      <p className="type-overline text-accent-text">{eyebrow}</p>
      <h1 className="mt-2 text-[32px] font-semibold leading-10 tracking-[-0.02em]">{title}</h1>
      {children && <div className="mt-3 type-body text-fg-secondary [&_p+p]:mt-3">{children}</div>}
    </div>
  );
}

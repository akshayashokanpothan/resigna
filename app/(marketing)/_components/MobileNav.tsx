'use client';

import { Menu, X } from '@/shared/icons';
import { useEffect, useId, useState } from 'react';

interface MobileNavProps {
  groups: ReadonlyArray<{ title: string; items: ReadonlyArray<{ label: string; href: string }> }>;
}

/** Hamburger menu for the marketing header on screens below md. */
export function MobileNav({ groups }: MobileNavProps) {
  const [open, setOpen] = useState(false);
  const panelId = useId();

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]);

  return (
    <div className="md:hidden">
      <button
        type="button"
        aria-label={open ? 'Close menu' : 'Open menu'}
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((v) => !v)}
        className="focus-ring inline-flex size-9 items-center justify-center rounded-control text-fg-secondary transition-colors hover:bg-layer-hover hover:text-fg"
      >
        {open ? (
          <X aria-hidden="true" className="size-5" />
        ) : (
          <Menu aria-hidden="true" className="size-5" />
        )}
      </button>
      {open ? (
        <nav
          id={panelId}
          aria-label="Menu"
          className="absolute inset-x-0 top-full border-b border-border bg-canvas px-6 py-3 shadow-[0_24px_48px_rgb(0_0_0/0.4)]"
        >
          <div className="max-h-[calc(100dvh-4rem)] overflow-y-auto pb-2">
            {groups.map((group) => (
              <div key={group.title} className="border-b border-border/60 py-3 last:border-b-0">
                <p className="font-mono text-[11px] uppercase tracking-wide text-fg-muted">
                  {group.title}
                </p>
                <ul>
                  {group.items.map((item) => (
                    <li key={item.href}>
                      <a
                        href={item.href}
                        onClick={() => setOpen(false)}
                        className="block py-2.5 text-base text-fg-secondary transition-colors hover:text-fg"
                      >
                        {item.label}
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </nav>
      ) : null}
    </div>
  );
}

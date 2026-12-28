'use client';

import { useSyncExternalStore, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useTheme } from 'next-themes';
import { Monitor, Moon, Sun } from '@/shared/icons';
import { Badge } from '@/shared/components/Badge';
import { Logo } from '@/shared/components/Logo';
import { cn } from '@/shared/utils/cn';

export const DESIGN_NAV = [
  { href: '/design', label: 'Home' },
  { href: '/design/foundations', label: 'Foundations' },
  { href: '/design/themes', label: 'Themes' },
  { href: '/design/components', label: 'Components' },
  { href: '/design/product', label: 'Product components' },
  { href: '/design/patterns', label: 'Patterns' },
  { href: '/design/brand', label: 'Brand assets' },
  { href: '/design/figma', label: 'Figma library' },
] as const;

const THEMES = [
  { value: 'light', label: 'Light', Icon: Sun },
  { value: 'dark', label: 'Dark', Icon: Moon },
  { value: 'system', label: 'System', Icon: Monitor },
] as const;

function ThemeSwitch() {
  const { theme, setTheme } = useTheme();
  // The stored theme is only known on the client; render nothing selected until then.
  const mounted = useSyncExternalStore(
    () => () => undefined,
    () => true,
    () => false,
  );
  return (
    <div
      role="radiogroup"
      aria-label="Theme"
      className="inline-flex rounded-pill border border-border bg-surface p-0.5"
    >
      {THEMES.map(({ value, label, Icon }) => {
        const on = mounted && (theme ?? 'dark') === value;
        return (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={on}
            aria-label={label}
            title={label}
            onClick={() => setTheme(value)}
            className={cn(
              'grid size-7 place-items-center rounded-pill text-fg-secondary transition-colors duration-fast focus-ring',
              on ? 'bg-layer-selected text-fg' : 'hover:text-fg',
            )}
          >
            <Icon className="size-3.5" aria-hidden="true" />
          </button>
        );
      })}
    </div>
  );
}

export function DesignShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  return (
    <div className="min-h-screen bg-canvas text-fg">
      <header className="sticky top-0 z-30 border-b border-border bg-canvas/90 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-[1280px] items-center gap-4 px-5">
          <Link href="/design" aria-label="Resigna Trace home" className="focus-ring rounded-sm">
            <Logo height={22} />
          </Link>
          <span className="hidden h-4 w-px bg-border sm:block" aria-hidden="true" />
          <span className="hidden type-label text-fg-secondary sm:block">Trace</span>
          <Badge tone="accent">v1.0</Badge>
          <div className="ml-auto flex items-center gap-3">
            <ThemeSwitch />
          </div>
        </div>
      </header>

      <div className="mx-auto flex max-w-[1280px] gap-10 px-5">
        <aside className="sticky top-14 hidden h-[calc(100vh-3.5rem)] w-52 shrink-0 py-8 md:block">
          <nav aria-label="Trace design system">
            <ul className="flex flex-col gap-0.5">
              {DESIGN_NAV.map((item) => {
                const active = pathname === item.href;
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      aria-current={active ? 'page' : undefined}
                      className={cn(
                        'block rounded-control px-3 py-1.5 text-[13px] transition-colors duration-fast focus-ring',
                        active
                          ? 'bg-layer-selected font-medium text-fg'
                          : 'text-fg-secondary hover:bg-layer-hover hover:text-fg',
                      )}
                    >
                      {item.label}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>
        </aside>

        <div className="min-w-0 flex-1 py-6 md:py-8">
          <nav
            aria-label="Design system"
            className="-mx-1 mb-6 flex gap-1 overflow-x-auto md:hidden"
          >
            {DESIGN_NAV.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                aria-current={pathname === item.href ? 'page' : undefined}
                className={cn(
                  'shrink-0 rounded-pill border px-3 py-1 text-xs focus-ring',
                  pathname === item.href
                    ? 'border-border-strong bg-layer-selected text-fg'
                    : 'border-border text-fg-secondary',
                )}
              >
                {item.label}
              </Link>
            ))}
          </nav>
          <main id="main" className="pb-16">
            {children}
          </main>
          <footer className="border-t border-border py-6 type-caption text-fg-secondary">
            Resigna Trace, the design system, v1.0 · Tokens live in{' '}
            <span className="type-code">app/globals.css</span>, components in{' '}
            <span className="type-code">shared/components</span>.
          </footer>
        </div>
      </div>
    </div>
  );
}

import { RevealObserver } from './RevealObserver';
import type { ReactNode } from 'react';
import { APP_NAME, LANDING_URL } from '@/shared/constants/app.constants';
import { ROUTES } from '@/shared/constants/routes';
import { buttonVariants } from '@/shared/components/Button';
import { Logo } from '@/shared/components/Logo';
import { cn } from '@/shared/utils/cn';
import { ChevronDown } from '@/shared/icons';
import { MobileNav } from './MobileNav';
import { HeaderActions, PrimaryCta } from './AuthLinks';

interface NavLink {
  label: string;
  path: string;
  hint?: string;
  badge?: string;
}
export interface NavGroup {
  label: string;
  links: NavLink[];
}

/** Top-level items: a dropdown group, or a plain link when it has one entry and no hint. */
export const NAV_GROUPS: readonly NavGroup[] = [
  {
    label: 'Product',
    links: [
      { label: 'Features', path: ROUTES.features, hint: 'From interview to insight' },
      {
        label: 'Integrations',
        path: ROUTES.integrationsInfo,
        hint: 'FigJam, Miro, Meet, Zoom, Teams',
      },
      { label: 'Resigna Agent', path: ROUTES.agentInfo, hint: 'Ask your research, with citations' },
      { label: 'Lens', path: ROUTES.lens, hint: 'Design quality agent', badge: 'Coming soon' },
    ],
  },
  {
    label: 'Resigna for',
    links: [
      { label: 'Teams', path: ROUTES.forTeams, hint: 'Roles, sharing and shared knowledge' },
      { label: 'Students', path: ROUTES.forStudents, hint: 'Free for coursework and portfolios' },
    ],
  },
  {
    label: 'Resources',
    links: [
      { label: 'Docs', path: ROUTES.docs, hint: 'Guides for every step' },
      { label: 'Changelog', path: ROUTES.changelog, hint: 'What shipped and when' },
      { label: 'Support', path: ROUTES.support, hint: 'Get help' },
    ],
  },
];

const TOP_LINKS = [
  { label: 'Pricing', path: ROUTES.pricing },
  { label: 'About', path: ROUTES.about },
] as const;

const FOOTER = [
  {
    title: 'Product',
    links: [
      { label: 'Features', path: ROUTES.features },
      { label: 'Integrations', path: ROUTES.integrationsInfo },
      { label: 'Resigna Agent', path: ROUTES.agentInfo },
      { label: 'Lens (coming soon)', path: ROUTES.lens },
      { label: 'Pricing', path: ROUTES.pricing },
    ],
  },
  {
    title: 'Resigna for',
    links: [
      { label: 'Teams', path: ROUTES.forTeams },
      { label: 'Students', path: ROUTES.forStudents },
    ],
  },
  {
    title: 'Resources',
    links: [
      { label: 'Docs', path: ROUTES.docs },
      { label: 'Changelog', path: ROUTES.changelog },
      { label: 'Support', path: ROUTES.support },
    ],
  },
  {
    title: 'Company',
    links: [
      { label: 'About', path: ROUTES.about },
      { label: 'Privacy', path: ROUTES.privacy },
      { label: 'Terms', path: ROUTES.terms },
    ],
  },
] as const;

const landing = (path: string) => new URL(path, LANDING_URL).href;

/**
 * Frame for the public marketing pages: top bar, dark theme and footer.
 * The marketing site is always dark (the brand's home look), whatever the app's theme is.
 */
export function MarketingShell({ children }: { children: ReactNode }) {
  return (
    <div data-theme="dark" className="min-h-screen bg-canvas text-fg">
      <header className="sticky top-0 z-30 border-b border-border/60 bg-canvas/80 backdrop-blur">
        <div className="mx-auto flex h-14 w-full max-w-[1920px] items-center gap-8 px-6 lg:px-12 xl:px-16">
          <a href={landing('/')} aria-label={`${APP_NAME} home`}>
            <Logo height={22} />
          </a>
          <nav
            aria-label="Main"
            className="ml-auto hidden items-center gap-1 text-sm text-fg-secondary md:flex"
          >
            {NAV_GROUPS.map((group) => (
              <div key={group.label} className="group relative">
                <button
                  type="button"
                  className="focus-ring flex items-center gap-1 rounded-control px-3 py-1.5 transition-colors hover:text-fg group-focus-within:text-fg group-hover:text-fg"
                >
                  {group.label}
                  <ChevronDown
                    aria-hidden="true"
                    className="size-3.5 transition-transform group-hover:rotate-180 group-focus-within:rotate-180"
                  />
                </button>
                <div className="invisible absolute left-0 top-full z-40 pt-2 opacity-0 transition-opacity duration-fast group-focus-within:visible group-focus-within:opacity-100 group-hover:visible group-hover:opacity-100">
                  <ul className="w-72 rounded-card border border-border bg-surface p-2 shadow-[0_24px_48px_rgb(0_0_0/0.45)]">
                    {group.links.map((l) => (
                      <li key={l.path}>
                        <a
                          href={landing(l.path)}
                          className="focus-ring block rounded-control px-3 py-2.5 transition-colors hover:bg-layer-hover"
                        >
                          <span className="flex items-center gap-2 text-sm font-medium text-fg">
                            {l.label}
                            {l.badge ? (
                              <span className="rounded-pill border border-accent-border px-2 py-0.5 text-[11px] font-medium text-accent-text">
                                {l.badge}
                              </span>
                            ) : null}
                          </span>
                          {l.hint ? (
                            <span className="mt-0.5 block text-xs text-fg-secondary">{l.hint}</span>
                          ) : null}
                        </a>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            ))}
            {TOP_LINKS.map((item) => (
              <a
                key={item.path}
                href={landing(item.path)}
                className="rounded-control px-3 py-1.5 transition-colors hover:text-fg"
              >
                {item.label}
              </a>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-2 md:ml-0">
            <span aria-hidden="true" className="mr-2 hidden h-5 w-px bg-border md:block" />
            <HeaderActions />
            <MobileNav
              groups={[
                ...NAV_GROUPS.map((g) => ({
                  title: g.label,
                  items: g.links.map((l) => ({ label: l.label, href: landing(l.path) })),
                })),
                {
                  title: 'Company',
                  items: TOP_LINKS.map((l) => ({ label: l.label, href: landing(l.path) })),
                },
              ]}
            />
          </div>
        </div>
      </header>
      <RevealObserver />
      {children}
      <footer className="border-t border-border/60">
        <div className="mx-auto grid w-full max-w-[1920px] gap-10 px-6 lg:px-12 xl:px-16 py-12 text-sm text-fg-secondary md:grid-cols-[1.5fr_repeat(4,1fr)]">
          <div className="space-y-3">
            <Logo height={20} />
            <p className="max-w-xs leading-6">
              Research you can trace, from every insight back to the person who said it.
            </p>
          </div>
          {FOOTER.map((col) => (
            <div key={col.title}>
              <p className="mb-3 font-medium text-fg">{col.title}</p>
              <ul className="space-y-2">
                {col.links.map((l) => (
                  <li key={l.path}>
                    <a href={landing(l.path)} className="transition-colors hover:text-fg">
                      {l.label}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <p className="mx-auto w-full max-w-[1920px] px-6 lg:px-12 xl:px-16 pb-8 type-caption text-fg-secondary">
          © {new Date().getFullYear()} {APP_NAME} from{' '}
          <a
            href="https://akshayashokanpothan.com"
            target="_blank"
            rel="noopener noreferrer"
            className="text-fg underline-offset-4 hover:underline focus-ring rounded-control"
          >
            Akshay Ashokan Pothan
          </a>
        </p>
      </footer>
    </div>
  );
}

/** Soft indigo light behind a hero. Decorative. */
export function Glow({ className }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={cn('pointer-events-none absolute left-1/2 -translate-x-1/2', className)}
      style={{
        background: 'radial-gradient(ellipse at 50% 0%, rgb(110 92 246 / 0.28), transparent 62%)',
      }}
    />
  );
}

export function SectionHeading({
  title,
  muted,
  className,
}: {
  title: string;
  muted?: string;
  className?: string;
}) {
  return (
    <h2
      className={cn(
        'max-w-2xl text-3xl font-semibold leading-[1.1] tracking-[-0.035em] sm:text-[44px]',
        className,
      )}
    >
      {title} {muted ? <span className="text-fg-muted">{muted}</span> : null}
    </h2>
  );
}

export function CtaPair() {
  return (
    <div className="mt-8 flex flex-wrap gap-3">
      <PrimaryCta />
      <a
        href={landing(ROUTES.features)}
        className={buttonVariants({ variant: 'secondary', size: 'lg' })}
      >
        See how it works
      </a>
    </div>
  );
}

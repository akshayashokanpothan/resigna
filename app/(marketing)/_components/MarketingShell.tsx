import type { ReactNode } from 'react';
import { APP_NAME, APP_URL, LANDING_URL } from '@/shared/constants/app.constants';
import { ROUTES } from '@/shared/constants/routes';
import { buttonVariants } from '@/shared/components/Button';
import { Logo } from '@/shared/components/Logo';
import { cn } from '@/shared/utils/cn';
import { MobileNav } from './MobileNav';

const NAV = [
  { label: 'Features', path: ROUTES.features },
  { label: 'Pricing', path: ROUTES.pricing },
  { label: 'About', path: ROUTES.about },
] as const;

const FOOTER = [
  {
    title: 'Product',
    links: [
      { label: 'Features', path: ROUTES.features },
      { label: 'Pricing', path: ROUTES.pricing },
    ],
  },
  { title: 'Company', links: [{ label: 'About', path: ROUTES.about }] },
  {
    title: 'Legal',
    links: [
      { label: 'Privacy', path: ROUTES.privacy },
      { label: 'Terms', path: ROUTES.terms },
    ],
  },
] as const;

const landing = (path: string) => new URL(path, LANDING_URL).href;
const app = (path: string) => new URL(path, APP_URL).href;

/**
 * Frame for the public marketing pages: top bar, dark theme and footer.
 * The marketing site is always dark (the brand's home look), whatever the app's theme is.
 */
export function MarketingShell({ children }: { children: ReactNode }) {
  return (
    <div data-theme="dark" className="min-h-screen bg-canvas text-fg">
      <header className="sticky top-0 z-30 border-b border-border/60 bg-canvas/80 backdrop-blur">
        <div className="mx-auto flex h-14 w-full max-w-6xl items-center gap-8 px-6">
          <a href={landing('/')} aria-label={`${APP_NAME} home`}>
            <Logo height={22} />
          </a>
          <nav aria-label="Main" className="hidden flex-1 gap-6 text-sm text-fg-secondary md:flex">
            {NAV.map((item) => (
              <a
                key={item.path}
                href={landing(item.path)}
                className="transition-colors hover:text-fg"
              >
                {item.label}
              </a>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-2 md:ml-0">
            <a
              href={app(ROUTES.login)}
              className={buttonVariants({ variant: 'ghost', size: 'sm' })}
            >
              Log in
            </a>
            <a href={app(ROUTES.signup)} className={buttonVariants({ size: 'sm' })}>
              Sign up
            </a>
            <MobileNav items={NAV.map((n) => ({ label: n.label, href: landing(n.path) }))} />
          </div>
        </div>
      </header>
      {children}
      <footer className="border-t border-border/60">
        <div className="mx-auto grid w-full max-w-6xl gap-10 px-6 py-12 text-sm text-fg-secondary md:grid-cols-[1.5fr_repeat(3,1fr)]">
          <div className="space-y-3">
            <Logo height={20} />
            <p className="max-w-xs leading-6">
              Research you can trace. Built in India, with your data stored in Mumbai.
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
        <p className="mx-auto w-full max-w-6xl px-6 pb-8 type-caption text-fg-secondary">
          © {new Date().getFullYear()} {APP_NAME}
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
      <a href={app(ROUTES.signup)} className={buttonVariants({ size: 'lg' })}>
        Start free
      </a>
      <a
        href={landing(ROUTES.features)}
        className={buttonVariants({ variant: 'secondary', size: 'lg' })}
      >
        See how it works
      </a>
    </div>
  );
}

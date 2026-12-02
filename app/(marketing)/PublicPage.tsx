import type { ReactNode } from 'react';
import { APP_NAME, LANDING_URL } from '@/shared/constants/app.constants';
import { Logo } from '@/shared/components/Logo';

/**
 * Shell for the public text pages on the landing host (privacy policy, FigJam plugin help).
 * They open without signing in (see PUBLIC_PAGES in shared/utils/host-routing.ts).
 */
export function PublicPage({
  title,
  updated,
  children,
}: {
  title: string;
  /** Shown under the title, e.g. "Last updated 1 December 2026". */
  updated?: string;
  children: ReactNode;
}) {
  return (
    <div className="flex min-h-screen flex-col bg-canvas text-fg">
      <header className="mx-auto flex w-full max-w-3xl items-center px-6 py-6">
        <a href={LANDING_URL} aria-label={`${APP_NAME} home`}>
          <Logo height={24} />
        </a>
      </header>
      <main className="mx-auto w-full max-w-3xl flex-1 px-6 pb-16">
        <h1 className="text-3xl font-semibold tracking-[-0.02em]">{title}</h1>
        {updated ? <p className="mt-2 type-caption text-fg-secondary">{updated}</p> : null}
        <div className="public-prose mt-8 space-y-4 text-[15px] leading-7 text-fg-secondary [&_a]:text-fg [&_a]:underline [&_h2]:mt-10 [&_h2]:text-lg [&_h2]:font-semibold [&_h2]:text-fg [&_li]:ml-5 [&_li]:list-disc [&_ol>li]:list-decimal [&_strong]:text-fg">
          {children}
        </div>
      </main>
      <footer className="mx-auto w-full max-w-3xl px-6 py-6 type-caption text-fg-secondary">
        © {new Date().getFullYear()} {APP_NAME}
      </footer>
    </div>
  );
}

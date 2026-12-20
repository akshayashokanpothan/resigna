import type { Metadata } from 'next';
import { LensMark } from '../_components/LensMark';
import { Glow, MarketingShell } from '../_components/MarketingShell';

export const metadata: Metadata = {
  title: 'Lens',
  description:
    'Lens from Resigna: design quality intelligence for the products you ship. Coming soon.',
};

export default function LensPage() {
  return (
    <MarketingShell>
      <main className="relative flex min-h-[calc(100vh-57px-260px)] items-center justify-center overflow-hidden px-6 py-20">
        <Glow className="top-0 h-[560px] w-[1200px]" />
        <div className="relative flex flex-col items-center text-center">
          <LensMark className="w-full max-w-[420px] sm:max-w-[520px]" />
          <h1 className="mt-6 text-3xl font-semibold tracking-[-0.03em] sm:text-4xl">
            Lens <span className="text-fg-muted">from Resigna</span>
          </h1>
          <p className="mt-3 max-w-md text-sm leading-6 text-fg-secondary">
            Design quality intelligence for the products you ship.
          </p>
          <p className="mt-6 inline-flex items-center gap-2 rounded-pill border border-accent-border bg-accent-subtle px-4 py-1.5 text-sm text-accent-text">
            <span aria-hidden="true" className="size-1.5 rounded-pill bg-accent" />
            Coming soon..!
          </p>
        </div>
      </main>
    </MarketingShell>
  );
}

import type { Metadata } from 'next';
import { ROUTES } from '@/shared/constants/routes';
import { buttonVariants } from '@/shared/components/Button';
import { LensMark } from '../_components/LensMark';
import { Glow, MarketingShell } from '../_components/MarketingShell';
import { PrimaryCta } from '../_components/AuthLinks';

export const metadata: Metadata = {
  title: 'Lens',
  description:
    'Lens is the design quality agent from Resigna. An end-to-end UX audit for the products you ship. Coming soon.',
};

const LAYERS = [
  {
    title: 'Implementation',
    text: 'Reads code changes and pull request context, so findings point at the change that caused them.',
  },
  {
    title: 'Design intent',
    text: 'Checks against your Figma references and design-system rules, so drift from the design is measured.',
  },
  {
    title: 'Actual experience',
    text: 'Drives the real browser across interactions and responsive states, so you see what users see.',
  },
] as const;

const STEPS = [
  { n: '01', title: 'Connect', text: 'Repo, Figma file and a preview URL.' },
  { n: '02', title: 'Audit', text: 'Accessibility and consistency checks, measured.' },
  { n: '03', title: 'Explain', text: 'UX findings with the evidence attached.' },
  { n: '04', title: 'Rank', text: 'What to fix first, by impact.' },
] as const;

export default function LensPage() {
  return (
    <MarketingShell>
      <main>
        <section className="relative overflow-hidden">
          <Glow className="top-0 h-[560px] w-[1200px]" />
          <div className="relative mx-auto grid max-w-[1920px] items-center gap-10 px-6 pb-20 pt-16 lg:grid-cols-2 lg:px-12 lg:pt-24 xl:px-16">
            <div>
              <span className="mk-rise inline-flex items-center gap-2 rounded-pill border border-accent-border bg-accent-subtle px-3 py-1 text-xs text-accent-text">
                <span aria-hidden="true" className="size-1.5 rounded-pill bg-accent" />
                Coming soon
              </span>
              <p className="mk-rise mt-6 text-xl font-medium">Lens</p>
              <h1
                style={{ ['--mk-delay' as string]: '80ms' }}
                className="mk-rise mt-2 bg-gradient-to-b from-on-accent from-30% to-fg-secondary bg-clip-text text-5xl font-semibold leading-[1.02] tracking-[-0.045em] text-transparent sm:text-[68px] xl:text-[80px]"
              >
                See what your users see, before they do.
              </h1>
              <p
                style={{ ['--mk-delay' as string]: '160ms' }}
                className="mk-rise mt-5 max-w-xl text-lg leading-8 text-fg-secondary"
              >
                Design quality intelligence for the products you ship. We have just started building
                Lens, the design quality agent from Resigna.
              </p>
              <div
                style={{ ['--mk-delay' as string]: '240ms' }}
                className="mk-rise mt-8 flex flex-wrap items-center gap-3"
              >
                <PrimaryCta />
                <a
                  href={ROUTES.features}
                  className={buttonVariants({ variant: 'secondary', size: 'lg' })}
                >
                  Explore Resigna
                </a>
                <span className="text-sm text-fg-secondary">
                  Lens is in development. Not available yet.
                </span>
              </div>
            </div>
            <LensMark className="mx-auto w-full max-w-[520px]" />
          </div>
        </section>

        <section className="mx-auto max-w-[1920px] px-6 lg:px-12 xl:px-16">
          <div className="grid gap-5 md:grid-cols-3">
            {LAYERS.map((l) => (
              <article key={l.title} className="rounded-card border border-border bg-surface p-6">
                <h2 className="text-base font-medium">{l.title}</h2>
                <p className="mt-2 text-sm leading-6 text-fg-secondary">{l.text}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="mx-auto max-w-[1920px] px-6 pb-28 pt-24 lg:px-12 xl:px-16">
          <p className="font-mono text-xs uppercase tracking-wider text-accent-text">
            How it works
          </p>
          <h2 className="mt-3 max-w-2xl text-3xl font-semibold leading-[1.1] tracking-[-0.035em] sm:text-[44px]">
            Three layers in, one ranked list out.
          </h2>
          <ol className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {STEPS.map((s) => (
              <li key={s.n} className="rounded-card border border-border bg-surface p-5">
                <p className="font-mono text-xs text-accent-text">{s.n}</p>
                <h3 className="mt-2 text-base font-medium">{s.title}</h3>
                <p className="mt-1.5 text-sm leading-6 text-fg-secondary">{s.text}</p>
              </li>
            ))}
          </ol>
          <p className="mt-6 text-sm text-fg-secondary">Lens · A Resigna product</p>
        </section>
      </main>
    </MarketingShell>
  );
}

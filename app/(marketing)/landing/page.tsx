import Image from 'next/image';
import type { Metadata } from 'next';
import {
  MARKETING_ENGINES,
  MARKETING_FAQ,
  MARKETING_INTEGRATIONS,
  MARKETING_STEPS,
} from '@/config/marketing';
import {
  APP_DISPLAY_NAME,
  APP_TAGLINE,
  APP_URL,
  LANDING_URL,
} from '@/shared/constants/app.constants';
import { ROUTES } from '@/shared/constants/routes';
import { buttonVariants } from '@/shared/components/Button';
import { HeroShot } from '../_components/HeroShot';
import { TraceDemo } from '../_components/TraceDemo';
import { LensMark } from '../_components/LensMark';
import { PricingTable } from '../_components/PricingTable';
import { CtaPair, Glow, MarketingShell, SectionHeading } from '../_components/MarketingShell';

export const metadata: Metadata = {
  title: { absolute: `${APP_DISPLAY_NAME}: ${APP_TAGLINE}` },
  description:
    'Resigna connects interviews, quotes, themes and insights so every design decision can be traced to what people actually said.',
};

/**
 * Public home page. On the landing host it is served at `/` (see proxy.ts); the app lives on
 * NEXT_PUBLIC_APP_URL, so links to it are absolute.
 */
export default function LandingPage() {
  const signUp = new URL(ROUTES.signup, APP_URL).href;
  const pricing = new URL(ROUTES.pricing, LANDING_URL).href;

  return (
    <MarketingShell>
      <main>
        {/* Hero */}
        <section className="relative overflow-hidden">
          <Glow className="top-0 h-[640px] w-[1200px]" />
          <div className="relative mx-auto max-w-[1920px] px-6 lg:px-12 xl:px-16 pt-20 sm:pt-28">
            <span className="mk-rise inline-flex items-center gap-2 rounded-pill border border-border bg-surface px-3 py-1 text-xs text-fg-secondary">
              <span aria-hidden="true" className="size-1.5 rounded-pill bg-accent" />
              Beta access open · 7-day Pro trial, no card
            </span>
            <h1
              style={{ ['--mk-delay' as string]: '80ms' }}
              className="mk-rise mk-headline mt-6 max-w-5xl xl:max-w-[1400px] bg-gradient-to-b from-on-accent from-30% to-fg-secondary bg-clip-text text-5xl font-semibold leading-[1.02] tracking-[-0.045em] text-transparent sm:text-[68px] xl:text-[88px]"
            >
              Where your research becomes evidence-backed design.
            </h1>
            <p
              style={{ ['--mk-delay' as string]: '160ms' }}
              className="mk-rise mt-5 max-w-xl text-lg leading-8 text-fg-secondary sm:text-xl"
            >
              Resigna connects interviews, quotes, themes and insights, so every decision can be
              traced to what people actually said.
            </p>
            <div className="mk-rise" style={{ ['--mk-delay' as string]: '240ms' }}>
              <CtaPair />
            </div>
          </div>
          <div className="relative mx-auto mt-16 max-w-[1920px] px-6 lg:px-12 xl:px-16">
            <HeroShot>
              <div className="relative h-[300px] overflow-hidden rounded-[14px] border border-border shadow-[0_40px_120px_rgb(110_92_246/0.18)] sm:h-[560px] lg:h-[680px] xl:h-[800px]">
                <Image
                  src="/marketing/themes.webp"
                  alt="Resigna Themes board: observations grouped into a theme, each with its supporting quotes"
                  width={1800}
                  height={1125}
                  priority
                  sizes="(min-width: 1152px) 1128px, 100vw"
                  className="w-full"
                />
                <div
                  aria-hidden="true"
                  className="absolute inset-x-0 bottom-0 h-40 bg-gradient-to-b from-transparent to-canvas"
                />
              </div>
            </HeroShot>
          </div>
        </section>

        {/* Lens announcement */}
        <section className="mx-auto mt-10 max-w-[1920px] px-6 lg:px-12 xl:px-16">
          <a
            href={new URL(ROUTES.lens, LANDING_URL).href}
            className="group flex flex-col items-start gap-6 rounded-card border border-border bg-surface p-6 transition-colors hover:border-border-strong sm:flex-row sm:items-center sm:p-8"
          >
            <LensMark className="size-24 shrink-0 sm:size-28" />
            <div className="flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center rounded-pill border border-border bg-surface px-3 py-1 text-xs text-fg-secondary">
                  More from Resigna&apos;s{' '}
                  <span className="ml-1 font-semibold text-accent-text">Space</span>
                </span>
                <span className="inline-flex items-center gap-2 rounded-pill border border-accent-border bg-accent-subtle px-3 py-1 text-xs text-accent-text">
                  Coming soon
                </span>
              </div>
              <h2 className="mt-3 text-2xl font-semibold tracking-[-0.03em]">
                Lens: see what your users see, before they do.
              </h2>
              <p className="mt-1.5 max-w-2xl text-[15px] leading-6 text-fg-secondary">
                A design quality agent from Resigna that audits your product end to end and ranks
                what to fix first.
              </p>
            </div>
            <span className="text-sm text-accent-text group-hover:underline">Learn more</span>
          </a>
        </section>

        {/* Works with */}
        <section
          aria-label="Works with"
          className="mx-auto mt-16 max-w-[1920px] px-6 lg:px-12 xl:px-16"
        >
          <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-3 border-t border-border/60 pt-8 text-sm text-fg-muted">
            <span className="text-fg-secondary">
              Built for UX researchers, designers and product teams
            </span>
            {MARKETING_INTEGRATIONS.map((name) => (
              <span key={name}>{name}</span>
            ))}
          </div>
        </section>

        {/* Foundation */}
        <section className="mx-auto max-w-[1920px] px-6 lg:px-12 xl:px-16 pt-28">
          <SectionHeading
            title="Build on a shared foundation."
            muted="One place for the whole research trail."
          />
          <ol className="mt-12 grid gap-8 border-t border-border/60 pt-6 sm:grid-cols-2 lg:grid-cols-5">
            {MARKETING_STEPS.map((s) => (
              <li key={s.n}>
                <p className="font-mono text-xs text-accent-text">{s.n}</p>
                <h3 className="mt-2 text-base font-medium">{s.title}</h3>
                <p className="mt-1.5 text-sm leading-6 text-fg-secondary">{s.text}</p>
              </li>
            ))}
          </ol>
          <div className="mt-12 grid gap-5 md:grid-cols-2">
            {[
              {
                title: 'Themes',
                badge: 'Board and list',
                text: 'Drag observations into themes and see how many people each one rests on.',
                img: '/marketing/themes.webp',
                alt: 'Themes board with observations and supporting quotes',
              },
              {
                title: 'Insights',
                badge: 'With confidence',
                text: 'Every insight shows why it is rated as it is, and the quotes for and against it.',
                img: '/marketing/insights.webp',
                alt: 'An insight with its confidence, reason and supporting quotes',
              },
            ].map((c) => (
              <article
                key={c.title}
                className="overflow-hidden rounded-card border border-border bg-surface"
              >
                <div className="p-6 pb-4">
                  <h3 className="flex items-center gap-2 text-base font-medium">
                    {c.title}
                    <span className="rounded-pill border border-accent-border px-2 py-0.5 text-[11px] font-medium text-accent-text">
                      {c.badge}
                    </span>
                  </h3>
                  <p className="mt-1.5 text-[15px] leading-6 text-fg-secondary">{c.text}</p>
                </div>
                <div className="h-56 overflow-hidden border-t border-border">
                  <Image
                    src={c.img}
                    alt={c.alt}
                    width={1800}
                    height={1125}
                    sizes="(min-width: 768px) 560px, 100vw"
                    className="-ml-2 -mt-5 w-[130%] max-w-none"
                  />
                </div>
                <p className="border-t border-border px-6 py-2.5 text-xs text-fg-secondary">
                  Sample project, invented data
                </p>
              </article>
            ))}
          </div>
        </section>

        {/* Traceability */}
        <section className="mx-auto max-w-[1920px] px-6 lg:px-12 xl:px-16 pt-28">
          <SectionHeading
            title="Every claim shows its source."
            muted="Open any insight and read the real quote."
          />
          <div className="mt-12">
            <TraceDemo />
          </div>
          <p className="mt-3 type-caption text-fg-secondary">
            Sample data: invented quotes, not real participants.
          </p>
        </section>

        {/* Engines */}
        <section className="mx-auto max-w-[1920px] px-6 lg:px-12 xl:px-16 pt-28">
          <SectionHeading
            title="AI that shows its work."
            muted="Pick the engine that fits your team."
          />
          <div className="mt-12 grid gap-10 md:grid-cols-3">
            {MARKETING_ENGINES.map((e) => (
              <div key={e.name}>
                <h3 className="text-base font-medium">{e.name}</h3>
                <p className="mt-2 text-sm leading-6 text-fg-secondary">{e.text}</p>
                <p className="mt-3 text-sm text-accent-text">Included in {e.plan}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Privacy */}
        <section className="mx-auto max-w-[1920px] px-6 lg:px-12 xl:px-16 pt-28">
          <div className="grid gap-8 md:grid-cols-3">
            {[
              [
                'Transcribe on your device',
                'Audio is turned into text in your browser. Recordings are not uploaded for transcription.',
              ],
              [
                'Your research stays private',
                'It is private to your workspace and protected by sign-in and access rules. The privacy page says exactly what we keep and why.',
              ],
              [
                'You stay in control',
                'Consent is tracked per participant. Hide or purge a participant and their quotes follow.',
              ],
            ].map(([t, d]) => (
              <div key={t} className="border-t border-border/60 pt-5">
                <h3 className="text-base font-medium">{t}</h3>
                <p className="mt-2 text-sm leading-6 text-fg-secondary">{d}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Pricing */}
        <section className="mx-auto max-w-[1920px] px-6 lg:px-12 xl:px-16 pt-28">
          <SectionHeading title="Simple pricing." muted="Start free, upgrade when you need more." />
          <div className="mt-12">
            <PricingTable />
          </div>
          <p className="mt-4 text-sm text-fg-secondary">
            Viewers are free on every plan.{' '}
            <a href={pricing} className="text-accent-text underline-offset-4 hover:underline">
              Compare plans
            </a>
          </p>
        </section>

        {/* FAQ */}
        <section className="mx-auto max-w-3xl px-6 pt-28">
          <SectionHeading title="Questions" className="text-3xl sm:text-3xl" />
          <div className="mt-8 divide-y divide-border/60 border-y border-border/60">
            {MARKETING_FAQ.slice(0, 4).map((f) => (
              <details key={f.q} className="group py-4">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-[15px] font-medium focus-ring">
                  {f.q}
                  <span
                    aria-hidden="true"
                    className="text-fg-secondary transition-transform group-open:rotate-45"
                  >
                    +
                  </span>
                </summary>
                <p className="mt-2 text-sm leading-6 text-fg-secondary">{f.a}</p>
              </details>
            ))}
          </div>
          <p className="mt-4 text-sm text-fg-secondary">
            More answers on{' '}
            <a href={pricing} className="text-accent-text underline-offset-4 hover:underline">
              the pricing page
            </a>{' '}
            and{' '}
            <a
              href={new URL(ROUTES.support, LANDING_URL).href}
              className="text-accent-text underline-offset-4 hover:underline"
            >
              Support
            </a>
            .
          </p>
        </section>

        {/* Closing */}
        <section className="relative overflow-hidden px-6 py-32 text-center">
          <Glow className="top-6 h-[400px] w-[1000px]" />
          <h2 className="relative text-4xl font-semibold leading-[1.05] tracking-[-0.04em] sm:text-5xl">
            Research you can trace.
            <br />
            Available today.
          </h2>
          <p className="relative mt-4 text-lg text-fg-secondary">
            Free to start. Viewers are always free.
          </p>
          <div className="relative mt-8 flex justify-center gap-3">
            <a href={signUp} className={buttonVariants({ size: 'lg' })}>
              Start free
            </a>
            <a href={pricing} className={buttonVariants({ variant: 'secondary', size: 'lg' })}>
              See pricing
            </a>
          </div>
        </section>
      </main>
    </MarketingShell>
  );
}

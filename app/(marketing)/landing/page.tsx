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
          <div className="relative mx-auto max-w-6xl px-6 pt-20 sm:pt-28">
            <span className="inline-flex items-center gap-2 rounded-pill border border-border bg-surface px-3 py-1 text-xs text-fg-secondary">
              <span aria-hidden="true" className="size-1.5 rounded-pill bg-accent" />
              Beta access open · 7-day Pro trial, no card
            </span>
            <h1 className="mt-6 max-w-5xl bg-gradient-to-b from-on-accent from-30% to-fg-secondary bg-clip-text text-5xl font-semibold leading-[1.02] tracking-[-0.045em] text-transparent sm:text-[68px]">
              Where your research becomes evidence-backed design.
            </h1>
            <p className="mt-5 max-w-xl text-lg leading-8 text-fg-secondary sm:text-xl">
              Resigna connects interviews, quotes, themes and insights, so every decision can be
              traced to what people actually said.
            </p>
            <CtaPair />
          </div>
          <div className="relative mx-auto mt-16 max-w-6xl px-6">
            <div className="relative h-[300px] overflow-hidden rounded-[14px] border border-border shadow-[0_40px_120px_rgb(110_92_246/0.18)] sm:h-[560px]">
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
          </div>
        </section>

        {/* Works with */}
        <section aria-label="Works with" className="mx-auto mt-16 max-w-6xl px-6">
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
        <section className="mx-auto max-w-6xl px-6 pt-28">
          <SectionHeading
            title="Build on a shared foundation."
            muted="One place for the whole research trail."
          />
          <ol className="mt-12 grid gap-8 border-t border-border/60 pt-6 sm:grid-cols-2 lg:grid-cols-4">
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
              </article>
            ))}
          </div>
        </section>

        {/* Traceability */}
        <section className="mx-auto max-w-6xl px-6 pt-28">
          <SectionHeading
            title="Every claim shows its source."
            muted="Open any insight and read the real quote."
          />
          <div className="mt-12 grid items-center gap-8 rounded-card border border-border bg-surface p-6 md:grid-cols-[1fr_auto_1.2fr] md:p-8">
            <div className="rounded-card border border-border bg-surface-raised p-5">
              <p className="font-mono text-xs text-fg-secondary">INSIGHT</p>
              <p className="mt-3 text-lg font-medium leading-snug">
                New admins abandon setup when they cannot see what happens next.
              </p>
              <p className="mt-3 font-mono text-xs text-fg-secondary">
                4 quotes · 3 of 5 participants
              </p>
            </div>
            <span aria-hidden="true" className="hidden text-2xl text-accent-text md:block">
              →
            </span>
            <div className="space-y-3">
              {[
                [
                  '“I clicked through three screens and still did not know if my team had been invited.”',
                  'P2 · Interview 02 · 14:32',
                ],
                ['“I just wanted a checklist telling me I was done.”', 'P4 · Interview 04 · 08:10'],
              ].map(([q, who]) => (
                <figure
                  key={who}
                  className="rounded-control border border-border border-l-2 border-l-accent bg-surface-raised p-4"
                >
                  <blockquote className="text-sm leading-6">{q}</blockquote>
                  <figcaption className="mt-2 font-mono text-xs text-fg-secondary">
                    {who}
                  </figcaption>
                </figure>
              ))}
            </div>
          </div>
          <p className="mt-3 type-caption text-fg-secondary">Illustration with example research.</p>
        </section>

        {/* Engines */}
        <section className="mx-auto max-w-6xl px-6 pt-28">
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
        <section className="mx-auto max-w-6xl px-6 pt-28">
          <div className="grid gap-8 md:grid-cols-3">
            {[
              [
                'Transcribe on your device',
                'Audio is turned into text in your browser. Recordings are not uploaded for transcription.',
              ],
              [
                'Data stays in Mumbai',
                'Your research is stored in India. The privacy page says exactly what we keep and why.',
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
        <section className="mx-auto max-w-6xl px-6 pt-28">
          <SectionHeading title="Simple pricing." muted="In rupees, GST included." />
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
            {MARKETING_FAQ.map((f) => (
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

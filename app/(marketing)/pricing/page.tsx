import type { Metadata } from 'next';
import { MARKETING_FAQ } from '@/config/marketing';
import { Glow, MarketingShell } from '../_components/MarketingShell';
import { PricingTable } from '../_components/PricingTable';

export const metadata: Metadata = {
  title: 'Pricing',
  description: 'Resigna plans: Free, Pro and Atlas, with viewers free on every plan.',
};

export default function PricingPage() {
  return (
    <MarketingShell>
      <main>
        <section className="relative overflow-hidden">
          <Glow className="top-0 h-[440px] w-[1100px]" />
          <div className="relative mx-auto max-w-[1920px] px-6 lg:px-12 xl:px-16 pb-12 pt-20">
            <h1 className="text-4xl font-semibold leading-[1.05] tracking-[-0.04em] sm:text-6xl">
              Simple, per-seat pricing.
            </h1>
            <p className="mt-5 max-w-xl text-lg leading-8 text-fg-secondary">
              Start free and upgrade when your team needs more. Viewers are free on every plan, and
              every person gets a 7-day Pro trial with no card.
            </p>
          </div>
        </section>
        <div className="mx-auto max-w-[1920px] px-6 lg:px-12 xl:px-16">
          <PricingTable />
          <p className="mt-4 text-sm text-fg-secondary">
            Prices are per seat per month and include applicable taxes. Evidence is never locked:
            quotes, themes, insights and exports work on every plan. Plans differ in AI engine,
            scale and team controls.
          </p>
        </div>
        <section className="mx-auto max-w-3xl px-6 py-28">
          <h2 className="text-3xl font-semibold tracking-[-0.035em]">Questions</h2>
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
      </main>
    </MarketingShell>
  );
}

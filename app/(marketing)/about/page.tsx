import type { Metadata } from 'next';
import { APP_NAME, SUPPORT_EMAIL } from '@/shared/constants/app.constants';
import { CtaPair, Glow, MarketingShell } from '../_components/MarketingShell';

export const metadata: Metadata = {
  title: 'About',
  description: `Why ${APP_NAME} exists and how to reach the team.`,
};

export default function AboutPage() {
  return (
    <MarketingShell>
      <main>
        <section className="relative overflow-hidden">
          <Glow className="top-0 h-[440px] w-[1100px]" />
          <div className="relative mx-auto max-w-3xl px-6 pb-24 pt-20">
            <h1 className="text-4xl font-semibold leading-[1.05] tracking-[-0.04em] sm:text-6xl">
              Research should be easy to trust.
            </h1>
            <div className="mt-8 space-y-5 text-[17px] leading-8 text-fg-secondary">
              <p>
                Most research ends as a pile of notes and a slide with a few quotes. The link
                between what people said and what the team decided is lost somewhere in between.
              </p>
              <p>
                {APP_NAME} keeps that link. Quotes, themes, insights and outputs live in one
                connected workspace, so anyone can walk a decision back to the person who said it.
                AI helps with the sorting and drafting, but it only ever suggests, and it always
                shows its evidence.
              </p>
              <p>
                {APP_NAME} is built in India for researchers, designers and product teams, and your
                data is stored in Mumbai.
              </p>
            </div>
            <h2 className="mt-14 text-xl font-semibold">Contact</h2>
            <p className="mt-2 text-fg-secondary">
              {SUPPORT_EMAIL ? (
                <a
                  className="text-accent-text underline-offset-4 hover:underline"
                  href={`mailto:${SUPPORT_EMAIL}`}
                >
                  {SUPPORT_EMAIL}
                </a>
              ) : (
                'Sign in and use the feedback option inside the app to reach the team.'
              )}
            </p>
            <div className="mt-20 border-t border-border/60 pt-12">
              <p className="text-sm text-fg-secondary">Researched, designed and developed by</p>
              <p className="mt-3 text-4xl font-semibold leading-[1.05] tracking-[-0.04em] sm:text-6xl">
                <a
                  href="https://akshayashokanpothan.com"
                  className="underline-offset-8 hover:underline"
                >
                  Akshay Ashokan Pothan
                </a>
              </p>
            </div>
            <CtaPair />
          </div>
        </section>
      </main>
    </MarketingShell>
  );
}

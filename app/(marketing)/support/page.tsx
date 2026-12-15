import type { Metadata } from 'next';
import { MARKETING_FAQ } from '@/config/marketing';
import { APP_URL, SUPPORT_EMAIL } from '@/shared/constants/app.constants';
import { ROUTES } from '@/shared/constants/routes';
import { CardGrid, PageHero } from '../_components/blocks';
import { MarketingShell } from '../_components/MarketingShell';

export const metadata: Metadata = {
  title: 'Support',
  description:
    'Get help with Resigna: guides, answers to common questions and how to reach the team.',
};

export default function SupportPage() {
  const login = new URL(ROUTES.login, APP_URL).href;
  return (
    <MarketingShell>
      <main>
        <PageHero
          eyebrow="Support"
          title="Help when you need it."
          text="Start with the guides, then reach the team if you are still stuck."
        />
        <div className="mx-auto max-w-[1920px] space-y-24 px-6 lg:px-12 xl:px-16 pb-28">
          <CardGrid
            items={[
              {
                title: 'Read the guides',
                text: 'Step-by-step help from your first source to a shareable findings page. Open the Docs.',
              },
              {
                title: 'Report a problem',
                text: 'Signed in? Use the feedback option inside the app and include what you were doing, so we can reproduce it.',
              },
              {
                title: 'Contact the team',
                text: SUPPORT_EMAIL
                  ? `Email ${SUPPORT_EMAIL}.`
                  : 'Sign in and use the feedback option, and the team will reply by email.',
              },
            ]}
          />
          <div>
            <p className="text-sm text-fg-secondary">
              <a href={login} className="text-accent-text underline-offset-4 hover:underline">
                Sign in to send feedback
              </a>
            </p>
          </div>
          <section className="max-w-3xl">
            <h2 className="text-3xl font-semibold tracking-[-0.035em]">Common questions</h2>
            <div className="mt-8 divide-y divide-border/60 border-y border-border/60">
              {MARKETING_FAQ.map((f) => (
                <details key={f.q} className="group py-4">
                  <summary className="focus-ring flex cursor-pointer list-none items-center justify-between gap-4 text-[15px] font-medium">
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
        </div>
      </main>
    </MarketingShell>
  );
}

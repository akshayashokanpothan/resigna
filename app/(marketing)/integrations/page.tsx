import type { Metadata } from 'next';
import { CardGrid, ClosingBand, HeroActions, PageHero, Split } from '../_components/blocks';
import { MarketingShell } from '../_components/MarketingShell';

export const metadata: Metadata = {
  title: 'Integrations',
  description:
    'Resigna works with FigJam, Figma, Miro, Google Meet, Zoom and Microsoft Teams, and has an API.',
};

const ITEMS = [
  {
    title: 'FigJam',
    tag: 'Two-way sync',
    text: 'Send themes to a FigJam board, then move, rename and add stickies there. Your changes come back as suggestions you accept.',
  },
  {
    title: 'Figma',
    text: 'Bring design files into a project and link frames to the research that informed them.',
  },
  {
    title: 'Miro',
    text: 'Import boards so sticky-note work you already did becomes evidence you can trace.',
  },
  {
    title: 'Google Meet',
    text: 'Import meeting transcripts straight into a study, once a day or on demand.',
  },
  { title: 'Zoom', text: 'Connect your account and pull recordings and transcripts into Resigna.' },
  {
    title: 'Microsoft Teams',
    text: 'Bring Teams meeting transcripts in the same way, with consent tracked per participant.',
  },
] as const;

export default function IntegrationsPage() {
  return (
    <MarketingShell>
      <main>
        <PageHero
          eyebrow="Integrations"
          title="Research that lives where your team already works."
          text="Import from your meetings and boards, and send results back to FigJam. Everything stays linked to its source."
        >
          <HeroActions secondary={{ label: 'See pricing', path: '/pricing' }} />
        </PageHero>
        <div className="mx-auto max-w-[1920px] space-y-28 px-6 lg:px-12 xl:px-16 pt-8">
          <CardGrid items={ITEMS} />
          <Split
            eyebrow="FigJam · two-way"
            title="A canvas your team can touch, without losing the evidence"
            text="The Resigna FigJam plugin lays out sections and stickies from your themes. When teammates move a sticky, rename a section or add a new one, Resigna records it as a suggestion tagged From FigJam, so nothing changes your research without you."
            points={[
              'One plugin for FigJam and Figma',
              'Changes from FigJam arrive as suggestions',
              'Every sticky links back to its quote',
            ]}
          />
          <Split
            eyebrow="API"
            title="Build on top of your research"
            text="A REST API and personal tokens let you read and sync research from your own scripts and tools. Plugin sign-in uses a device code, so no passwords are pasted anywhere."
            points={['Personal access tokens', 'Change feed for sync', 'Included on Atlas']}
          />
        </div>
        <ClosingBand
          title="Connect your first source today."
          text="The free plan includes the FigJam plugin and one meeting source."
        />
      </main>
    </MarketingShell>
  );
}

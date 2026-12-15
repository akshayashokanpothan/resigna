import type { Metadata } from 'next';
import { CardGrid, ClosingBand, HeroActions, PageHero, Split } from '../_components/blocks';
import { MarketingShell } from '../_components/MarketingShell';

export const metadata: Metadata = {
  title: 'Resigna for Students',
  description:
    'Run a real research project for coursework, a thesis or a portfolio case study, free.',
};

const ITEMS = [
  {
    title: 'Free to start',
    text: 'The Free plan has no time limit: three active projects, three members for group work, and Resigna Basic.',
  },
  {
    title: 'Transcribe on your laptop',
    text: 'Audio is transcribed on your own device, with 120 minutes a month included, so interviews do not cost you anything.',
  },
  {
    title: 'Show your reasoning',
    text: 'Every theme and insight links back to a real quote, which is what examiners and hiring managers look for.',
  },
  {
    title: 'Case-study ready',
    text: 'Turn findings into personas and How Might We questions, then export them for your portfolio.',
  },
] as const;

export default function ForStudentsPage() {
  return (
    <MarketingShell>
      <main>
        <PageHero
          eyebrow="Resigna for Students"
          title="Do research like a professional, from your first project."
          text="Collect interviews, find patterns and defend your insights with evidence, using the same tool working teams use."
        >
          <HeroActions secondary={{ label: 'Read the guides', path: '/docs' }} />
        </PageHero>
        <div className="mx-auto max-w-[1920px] space-y-28 px-6 lg:px-12 xl:px-16 pt-8">
          <CardGrid items={ITEMS} cols={2} />
          <Split
            eyebrow="Group projects"
            title="Share one workspace with your group"
            text="Invite up to three members on the free plan. Everyone adds interviews and sorts quotes into the same themes, and the evidence trail shows who found what."
            points={[
              '3 members on Free',
              'Viewers are always free, so a tutor can read along',
              'Upgrade only if you need more',
            ]}
          />
        </div>
        <ClosingBand title="Start your first study." text="Free, with no card and no time limit." />
      </main>
    </MarketingShell>
  );
}

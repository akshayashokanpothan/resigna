import type { Metadata } from 'next';
import { CardGrid, ClosingBand, HeroActions, PageHero, Split } from '../_components/blocks';
import { MarketingShell } from '../_components/MarketingShell';

export const metadata: Metadata = {
  title: 'Resigna for Teams',
  description:
    'Shared research workspaces with roles, free viewers, shareable findings and knowledge that carries across studies.',
};

const ITEMS = [
  {
    title: 'Roles that fit research',
    text: 'Owner, Admin, Member and Viewer. Viewers are free, so stakeholders can read without a licence.',
  },
  {
    title: 'Findings you can share',
    text: 'Publish a findings page with the quotes behind each claim, and share it read-only.',
  },
  {
    title: 'One shared workspace',
    text: 'Projects, studies, sources and participants live together, with consent tracked per participant.',
  },
  {
    title: 'Controlled AI',
    text: 'Admins choose whether AI is allowed in the workspace. Suggestions are never saved without a person accepting them.',
  },
  {
    title: 'Knowledge across studies',
    tag: 'Atlas',
    text: 'Related evidence from other studies shows up where you need it, so teams stop re-learning the same thing.',
  },
  {
    title: 'Seats that make sense',
    text: 'Pay per seat per month. Free for up to 3 members; Pro and Atlas for larger teams.',
  },
] as const;

export default function ForTeamsPage() {
  return (
    <MarketingShell>
      <main>
        <PageHero
          eyebrow="Resigna for Teams"
          title="One source of truth for what your users said."
          text="Bring researchers, designers and product managers into the same evidence, with every decision traceable."
        >
          <HeroActions secondary={{ label: 'See plans', path: '/pricing' }} />
        </PageHero>
        <div className="mx-auto max-w-[1920px] space-y-28 px-6 lg:px-12 xl:px-16 pt-8">
          <CardGrid items={ITEMS} />
          <Split
            eyebrow="Stakeholders"
            title="Let the people who decide read the evidence"
            text="Share a findings page and a stakeholder sees the claim, how sure it is, and the real quotes behind it. No licence needed, and no screenshots pasted into slides."
            points={[
              'Read-only share links',
              'Findings with quotes and confidence',
              'Export when a document is needed',
            ]}
          />
        </div>
        <ClosingBand
          title="Bring your team in."
          text="Start free, invite up to three members, and upgrade when you need more."
        />
      </main>
    </MarketingShell>
  );
}

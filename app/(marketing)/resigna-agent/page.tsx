import type { Metadata } from 'next';
import { CardGrid, ClosingBand, HeroActions, PageHero, Split } from '../_components/blocks';
import { MarketingShell } from '../_components/MarketingShell';

export const metadata: Metadata = {
  title: 'Resigna Agent',
  description:
    'Ask questions about your research and get answers that cite the real quotes, or say when there is not enough evidence.',
};

const ITEMS = [
  {
    title: 'Cited, always',
    text: 'Every answer points to the quotes it came from. Open one and you are in the transcript at that moment.',
  },
  {
    title: 'Honest about gaps',
    text: 'When your research does not answer the question, the agent says so instead of guessing.',
  },
  {
    title: 'Reads your brief',
    text: 'It knows your project questions and goals, and keeps topics you marked off limits out of what it reads.',
  },
] as const;

export default function AgentPage() {
  return (
    <MarketingShell>
      <main>
        <PageHero
          eyebrow="Resigna Agent"
          title="Ask your research. Get answers you can check."
          text="Ask in plain language and get back the quotes that matter, with the source one click away."
        >
          <HeroActions secondary={{ label: 'How it works', path: '/docs' }} />
        </PageHero>
        <div className="mx-auto max-w-[1920px] space-y-28 px-6 lg:px-12 xl:px-16 pt-8">
          <Split
            eyebrow="Ask"
            title="From a question to the evidence behind it"
            text="Type what you want to know, for example why people abandon checkout. The agent searches across your studies and shows the answer with the quotes, participants and sources that support it."
            points={[
              'Works across every study in a project',
              'Quotes open in their transcript',
              'Suggestions are never saved without you',
            ]}
            img="/marketing/agent.webp"
            alt="The Resigna Agent answering a question with cited quotes"
          />
          <CardGrid items={ITEMS} />
          <section>
            <h2 className="text-3xl font-semibold tracking-[-0.03em]">Choose how smart it is</h2>
            <div className="mt-8 grid gap-10 md:grid-cols-3">
              {[
                [
                  'Resigna Basic',
                  'Free',
                  'Finds and ranks the matching quotes with keyword search. Rule-based, so it costs nothing to run.',
                ],
                [
                  'Motif',
                  'Pro',
                  'Writes a short answer in plain language, with every claim cited to a quote.',
                ],
                [
                  'Chorus',
                  'Atlas',
                  'Reasons across studies and brings in related evidence from other projects.',
                ],
              ].map(([n, p, t]) => (
                <div key={n}>
                  <h3 className="text-base font-medium">{n}</h3>
                  <p className="mt-2 text-sm leading-6 text-fg-secondary">{t}</p>
                  <p className="mt-3 text-sm text-accent-text">Included in {p}</p>
                </div>
              ))}
            </div>
          </section>
        </div>
        <ClosingBand
          title="Ask your first question."
          text="Add a few interviews and the agent is ready."
        />
      </main>
    </MarketingShell>
  );
}

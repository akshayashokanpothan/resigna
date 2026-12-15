import Image from 'next/image';
import type { Metadata } from 'next';
import { MARKETING_ENGINES, MARKETING_INTEGRATIONS } from '@/config/marketing';
import { APP_NAME } from '@/shared/constants/app.constants';
import { CtaPair, Glow, MarketingShell, SectionHeading } from '../_components/MarketingShell';

export const metadata: Metadata = {
  title: 'Features',
  description: `How ${APP_NAME} takes research from raw interviews to evidence-backed insights, personas and How Might We questions.`,
};

const BLOCKS = [
  {
    step: '01 · Collect',
    title: 'Everything the research said, in one place',
    text: 'Import transcripts, meeting recordings, notes and survey exports. Transcribe audio on your own device. Quotes keep their original words and the source they came from.',
    points: [
      'Transcripts, notes, survey CSV, meeting imports',
      'On-device transcription',
      'Participants with consent tracked',
    ],
    img: '/marketing/source.webp',
    alt: 'A source open next to its quotes',
  },
  {
    step: '02 · Organise',
    title: 'Themes you can inspect',
    text: 'Group observations on a board or in a list. Each theme shows how many quotes and how many people it rests on, so a pattern is never just a feeling.',
    points: [
      'Board and list views',
      'Sort new observations into existing themes',
      'Find patterns and gaps across sources',
    ],
    img: '/marketing/themes.webp',
    alt: 'Themes board',
  },
  {
    step: '03 · Understand',
    title: 'Insights with their evidence attached',
    text: 'Each insight shows how sure it is, why, and the quotes that support or push back. Accept, edit or dismiss every suggestion; nothing is saved without you.',
    points: [
      'Confidence with a stated reason',
      'Quotes for and against',
      'Cross-study related evidence',
    ],
    img: '/marketing/insights.webp',
    alt: 'An insight with its evidence',
  },
  {
    step: '04 · Act',
    title: 'From evidence to what the team uses',
    text: 'Turn insights into opportunities, decisions, personas and How Might We questions, and share findings with stakeholders. Sync with FigJam both ways.',
    points: [
      'Personas and How Might We questions',
      'Findings pages and export',
      'FigJam and Figma two-way sync',
    ],
    img: '/marketing/overview.webp',
    alt: 'Workspace overview',
  },
] as const;

export default function FeaturesPage() {
  return (
    <MarketingShell>
      <main>
        <section className="relative overflow-hidden">
          <Glow className="top-0 h-[480px] w-[1100px]" />
          <div className="relative mx-auto max-w-[1920px] px-6 lg:px-12 xl:px-16 pb-8 pt-20">
            <h1 className="max-w-3xl text-4xl font-semibold leading-[1.05] tracking-[-0.04em] sm:text-6xl">
              From raw notes to evidence-backed design.
            </h1>
            <p className="mt-5 max-w-xl text-lg leading-8 text-fg-secondary">
              One connected workspace for the whole research trail, with a visible line from every
              insight back to the quote behind it.
            </p>
            <CtaPair />
          </div>
        </section>

        <div className="mx-auto max-w-[1920px] space-y-28 px-6 lg:px-12 xl:px-16 pt-16">
          {BLOCKS.map((b, i) => (
            <section key={b.step} className="grid items-center gap-10 md:grid-cols-2">
              <div className={i % 2 ? 'md:order-2' : undefined}>
                <p className="font-mono text-xs text-accent-text">{b.step}</p>
                <h2 className="mt-3 text-3xl font-semibold leading-[1.1] tracking-[-0.03em]">
                  {b.title}
                </h2>
                <p className="mt-4 text-[15px] leading-7 text-fg-secondary">{b.text}</p>
                <ul className="mt-5 space-y-2 text-sm text-fg-secondary">
                  {b.points.map((p) => (
                    <li key={p} className="flex gap-2">
                      <span aria-hidden="true" className="text-accent-text">
                        →
                      </span>
                      {p}
                    </li>
                  ))}
                </ul>
              </div>
              <div className="overflow-hidden rounded-card border border-border">
                <Image
                  src={b.img}
                  alt={b.alt}
                  width={1800}
                  height={1125}
                  sizes="(min-width: 768px) 560px, 100vw"
                  className="w-full"
                />
              </div>
            </section>
          ))}

          <section>
            <SectionHeading title="Works where your team already works." />
            <ul className="mt-8 flex flex-wrap gap-3">
              {MARKETING_INTEGRATIONS.map((n) => (
                <li
                  key={n}
                  className="rounded-pill border border-border bg-surface px-4 py-2 text-sm text-fg-secondary"
                >
                  {n}
                </li>
              ))}
            </ul>
          </section>

          <section>
            <SectionHeading title="AI that shows its work." />
            <div className="mt-10 grid gap-10 md:grid-cols-3">
              {MARKETING_ENGINES.map((e) => (
                <div key={e.name}>
                  <h3 className="text-base font-medium">{e.name}</h3>
                  <p className="mt-2 text-sm leading-6 text-fg-secondary">{e.text}</p>
                  <p className="mt-3 text-sm text-accent-text">Included in {e.plan}</p>
                </div>
              ))}
            </div>
          </section>
        </div>
        <div className="pb-28" />
      </main>
    </MarketingShell>
  );
}

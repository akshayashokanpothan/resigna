import type { Metadata } from 'next';
import { PageHero } from '../_components/blocks';
import { MarketingShell } from '../_components/MarketingShell';

export const metadata: Metadata = {
  title: 'Docs',
  description:
    'Guides for getting started with Resigna, from your first source to sharing findings.',
};

const SECTIONS = [
  {
    id: 'start',
    title: 'Get started',
    body: [
      'Create a project, then a study inside it. A project holds everything about one question; a study is one round of research, such as a set of interviews.',
      'The short project brief asks what you want to understand and what decision it feeds. You can skip any step and fill it in later.',
    ],
  },
  {
    id: 'sources',
    title: 'Add sources',
    body: [
      'Paste a transcript or notes, upload a survey CSV, import a meeting from Google Meet, Zoom or Microsoft Teams, or transcribe an audio file on your own device.',
      'Each source keeps its original words. Add participants and record their consent; hiding or purging a participant removes their quotes from what the AI reads.',
    ],
  },
  {
    id: 'evidence',
    title: 'Find evidence and observations',
    body: [
      'Open a source and choose Find evidence. Resigna suggests quotes worth keeping. Accept the ones you want, then use Suggest observations to turn them into short statements.',
      'Nothing is saved until you accept it, and every suggestion shows which quote it came from.',
    ],
  },
  {
    id: 'themes',
    title: 'Group into themes',
    body: [
      'On the Themes tab, drag observations into themes on a board or work in a list. Each theme shows how many quotes and how many people it rests on.',
      'Find patterns looks for topics that appear in two or more sources and flags gaps and quotes that disagree.',
    ],
  },
  {
    id: 'insights',
    title: 'Write insights',
    body: [
      'Draft insights creates one finding per accepted theme, with a confidence level, the reason, supporting quotes and any quote that pushes back. Edit it, then accept it.',
    ],
  },
  {
    id: 'agent',
    title: 'Ask your research',
    body: [
      'Resigna Agent answers questions with cited quotes and says when the evidence is not enough. Open a quote to read it in its transcript.',
    ],
  },
  {
    id: 'outputs',
    title: 'Create outputs and share',
    body: [
      'Turn insights into opportunities, decisions, personas and How Might We questions. Publish a findings page to share read-only, or export to Markdown, PDF or PNG.',
    ],
  },
  {
    id: 'integrations',
    title: 'Connect FigJam and other tools',
    body: [
      'Install the Resigna plugin in FigJam or Figma and sign in with a device code. Changes made on the board come back as suggestions tagged From FigJam.',
    ],
  },
  {
    id: 'plans',
    title: 'Plans and engines',
    body: [
      'Free uses Resigna Basic, which is rule-based. Pro adds Motif and Atlas adds Chorus. Every plan keeps the full evidence trail; plans differ in AI engine, scale and team controls.',
    ],
  },
] as const;

export default function DocsPage() {
  return (
    <MarketingShell>
      <main>
        <PageHero
          eyebrow="Docs"
          title="Guides for every step."
          text="From your first source to a findings page you can share."
        />
        <div className="mx-auto grid max-w-[1920px] gap-12 px-6 lg:px-12 xl:px-16 pb-28 md:grid-cols-[220px_1fr]">
          <nav aria-label="On this page" className="md:sticky md:top-24 md:self-start">
            <p className="font-mono text-[11px] uppercase tracking-wide text-fg-muted">
              On this page
            </p>
            <ul className="mt-3 space-y-1.5 text-sm">
              {SECTIONS.map((s) => (
                <li key={s.id}>
                  <a
                    href={`#${s.id}`}
                    className="text-fg-secondary transition-colors hover:text-fg"
                  >
                    {s.title}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
          <div className="max-w-2xl space-y-14">
            {SECTIONS.map((s) => (
              <section key={s.id} id={s.id} className="scroll-mt-24">
                <h2 className="text-2xl font-semibold tracking-[-0.025em]">{s.title}</h2>
                <div className="mt-3 space-y-3 text-[15px] leading-7 text-fg-secondary">
                  {s.body.map((p) => (
                    <p key={p}>{p}</p>
                  ))}
                </div>
              </section>
            ))}
          </div>
        </div>
      </main>
    </MarketingShell>
  );
}

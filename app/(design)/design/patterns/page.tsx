import type { Metadata } from 'next';
import { FileText, Quote, Sparkles } from '@/shared/icons';
import { Badge } from '@/shared/components/Badge';
import { Button } from '@/shared/components/Button';
import { DocHeader } from '../DocHeader';

export const metadata: Metadata = { title: 'Patterns' };

function Block({
  id,
  title,
  text,
  children,
}: {
  id: string;
  title: string;
  text: string;
  children: React.ReactNode;
}) {
  return (
    <section
      id={id}
      aria-labelledby={`${id}-t`}
      className="scroll-mt-20 border-t border-border pt-10"
    >
      <h2 id={`${id}-t`} className="type-heading-md">
        {title}
      </h2>
      <p className="mt-1 max-w-3xl type-body text-fg-secondary">{text}</p>
      <div className="mt-6">{children}</div>
    </section>
  );
}

const ROWS = [
  ['Onboarding interviews', 'Interview', '8 sources', 'Today'],
  ['Checkout friction', 'Survey', '124 responses', 'Yesterday'],
  ['Pricing page review', 'Usability test', '5 sources', '3 Dec'],
] as const;

export default function PatternsPage() {
  return (
    <>
      <DocHeader eyebrow="Patterns" title="How the pieces fit together">
        <p>
          Layout, lists, AI suggestions and evidence follow the same few rules on every screen, so a
          researcher always knows where to look and what Resigna did versus what they did.
        </p>
      </DocHeader>

      <div className="flex flex-col gap-12">
        <Block
          id="layout"
          title="Page layout"
          text="The sidebar sits on the canvas. The page floats beside it in one rounded panel, with an 44 px header bar for breadcrumbs and actions. Detail pages add a 320 px property column from the xl breakpoint."
        >
          <div className="overflow-hidden rounded-card border border-border bg-canvas p-2">
            <div className="grid min-h-[260px] grid-cols-[150px_1fr] gap-2">
              <div className="rounded-control p-3 type-caption text-fg-secondary">
                <p className="mb-2 type-label text-fg">Sidebar</p>
                <p className="py-1">Home</p>
                <p className="rounded-control bg-layer-selected px-2 py-1 text-fg">Projects</p>
                <p className="py-1">Research</p>
              </div>
              <div className="flex flex-col overflow-hidden rounded-card border border-border bg-surface">
                <div className="flex h-11 items-center justify-between border-b border-border px-4 type-caption">
                  <span className="text-fg-secondary">Projects / Checkout</span>
                  <Button size="sm" variant="ghost">
                    Share
                  </Button>
                </div>
                <div className="grid flex-1 gap-4 p-4 lg:grid-cols-[1fr_220px]">
                  <div>
                    <p className="type-heading-sm">Header bar, view tabs, then content</p>
                    <p className="mt-1 type-body-sm text-fg-secondary">
                      Main column centres at max-w-3xl on detail pages.
                    </p>
                  </div>
                  <dl className="flex flex-col gap-2 border-l border-border pl-4 text-[13px]">
                    <div className="flex justify-between gap-2">
                      <dt className="text-fg-secondary">Status</dt>
                      <dd>
                        <Badge tone="success" dot>
                          Active
                        </Badge>
                      </dd>
                    </div>
                    <div className="flex justify-between gap-2">
                      <dt className="text-fg-secondary">Owner</dt>
                      <dd>Akshay</dd>
                    </div>
                  </dl>
                </div>
              </div>
            </div>
          </div>
        </Block>

        <Block
          id="lists"
          title="Lists"
          text="Rows are 44 px and run edge to edge with a bottom border. Icon at 15 px, title 13 px medium, meta right-aligned in fixed columns."
        >
          <div className="overflow-hidden rounded-card border border-border bg-surface">
            <div className="grid h-8 grid-cols-[1fr_120px_120px_90px] items-center border-b border-border px-4 type-caption text-fg-secondary">
              <span>Name</span>
              <span>Type</span>
              <span>Size</span>
              <span>Updated</span>
            </div>
            {ROWS.map(([n, t, s, u]) => (
              <div
                key={n}
                className="grid h-11 grid-cols-[1fr_120px_120px_90px] items-center border-b border-border px-4 text-[13px] last:border-b-0 hover:bg-layer-hover"
              >
                <span className="flex items-center gap-2 font-medium">
                  <FileText className="size-[15px] text-fg-secondary" aria-hidden="true" />
                  {n}
                </span>
                <span className="text-fg-secondary">{t}</span>
                <span className="text-fg-secondary">{s}</span>
                <span className="text-xs text-fg-secondary">{u}</span>
              </div>
            ))}
          </div>
        </Block>

        <Block
          id="ai"
          title="AI suggestions"
          text="Anything Resigna proposes is a suggestion until a person accepts it. Suggestions sit on the accent tint, name the engine that made them, and always offer Accept and Dismiss. The engines are Resigna Basic (rule-based, free), Motif (Pro) and Chorus (Atlas); vendor names never appear in the product."
        >
          <div className="flex flex-col gap-3">
            {[
              ['Theme: “Unclear shipping costs”', '9 observations across 4 sources', 'Motif'],
              ['Insight: “Buyers abandon at the cost reveal”', 'Backed by 6 quotes', 'Chorus'],
              ['Theme: “Trust in reviews”', '5 observations across 3 sources', 'Resigna Basic'],
            ].map(([t, d, engine]) => (
              <div
                key={t}
                className="flex flex-wrap items-center gap-3 rounded-control border border-border bg-accent-subtle px-4 py-2.5"
              >
                <Sparkles className="size-4 text-accent-text" aria-hidden="true" />
                <div className="min-w-0 flex-1">
                  <p className="text-[13px] font-medium">{t}</p>
                  <p className="type-caption text-fg-secondary">{d}</p>
                </div>
                <Badge tone="accent">{engine}</Badge>
                <Button size="sm">Accept</Button>
                <Button size="sm" variant="ghost">
                  Dismiss
                </Button>
              </div>
            ))}
          </div>
        </Block>

        <Block
          id="evidence"
          title="Evidence and citations"
          text="Every claim links back to what a participant said. Quotes keep their source and timestamp; an insight without evidence cannot be accepted."
        >
          <div className="rounded-card border border-border bg-surface p-5">
            <p className="type-heading-sm">Buyers abandon at the cost reveal</p>
            <blockquote className="mt-3 flex gap-3 border-l-2 border-accent pl-4 type-body text-fg-secondary">
              <Quote className="mt-0.5 size-4 shrink-0 text-accent-text" aria-hidden="true" />
              “I was ready to pay, then the delivery fee showed up on the last screen. I closed the
              tab.”
            </blockquote>
            <p className="mt-2 type-code text-fg-secondary">Interview 04 · P3 · 12:41</p>
          </div>
        </Block>

        <Block
          id="writing"
          title="Writing"
          text="Plain words, sentence case, active verbs. Say what happened and what to do next."
        >
          <div className="grid gap-4 md:grid-cols-2">
            <div className="rounded-card border border-border bg-surface p-5">
              <Badge tone="success">Do</Badge>
              <ul className="mt-3 space-y-2 type-body-sm text-fg-secondary">
                <li>“Find patterns” and “Add source”: verb first.</li>
                <li>“Couldn’t save. Check your connection and try again.”</li>
                <li>Name the engine: Resigna Basic, Motif or Chorus.</li>
              </ul>
            </div>
            <div className="rounded-card border border-border bg-surface p-5">
              <Badge tone="danger">Don’t</Badge>
              <ul className="mt-3 space-y-2 type-body-sm text-fg-secondary">
                <li>“Oops! Something went wrong.”</li>
                <li>Title Case On Every Button.</li>
                <li>Vendor or model names, or rotating loading phrases.</li>
              </ul>
            </div>
          </div>
        </Block>
      </div>
    </>
  );
}

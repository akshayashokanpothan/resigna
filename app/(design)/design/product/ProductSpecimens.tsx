'use client';

import { useState } from 'react';
import {
  ArrowRight,
  Bell,
  Check,
  ChevronDown,
  Compass,
  FileText,
  FolderKanban,
  Home,
  Library,
  MessageSquare,
  Mic,
  Search,
  Sparkles,
  UserRound,
  X,
} from '@/shared/icons';
import {
  ReviewStateBadge,
  SUGGESTION_LIST,
  SuggestionRow,
  SuggestionViewToggle,
} from '@/modules/ai/components/SuggestionRow';
import { ExtractionStatus } from '@/modules/research/components/ExtractionStatus';
import { Highlight } from '@/modules/research/components/Highlight';
import { Badge } from '@/shared/components/Badge';
import { Button, buttonVariants } from '@/shared/components/Button';
import { Card } from '@/shared/components/Card';
import { Kbd } from '@/shared/components/Kbd';
import { Notification } from '@/shared/components/Notification';
import { PlanList, ReviewBar, RunMeter, RunStatus, RunSteps } from '@/shared/components/Run';
import { SignalTrace } from '@/shared/components/SignalTrace';
import { cn } from '@/shared/utils/cn';
import { Block, Frame, State, StateRow } from '../shared-bits';

/* The "AI" tag from SuggestionRow, with the engine names fixed so the page does not need a workspace. */
function Tag({
  children,
  tone = 'accent',
}: {
  children: string;
  tone?: 'accent' | 'warning' | 'neutral';
}) {
  return (
    <span
      className={cn(
        'inline-flex h-5 shrink-0 items-center rounded-xs px-1.5 type-caption',
        tone === 'accent' && 'bg-accent-subtle text-accent-text',
        tone === 'warning' && 'bg-warning-subtle text-warning-text',
        tone === 'neutral' && 'bg-layer-hover text-fg-secondary',
      )}
    >
      {children}
    </span>
  );
}

const rowBase =
  'group relative flex h-7 w-full items-center gap-2 rounded-sm px-2 text-[13px] transition-colors duration-fast ease-standard';

function NavRow({
  icon: Icon,
  label,
  state,
  collapsed,
}: {
  icon: typeof Home;
  label: string;
  state: 'default' | 'hover' | 'active';
  collapsed?: boolean;
}) {
  return (
    <span
      className={cn(
        rowBase,
        collapsed && 'w-9 justify-center px-0',
        state === 'active' && 'bg-layer-selected font-medium text-fg',
        state === 'hover' && 'bg-layer-hover text-fg',
        state === 'default' && 'text-fg-secondary',
      )}
    >
      <Icon size={15} aria-hidden="true" className="shrink-0" />
      {!collapsed && <span className="truncate">{label}</span>}
    </span>
  );
}

function Quote({
  who,
  color,
  children,
  selected,
}: {
  who: string;
  color: string;
  children: React.ReactNode;
  selected?: boolean;
}) {
  return (
    <li
      style={{ borderLeftColor: color, borderLeftWidth: 3 }}
      className={cn(
        'flex flex-col gap-2 border-b border-border px-4 py-3 last:border-b-0',
        selected && 'bg-accent-subtle/30',
      )}
    >
      <p className="type-body text-fg">{children}</p>
      <span className="flex flex-wrap items-center gap-2 type-caption text-fg-secondary">
        <span className="inline-flex items-center gap-1.5">
          <span
            aria-hidden="true"
            style={{ backgroundColor: color }}
            className="inline-flex size-4 items-center justify-center rounded-full text-[9px] font-semibold text-black"
          >
            {who.slice(0, 2).toUpperCase()}
          </span>
          <span className="text-fg">{who}</span>
          saved this quote
        </span>
        <span>·</span>
        <span className="font-mono">Interview 04 · 12:41</span>
      </span>
    </li>
  );
}

const STEPS = [
  { t: 'Create a project', d: 'Name the question you are answering', done: true },
  { t: 'Add a source', d: 'Paste a transcript or upload a file', done: true },
  { t: 'Find evidence', d: 'Save the quotes that matter', next: true },
  { t: 'Find patterns', d: 'Group evidence into themes' },
] as const;

export function ProductSpecimens() {
  const [openRow, setOpenRow] = useState(false);
  void openRow;
  return (
    <div className="flex flex-col gap-12">
      {/* ── Shell ── */}
      <Block
        id="shell"
        title="Shell and navigation"
        text="The sidebar sits on the canvas; the page floats beside it in one rounded panel. Navigation rows are 28 px tall at 13 px with a 15 px icon."
      >
        <div className="grid gap-6 lg:grid-cols-2">
          <Frame title="Sidebar item" note="default · hover · active">
            <div className="flex flex-col gap-1 bg-canvas p-3">
              <NavRow icon={Home} label="Home" state="default" />
              <NavRow icon={Library} label="Research" state="hover" />
              <NavRow icon={FolderKanban} label="Projects" state="active" />
            </div>
          </Frame>
          <Frame title="Collapsed, with tooltip" note="icon only below 768 px">
            <div className="flex items-start gap-3 bg-canvas p-3">
              <div className="flex flex-col gap-1">
                <NavRow icon={Home} label="Home" state="default" collapsed />
                <NavRow icon={FolderKanban} label="Projects" state="active" collapsed />
              </div>
              <span className="mt-8 rounded-sm bg-surface-raised px-2 py-1 type-caption text-fg shadow-overlay ring-1 ring-border">
                Projects
              </span>
            </div>
          </Frame>
          <Frame title="Sidebar section" note="collapsible group with a small heading">
            <div className="bg-canvas p-3">
              <p className="inline-flex h-6 items-center gap-1 rounded-xs px-2 text-xs font-medium text-fg-secondary">
                Workspace <ChevronDown size={12} aria-hidden="true" />
              </p>
              <p className="inline-flex h-6 items-center gap-1 rounded-xs px-2 text-xs font-medium text-fg-secondary">
                Your projects <ChevronDown size={12} aria-hidden="true" className="-rotate-90" />
              </p>
            </div>
          </Frame>
          <Frame title="Header bar" note="44 px: breadcrumbs left, actions right">
            <div className="flex h-11 items-center justify-between rounded-control border border-border bg-surface px-4 type-caption">
              <span className="text-fg-secondary">
                Projects / <span className="text-fg">Checkout interviews</span>
              </span>
              <span className="flex items-center gap-1">
                <Button size="sm" variant="ghost">
                  Share
                </Button>
                <Button size="sm" variant="ghost">
                  Edit
                </Button>
              </span>
            </div>
          </Frame>
          <Frame title="Command palette" note="opens with ⌘K">
            <div className="overflow-hidden rounded-card border border-border bg-surface-raised shadow-overlay">
              <div className="flex h-11 items-center gap-2 border-b border-border px-3">
                <Search size={15} className="text-fg-secondary" aria-hidden="true" />
                <span className="text-[13px] text-fg-muted">Search or jump to…</span>
                <Kbd className="ml-auto">esc</Kbd>
              </div>
              {['New project', 'Open Research', 'Switch to light theme'].map((c, i) => (
                <div
                  key={c}
                  className={cn(
                    'flex h-9 items-center gap-2 px-3 text-[13px]',
                    i === 0 ? 'bg-layer-selected text-fg' : 'text-fg-secondary',
                  )}
                >
                  <ArrowRight size={14} aria-hidden="true" />
                  {c}
                </div>
              ))}
            </div>
          </Frame>
          <Frame title="What’s new card" note="bottom of the sidebar">
            <div className="rounded-control border border-border bg-surface-raised p-3">
              <p className="flex items-center gap-1.5 text-xs font-medium text-fg">
                <Bell size={13} aria-hidden="true" /> What’s new
              </p>
              <p className="mt-1 type-caption text-fg-secondary">
                Trace design system, light theme and project guests.
              </p>
            </div>
          </Frame>
        </div>
        <Frame title="Project row" note="a dense list row: default, hover, archived">
          <div className="overflow-hidden rounded-card border border-border bg-surface">
            {[
              ['Checkout interviews', 'Why buyers abandon at the cost reveal', 'active', false],
              ['Onboarding diary study', 'First two weeks of use', 'active', true],
              ['Pricing page review', '', 'archived', false],
            ].map(([n, d, st, hover]) => (
              <div
                key={String(n)}
                className={cn(
                  'grid h-11 grid-cols-[minmax(0,1fr)_96px_112px_96px] items-center gap-x-4 border-b border-border px-4 last:border-b-0',
                  hover && 'bg-layer-hover',
                )}
              >
                <span className="flex min-w-0 items-center gap-2.5">
                  <span
                    aria-hidden="true"
                    className="flex size-5 shrink-0 items-center justify-center rounded-xs bg-accent-subtle font-mono text-[10px] font-semibold uppercase text-accent-text"
                  >
                    {String(n).slice(0, 1)}
                  </span>
                  <span className="shrink-0 truncate text-[13px] font-medium text-fg">{n}</span>
                  <span className="hidden min-w-0 truncate text-[13px] text-fg-secondary sm:block">
                    {d}
                  </span>
                </span>
                {st === 'archived' ? (
                  <Badge>Archived</Badge>
                ) : (
                  <Badge tone="success" dot>
                    Active
                  </Badge>
                )}
                <span className="text-xs text-fg-secondary">12 Dec 2026</span>
                <span className="text-xs text-fg-secondary">2 days ago</span>
              </div>
            ))}
          </div>
        </Frame>
      </Block>

      {/* ── AI ── */}
      <Block
        id="ai"
        title="AI suggestions"
        text="Resigna proposes; people decide. Suggestions sit in a dashed accent frame, say which engine made them (Resigna Basic, Motif or Chorus) and offer Accept and Dismiss. Vendor and model names never appear."
      >
        <Frame title="Engine tags and review state">
          <StateRow>
            <State label="Resigna Basic (free)">
              <Tag>Basic</Tag>
            </State>
            <State label="Motif (Pro)">
              <Tag>AI</Tag>
            </State>
            <State label="Chorus (Atlas)">
              <Tag>AI</Tag>
            </State>
            <State label="kind tag">
              <Tag tone="neutral">Theme</Tag>
            </State>
            <State label="needs attention">
              <Tag tone="warning">Check</Tag>
            </State>
            <State label="accepted">
              <ReviewStateBadge state="accepted" />
            </State>
            <State label="needs review">
              <ReviewStateBadge state="suggested" />
            </State>
          </StateRow>
        </Frame>
        <Frame
          title="Suggestion list (List view)"
          note="one 44 px line each; the chevron opens quotes and trace"
        >
          <div className="mb-3 flex justify-end">
            <SuggestionViewToggle />
          </div>
          <div className={SUGGESTION_LIST}>
            <SuggestionRow
              tag={<Tag>AI</Tag>}
              title="Unclear shipping costs"
              meta="9 quotes · 4 sources"
              reason="Buyers meet the delivery fee only on the last screen."
              actions={
                <>
                  <Button size="sm">Accept</Button>
                  <Button size="sm" variant="ghost">
                    Dismiss
                  </Button>
                </>
              }
            >
              <p className="type-caption text-fg-secondary">“I closed the tab.” · Interview 04</p>
            </SuggestionRow>
            <SuggestionRow
              tag={<Tag>Basic</Tag>}
              title="Trust in reviews"
              meta="5 quotes · 3 sources"
              highlighted
              actions={
                <>
                  <Button size="sm">Accept</Button>
                  <Button size="sm" variant="ghost">
                    Dismiss
                  </Button>
                </>
              }
            />
            <SuggestionRow
              tag={<Tag>AI</Tag>}
              title="Guest checkout is expected"
              meta="3 quotes · 2 sources"
              defaultOpen
              reason="Two participants named account creation as the reason they left."
            >
              <p className="type-caption text-fg-secondary">Opened: shows reason and evidence.</p>
            </SuggestionRow>
          </div>
        </Frame>
        <div className="grid gap-6 lg:grid-cols-2">
          <Frame title="Suggestion card (Grid view, default)">
            <div className="rounded-card border border-dashed border-accent-border bg-surface p-4">
              <div className="flex items-center gap-2">
                <Badge tone="accent">AI suggestion</Badge>
                <span className="type-caption text-fg-secondary">9 quotes · 4 sources</span>
              </div>
              <p className="mt-2 type-heading-sm">Unclear shipping costs</p>
              <p className="mt-1 type-body-sm text-fg-secondary">
                Buyers meet the delivery fee only on the last screen.
              </p>
              <div className="mt-3 flex gap-2">
                <Button size="sm" leadingIcon={Check}>
                  Accept
                </Button>
                <Button size="sm" variant="ghost" leadingIcon={X}>
                  Dismiss
                </Button>
              </div>
            </div>
          </Frame>
          <Frame title="Run progress" note="the signal trace plays while Resigna works">
            <div className="flex flex-col gap-3">
              <div role="status" className="flex items-center gap-3 type-body-sm text-fg-secondary">
                <SignalTrace
                  size="inherit"
                  decorative
                  className="size-5 shrink-0 text-accent-text"
                />
                Finding the signal…
              </div>
              <ol className="flex flex-col gap-1.5 type-caption text-fg-secondary">
                <li className="flex items-center gap-2 text-fg">
                  <Check size={12} aria-hidden="true" className="text-success-text" /> Read 8
                  sources
                </li>
                <li className="flex items-center gap-2 text-fg">
                  <Check size={12} aria-hidden="true" className="text-success-text" /> Grouped 48
                  quotes
                </li>
                <li className="flex items-center gap-2">
                  <SignalTrace size="inherit" decorative className="size-3 text-accent-text" />{' '}
                  Writing insights
                </li>
              </ol>
            </div>
          </Frame>
        </div>
        <Notification tone="info" title="Early access: Motif">
          Motif is Resigna’s AI for Pro. It is switched on per workspace, with consent, and sources
          marked limited or no consent are never sent.
        </Notification>
      </Block>

      {/* ── Research & evidence ── */}
      <Block
        id="evidence"
        title="Research and evidence"
        text="Evidence is the quote and where it came from. Every item keeps its source, speaker, timestamp and author, and links back to the exact words."
      >
        <Frame title="Source reading states" note="ExtractionStatus: waiting, reading, failed">
          <div className="grid gap-4 lg:grid-cols-3">
            <ExtractionStatus
              status="pending"
              errorMessage={null}
              isDocument
              readOnly={false}
              isPending={false}
              onExtract={() => undefined}
            />
            <ExtractionStatus
              status="extracting"
              errorMessage={null}
              isDocument={false}
              readOnly={false}
              isPending={false}
              onExtract={() => undefined}
            />
            <ExtractionStatus
              status="failed"
              errorMessage="The file is password protected."
              isDocument
              readOnly={false}
              isPending={false}
              onExtract={() => undefined}
            />
          </div>
        </Frame>
        <Frame
          title="Quote list"
          note="coloured left edge = who saved it; selected quote tinted"
          className="p-0"
        >
          <ul role="list" className="flex flex-col">
            <Quote who="Akshay" color="#8B7CFF">
              I was ready to pay, then the <Highlight text="delivery fee" term="delivery fee" />{' '}
              showed up on the last screen.
            </Quote>
            <Quote who="Meera" color="#22C55E" selected>
              Honestly I just wanted to check out as a guest.
            </Quote>
            <Quote who="Resigna" color="#F59E0B">
              Returns were easy, but I didn’t know that before buying.
            </Quote>
          </ul>
        </Frame>
        <div className="grid gap-6 lg:grid-cols-2">
          <Frame title="Author chip" note="who made it; AI marker when a suggestion">
            <StateRow>
              <State label="person">
                <span className="inline-flex items-center gap-1.5 type-caption text-fg-secondary">
                  <span className="inline-flex size-4 items-center justify-center rounded-full bg-[#8B7CFF] text-[9px] font-semibold text-black">
                    AK
                  </span>
                  <span className="text-fg">You</span> saved this quote
                </span>
              </State>
              <State label="AI">
                <span className="inline-flex items-center gap-1.5 type-caption text-fg-secondary">
                  <span className="inline-flex size-4 items-center justify-center rounded-full bg-[#22C55E] text-[9px] font-semibold text-black">
                    <Sparkles size={9} />
                  </span>
                  <span className="text-fg">Meera</span>
                  <span className="inline-flex items-center gap-0.5">
                    <Sparkles size={10} aria-hidden="true" /> AI
                  </span>
                </span>
              </State>
            </StateRow>
          </Frame>
          <Frame title="Evidence mix bar" note="shown only when two or more people contributed">
            <div className="flex flex-col gap-1.5">
              <div className="flex h-2 overflow-hidden rounded-pill bg-layer-hover">
                <span style={{ width: '55%', backgroundColor: '#8B7CFF' }} />
                <span style={{ width: '30%', backgroundColor: '#22C55E' }} />
                <span style={{ width: '15%', backgroundColor: '#F59E0B' }} />
              </div>
              <ul className="flex flex-wrap gap-x-3 type-caption text-fg-secondary">
                {[
                  ['You', 11, '#8B7CFF'],
                  ['Meera', 6, '#22C55E'],
                  ['Imported', 3, '#F59E0B'],
                ].map(([n, c, col]) => (
                  <li key={String(n)} className="inline-flex items-center gap-1.5">
                    <span
                      className="size-2 rounded-full"
                      style={{ backgroundColor: String(col) }}
                    />
                    {n} {c}
                  </li>
                ))}
              </ul>
            </div>
          </Frame>
        </div>
        <div className="grid gap-6 lg:grid-cols-2">
          <Frame title="Participant and consent">
            <StateRow>
              <State label="full consent">
                <Badge tone="success" dot>
                  Full
                </Badge>
              </State>
              <State label="limited">
                <Badge tone="warning" dot>
                  Limited
                </Badge>
              </State>
              <State label="none">
                <Badge tone="danger" dot>
                  No consent
                </Badge>
              </State>
            </StateRow>
            <Notification tone="warning" title="Consent limits AI" className="mt-4">
              Quotes from this participant are kept out of AI runs.
            </Notification>
          </Frame>
          <Frame title="Recorder" note="in-app recording and transcription">
            <div className="flex items-center gap-3">
              <span className="inline-flex size-9 items-center justify-center rounded-full bg-danger-subtle text-danger-text">
                <Mic size={16} aria-hidden="true" />
              </span>
              <div>
                <p className="text-[13px] font-medium">Recording</p>
                <p className="font-mono text-xs text-fg-secondary tabular-nums">00:12:41</p>
              </div>
              <Button variant="secondary" size="sm" className="ml-auto">
                Stop
              </Button>
            </div>
          </Frame>
        </div>
      </Block>

      {/* ── Knowledge ── */}
      <Block
        id="knowledge"
        title="Knowledge: themes, insights, patterns"
        text="Themes group evidence, insights say what it means, and every one can show its trace back to the quotes."
      >
        <div className="grid gap-6 lg:grid-cols-2">
          <Frame title="Theme card" className="p-0">
            <div className="rounded-card">
              <header className="flex flex-wrap items-baseline gap-x-3 border-b border-border px-4 py-2.5">
                <h4 className="text-[13px] font-semibold">Unclear shipping costs</h4>
                <span className="type-caption text-fg-secondary">9 quotes</span>
                <ReviewStateBadge state="accepted" />
              </header>
              <ul className="flex flex-col gap-1.5 px-4 py-3 type-caption text-fg-secondary">
                <li>“The fee only showed on the last screen.”</li>
                <li>“I didn’t know delivery cost extra.”</li>
              </ul>
            </div>
          </Frame>
          <Frame title="Insight with trace" note="the trace opens the quotes under it">
            <p className="type-heading-sm">Buyers abandon at the cost reveal</p>
            <div className="mt-2 flex gap-2">
              <ReviewStateBadge state="accepted" />
              <Badge>Confidence: medium</Badge>
            </div>
            <p className="mt-3 inline-flex items-center gap-1 type-label text-accent-text">
              <ChevronDown size={12} aria-hidden="true" /> Trace · 6 quotes · 3 sources
            </p>
            <ul className="mt-2 flex flex-col gap-2 border-l-2 border-border pl-3 type-body-sm text-fg-secondary">
              <li>
                <span className="text-fg">Interview 04</span>
                <span className="block type-caption">“I closed the tab.”</span>
              </li>
              <li>
                <span className="text-fg">Survey, row 18</span>
                <span className="block type-caption">“Shipping was a surprise.”</span>
              </li>
            </ul>
          </Frame>
          <Frame title="Pattern (found across studies)">
            <div className="rounded-card border border-dashed border-accent-border bg-surface p-4">
              <Badge tone="accent">Pattern</Badge>
              <p className="mt-2 text-[13px] font-medium">
                Cost surprises show up in Checkout and Pricing studies
              </p>
              <p className="mt-1 type-caption text-fg-secondary">2 studies · 14 quotes</p>
            </div>
          </Frame>
          <Frame title="Empty state: nothing to review" className="grid place-items-center">
            <div className="rounded-control border border-dashed border-border px-3 py-6 text-center type-caption text-fg-muted">
              Nothing here yet. Accepted evidence will group into themes.
            </div>
          </Frame>
        </div>
      </Block>

      {/* ── Ask / agent ── */}
      <Block
        id="agent"
        title="Ask your research"
        text="Questions get an answer written only from your evidence, with numbered citations that open the quote."
      >
        <div className="grid gap-6 lg:grid-cols-2">
          <Frame title="Ask box">
            <div className="rounded-card border border-border-strong bg-surface-raised">
              <p className="px-3 pt-3 text-sm text-fg-muted">Ask about your research…</p>
              <div className="flex items-center gap-2 px-2 pb-2 pt-6">
                <span className="inline-flex h-7 items-center gap-1.5 rounded-control border border-border px-2 text-xs text-fg-secondary">
                  <Search size={12} aria-hidden="true" /> All projects
                </span>
                <Button size="sm" className="ml-auto" leadingIcon={ArrowRight}>
                  Ask
                </Button>
              </div>
            </div>
          </Frame>
          <Frame title="Answer with citations">
            <p className="text-sm leading-6 text-fg">
              Buyers said the delivery fee surprised them at the last step{' '}
              <sup className="rounded-xs bg-accent-subtle px-1 font-mono text-2xs text-accent-text">
                1
              </sup>
              .
            </p>
            <div className="mt-3 flex gap-2.5 rounded-control border border-border px-3 py-2">
              <span className="mt-0.5 inline-flex size-5 shrink-0 items-center justify-center rounded-xs bg-accent-subtle font-mono text-2xs text-accent-text">
                1
              </span>
              <span className="flex min-w-0 flex-col gap-0.5">
                <span className="text-[13px] text-fg">
                  “The fee only showed on the last screen.”
                </span>
                <span className="truncate text-xs text-fg-secondary">
                  Interview 04 · Checkout interviews
                </span>
              </span>
            </div>
          </Frame>
        </div>
      </Block>

      {/* ── Runs ── */}
      <Block
        id="runs"
        title="R-Agent runs"
        text="Work R-Agent does over several steps. A hand always marks a stop where a person decides; nothing is kept before that."
      >
        <Frame title="Run status" note="The state is always in words, never colour alone.">
          <StateRow>
            {(['working', 'waiting', 'paused', 'finished', 'stopped', 'failed'] as const).map(
              (state) => (
                <State key={state} label={state}>
                  <RunStatus state={state} />
                </State>
              ),
            )}
          </StateRow>
        </Frame>
        <div className="grid gap-6 lg:grid-cols-2">
          <Frame title="Run steps">
            <RunSteps
              currentId="group"
              steps={[
                {
                  id: 'read',
                  title: 'Read new interviews',
                  state: 'done',
                  detail: '16 quotes, 14 observations',
                  by: 'Motif',
                },
                {
                  id: 'group',
                  title: 'Group observations into themes',
                  state: 'running',
                  by: 'Motif',
                },
                {
                  id: 'review',
                  title: 'You review evidence and themes',
                  state: 'todo',
                  by: 'You',
                  person: true,
                },
                { id: 'draft', title: 'Draft insights', state: 'todo', by: 'Motif' },
              ]}
            />
          </Frame>
          <Frame title="Step states">
            <RunSteps
              label="Step states"
              steps={[
                {
                  id: 'waiting',
                  title: 'Waiting',
                  state: 'waiting',
                  detail: 'Waiting for you',
                  person: true,
                },
                { id: 'done', title: 'Done', state: 'done' },
                {
                  id: 'skipped',
                  title: 'Skipped',
                  state: 'skipped',
                  detail: 'Nothing new to review',
                },
                { id: 'failed', title: 'Failed', state: 'failed', detail: 'No usable answer' },
              ]}
            />
          </Frame>
        </div>
        <Frame title="Plan" note="The same steps before a run starts, with who does each one.">
          <PlanList
            items={[
              {
                id: 'read',
                title: 'Read new interviews',
                note: '2 interviews to read',
                by: 'Motif',
              },
              {
                id: 'review',
                title: 'You review evidence',
                note: 'Nothing is kept until you tick it',
                by: 'You',
                person: true,
              },
              {
                id: 'check',
                title: 'Check its own work',
                note: 'Evidence and counts',
                by: 'Rules',
              },
            ]}
          />
        </Frame>
        <div className="grid gap-6 lg:grid-cols-2">
          <Frame title="Review bar" className="overflow-hidden p-0">
            <ReviewBar summary="3 of 4 selected">
              <Button trailingIcon={ArrowRight}>Accept 3 and continue</Button>
            </ReviewBar>
          </Frame>
          <Frame title="Run limits">
            <RunMeter label="Spent" value={0.12} max={0.6} text="$0.12 of $0.60" />
            <RunMeter label="Steps" value={3} max={8} text="3 of 8" />
          </Frame>
        </div>
      </Block>

      {/* ── Onboarding ── */}
      <Block
        id="onboarding"
        title="Onboarding"
        text="A first-run checklist, a next-step chip that says what to do and goes there, and a short guided tour."
      >
        <div className="grid gap-6 lg:grid-cols-2">
          <Frame title="Getting started checklist" className="p-0">
            <Card padding="none" className="overflow-hidden border-0">
              <div className="flex items-start justify-between gap-4 px-5 pb-3 pt-4">
                <div>
                  <h4 className="type-label text-fg">Getting started</h4>
                  <p className="text-xs text-fg-secondary">
                    From a first project to a finding you can share.
                  </p>
                </div>
                <span className="font-mono text-xs text-fg-secondary tabular-nums">2 of 4</span>
              </div>
              <div
                role="progressbar"
                aria-label="Getting started progress"
                aria-valuemin={0}
                aria-valuemax={4}
                aria-valuenow={2}
                className="mx-5 h-1 overflow-hidden rounded-full bg-layer-hover"
              >
                <div className="h-full w-1/2 rounded-full bg-accent" />
              </div>
              <ol className="mt-2 flex flex-col pb-2">
                {STEPS.map((s, i) => (
                  <li
                    key={s.t}
                    className={cn(
                      'flex items-center gap-3 px-5 py-2.5',
                      'next' in s && s.next && 'bg-accent-subtle',
                    )}
                  >
                    <span
                      className={cn(
                        'flex size-5 shrink-0 items-center justify-center rounded-full border text-[11px] font-medium',
                        'done' in s && s.done
                          ? 'border-transparent bg-accent text-on-accent'
                          : 'next' in s && s.next
                            ? 'border-accent-border text-accent-text'
                            : 'border-border-strong text-fg-muted',
                      )}
                    >
                      {'done' in s && s.done ? <Check size={12} strokeWidth={3} /> : i + 1}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p
                        className={cn(
                          'text-[13px]',
                          'done' in s && s.done
                            ? 'text-fg-secondary line-through decoration-fg-muted'
                            : 'text-fg',
                        )}
                      >
                        {s.t}
                      </p>
                      {!('done' in s && s.done) && (
                        <p className="truncate text-xs text-fg-secondary">{s.d}</p>
                      )}
                    </div>
                    {!('done' in s && s.done) && (
                      <span
                        className={buttonVariants({
                          variant: 'next' in s && s.next ? 'primary' : 'secondary',
                          size: 'sm',
                        })}
                      >
                        Do it
                        <ArrowRight aria-hidden="true" />
                      </span>
                    )}
                  </li>
                ))}
              </ol>
            </Card>
          </Frame>
          <div className="flex flex-col gap-6">
            <Frame title="Next step chip">
              <span className="inline-flex h-7 max-w-full items-center gap-1.5 rounded-full border border-accent-border bg-accent-subtle px-3 text-xs text-accent-text">
                <Compass size={13} aria-hidden="true" className="shrink-0" />
                <span className="truncate">
                  <span className="font-medium">Next step:</span> Find evidence
                </span>
                <ArrowRight size={12} aria-hidden="true" className="shrink-0" />
              </span>
            </Frame>
            <Frame title="Tour popover" note="a spotlight on the real control">
              <div className="max-w-xs rounded-card border border-border bg-surface-raised p-4 shadow-overlay">
                <p className="type-label text-fg">Save the quotes that matter</p>
                <p className="mt-1 type-body-sm text-fg-secondary">
                  Select text in a source and press Save as evidence.
                </p>
                <div className="mt-3 flex items-center justify-between">
                  <span className="font-mono text-xs text-fg-secondary">2 / 5</span>
                  <Button size="sm">Next</Button>
                </div>
              </div>
            </Frame>
          </div>
        </div>
      </Block>

      {/* ── Sharing & team ── */}
      <Block
        id="sharing"
        title="Sharing and team"
        text="Roles are visible, guests are labelled and time-boxed, and shared pages never expose more than was shared."
      >
        <div className="grid gap-6 lg:grid-cols-2">
          <Frame title="Guest banner" className="p-0">
            <div className="m-4 flex flex-wrap items-center gap-2 rounded-card border border-border bg-surface px-3 py-2 text-[13px] text-fg-secondary">
              <Badge tone="accent">Guest</Badge>
              <span>
                You have Viewer access to this project from Acme. Other projects are not shared.
              </span>
              <Badge tone="warning">Ends in 3 days</Badge>
            </div>
          </Frame>
          <Frame title="Roles and member row">
            <div className="flex flex-col divide-y divide-border">
              {[
                ['Akshay', 'Owner', 'accent'],
                ['Meera', 'Editor', 'neutral'],
                ['Dev', 'Viewer', 'neutral'],
              ].map(([n, r, t]) => (
                <div key={n} className="flex items-center gap-3 py-2">
                  <span className="inline-flex size-6 items-center justify-center rounded-full bg-layer-selected text-[10px] font-semibold">
                    <UserRound size={12} aria-hidden="true" />
                  </span>
                  <span className="flex-1 text-[13px]">{n}</span>
                  <Badge tone={t as 'accent' | 'neutral'}>{r}</Badge>
                </div>
              ))}
            </div>
          </Frame>
        </div>
      </Block>

      {/* ── Billing ── */}
      <Block
        id="billing"
        title="Plans, usage and billing"
        text="The current plan, what is used, and a calm upgrade path. Prices are per seat, GST included."
      >
        <div className="grid gap-6 lg:grid-cols-2">
          <Frame title="Current plan card">
            <h4 className="flex items-center gap-2 text-[15px] font-semibold">
              Pro plan <Badge tone="success">Trial</Badge>
            </h4>
            <p className="mt-1 text-[13px] text-fg-secondary">
              Motif AI and cross-study search. 5 days left.
            </p>
            <dl className="mt-4 grid grid-cols-3 gap-4 border-t border-border pt-4">
              {[
                ['People', '3'],
                ['Projects', '5'],
                ['Seats', '3'],
              ].map(([k, v]) => (
                <div key={k}>
                  <dt className="type-caption text-fg-secondary">{k}</dt>
                  <dd className="text-lg font-semibold tabular-nums">{v}</dd>
                </div>
              ))}
            </dl>
          </Frame>
          <Frame title="Usage meter">
            <div className="flex flex-col gap-3">
              {[
                ['Transcription', 78, 'bg-accent'],
                ['Motif runs', 96, 'bg-warning'],
              ].map(([k, v, c]) => (
                <div key={String(k)}>
                  <div className="mb-1 flex justify-between type-caption text-fg-secondary">
                    <span>{k}</span>
                    <span className="font-mono tabular-nums">{v}%</span>
                  </div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-layer-hover">
                    <div
                      className={cn('h-full rounded-full', String(c))}
                      style={{ width: `${v}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </Frame>
        </div>
      </Block>

      {/* ── Integrations ── */}
      <Block
        id="integrations"
        title="Integrations"
        text="One tile per app with its logo, a status badge and one action underneath. Attention uses the warning border."
      >
        <Frame title="Integration tiles" note="connected · available · needs attention">
          <ul className="grid grid-cols-2 gap-x-5 gap-y-6 sm:grid-cols-3">
            {[
              ['FigJam', 'Sync themes both ways', 'Connected', 'success', 'Manage', false],
              ['Google Meet', 'Import meeting transcripts', '', 'neutral', 'Connect', false],
              [
                'Zoom',
                'Reconnect to keep importing',
                'Needs attention',
                'warning',
                'Reconnect',
                true,
              ],
            ].map(([n, d, s, t, a, warn]) => (
              <li key={String(n)} className="flex min-w-0 flex-col gap-3">
                <div
                  className={cn(
                    'flex min-h-40 flex-1 flex-col items-center justify-center gap-2.5 rounded-card border bg-surface p-4 text-center',
                    warn ? 'border-warning' : 'border-border',
                  )}
                >
                  <span className="flex size-12 items-center justify-center rounded-card bg-surface-raised ring-1 ring-border">
                    <MessageSquare size={20} aria-hidden="true" className="text-fg-secondary" />
                  </span>
                  <span className="text-[15px] font-semibold">{n}</span>
                  <span className="type-caption text-fg-secondary">{d}</span>
                  <span className="flex h-5 items-center">
                    {s && (
                      <Badge tone={t as 'success' | 'warning'} dot>
                        {s}
                      </Badge>
                    )}
                  </span>
                </div>
                <span className={buttonVariants({ variant: 'secondary', size: 'sm' })}>{a}</span>
              </li>
            ))}
          </ul>
        </Frame>
      </Block>

      {/* ── Documents ── */}
      <Block
        id="outputs"
        title="Findings and shared pages"
        text="Outputs people share read like a document: a clear title, the claim, then the evidence under it."
      >
        <Frame title="Findings row and shared header">
          <div className="flex items-center gap-3 border-b border-border pb-3">
            <FileText size={15} className="text-fg-secondary" aria-hidden="true" />
            <span className="flex-1 text-[13px] font-medium">Why buyers abandon checkout</span>
            <Badge tone="success">Shared</Badge>
            <Button size="sm" variant="secondary">
              Share
            </Button>
          </div>
          <p className="mt-3 type-caption text-fg-secondary">
            Shared pages are read-only, open without signing in, and can be switched off at any
            time.
          </p>
        </Frame>
      </Block>
    </div>
  );
}

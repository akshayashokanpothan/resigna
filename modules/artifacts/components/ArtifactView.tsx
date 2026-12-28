'use client';

import Link from 'next/link';
import { AlertTriangle, Quote, X } from '@/shared/icons';
import { ROUTES } from '@/shared/constants/routes';
import { cn } from '@/shared/utils/cn';
import { CITE_KIND_LABELS, CITE_RISK_LABELS, lineSupport } from '../domain/artifact.domain';
import { templateOf, type SectionDef } from '../domain/templates';
import type { ArtifactDoc, ArtifactLine, Cite, Stage } from '../types/artifacts.types';

/** Where a citation opens: the card it names, or the quote in its source. */
export function citeHref(projectId: string | null, cite: Cite): string | null {
  if (!projectId || !cite.id || cite.id === 'shared') return null;
  switch (cite.kind) {
    case 'insight':
      return `${ROUTES.project(projectId, 'insights')}#insight-${cite.id}`;
    case 'theme':
      return `${ROUTES.project(projectId, 'themes')}#theme-${cite.id}`;
    case 'opportunity':
      return `${ROUTES.project(projectId, 'opportunities')}#opportunity-${cite.id}`;
    case 'observation':
      return ROUTES.project(projectId, 'observations');
    case 'evidence':
      return cite.sourceId ? ROUTES.source(projectId, cite.sourceId, cite.id) : null;
  }
}

const truncate = (s: string, n = 64) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);

/** A small chip for one citation; it opens what it cites, and says when it no longer holds. */
export function CiteChip({
  projectId,
  cite,
  onRemove,
}: {
  projectId: string | null;
  cite: Cite;
  onRemove?: () => void;
}) {
  const href = citeHref(projectId, cite);
  const kind = CITE_KIND_LABELS[cite.kind];
  const text =
    cite.risk === 'deleted' || !cite.id
      ? 'Deleted'
      : cite.risk === 'consent_withdrawn' && !cite.label
        ? 'Hidden quote'
        : truncate(cite.label || kind);
  const name = `${kind}: ${cite.label || text}${cite.risk ? ` (${CITE_RISK_LABELS[cite.risk]})` : ''}`;
  const body = (
    <>
      <span className="font-medium">{kind}</span>
      <span className="truncate">{text}</span>
      {cite.risk && cite.risk !== 'deleted' && (
        <span className="shrink-0">· {CITE_RISK_LABELS[cite.risk]}</span>
      )}
    </>
  );
  const chip = cn(
    'inline-flex h-6 max-w-full items-center gap-1 rounded-pill border px-2 text-[12px] focus-ring',
    cite.risk
      ? 'border-transparent bg-danger-subtle text-danger-text'
      : 'border-border bg-layer-hover text-fg-secondary hover:text-fg',
  );
  return (
    <span className="inline-flex max-w-full items-center gap-0.5">
      {href && !cite.risk ? (
        <Link href={href} className={chip} aria-label={name} title={cite.label}>
          {body}
        </Link>
      ) : (
        <span
          className={chip}
          aria-label={name}
          title={cite.label}
          role={cite.risk ? 'note' : undefined}
        >
          {body}
        </span>
      )}
      {onRemove && (
        <button
          type="button"
          onClick={onRemove}
          aria-label={`Remove citation: ${cite.label || text}`}
          className="rounded-pill p-0.5 text-fg-secondary hover:text-fg focus-ring"
        >
          <X size={12} aria-hidden="true" />
        </button>
      )}
    </span>
  );
}

/** Says when a line no longer stands on what it cites. */
export function LineFlag({ line, section }: { line: ArtifactLine; section?: SectionDef }) {
  const support = lineSupport(line, section);
  if (support === 'supported') return null;
  return (
    <p role="note" className="flex items-center gap-1.5 type-caption text-warning-text">
      <AlertTriangle size={12} className="shrink-0" aria-hidden="true" />
      {line.cites.length === 0
        ? 'Unsupported: this line cites nothing.'
        : support === 'unsupported'
          ? 'Unsupported: nothing it cites still holds.'
          : 'Weakened: some of what it cites no longer holds.'}
    </p>
  );
}

function QuoteLine({ projectId, line }: { projectId: string | null; line: ArtifactLine }) {
  const quote = line.cites.find((c) => c.kind === 'evidence');
  const hidden = !quote || !quote.id || quote.risk === 'consent_withdrawn' || !quote.label;
  return (
    <li aria-label="Quote" className="flex flex-col gap-1.5">
      <blockquote
        className={cn(
          'flex gap-2 border-l-2 pl-3 type-body-sm',
          hidden ? 'border-danger text-fg-secondary italic' : 'border-accent-border text-fg',
        )}
      >
        <Quote size={14} className="mt-0.5 shrink-0 text-fg-secondary" aria-hidden="true" />
        <span>
          {hidden
            ? quote?.risk === 'consent_withdrawn'
              ? 'Quote hidden: the participant withdrew consent.'
              : 'This quote was deleted.'
            : `“${quote.label}”`}
          {!hidden && quote.participant && (
            <span className="ml-1.5 font-mono text-xs text-fg-secondary">{quote.participant}</span>
          )}
        </span>
      </blockquote>
      {line.text && <p className="pl-3 type-caption text-fg-secondary">{line.text}</p>}
      <div className="flex flex-wrap gap-1 pl-3">
        {!hidden && quote && citeHref(projectId, quote) && (
          <Link
            href={citeHref(projectId, quote)!}
            className="rounded-xs type-caption text-accent-text hover:underline focus-ring print:hidden"
          >
            Open in source
          </Link>
        )}
        {line.cites
          .filter((c) => c !== quote || hidden)
          .map((c, n) => (
            <CiteChip key={`${c.kind}-${c.id}-${n}`} projectId={projectId} cite={c} />
          ))}
      </div>
    </li>
  );
}

function Line({
  projectId,
  line,
  section,
}: {
  projectId: string | null;
  line: ArtifactLine;
  section: SectionDef;
}) {
  if (section.quotes) return <QuoteLine projectId={projectId} line={line} />;
  return (
    <li aria-label={line.text} className="flex flex-col gap-1.5">
      <p className="type-body-sm text-fg">{line.text}</p>
      {line.cites.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {line.cites.map((c, n) => (
            <CiteChip key={`${c.kind}-${c.id}-${n}`} projectId={projectId} cite={c} />
          ))}
        </div>
      )}
      {projectId && <LineFlag line={line} section={section} />}
    </li>
  );
}

function Section({
  projectId,
  section,
  lines,
  wide,
}: {
  projectId: string | null;
  section: SectionDef;
  lines: ArtifactLine[];
  wide?: boolean;
}) {
  return (
    <section
      aria-label={section.label}
      className={cn(
        'flex flex-col gap-3 rounded-card border border-border bg-surface-raised p-4',
        wide && 'md:col-span-2',
      )}
    >
      <header>
        <h3 className="type-heading-sm text-fg">{section.label}</h3>
        <p className="type-caption text-fg-secondary">
          {section.quotes && !projectId ? 'Their own words, by participant code.' : section.hint}
        </p>
      </header>
      {lines.length === 0 ? (
        <p className="type-caption text-fg-secondary">Nothing here yet.</p>
      ) : (
        <ul role="list" className="flex flex-col gap-3">
          {lines.map((l) => (
            <Line key={l.id} projectId={projectId} line={l} section={section} />
          ))}
        </ul>
      )}
    </section>
  );
}

/** The stages a journey map shows, plus a column for lines not placed in one. */
export function journeyColumns(doc: ArtifactDoc): (Stage | null)[] {
  const ids = new Set(doc.stages.map((s) => s.id));
  const unplaced = Object.values(doc.sections).some((lines) =>
    lines.some((l) => !l.stage || !ids.has(l.stage)),
  );
  return [...doc.stages, ...(unplaced ? [null] : [])];
}

/** A journey map: stages across, lanes down; each cell lists its lines and what they cite. */
function JourneyGrid({ projectId, doc }: { projectId: string | null; doc: ArtifactDoc }) {
  const t = templateOf(doc.type);
  const cols = t.stages!;
  const columns = journeyColumns(doc);
  const ids = new Set(doc.stages.map((s) => s.id));
  const inColumn = (l: ArtifactLine, col: Stage | null) =>
    col ? l.stage === col.id : !l.stage || !ids.has(l.stage);
  return (
    <div className="overflow-x-auto rounded-card border border-border">
      <table className="w-full min-w-[720px] table-fixed border-collapse text-left">
        <caption className="sr-only">
          {t.label}: {cols.label.toLowerCase()} across, {cols.rows.toLowerCase()} down
        </caption>
        <thead>
          <tr className="bg-layer-hover">
            <th scope="col" className="w-36 p-3 type-label text-fg-secondary">
              <span className="sr-only">{cols.rows}</span>
            </th>
            {columns.map((c) => (
              <th
                key={c?.id ?? 'unplaced'}
                scope="col"
                className={cn('p-3 type-heading-sm', c ? 'text-fg' : 'text-fg-secondary')}
              >
                {c?.name ?? cols.none}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {t.sections.map((section) => (
            <tr key={section.id} className="border-t border-border align-top">
              <th scope="row" className="p-3">
                <span className="block type-label text-fg">{section.label}</span>
                <span className="block type-caption font-normal text-fg-secondary">
                  {section.hint}
                </span>
              </th>
              {columns.map((c) => {
                const lines = (doc.sections[section.id] ?? []).filter((l) => inColumn(l, c));
                return (
                  <td
                    key={c?.id ?? 'unplaced'}
                    aria-label={`${section.label}, ${c?.name ?? cols.none.toLowerCase()}`}
                    className="border-l border-border p-3"
                  >
                    {lines.length > 0 && (
                      <ul role="list" className="flex flex-col gap-3">
                        {lines.map((l) => (
                          <Line key={l.id} projectId={projectId} line={l} section={section} />
                        ))}
                      </ul>
                    )}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** An artifact as people read it: its name and summary, then its sections with what every line rests on. */
export function ArtifactView({
  projectId,
  doc,
  showName = true,
}: {
  /** Null on a share link: nothing links into the project and no line is flagged. */
  projectId: string | null;
  doc: ArtifactDoc;
  /** Off when the page title already shows the name. */
  showName?: boolean;
}) {
  const t = templateOf(doc.type);
  return (
    <article
      aria-label={`${t.label}: ${doc.name}`}
      data-export="artifact"
      className="flex flex-col gap-4"
    >
      <header className="flex flex-col gap-1.5">
        <h2 className={showName ? 'type-heading-md text-fg' : 'sr-only'}>{doc.name}</h2>
        {doc.summary && <p className="max-w-3xl type-body text-fg">{doc.summary}</p>}
        {doc.basedOn && (
          <p className="type-caption text-fg-secondary">
            <span className="font-medium">Based on:</span> {doc.basedOn}
          </p>
        )}
      </header>
      {t.layout === 'journey' ? (
        <JourneyGrid projectId={projectId} doc={doc} />
      ) : (
        <div className={cn('grid gap-3', t.layout === 'grid' && 'md:grid-cols-2')}>
          {t.sections.map((s, n) => (
            <Section
              key={s.id}
              projectId={projectId}
              section={s}
              lines={doc.sections[s.id] ?? []}
              wide={
                t.layout === 'grid' &&
                (s.quotes || (n === t.sections.length - 1 && t.sections.length % 2 === 1))
              }
            />
          ))}
        </div>
      )}
    </article>
  );
}

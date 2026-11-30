'use client';

import Link from 'next/link';
import { AlertTriangle, Quote, X } from 'lucide-react';
import { ROUTES } from '@/shared/constants/routes';
import { cn } from '@/shared/utils/cn';
import {
  CITE_KIND_LABELS,
  CITE_RISK_LABELS,
  PERSONA_SECTION_HINTS,
  PERSONA_SECTION_LABELS,
  lineSupport,
} from '../domain/persona.domain';
import type { Cite, PersonaDoc, PersonaLine, PersonaSectionId } from '../types/artifacts.types';

/** Where a citation opens: the card it names, or the quote in its source. */
export function citeHref(projectId: string, cite: Cite): string | null {
  if (!cite.id) return null;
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
  projectId: string;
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
        <span className={chip} aria-label={name} title={cite.label} role="note">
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
export function LineFlag({ line }: { line: PersonaLine }) {
  const support = lineSupport(line);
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

function QuoteLine({ projectId, line }: { projectId: string; line: PersonaLine }) {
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
            className="rounded-xs type-caption text-accent-text hover:underline focus-ring"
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

function Section({
  projectId,
  section,
  lines,
}: {
  projectId: string;
  section: PersonaSectionId;
  lines: PersonaLine[];
}) {
  return (
    <section
      aria-label={PERSONA_SECTION_LABELS[section]}
      className={cn(
        'flex flex-col gap-3 rounded-card border border-border bg-surface-raised p-4',
        section === 'quotes' && 'md:col-span-2',
      )}
    >
      <header>
        <h3 className="type-heading-sm text-fg">{PERSONA_SECTION_LABELS[section]}</h3>
        <p className="type-caption text-fg-secondary">{PERSONA_SECTION_HINTS[section]}</p>
      </header>
      {lines.length === 0 ? (
        <p className="type-caption text-fg-secondary">Nothing here yet.</p>
      ) : (
        <ul role="list" className="flex flex-col gap-3">
          {section === 'quotes'
            ? lines.map((l) => <QuoteLine key={l.id} projectId={projectId} line={l} />)
            : lines.map((l) => (
                <li key={l.id} aria-label={l.text} className="flex flex-col gap-1.5">
                  <p className="type-body-sm text-fg">{l.text}</p>
                  <div className="flex flex-wrap gap-1">
                    {l.cites.map((c, n) => (
                      <CiteChip key={`${c.kind}-${c.id}-${n}`} projectId={projectId} cite={c} />
                    ))}
                  </div>
                  <LineFlag line={l} />
                </li>
              ))}
        </ul>
      )}
    </section>
  );
}

/** A persona as people read it: who it is, then each section with what every line rests on. */
export function PersonaView({
  projectId,
  doc,
  showName = true,
}: {
  projectId: string;
  doc: PersonaDoc;
  /** Off when the page title already shows the name. */
  showName?: boolean;
}) {
  return (
    <article aria-label={`Persona: ${doc.name}`} className="flex flex-col gap-4">
      <header className="flex flex-col gap-1.5">
        <h2 className={showName ? 'type-heading-md text-fg' : 'sr-only'}>{doc.name}</h2>
        {doc.summary && <p className="max-w-3xl type-body text-fg">{doc.summary}</p>}
        {doc.basedOn && (
          <p className="type-caption text-fg-secondary">
            <span className="font-medium">Based on:</span> {doc.basedOn}
          </p>
        )}
      </header>
      <div className="grid gap-3 md:grid-cols-2">
        {(['goals', 'needs', 'painPoints', 'behaviours', 'quotes'] as const).map((s) => (
          <Section key={s} projectId={projectId} section={s} lines={doc.sections[s]} />
        ))}
      </div>
    </article>
  );
}

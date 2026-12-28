'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ChevronDown, ChevronRight } from '@/shared/icons';
import { ROUTES } from '@/shared/constants/routes';
import type { Insight, InsightQuote } from '../types/knowledge.types';

interface InsightTraceProps {
  insight: Insight;
  projectId: string;
  participantLabels: Map<string, string>;
}

/** The quotes behind an insight, grouped by study and then by source. */
export function traceOf(quotes: InsightQuote[]) {
  const studies = new Map<
    string,
    {
      title: string;
      sources: Map<string, { title: string; quotes: number; participants: Set<string> }>;
    }
  >();
  for (const q of quotes) {
    const key = q.studyId ?? 'none';
    const study = studies.get(key) ?? {
      title: q.studyTitle ?? 'No study',
      sources: new Map(),
    };
    const source = study.sources.get(q.sourceId) ?? {
      title: q.sourceTitle,
      quotes: 0,
      participants: new Set<string>(),
    };
    source.quotes++;
    if (q.participantId) source.participants.add(q.participantId);
    study.sources.set(q.sourceId, source);
    studies.set(key, study);
  }
  return studies;
}

/**
 * A relationship view for one insight (Phase 5c): the themes it draws on and,
 * study by study, the sources its quotes come from, each linked. It answers
 * "which studies found this?" without a graph on every screen.
 */
export function InsightTrace({ insight: i, projectId, participantLabels }: InsightTraceProps) {
  const [open, setOpen] = useState(false);
  const quotes = [...i.supports, ...i.contradicts];
  const studies = traceOf(quotes);
  return (
    <div className="flex flex-col gap-1.5">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="flex items-center gap-1 self-start rounded-xs type-label text-accent-text hover:underline focus-ring"
      >
        {open ? (
          <ChevronDown size={14} aria-hidden="true" />
        ) : (
          <ChevronRight size={14} aria-hidden="true" />
        )}
        Where this comes from
      </button>
      {open && (
        <ol
          aria-label="Where this comes from"
          className="flex flex-col gap-2 border-l-2 border-border pl-3"
        >
          <li className="type-body-sm text-fg-secondary">
            <span className="text-fg">Themes:</span>{' '}
            {i.themes.length ? i.themes.map((t) => t.name).join(', ') : 'none'}
          </li>
          {[...studies.entries()].map(([id, s]) => (
            <li key={id} aria-label={`Study: ${s.title}`} className="flex flex-col gap-1">
              {id === 'none' ? (
                <span className="type-body-sm text-fg">{s.title}</span>
              ) : (
                <Link
                  href={ROUTES.study(projectId, id)}
                  className="self-start rounded-xs type-body-sm text-fg hover:underline focus-ring"
                >
                  Study: {s.title}
                </Link>
              )}
              <ul className="flex flex-col gap-0.5 pl-3">
                {[...s.sources.entries()].map(([sourceId, src]) => (
                  <li key={sourceId}>
                    <Link
                      href={ROUTES.source(projectId, sourceId)}
                      className="rounded-xs type-caption text-fg-secondary hover:text-fg focus-ring"
                    >
                      {src.title} · {src.quotes} {src.quotes === 1 ? 'quote' : 'quotes'}
                      {src.participants.size > 0 &&
                        ` · ${[...src.participants]
                          .map((p) => participantLabels.get(p) ?? 'Participant')
                          .join(', ')}`}
                    </Link>
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

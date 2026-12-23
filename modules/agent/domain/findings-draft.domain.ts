import type { FindingsBlock, RenderedPage } from '@/modules/findings';
import { findPatternPii } from '@/modules/ai/text/pii-patterns';
import type { SelfCheck } from '../types/run.types';
import { disagreementLine, plural } from './run.domain';

/** Builds and checks the draft findings page. Rules only: no engine writes these words. */

export interface DraftInsight {
  id: string;
  confidence: string | null;
  /** Participant codes and interviews behind it, from quotes that may be shown. */
  people: string[];
  interviews: string[];
  quotes: number;
  contradicting: number;
}

const CONFIDENCE_ORDER: Record<string, number> = { high: 0, medium: 1, low: 2 };

/** Strongest first: by confidence, then by how many people stand behind it. */
export function orderInsights<T extends DraftInsight>(insights: T[]): T[] {
  const rank = (i: T) => CONFIDENCE_ORDER[i.confidence ?? ''] ?? 3;
  return [...insights].sort(
    (a, b) => rank(a) - rank(b) || b.people.length - a.people.length || b.quotes - a.quotes,
  );
}

export const pageNumbers = (insights: DraftInsight[]) => ({
  insights: insights.length,
  quotes: insights.reduce((n, i) => n + i.quotes, 0),
  people: new Set(insights.flatMap((i) => i.people)).size,
  interviews: new Set(insights.flatMap((i) => i.interviews)).size,
});

/** A text block that only says how many quotes push back, so it can be checked and replaced. */
const DISAGREES = /^Not everyone agrees: \d+ quotes? push(es)? back on the finding above\./;
export const isDisagreement = (b: FindingsBlock | undefined): boolean =>
  b?.kind === 'text' && DISAGREES.test(b.text ?? '');

export function draftBlocks(insights: DraftInsight[], newId: () => string): FindingsBlock[] {
  return [
    { id: newId(), kind: 'heading', text: 'What we found' },
    ...insights.flatMap((i): FindingsBlock[] => [
      { id: newId(), kind: 'insight', ref: i.id },
      ...(i.contradicting
        ? [{ id: newId(), kind: 'text' as const, text: disagreementLine(i.contradicting) }]
        : []),
    ]),
  ];
}

/** Makes the page say, right under each finding, exactly how many quotes push back now. */
export function repairDisagreement(
  blocks: FindingsBlock[],
  contradicting: Map<string, number>,
  newId: () => string,
): { blocks: FindingsBlock[]; changed: number } {
  const out: FindingsBlock[] = [];
  let changed = 0;
  for (let i = 0; i < blocks.length; i++) {
    const b = blocks[i]!;
    out.push(b);
    if (b.kind !== 'insight') continue;
    const next = blocks[i + 1];
    const has = isDisagreement(next);
    const n = contradicting.get(b.id) ?? 0;
    const wanted = n > 0 ? disagreementLine(n) : null;
    if (has) i++;
    if (wanted)
      out.push(has ? { ...next!, text: wanted } : { id: newId(), kind: 'text', text: wanted });
    if ((has ? next!.text : null) !== wanted) changed++;
  }
  return { blocks: out, changed };
}

/** Everything a reader would see on the page, piece by piece. */
export function readableTexts(page: RenderedPage): string[] {
  return [
    page.title,
    page.intro ?? '',
    ...page.blocks.flatMap((b) => {
      if (b.kind === 'heading' || b.kind === 'text') return [b.text];
      if (b.kind !== 'insight') return [];
      return [b.statement, b.description ?? '', ...b.support.items.map((q) => q.text)];
    }),
  ].filter(Boolean);
}

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Emails, phone numbers and personal details already flagged in the interviews. */
export function personalDataCheck(texts: string[], flagged: string[]): SelfCheck {
  // Whole words only, so a flagged "Ann" is not found in "annoyed".
  const known = flagged
    .map((f) => f.trim())
    .filter((f) => f.length > 2)
    .map((f) => new RegExp(`(?<![\\p{L}\\p{N}])${escape(f)}(?![\\p{L}\\p{N}])`, 'iu'));
  const hits = texts.filter((t) => {
    if (findPatternPii(t).length > 0) return true;
    return known.some((k) => k.test(t));
  }).length;
  return {
    id: 'personal',
    result: hits ? 'attention' : 'ok',
    detail: hits
      ? `${plural(hits, 'passage')} may show personal details. Read ${hits === 1 ? 'it' : 'them'} before you publish`
      : '0 found',
  };
}

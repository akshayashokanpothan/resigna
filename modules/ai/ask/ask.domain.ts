import { searchWords, stem } from '@/modules/agent/domain/agent.domain';

/**
 * Ask your research, the part that needs no model and no database: pick the
 * accepted quotes that match a question, group them so one long interview
 * cannot dominate, and decide whether the evidence is enough to answer at all.
 * The gate is deterministic: "Not enough evidence" costs nothing and a model
 * cannot talk its way around it.
 */

/** A quote Ask may use: accepted, and already through the consent filter. */
export interface AskEvidence {
  id: string;
  projectId: string;
  sourceId: string;
  sourceTitle: string;
  participant: string | null;
  text: string;
}

export interface Retrieved extends AskEvidence {
  /** Search words (stems) this quote contains. */
  matched: string[];
}

/** At least this many quotes from at least this many different sources, or no answer. */
export const MIN_QUOTES = 3;
export const MIN_SOURCES = 2;
/** The most quotes one source may contribute to the top results. */
export const MAX_PER_SOURCE = 4;
export const MAX_RETRIEVED = 20;

/**
 * The words a quote must share with the question to count as relevant: every
 * word for one or two words, else about two thirds, so a long question does
 * not need every word.
 */
export function neededWords(wordCount: number): number {
  if (wordCount <= 2) return wordCount;
  return Math.ceil((wordCount * 2) / 3);
}

/** Matching words of a text: case-insensitive, and a stem matches inside longer words. */
export function matchedWords(text: string, words: string[]): string[] {
  const lower = text.toLowerCase();
  return words.filter((w) => lower.includes(w));
}

export interface Retrieval {
  words: string[];
  /** Relevant quotes, best first, at most MAX_PER_SOURCE per source, at most MAX_RETRIEVED. */
  relevant: Retrieved[];
  /** Quotes that match some word but not enough: the "closest" ones, best first. */
  closest: Retrieved[];
  /** Relevant quotes in all, before the per-source cap. */
  relevantTotal: number;
}

export function retrieve(question: string, evidence: AskEvidence[]): Retrieval {
  const words = searchWords(question, 6).map(stem);
  if (!words.length) return { words, relevant: [], closest: [], relevantTotal: 0 };
  const need = neededWords(words.length);
  const scored = evidence
    .map((e, i) => ({ e: { ...e, matched: matchedWords(e.text, words) }, i }))
    .filter((x) => x.e.matched.length > 0)
    .sort(
      (a, b) =>
        b.e.matched.length - a.e.matched.length ||
        // Shorter quotes first when they match equally: they are more to the point.
        a.e.text.length - b.e.text.length ||
        a.i - b.i,
    )
    .map((x) => x.e);
  const relevantAll = scored.filter((e) => e.matched.length >= need);
  const perSource = new Map<string, number>();
  const relevant: Retrieved[] = [];
  for (const e of relevantAll) {
    const n = perSource.get(e.sourceId) ?? 0;
    if (n >= MAX_PER_SOURCE) continue;
    perSource.set(e.sourceId, n + 1);
    relevant.push(e);
    if (relevant.length >= MAX_RETRIEVED) break;
  }
  return {
    words,
    relevant,
    closest: scored.filter((e) => e.matched.length < need).slice(0, 3),
    relevantTotal: relevantAll.length,
  };
}

export interface Sufficiency {
  enough: boolean;
  quotes: number;
  sources: number;
  /** What to do when it is not enough, in plain words. */
  hint: string | null;
}

export function sufficiency(relevant: Retrieved[], retrieval?: { words: string[] }): Sufficiency {
  const sources = new Set(relevant.map((e) => e.sourceId)).size;
  const quotes = relevant.length;
  const enough = quotes >= MIN_QUOTES && sources >= MIN_SOURCES;
  let hint: string | null = null;
  if (!enough) {
    if (retrieval && !retrieval.words.length)
      hint = 'Ask about a topic, such as “booking” or “cancelling an invoice”.';
    else if (quotes === 0)
      hint =
        'No accepted quote mentions this yet. Try other words, or add a source that covers it.';
    else if (sources < MIN_SOURCES)
      hint = `Only ${sources} source mentions this. Add or open another source and accept quotes from it.`;
    else
      hint = `Only ${quotes} accepted ${quotes === 1 ? 'quote mentions' : 'quotes mention'} this. At least ${MIN_QUOTES} are needed.`;
  }
  return { enough, quotes, sources, hint };
}

/** A sentence the model wrote, with the refs (E1, E2…) it cites. */
export interface DraftSentence {
  text: string;
  refs: string[];
}

export interface CitedSentence {
  text: string;
  evidenceIds: string[];
}

/**
 * Keeps only sentences that cite at least one quote the model was given.
 * Sentences with digits or percent signs are dropped too: counts are
 * worked out here from the quotes, never written by the model.
 */
export function validateSentences(
  drafts: DraftSentence[],
  resolve: (ref: string) => string | null,
): { kept: CitedSentence[]; dropped: number } {
  const kept: CitedSentence[] = [];
  let dropped = 0;
  for (const d of drafts) {
    const text = d.text.trim();
    const evidenceIds = [...new Set(d.refs.map(resolve).filter((id): id is string => id !== null))];
    if (!text || !evidenceIds.length || /[\d%]/.test(text)) {
      dropped++;
      continue;
    }
    kept.push({ text, evidenceIds });
  }
  return { kept, dropped };
}

/** An answer needs at least this many cited sentences, or the verdict is "not enough evidence". */
export const MIN_SENTENCES = 2;

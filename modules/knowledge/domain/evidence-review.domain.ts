import type { Evidence } from '../types/knowledge.types';

export type EvidenceStrength = 'strong' | 'medium' | 'weak';

export interface RankedEvidence {
  evidence: Evidence;
  /** 0–100. Derived on the device; there is no stored score. */
  score: number;
  strength: EvidenceStrength;
  /** Id of a better-ranked suggestion that holds (or is held by) the same words. */
  duplicateOf: string | null;
}

/** How many suggestions are ticked and shown first. */
export const TOP_PICKS = 5;

const FIRST_PERSON = /\b(i|i'm|i've|i'd|my|me|we|our)\b/i;
const FEELING_OR_REASON =
  /\b(because|but|wish|hard|struggl\w*|confus\w*|lost|lonely|helped|useful|frustrat\w*|slow|waiting|couldn't|didn't|never|always)\b/i;

/** Lower-case words only, so punctuation and spacing don't hide a repeat. */
function normalise(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function overlaps(a: Evidence, b: Evidence): boolean {
  if (
    a.startOffset == null ||
    a.endOffset == null ||
    b.startOffset == null ||
    b.endOffset == null
  ) {
    return false;
  }
  const overlap = Math.min(a.endOffset, b.endOffset) - Math.max(a.startOffset, b.startOffset);
  const shorter = Math.min(a.endOffset - a.startOffset, b.endOffset - b.startOffset);
  return shorter > 0 && overlap / shorter >= 0.6;
}

function isRepeat(a: Evidence, b: Evidence): boolean {
  const x = normalise(a.content);
  const y = normalise(b.content);
  if (!x || !y) return false;
  if (x === y || x.includes(y) || y.includes(x)) return true;
  return overlaps(a, b);
}

/**
 * Score one quote from what is on the page: a whole thought of a useful length,
 * said in the person's own voice, with a reason or a feeling in it. On the free
 * plan these are word rules, not a model's judgement, and the panel says so.
 */
export function scoreEvidence(e: Evidence): number {
  const text = e.content.trim();
  const words = text.split(/\s+/).filter(Boolean).length;
  let score = 30;
  if (words >= 12 && words <= 60) score += 30;
  else if (words >= 7) score += 15;
  else if (words < 5) score -= 15;
  if (FIRST_PERSON.test(text)) score += 15;
  if (FEELING_OR_REASON.test(text)) score += 15;
  if (/[.!?]["”']?$/.test(text)) score += 5;
  if (e.aiRationale) score += 5;
  return Math.max(0, Math.min(100, score));
}

export function strengthOf(score: number): EvidenceStrength {
  if (score >= 70) return 'strong';
  if (score >= 45) return 'medium';
  return 'weak';
}

/**
 * Best first. A suggestion that repeats a better one is marked as a duplicate
 * and sorted to the end, so it is never in the top picks.
 */
export function rankEvidence(items: Evidence[]): RankedEvidence[] {
  const scored = items
    .map((evidence) => ({ evidence, score: scoreEvidence(evidence) }))
    .sort((a, b) => b.score - a.score || a.evidence.content.length - b.evidence.content.length);

  const kept: Evidence[] = [];
  const out: RankedEvidence[] = [];
  for (const { evidence, score } of scored) {
    const twin = kept.find((k) => isRepeat(k, evidence));
    if (!twin) kept.push(evidence);
    out.push({ evidence, score, strength: strengthOf(score), duplicateOf: twin?.id ?? null });
  }
  return [...out.filter((r) => !r.duplicateOf), ...out.filter((r) => r.duplicateOf)];
}

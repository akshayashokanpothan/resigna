/**
 * What the AI is allowed to know about a project brief, and the off-limits safeguard.
 * Pure functions: no database, no model calls.
 *
 * Rules: the brief steers attention and ordering. It is never evidence and can't be cited.
 * Off-limits topics are enforced here in code (matching text is held back before it
 * reaches a model), not only asked for in a prompt.
 */

export interface AiBrief {
  questions: string[];
  decision: string | null;
  goal: string | null;
  hypotheses: { id: string; text: string }[];
}

const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** One case-insensitive whole-word pattern per term. Terms are plain words or phrases. */
export function offLimitsPatterns(terms: string[]): RegExp[] {
  return terms
    .map((t) => t.trim())
    .filter((t) => t.length >= 2)
    .map((t) => new RegExp(`(?<![\\p{L}\\p{N}])${escapeRegex(t)}(?![\\p{L}\\p{N}])`, 'iu'));
}

export function matchesOffLimits(text: string, patterns: RegExp[]): boolean {
  return patterns.some((p) => p.test(text));
}

/** Keeps only items whose text doesn't mention an off-limits term. */
export function withoutOffLimits<T>(
  items: T[],
  text: (item: T) => string,
  terms: string[],
): { kept: T[]; heldBack: number } {
  const patterns = offLimitsPatterns(terms);
  if (patterns.length === 0) return { kept: items, heldBack: 0 };
  const kept = items.filter((i) => !matchesOffLimits(text(i), patterns));
  return { kept, heldBack: items.length - kept.length };
}

export type HypothesisStance = 'supports' | 'contradicts' | 'nuance';

/** What the AI says about how an observation relates to the brief. Stored in ai_original.brief. */
export interface BriefTag {
  /** 1-based brief question number, or null when it answers none. */
  question: number | null;
  outside: boolean;
  hypothesisId: string | null;
  stance: HypothesisStance | null;
}

/**
 * Checks a model's brief tag against the real brief. Anything it made up is dropped:
 * an unknown hypothesis id, a stance without a hypothesis, a question number out of range.
 */
export function validateBriefTag(
  raw: { relevantTo?: string; hypothesis?: { id: string; stance: HypothesisStance } | null },
  brief: AiBrief,
): BriefTag {
  let question: number | null = null;
  let outside = false;
  const rel = raw.relevantTo?.trim().toLowerCase();
  if (rel === 'outside') outside = true;
  else if (rel) {
    const n = Number(rel.replace(/^q/, ''));
    if (Number.isInteger(n) && n >= 1 && n <= brief.questions.length) question = n;
  }
  const h = raw.hypothesis;
  const known = h
    ? brief.hypotheses.find((x) => x.id.toLowerCase() === h.id.trim().toLowerCase())
    : undefined;
  return {
    question,
    outside: outside && question === null && !known,
    hypothesisId: known ? known.id : null,
    stance: known && h ? h.stance : null,
  };
}

/** The words of a brief used as keywords by Resigna Basic (no model involved). */
export function briefKeywordText(brief: AiBrief): string {
  return [...brief.questions, brief.decision ?? '', brief.goal ?? ''].join(' ');
}

/** A short plain-language label for a tag, shown on suggestion rows. */
export function describeBriefTag(tag: BriefTag, brief: AiBrief | null): string | null {
  if (tag.hypothesisId && tag.stance) {
    const h = brief?.hypotheses.find((x) => x.id === tag.hypothesisId);
    const verb =
      tag.stance === 'supports'
        ? 'Supports'
        : tag.stance === 'contradicts'
          ? 'Contradicts'
          : 'Adds nuance to';
    return h ? `${verb}: ${h.text}` : verb;
  }
  if (tag.question) return `Answers question ${tag.question}`;
  if (tag.outside) return 'Outside the brief';
  return null;
}

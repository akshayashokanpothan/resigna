import type { LeftOut } from '../types/run.types';
import { consentReason } from './run.domain';

/**
 * Which interviews a run can read, and what it still has to do for each. This is what the plan
 * shows; the database filter (ai_eligible_segments, ai_eligible_evidence) decides again on every
 * read, so a mistake here can never let text through.
 */

export interface StudyRules {
  includeLimited: boolean;
  includeSensitive: boolean;
}

export interface SourceFacts {
  id: string;
  title: string;
  status: string;
  sensitive: boolean;
  participant: { label: string; consent: string } | null;
  /** Speakers found in the text; `participant` falls back to the source's own. */
  speakers: { researcher: boolean; participant: { label: string; consent: string } | null }[];
  /** Quotes already taken from it, dismissed ones included. */
  quotes: number;
  /** Quotes that were not dismissed. */
  openQuotes: number;
  /** Whether any observation rests on those quotes. */
  observed: boolean;
}

export type SourceWork = 'read' | 'observe' | 'none';

const consentAllows = (status: string, rules: StudyRules): boolean =>
  status === 'granted' || ((status === 'limited' || status === 'pending') && rules.includeLimited);

/** Why a run can't read an interview, or null when it can read at least part of it. */
export function leftOutReason(source: SourceFacts, rules: StudyRules): LeftOut | null {
  if (source.status !== 'ready') {
    return { title: source.title, reason: 'its text is not ready' };
  }
  if (source.sensitive && !rules.includeSensitive) {
    return { title: source.title, reason: 'it is marked sensitive' };
  }
  const voices = source.speakers.filter((s) => !s.researcher);
  const people = voices.length
    ? voices.map((s) => s.participant ?? source.participant)
    : [source.participant];
  if (people.some((p) => !p || consentAllows(p.consent, rules))) return null;
  const who = people[0]!;
  return { title: `${who.label}, ${source.title}`, reason: consentReason(who.consent) };
}

/** What is left to do for an interview it can read. */
export function workFor(source: SourceFacts): SourceWork {
  if (source.quotes === 0) return 'read';
  return source.openQuotes > 0 && !source.observed ? 'observe' : 'none';
}

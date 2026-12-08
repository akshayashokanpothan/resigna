import type { CitedSentence } from './ask.domain';

/** What Ask returns to the page. Shared by the server and the browser. */
export type AskScope = 'project' | 'study' | 'workspace';

export interface AskCitation {
  id: string;
  projectId: string;
  sourceId: string;
  sourceTitle: string;
  participant: string | null;
  text: string;
}

export interface AskResult {
  threadId: string;
  messageId: string;
  question: string;
  verdict: 'answered' | 'insufficient';
  /** Engine name as shown to people: Resigna Basic or Motif. */
  engine: string;
  scope: AskScope;
  /** Written answer (Motif only), every sentence cited. */
  sentences: CitedSentence[] | null;
  /** The cited quotes, grouped by source (Basic results, and the evidence behind an answer). */
  groups: { sourceId: string; sourceTitle: string; projectId: string; quoteIds: string[] }[];
  /** Quotes by id, for every id above. Text comes from the database. */
  citations: Record<string, AskCitation>;
  counts: { quotes: number; sources: number };
  /** Set when the answer is "not enough evidence": the closest quotes, and what to do. */
  closest: string[];
  hint: string | null;
  /** Why a written answer fell back to cited results (AI off, cap reached, or a failed check). */
  notice: string | null;
}

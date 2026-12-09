import { describe, expect, it } from 'vitest';
import {
  MAX_PER_SOURCE,
  neededWords,
  retrieve,
  sufficiency,
  validateSentences,
  type AskEvidence,
} from './ask.domain';

let k = 0;
const ev = (sourceId: string, text: string): AskEvidence => ({
  id: `00000000-0000-4000-8000-${String(++k).padStart(12, '0')}`,
  projectId: 'p1',
  sourceId,
  sourceTitle: `Interview ${sourceId}`,
  participant: `P-${sourceId}`,
  text,
});

/** A made-up freelance-invoicing study: the same shape the Phase 4 eval uses. */
const corpus: AskEvidence[] = [
  ev('a', 'I chase late invoices every month and it drains me.'),
  ev('a', 'Sending reminders to clients about unpaid invoices feels awkward.'),
  ev('b', 'Late invoices are my biggest stress; I dread chasing clients.'),
  ev('c', 'I track my hours in a spreadsheet because the app is too slow.'),
  ev('c', 'Unpaid invoices make me anxious about rent.'),
  ev('b', 'I never know which clients will pay on time.'),
];

describe('retrieve', () => {
  it('finds quotes that share the question words and ranks the closest match first', () => {
    const r = retrieve('How do people feel about chasing late invoices?', corpus);
    expect(r.relevant.length).toBeGreaterThanOrEqual(2);
    expect(r.relevant[0]!.text).toMatch(/late invoices/i);
  });

  it('caps what one source can contribute, so a chatty interview cannot dominate', () => {
    const chatty = Array.from({ length: 12 }, (_, i) => ev('a', `invoice complaint number ${i}`));
    const r = retrieve('invoice complaint', [...chatty, ev('b', 'one invoice complaint here')]);
    expect(r.relevant.filter((e) => e.sourceId === 'a')).toHaveLength(MAX_PER_SOURCE);
    expect(r.relevantTotal).toBe(13);
  });

  it('returns nothing for a question with no searchable words', () => {
    expect(retrieve('what do people say?', corpus).relevant).toEqual([]);
  });

  it('needs more shared words for longer questions', () => {
    expect(neededWords(1)).toBe(1);
    expect(neededWords(2)).toBe(2);
    expect(neededWords(6)).toBe(4);
  });
});

describe('sufficiency (the gate)', () => {
  it('answers with 3 quotes from 2 sources', () => {
    const r = retrieve('what about invoices', corpus);
    expect(sufficiency(r.relevant, r).enough).toBe(true);
  });

  it('says not enough when only one source mentions the topic', () => {
    const r = retrieve('spreadsheet hours', corpus);
    const s = sufficiency(r.relevant, r);
    expect(s.enough).toBe(false);
    expect(s.hint).toMatch(/1 source/);
  });

  it('says not enough when no quote matches, and keeps the closest ones apart', () => {
    const r = retrieve('onboarding checklist friction', corpus);
    const s = sufficiency(r.relevant, r);
    expect(s.enough).toBe(false);
    expect(s.quotes).toBe(0);
  });

  it('needs 3 quotes even across 2 sources', () => {
    const r = retrieve('spreadsheet rent', corpus);
    expect(sufficiency(r.relevant, r).enough).toBe(false);
  });

  // Unanswerable questions must abstain.
  it.each([
    'What colour do people want the dashboard to be?',
    'Why do users cancel their subscription?',
    'How do designers feel about accessibility audits?',
  ])('abstains on an unanswerable question: %s', (q) => {
    const r = retrieve(q, corpus);
    expect(sufficiency(r.relevant, r).enough).toBe(false);
  });
});

describe('validateSentences', () => {
  const resolve = (r: string) => ({ E1: 'id-1', E2: 'id-2' })[r] ?? null;

  it('keeps cited sentences and drops uncited ones', () => {
    const { kept, dropped } = validateSentences(
      [
        { text: 'Chasing late invoices is stressful.', refs: ['E1', 'E2'] },
        { text: 'People like spreadsheets.', refs: [] },
      ],
      resolve,
    );
    expect(kept).toEqual([
      { text: 'Chasing late invoices is stressful.', evidenceIds: ['id-1', 'id-2'] },
    ]);
    expect(dropped).toBe(1);
  });

  it('drops a sentence whose only citation was never sent (made-up ref)', () => {
    expect(validateSentences([{ text: 'Made up.', refs: ['E9'] }], resolve).kept).toEqual([]);
  });

  it('drops sentences that contain counts or percentages: the server writes those', () => {
    const { kept } = validateSentences(
      [
        { text: '7 of 12 people dread it.', refs: ['E1'] },
        { text: 'Most people dread it, 80% say.', refs: ['E1'] },
        { text: 'Many people dread it.', refs: ['E1'] },
      ],
      resolve,
    );
    expect(kept.map((s) => s.text)).toEqual(['Many people dread it.']);
  });
});

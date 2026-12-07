import { describe, expect, it } from 'vitest';
import { parseCsv } from './csv';
import {
  buildSurvey,
  detectColumns,
  distribution,
  hasContact,
  keepAnswer,
  maskContacts,
  respondentsWhere,
  type ColumnPlan,
} from './survey.domain';

describe('parseCsv', () => {
  it('reads a plain file', () => {
    const r = parseCsv('a,b\n1,2\n3,4\n');
    expect(r.headers).toEqual(['a', 'b']);
    expect(r.rows).toEqual([
      ['1', '2'],
      ['3', '4'],
    ]);
  });

  it('handles a byte-order mark, CRLF, quotes, commas and line breaks inside quotes', () => {
    const r = parseCsv('﻿Name,Comment\r\n"Ann","Hard, really ""hard""\r\nsecond line"\r\nBob,ok');
    expect(r.headers).toEqual(['Name', 'Comment']);
    expect(r.rows[0]).toEqual([
      'Ann',
      'Hard, really "hard"\r\nsecond line'.replace('\r\n', '\n').replace('\n', '\r\n'),
    ]);
    expect(r.rows[1]).toEqual(['Bob', 'ok']);
  });

  it('detects semicolons and tabs (Excel in many regions)', () => {
    expect(parseCsv('a;b;c\n1;2;3').delimiter).toBe(';');
    expect(parseCsv('a\tb\n1\t2').rows[0]).toEqual(['1', '2']);
  });

  it('skips blank lines and pads short rows', () => {
    const r = parseCsv('a,b,c\n\n1,2\n   ,  ,\n');
    expect(r.rows).toEqual([['1', '2', '']]);
  });

  it('copes with no trailing newline and an empty file', () => {
    expect(parseCsv('a,b\n1,2').rows).toHaveLength(1);
    expect(parseCsv('').headers).toEqual([]);
  });
});

const csv = parseCsv(
  [
    'Response ID,Timestamp,Email,Which plan are you on?,How easy was setup (1-5)?,What was hardest about getting started?',
    'x1,2026-11-01 10:00,ann@example.com,Free,4,Too many steps before I saw value',
    'x2,2026-11-01 11:00,bob@example.com,Pro,2,Pricing was unclear to me',
    'x3,2026-11-02 09:00,cy@example.com,Free,5,N/A',
    'x4,2026-11-02 09:30,di@example.com,Free,3,"Call me on +1 415 555 0100 or di@example.com, setup took forever"',
    'x5,2026-11-03 09:30,ed@example.com,Pro,4,fine',
  ].join('\n'),
);

describe('detectColumns', () => {
  const cols = detectColumns(csv);
  const kind = (h: string) => cols.find((c) => c.header.startsWith(h))!;

  it('finds the id, date, choice, scale and open columns', () => {
    expect(kind('Response ID').kind).toBe('respondent');
    expect(kind('Timestamp').kind).toBe('date');
    expect(kind('Which plan').kind).toBe('choice');
    expect(kind('How easy').kind).toBe('scale');
    expect(kind('What was hardest').kind).toBe('open');
  });

  it('flags personal columns and ignores them by default', () => {
    expect(kind('Email').personal).toBe(true);
    expect(kind('Email').kind).toBe('ignore');
  });
});

describe('answers', () => {
  it('drops noise and short answers', () => {
    expect(keepAnswer('N/A', 1)).toBe(false);
    expect(keepAnswer('fine', 3)).toBe(false);
    expect(keepAnswer('Too many steps', 3)).toBe(true);
    expect(keepAnswer('   ', 1)).toBe(false);
  });

  it('masks emails and phone numbers', () => {
    const t = 'Call me on +1 415 555 0100 or di@example.com, setup took forever';
    expect(hasContact(t)).toBe(true);
    expect(maskContacts(t)).toBe('Call me on [phone] or [email], setup took forever');
    expect(hasContact('I waited 3 days')).toBe(false);
  });
});

describe('buildSurvey', () => {
  const columns: ColumnPlan[] = detectColumns(csv);
  const built = buildSurvey(csv, columns, {
    title: 'Onboarding',
    minWords: 3,
    sampleRows: null,
    maskContacts: true,
  });

  it('keeps only meaningful open answers and counts the rest', () => {
    expect(built.stats).toMatchObject({
      respondents: 5,
      openAnswers: 5,
      kept: 3,
      skipped: 2,
      withContacts: 1,
    });
    expect(built.evidence.map((e) => e.speaker)).toEqual(['R-001', 'R-002', 'R-004']);
  });

  it('never stores ignored or personal columns', () => {
    expect(built.contentText).not.toContain('ann@example.com');
    expect(JSON.stringify(built.responses)).not.toContain('@example.com');
    expect(built.questions.map((q) => q.question)).toEqual([
      'Timestamp',
      'Which plan are you on?',
      'How easy was setup (1-5)?',
      'What was hardest about getting started?',
    ]);
  });

  it('masks contacts inside kept answers', () => {
    const e = built.evidence.find((x) => x.speaker === 'R-004')!;
    expect(e.content).toBe('Call me on [phone] or [email], setup took forever');
  });

  it('locates every quote at its exact characters', () => {
    for (const e of built.evidence) {
      expect(Array.from(built.contentText).slice(e.start, e.end).join('')).toBe(e.content);
    }
  });

  it('counts offsets in code points, so emoji and accents do not shift them', () => {
    const odd = parseCsv('Why?\nI ❤️ the café app 😀 a lot\nsecond answer is here');
    const b = buildSurvey(odd, detectColumns(odd), {
      title: 'Émoji',
      minWords: 3,
      sampleRows: null,
      maskContacts: false,
    });
    for (const e of b.evidence) {
      expect(Array.from(b.contentText).slice(e.start, e.end).join('')).toBe(e.content);
    }
    expect(b.evidence.length).toBe(2);
  });

  it('can sample the first rows', () => {
    const s = buildSurvey(csv, columns, {
      title: 'T',
      minWords: 1,
      sampleRows: 2,
      maskContacts: true,
    });
    expect(s.stats.respondents).toBe(2);
    expect(s.responses).toHaveLength(2);
  });

  it('keeps the id only as the hash it is given', () => {
    const s = buildSurvey(
      csv,
      columns,
      { title: 'T', minWords: 1, sampleRows: 1, maskContacts: true },
      new Map([[0, 'abc123']]),
    );
    expect(s.responses[0]).toMatchObject({ code: 'R-001', idHash: 'abc123' });
    expect(JSON.stringify(s.responses)).not.toContain('x1');
  });
});

describe('responses view', () => {
  const rs: { answers: Record<string, string> }[] = [
    { answers: { '1': 'Free', '2': '4' } },
    { answers: { '1': 'Pro', '2': '2' } },
    { answers: { '1': 'Free', '2': '5' } },
    { answers: {} },
  ];
  it('counts answers, most common first', () => {
    expect(distribution(rs, 1)).toEqual([
      { value: 'Free', count: 2 },
      { value: 'Pro', count: 1 },
    ]);
    expect(distribution(rs, 2).map((d) => d.value)).toEqual(['2', '4', '5']);
  });
  it('finds respondents by answer', () => {
    expect(respondentsWhere(rs, 1, 'Free')).toHaveLength(2);
    expect(respondentsWhere(rs, 1, 'Nope')).toHaveLength(0);
  });
});

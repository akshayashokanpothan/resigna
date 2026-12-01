import { describe, expect, it } from 'vitest';
import {
  emptyDoc,
  flaggedLines,
  fromContent,
  fromDraft,
  fromPersonaDraft,
  lineSupport,
  newLine,
  toContent,
  lineCount,
} from './artifact.domain';

const I1 = '00000000-0000-4000-8000-000000000001';
const I2 = '00000000-0000-4000-8000-000000000002';
const E1 = '00000000-0000-4000-8000-000000000011';

describe('persona content', () => {
  it('stores words and citations apart, keyed by claim path; blank lines are dropped', () => {
    const doc = emptyDoc('persona', ' The freelancer ');
    doc.sections.painPoints = [
      newLine('', []),
      newLine('Gets frustrated by invoices.', [
        { kind: 'insight', id: I1, label: 'One' },
        { kind: 'insight', id: I1, label: 'One' },
        { kind: 'evidence', id: E1, label: 'quote text' },
        { kind: 'theme', id: null, label: '', risk: 'deleted' },
      ]),
    ];
    doc.sections.quotes = [newLine('', [{ kind: 'evidence', id: E1, label: 'quote text' }])];
    const { content, citations } = toContent(doc, 2);
    expect(content.name).toBe('The freelancer');
    expect(content.restoredFrom).toBe(2);
    expect(content.sections.painPoints).toEqual([
      { id: doc.sections.painPoints![1]!.id, text: 'Gets frustrated by invoices.' },
    ]);
    // No quote text is stored in the content.
    expect(JSON.stringify(content)).not.toContain('quote text');
    expect(citations).toEqual([
      { claim_path: '/sections/painPoints/0', insight_id: I1 },
      { claim_path: '/sections/painPoints/0', evidence_id: E1 },
      { claim_path: '/sections/quotes/0', evidence_id: E1 },
    ]);
  });

  it('reads a version back with each line’s citations', () => {
    const doc = fromContent(
      'persona',
      {
        name: 'P',
        sections: {
          goals: [{ id: 'a', text: 'Goal' }],
          needs: [],
          painPoints: [],
          behaviours: [],
          quotes: [],
        },
      },
      [
        { claimPath: '/sections/goals/0', kind: 'insight', id: I1, label: 'One' },
        { claimPath: '/sections/goals/0', kind: 'insight', id: I2, label: 'Two', risk: 'rejected' },
      ],
    );
    expect(doc.sections.goals![0]!.cites.map((c) => c.id)).toEqual([I1, I2]);
    expect(lineSupport(doc.sections.goals![0]!)).toBe('weakened');
    expect(flaggedLines(doc)).toBe(1);
  });
});

describe('lineSupport', () => {
  it('is unsupported when nothing cited still holds', () => {
    expect(lineSupport(newLine('x'))).toBe('unsupported');
    expect(
      lineSupport(
        newLine('x', [{ kind: 'evidence', id: E1, label: '', risk: 'consent_withdrawn' }]),
      ),
    ).toBe('unsupported');
    expect(lineSupport(newLine('x', [{ kind: 'insight', id: I1, label: 'One' }]))).toBe(
      'supported',
    );
  });
});

describe('fromPersonaDraft', () => {
  it('labels the draft’s citations from insights and quotes', () => {
    const doc = fromPersonaDraft(
      {
        name: 'The freelancer',
        summary: 's',
        basedOn: 'P01',
        goals: [],
        needs: [],
        painPoints: [{ text: 'Gets frustrated.', insightIds: [I1], evidenceIds: [E1] }],
        behaviours: [],
        quotes: [E1],
      },
      {
        insights: new Map([[I1, 'One']]),
        quotes: new Map([[E1, { text: 'It never arrived.', sourceId: 's1', participant: 'P01' }]]),
      },
    );
    expect(doc.sections.painPoints![0]!.cites).toEqual([
      { kind: 'insight', id: I1, label: 'One' },
      { kind: 'evidence', id: E1, label: 'It never arrived.', sourceId: 's1', participant: 'P01' },
    ]);
    expect(doc.sections.quotes![0]!.cites[0]!.label).toBe('It never arrived.');
  });
});

describe('templates (6c)', () => {
  it('keeps journey stages and drops a stage a line no longer points at', () => {
    const doc = emptyDoc('journey_map', 'Invoicing journey');
    expect(doc.stages.map((s) => s.name)).toEqual(['Before', 'During', 'After']);
    const during = doc.stages[1]!.id;
    doc.sections.doing = [
      newLine(
        'Sends the invoice from the phone.',
        [{ kind: 'insight', id: I1, label: 'One' }],
        during,
      ),
      newLine('Chases payment.', [{ kind: 'insight', id: I2, label: 'Two' }], 'gone'),
    ];
    const { content, citations } = toContent(doc);
    expect(content.kind).toBe('journey_map');
    expect(content.stages).toHaveLength(3);
    expect(content.sections.doing!.map((l) => l.stage)).toEqual([during, undefined]);
    expect(citations.map((c) => c.claim_path)).toEqual(['/sections/doing/0', '/sections/doing/1']);
    const back = fromContent('journey_map', content, []);
    expect(back.stages).toEqual(content.stages);
    expect(back.sections.doing![0]!.stage).toBe(during);
  });

  it('does not flag context lines that cite nothing', () => {
    const doc = emptyDoc('report');
    doc.sections.background = [newLine('We set out to learn how people invoice.')];
    doc.sections.findings = [newLine('People forget to invoice.')];
    expect(flaggedLines(doc)).toBe(1);
  });

  it('turns a draft into lines in their sections and stages, opportunities first', () => {
    const O1 = '00000000-0000-4000-8000-000000000021';
    const doc = fromDraft(
      {
        type: 'journey_map',
        name: 'Invoicing journey',
        summary: '',
        basedOn: 'P01',
        stages: [{ id: 's1', name: 'Before' }],
        lines: [
          {
            section: 'opportunities',
            text: 'HMW?',
            insightIds: [I1],
            opportunityIds: [O1],
            evidenceIds: [],
            stage: 's1',
          },
          { section: 'nowhere', text: 'x', insightIds: [I1], opportunityIds: [], evidenceIds: [] },
        ],
      },
      {
        insights: new Map([[I1, 'One']]),
        opportunities: new Map([[O1, 'HMW?']]),
        quotes: new Map(),
      },
    );
    expect(doc.sections.opportunities).toHaveLength(1);
    expect(doc.sections.opportunities![0]!.stage).toBe('s1');
    expect(doc.sections.opportunities![0]!.cites.map((c) => c.kind)).toEqual([
      'opportunity',
      'insight',
    ]);
    expect(lineCount(doc)).toBe(1);
  });
});

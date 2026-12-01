import { describe, expect, it } from 'vitest';
import { emptyDoc, newLine, newStage } from './artifact.domain';
import { exportFileName, fromShared, toMarkdown } from './export';

describe('toMarkdown', () => {
  it('writes sections with what each line cites, and leaves hidden quotes out', () => {
    const doc = emptyDoc('persona', 'The rebooker');
    doc.summary = 'Books often.';
    doc.basedOn = 'P01, P02';
    doc.sections.goals = [
      newLine('Wants it done.', [{ kind: 'insight', id: 'i1', label: 'People rebook' }]),
    ];
    doc.sections.quotes = [
      newLine('', [{ kind: 'evidence', id: 'e1', label: 'I called again.', participant: 'P01' }]),
      newLine('', [
        { kind: 'evidence', id: 'e2', label: '', participant: 'P02', risk: 'consent_withdrawn' },
      ]),
    ];
    const md = toMarkdown(doc);
    expect(md).toContain('# The rebooker\n\n_Persona_\n\nBooks often.\n\n**Based on:** P01, P02');
    expect(md).toContain('## Goals\n\n- Wants it done. _(Insight: People rebook)_');
    expect(md).toContain('## Needs\n\n_Nothing here yet._');
    expect(md).toContain('> “I called again.” — P01');
    expect(md).not.toContain('P02”');
    expect(md.match(/^> /gm)).toHaveLength(1);
  });

  it('writes a journey map stage by stage', () => {
    const doc = emptyDoc('journey_map', 'Booking');
    const [before] = doc.stages;
    doc.stages.push(newStage('Unused'));
    doc.sections.painPoints = [newLine('Waits on hold.', [], before!.id), newLine('Loose line.')];
    const md = toMarkdown(doc);
    expect(md).toContain('## Before\n\n### Pain points\n\n- Waits on hold.');
    expect(md).toContain('## No stage yet\n\n### Pain points\n\n- Loose line.');
    expect(md).not.toContain('## Unused');
  });

  it('makes a safe file name', () => {
    expect(exportFileName({ name: 'Invoicing: journey map!' }, 'md')).toBe(
      'invoicing-journey-map.md',
    );
    expect(exportFileName({ name: '***' }, 'png')).toBe('artifact.png');
  });
});

describe('fromShared', () => {
  it('builds the artifact from a share link, dropping quote lines it left out', () => {
    const shared = fromShared({
      type: 'persona',
      title: 'The rebooker',
      version: 3,
      updatedAt: '2026-12-01T00:00:00Z',
      content: {
        kind: 'persona',
        name: 'The rebooker',
        sections: {
          goals: [{ id: 'a', text: 'Wants it done.' }],
          quotes: [
            { id: 'b', text: '' },
            { id: 'c', text: '' },
          ],
        },
      },
      citations: [
        { claim_path: '/sections/goals/0', kind: 'insight', label: 'People rebook' },
        {
          claim_path: '/sections/quotes/1',
          kind: 'evidence',
          label: 'I called again.',
          participant: 'P01',
        },
      ],
    });
    expect(shared.version).toBe(3);
    expect(shared.doc.sections.goals![0]!.cites).toEqual([
      expect.objectContaining({ kind: 'insight', label: 'People rebook', id: 'shared' }),
    ]);
    expect(shared.doc.sections.quotes!.map((l) => l.id)).toEqual(['c']);
  });
});

import { describe, expect, it } from 'vitest';
import { designModel, modelHash, readPlacedTag, type ArtifactDetail } from './design';

const SERVER = 'https://app.example.com/';
const P = 'project-1';

const none = {
  insightId: null,
  themeId: null,
  observationId: null,
  quoteId: null,
  opportunityId: null,
};

function persona(over: Partial<ArtifactDetail> = {}): ArtifactDetail {
  return {
    id: 'a1',
    type: 'persona',
    title: 'Stored title',
    status: 'draft',
    version: 3,
    content: {
      kind: 'persona',
      name: 'Busy Priya',
      summary: 'A mentor with no time.',
      basedOn: '12 interviews',
      sections: {
        goals: [
          { id: 'g1', text: 'Help mentees fast' },
          { id: 'g2', text: '   ' },
        ],
        quotes: [
          { id: 'q1', text: '' },
          { id: 'q2', text: 'note' },
        ],
      },
    },
    citations: [
      { ...none, claimPath: '/sections/goals/0', insightId: 'i1' },
      { ...none, claimPath: '/sections/goals/0', insightId: 'i2' },
      { ...none, claimPath: '/sections/goals/0', quoteId: 'e9' },
      { ...none, claimPath: '/sections/quotes/0', quoteId: 'e1' },
      { ...none, claimPath: '/sections/quotes/1', quoteId: 'e2' },
    ],
    quotes: [{ id: 'e1', content: 'I never have time', participant: 'P3', sourceId: 's1' }],
    ...over,
  };
}

describe('designModel', () => {
  it('stacks a persona with evidence counts and links', () => {
    const m = designModel(persona(), P, SERVER);
    expect(m.layout).toBe('stack');
    expect(m.title).toBe('Busy Priya');
    expect(m.kindLabel).toBe('Persona');
    expect(m.url).toBe('https://app.example.com/projects/project-1/artifacts/a1');
    expect(m.sections.map((s) => s.id)).toEqual(['goals', 'quotes']);
    const goals = m.sections[0]!;
    expect(goals.lines).toHaveLength(1); // the blank line is left out
    expect(goals.lines[0]!.evidence).toBe('2 insights · 1 quote');
    expect(goals.lines[0]!.url).toBe(m.url);
  });

  it('shows only quotes Resigna shared, linked to their source', () => {
    const quotes = designModel(persona(), P, SERVER).sections[1]!;
    // e2 isn't in `quotes` (consent withdrawn or sensitive), so its line is left out.
    expect(quotes.lines).toHaveLength(1);
    expect(quotes.lines[0]!.quote).toEqual({ text: 'I never have time', by: 'P3' });
    expect(quotes.lines[0]!.url).toBe(
      'https://app.example.com/projects/project-1/sources/s1?evidence=e1',
    );
  });

  it('lays a journey map out in stage columns, with a column for unplaced lines only when needed', () => {
    const journey: ArtifactDetail = {
      ...persona(),
      type: 'journey_map',
      content: {
        kind: 'journey_map',
        name: 'Onboarding',
        summary: '',
        basedOn: '',
        stages: [
          { id: 's1', name: 'Before' },
          { id: 's2', name: 'During' },
        ],
        sections: {
          doing: [
            { id: 'd1', text: 'Signs up', stage: 's1' },
            { id: 'd2', text: 'Asks a friend', stage: 's2' },
          ],
        },
      },
      citations: [],
      quotes: [],
    };
    const m = designModel(journey, P, SERVER);
    expect(m.layout).toBe('columns');
    expect(m.columns).toEqual(['Before', 'During']);
    expect(m.sections[0]!.cells.map((c) => c.map((l) => l.text))).toEqual([
      ['Signs up'],
      ['Asks a friend'],
    ]);

    journey.content!.sections!.doing!.push({ id: 'd3', text: 'Gives up' });
    const loose = designModel(journey, P, SERVER);
    expect(loose.columns).toEqual(['Before', 'During', 'No stage yet']);
    expect(loose.sections[0]!.cells[2]!.map((l) => l.text)).toEqual(['Gives up']);
  });

  it('changes its hash when anything shown changes', () => {
    const a = modelHash(designModel(persona(), P, SERVER));
    expect(modelHash(designModel(persona(), P, SERVER))).toBe(a);
    expect(modelHash(designModel(persona({ quotes: [] }), P, SERVER))).not.toBe(a);
  });
});

describe('readPlacedTag', () => {
  it('reads a tag and ignores anything else', () => {
    const tag = { serverId: 'ga', projectId: P, artifactId: 'a1', version: 2, hash: 'x' };
    expect(readPlacedTag(JSON.stringify(tag))).toEqual(tag);
    expect(readPlacedTag('')).toBeNull();
    expect(readPlacedTag('{bad')).toBeNull();
    expect(readPlacedTag(JSON.stringify({ artifactId: 'a1' }))).toBeNull();
  });
});

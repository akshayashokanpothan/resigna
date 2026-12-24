import { describe, expect, it } from 'vitest';
import { buildTicket, stageFromJiraCategory, stageFromLinearType, ticketTitle } from './ticket';

const insight = {
  statement: 'Shoppers abandon checkout when shipping costs only appear at the last step.',
  confidence: 'high',
  confidenceBasis: 'Seen in 5 of 6 interviews',
  supports: [
    {
      content: 'I saw the delivery fee at the end and just closed the tab.',
      sourceTitle: 'Interview with Priya',
    },
    { content: 'Hidden costs make me not trust the shop.', sourceTitle: 'Interview with Marco' },
    { content: 'Third', sourceTitle: 'C' },
    { content: 'Fourth', sourceTitle: 'D' },
  ],
  contradictCount: 1,
};

describe('buildTicket', () => {
  it('leaves quotes out by default and links back', () => {
    const t = buildTicket(insight, {
      insightUrl: 'https://app.resigna.space/x',
      includeQuotes: false,
    });
    expect(t.body).not.toContain('Priya');
    expect(t.body).not.toContain('closed the tab');
    expect(t.body).toContain('4 supporting quotes');
    expect(t.body).toContain('1 quote disagrees');
    expect(t.body).toContain('https://app.resigna.space/x');
  });
  it('adds at most three quotes when asked', () => {
    const t = buildTicket(insight, { insightUrl: 'u', includeQuotes: true });
    expect(t.body).toContain('> I saw the delivery fee');
    expect(t.body).not.toContain('Fourth');
    expect(t.body).toContain('and 1 more in Resigna');
  });
  it('counts quotes that may not leave, without showing them', () => {
    const t = buildTicket(
      { ...insight, supports: insight.supports.slice(0, 1), supportCount: 4 },
      { insightUrl: 'u', includeQuotes: true },
    );
    expect(t.body).toContain('4 supporting quotes');
    expect(t.body).toContain('and 3 more in Resigna');
    expect(t.body.match(/^> —/gm)).toHaveLength(1);
  });
  it('keeps the researcher note', () => {
    expect(
      buildTicket(insight, { insightUrl: 'u', includeQuotes: false, note: 'Needed for Q1.' }).body,
    ).toContain('Needed for Q1.');
  });
});

describe('ticketTitle', () => {
  it('drops the full stop and cuts long statements at a word', () => {
    expect(ticketTitle('Short one.')).toBe('Short one');
    const long = ticketTitle('word '.repeat(60));
    expect(long.length).toBeLessThanOrEqual(120);
    expect(long.endsWith('…')).toBe(true);
  });
});

describe('stages', () => {
  it('maps Linear and Jira states', () => {
    expect(stageFromLinearType('started')).toBe('doing');
    expect(stageFromLinearType('completed')).toBe('done');
    expect(stageFromLinearType('canceled')).toBe('cancelled');
    expect(stageFromLinearType('backlog')).toBe('todo');
    expect(stageFromJiraCategory('indeterminate')).toBe('doing');
    expect(stageFromJiraCategory('done')).toBe('done');
    expect(stageFromJiraCategory('new')).toBe('todo');
  });
});

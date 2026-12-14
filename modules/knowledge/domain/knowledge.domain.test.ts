import { describe, expect, it } from 'vitest';
import {
  describeKept,
  formatMs,
  pieces,
  matchTeamSpeaker,
  sourceNextStep,
  stripSpeakerLabel,
  summariseSource,
  trimRange,
} from './knowledge.domain';

describe('pieces', () => {
  it('cuts text at highlight edges and records overlaps', () => {
    expect(
      pieces(0, 10, [
        { id: 'a', start: 2, end: 6 },
        { id: 'b', start: 4, end: 12 },
      ]),
    ).toEqual([
      { start: 0, end: 2, evidenceIds: [] },
      { start: 2, end: 4, evidenceIds: ['a'] },
      { start: 4, end: 6, evidenceIds: ['a', 'b'] },
      { start: 6, end: 10, evidenceIds: ['b'] },
    ]);
  });
  it('ignores highlights outside the block', () => {
    expect(pieces(5, 8, [{ id: 'a', start: 0, end: 5 }])).toEqual([
      { start: 5, end: 8, evidenceIds: [] },
    ]);
  });
});

describe('trimRange', () => {
  it('drops surrounding whitespace and handles reversed ranges', () => {
    expect(trimRange('  hello  ', 0, 9)).toEqual([2, 7]);
    expect(trimRange('ab cd', 5, 3)).toEqual([3, 5]);
    expect(trimRange('   ', 0, 3)).toBeNull();
  });
});

describe('stripSpeakerLabel', () => {
  const text = '[00:01:05] P04: I called again.';
  it('skips the timestamp and speaker label at the start of a turn', () => {
    expect(text.slice(stripSpeakerLabel(text, 0, 'P04'))).toBe('I called again.');
  });
  it('leaves other selections alone', () => {
    expect(stripSpeakerLabel(text, 18, 'P04')).toBe(18);
    expect(stripSpeakerLabel(text, 0, null)).toBe(0);
  });
});

describe('formatMs', () => {
  it('formats minutes and hours', () => {
    expect(formatMs(75_000)).toBe('1:15');
    expect(formatMs(3_725_000)).toBe('1:02:05');
  });
});

describe('summariseSource', () => {
  const tag = (id: string) => ({ id, name: id, category: 'theme' as const, color: null });
  it('counts what was kept, not what is only suggested', () => {
    const result = summariseSource(
      [
        { tags: [tag('t1')], observationIds: ['o1', 'o2'] },
        { tags: [tag('t1'), tag('t2')], observationIds: ['o1', 'o3'] },
      ],
      [
        { id: 'o1', validationStatus: 'accepted', tags: [tag('t3')] },
        { id: 'o2', validationStatus: 'suggested', tags: [] },
        { id: 'o3', validationStatus: 'accepted', tags: [] },
      ],
    );
    expect(result).toEqual({ evidence: 2, observations: 2, tags: 3 });
    expect(describeKept(result)).toBe('2 pieces of evidence · 2 observations · 3 tags');
  });
  it('says nothing before anything is kept', () => {
    expect(describeKept({ evidence: 0, observations: 0, tags: 0 })).toBeNull();
    expect(describeKept({ evidence: 1, observations: 1, tags: 0 })).toBe(
      '1 piece of evidence · 1 observation · 0 tags',
    );
  });
});

describe('matchTeamSpeaker', () => {
  const team = [
    { userId: 'u1', name: 'Akshay Ashokan', email: 'akshay@x.com' },
    { userId: 'u2', name: 'Aparna', email: 'aparna@x.com' },
    { userId: 'u3', name: 'Sam Lee', email: 'sam@x.com' },
    { userId: 'u4', name: 'Sam Roy', email: 'roy@x.com' },
  ];
  it('matches a full name, first name or email name', () => {
    expect(matchTeamSpeaker('Akshay', team)?.userId).toBe('u1');
    expect(matchTeamSpeaker('aparna', team)?.userId).toBe('u2');
    expect(matchTeamSpeaker('Sam Lee', team)?.userId).toBe('u3');
  });
  it('does not guess when two people fit or none do', () => {
    expect(matchTeamSpeaker('Sam', team)).toBeNull();
    expect(matchTeamSpeaker('Speaker 1', team)).toBeNull();
  });
});

describe('sourceNextStep', () => {
  const k = (evidence: number, observations: number, tags: number) => ({
    evidence,
    observations,
    tags,
  });
  it('walks evidence, observations, tags, then done', () => {
    expect(sourceNextStep(k(0, 0, 0), 0).kind).toBe('evidence');
    expect(sourceNextStep(k(3, 0, 0), 0).kind).toBe('observations');
    expect(sourceNextStep(k(3, 2, 0), 0).kind).toBe('tags');
    expect(sourceNextStep(k(3, 2, 1), 0).kind).toBe('done');
  });
  it('puts waiting suggestions first', () => {
    expect(sourceNextStep(k(3, 2, 1), 4)).toEqual({ kind: 'review', count: 4 });
  });
});

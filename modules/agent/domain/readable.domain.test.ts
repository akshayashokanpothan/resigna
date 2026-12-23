import { describe, expect, it } from 'vitest';
import { leftOutReason, workFor, type SourceFacts } from './readable.domain';

const strict = { includeLimited: false, includeSensitive: false };
const p = (label: string, consent: string) => ({ label, consent });
const source = (over: Partial<SourceFacts> = {}): SourceFacts => ({
  id: 's',
  title: 'Interview 6',
  status: 'ready',
  sensitive: false,
  participant: p('P6', 'granted'),
  speakers: [],
  quotes: 0,
  openQuotes: 0,
  observed: false,
  ...over,
});

describe('leftOutReason', () => {
  it('reads an interview with consent, or with no participant set', () => {
    expect(leftOutReason(source(), strict)).toBeNull();
    expect(leftOutReason(source({ participant: null }), strict)).toBeNull();
  });
  it.each([
    ['withdrawn', 'consent was withdrawn'],
    ['limited', 'consent is limited'],
    ['pending', 'consent is not recorded yet'],
  ])('leaves out %s consent and says why', (consent, reason) => {
    expect(leftOutReason(source({ participant: p('P6', consent) }), strict)).toEqual({
      title: 'P6, Interview 6',
      reason,
    });
  });
  it('follows the study switch for limited consent, never for withdrawn', () => {
    const open = { includeLimited: true, includeSensitive: true };
    expect(leftOutReason(source({ participant: p('P6', 'limited') }), open)).toBeNull();
    expect(leftOutReason(source({ participant: p('P6', 'withdrawn') }), open)).not.toBeNull();
  });
  it('leaves out sensitive interviews and unread files', () => {
    expect(leftOutReason(source({ sensitive: true }), strict)?.reason).toMatch(/sensitive/);
    expect(leftOutReason(source({ status: 'pending' }), strict)?.reason).toMatch(/not ready/);
  });
  it('reads a group session when one speaker allows it, and ignores the researcher', () => {
    const speakers = [
      { researcher: true, participant: null },
      { researcher: false, participant: p('P1', 'withdrawn') },
    ];
    expect(leftOutReason(source({ speakers }), strict)).not.toBeNull();
    expect(
      leftOutReason(
        source({ speakers: [...speakers, { researcher: false, participant: p('P2', 'granted') }] }),
        strict,
      ),
    ).toBeNull();
  });
});

describe('workFor', () => {
  it('reads new ones, picks up half-done ones and leaves reviewed ones alone', () => {
    expect(workFor(source())).toBe('read');
    expect(workFor(source({ quotes: 3, openQuotes: 2 }))).toBe('observe');
    expect(workFor(source({ quotes: 3, openQuotes: 2, observed: true }))).toBe('none');
    expect(workFor(source({ quotes: 3, openQuotes: 0 }))).toBe('none');
  });
});

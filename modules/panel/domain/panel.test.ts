import { describe, expect, it } from 'vitest';
import { checkPerson, maskEmail, parseCsv } from './panel';

describe('maskEmail', () => {
  it('hides the domain but keeps the ending', () => {
    expect(maskEmail('meera@example.com')).toBe('meera@••••.com');
  });
  it('leaves text without an @ alone', () => {
    expect(maskEmail('nope')).toBe('nope');
  });
});

describe('checkPerson', () => {
  it('needs a name and a valid email', () => {
    expect(checkPerson({ name: ' ', email: 'a@b.co' }).ok).toBe(false);
    expect(checkPerson({ name: 'A', email: 'nope' }).ok).toBe(false);
  });
  it('trims and defaults the status', () => {
    const r = checkPerson({ name: ' Meera ', email: ' m@x.io ', segment: ' D2C ' });
    expect(r).toEqual({
      ok: true,
      value: {
        name: 'Meera',
        email: 'm@x.io',
        segment: 'D2C',
        notes: null,
        contactStatus: 'available',
      },
    });
  });
});

describe('parseCsv', () => {
  it('skips the header and reads quoted cells', () => {
    const r = parseCsv('name,email,segment\n"Rao, A.",a@x.io,"Store owner"\nB,b@x.io,');
    expect(r.people.map((p) => [p.name, p.email, p.segment])).toEqual([
      ['Rao, A.', 'a@x.io', 'Store owner'],
      ['B', 'b@x.io', null],
    ]);
    expect(r.skipped).toEqual([]);
  });
  it('skips bad rows, repeats and people already on the panel', () => {
    const r = parseCsv('A,a@x.io\nB,bad\nC,A@X.io\nD,d@x.io', ['d@x.io']);
    expect(r.people).toHaveLength(1);
    expect(r.skipped.map((s) => s.line)).toEqual([2, 3, 4]);
  });
});

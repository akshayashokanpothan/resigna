import { describe, expect, it } from 'vitest';
import {
  fromISTInputValue,
  istDate,
  istDateTime,
  istDay,
  titleInIST,
  istDaysBetween,
  istHour,
  toISTInputValue,
} from './ist';

describe('IST helpers', () => {
  it('shows an instant in Indian Standard Time', () => {
    expect(istDate('2026-12-21T13:56:00Z')).toBe('21 Dec 2026');
    expect(istDateTime('2026-12-21T13:56:00Z')).toBe('21 Dec 2026, 7:26 pm IST');
  });

  it('rolls into the next day after 18:30 UTC', () => {
    expect(istDay('2026-12-21T19:00:00Z')).toBe('2026-12-22');
    expect(istHour('2026-12-21T19:00:00Z')).toBe(0);
    expect(istDaysBetween('2026-12-21T17:00:00Z', '2026-12-21T19:00:00Z')).toBe(1);
  });

  it('round-trips a datetime-local value typed in IST', () => {
    expect(toISTInputValue('2026-12-21T13:56:00Z')).toBe('2026-12-21T19:26');
    expect(fromISTInputValue('2026-12-21T19:26')).toBe('2026-12-21T13:56:00.000Z');
    expect(fromISTInputValue('nope')).toBeNull();
  });

  it('shows old UTC meeting titles in IST and leaves other titles alone', () => {
    expect(titleInIST('Google Meet call, 21 Dec 2026 13:56 UTC')).toBe(
      'Google Meet call, 21 Dec 2026 19:26 IST',
    );
    expect(titleInIST('Zoom call, 21 Dec 2026 20:00 UTC')).toBe('Zoom call, 22 Dec 2026 01:30 IST');
    expect(titleInIST('Interview with Sam')).toBe('Interview with Sam');
  });
});

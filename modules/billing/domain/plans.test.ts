import { describe, expect, it } from 'vitest';
import { formatInr, periodPrice, yearlyPerMonth, yearlyPrice } from './plans';

describe('plan prices', () => {
  it('yearly is two months free', () => {
    expect(yearlyPrice('pro')).toBe(7990);
    expect(yearlyPrice('atlas')).toBe(14990);
    expect(periodPrice('pro', 'month')).toBe(799);
    expect(yearlyPerMonth('pro')).toBe(666);
  });
  it('formats rupees the Indian way', () => {
    expect(formatInr(14990)).toBe('₹14,990');
    expect(formatInr(799)).toBe('₹799');
  });
});
